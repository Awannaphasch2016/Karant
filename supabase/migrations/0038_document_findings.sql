/*
  0038 — what a pre-upload gate found, kept where a person can act on it.

  ---------------------------------------------------------------------------
  WHY FINDINGS ARE STORED AND NOT JUST LOGGED
  ---------------------------------------------------------------------------

  S6 requires two things that a log line cannot satisfy:

    "A document whose internal client name disagrees with its project is
     FLAGGED AS A CONFLICT, never silently resolved"

    "The INSEE/EEC sheet inside GIT's own workbook is caught by the cross-client
     check. Bulk-uploading that project is a confidentiality event on day one
     if it is not"

  "Flagged" means someone can see it later, decide, and have the decision
  outlive the request that found it. Measured on this corpus: one document —
  `19.WP-SE-Traceabilities-01_GIT Ommi Channel.xlsx` — carries another client's
  requirement ids 21 times, and four documents carry infrastructure detail
  including eleven OneDrive links with live access tokens in the URL.

  ---------------------------------------------------------------------------
  WHY A ROW PER FINDING AND NOT A BOOLEAN ON `documents`
  ---------------------------------------------------------------------------

  A boolean answers "is something wrong" and nothing else. The person deciding
  whether to keep a document needs to know WHAT was found, how often, and what
  to do — and needs it without re-running a scan over bytes that may since have
  been deleted.

  ---------------------------------------------------------------------------
  WHY ONE WRITE PATH
  ---------------------------------------------------------------------------

  Same reasoning as `write_document_chunks`: a function that replaces the whole
  set for a document, so a re-scan cannot leave half of a previous run behind,
  and there is no INSERT policy for anything else to write through by accident.
  SECURITY INVOKER, so a caller who cannot see the document cannot flag it.
*/

create table if not exists document_findings (
  id           bigserial primary key,
  org_id       uuid not null references orgs(id) on delete cascade,
  document_id  uuid not null references documents(id) on delete cascade,

  /*
    The vocabulary is fixed so a UI can style it and a query can count it.
    `foreign_client` is the cross-client check; the rest come from the
    infrastructure scan and carry its own `kind`.
  */
  kind text not null check (kind in (
    'foreign_client', 'secret_ip', 'secret_db', 'secret_credential', 'secret_share_link'
  )),

  /*
    Enough to locate the finding, deliberately not enough to use it. A share
    link IS the secret — the token is in the path — so the scanner truncates
    before this column ever sees it.
  */
  sample       text not null,
  occurrences  int  not null default 1 check (occurrences > 0),
  advice       text,
  created_at   timestamptz not null default now()
);

create index if not exists document_findings_doc on document_findings (document_id);

alter table document_findings enable row level security;
alter table document_findings force row level security;

/*
  Readable by anyone who can already read the document. No INSERT, UPDATE or
  DELETE policy exists: the only writer is the function below, and it runs as
  the caller, so a user who cannot see a document cannot flag one either.
*/
drop policy if exists document_findings_sel on document_findings;
create policy document_findings_sel on document_findings
  for select to authenticated
  using (
    exists (
      select 1 from documents d
      where d.id = document_findings.document_id
        and d.project_id = any (visible_project_ids())
    )
  );

grant select on document_findings to authenticated;

/*
  Replace the findings for one document, in one statement.

  SECURITY DEFINER, and the reason is written out rather than assumed: the
  table has no INSERT policy at all, deliberately, so nothing can write to it
  except through here. The function therefore has to restate what a policy would
  have enforced — and it does, on the line below, before it writes anything.
*/
create or replace function record_document_findings(
  p_document_id uuid,
  p_findings    jsonb
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_n   int;
begin
  /*
    THE CHECK A POLICY WOULD HAVE MADE. `visible_project_ids()` is evaluated as
    the CALLER even here, because it reads `auth.uid()` — so a definer function
    does not widen who may flag what.
  */
  select d.org_id into v_org
    from documents d
   where d.id = p_document_id
     and d.project_id = any (visible_project_ids());

  if v_org is null then
    raise exception 'Document not found, or not yours to flag.';
  end if;

  delete from document_findings where document_id = p_document_id;

  insert into document_findings (org_id, document_id, kind, sample, occurrences, advice)
  select v_org, p_document_id,
         f->>'kind', f->>'sample',
         coalesce((f->>'occurrences')::int, 1),
         f->>'advice'
    from jsonb_array_elements(coalesce(p_findings, '[]'::jsonb)) as f;

  get diagnostics v_n = row_count;
  return v_n;
end $$;

comment on function record_document_findings(uuid, jsonb) is
  'Replace the pre-upload findings for one document. Refuses a document the caller cannot see. See 0038.';

select karant_lock_down_routines();

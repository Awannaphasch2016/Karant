/*
  0034 — which document type a QUESTION rests on.

  ---------------------------------------------------------------------------
  THE HOLE THIS FILLS, MEASURED
  ---------------------------------------------------------------------------

  Asked "What are the penalty terms for late delivery?" against the ทุ่นทะเล
  project on 2026-08-03, the answer path replied:

      STATE: silent
      "The documents in scope are indexed and do not address this.
       Nothing is missing — they are silent on it."

  Every part of that machinery was working. `coverage_gate` returned, in the
  same call:

      reason = 'ok'   absent_doc_types = {contract, cost_sheet, sow}

  The contract is NOT in that project — the gate said so — and the answer still
  claimed nothing was missing. That is the sentence `CLAUDE.md` names as the
  worst output this product can produce: *reporting absence of a clause as
  absence of an obligation.*

  The cause is not the gate and not the classifier. `gate.ts` already overrides
  `ok` when a REQUIRED type is absent. `answerQuestion` takes `requiredDocTypes`
  as a PARAMETER, and nothing in the system ever computed one, so it defaulted
  to empty and every commercial question sailed through as non-commercial.

  This table is the missing input: the terms that make a question rest on a
  document type. S5's "Do" item 2 calls it the question router.

  ---------------------------------------------------------------------------
  WHY A TABLE, AND NOT A MAP IN TYPESCRIPT
  ---------------------------------------------------------------------------

  The same reason as `doc_type_labels` in 0031: half these terms are Thai, and
  `npm run guards`' `no-thai-in-ui` rule fails on a Thai character anywhere
  under `src/`. That rule is right — Thai reaches the screen from the database
  at runtime, never from a source file.

  It also means the vocabulary can be corrected by a migration when a client
  asks a question in words nobody anticipated, without a deploy.

  ---------------------------------------------------------------------------
  WHY THE VOCABULARY IS DELIBERATELY NARROW
  ---------------------------------------------------------------------------

  A trigger here causes a REFUSAL when the type is absent. So the two failure
  modes are opposites and both are real:

    - too few terms -> a commercial question answers "silent" on a project with
      no contract. The bug above
    - too many terms -> ordinary engineering questions refuse. "What are the
      requirements for the search module?" must NOT demand a TOR, or the
      product becomes unusable on exactly the technical corpus it is for

  So single words that are ambiguous in a software-delivery corpus are NOT
  triggers. `requirement`, `scope`, `schedule` and `test` all appear constantly
  in specifications with no commercial meaning. Where the commercial sense
  needs a phrase, the phrase is the term: `scope of work`, not `scope`.

  ---------------------------------------------------------------------------
  ONLY TYPES THE GATE CAN REPORT ABSENT
  ---------------------------------------------------------------------------

  `coverage_gate.absent_doc_types` is computed over
  `karant_commercial_doc_types()` and nothing else — verified on the project
  above, where a corpus of 32 known types produced exactly
  {contract, cost_sheet, sow}, the commercial four minus the one present.

  A trigger pointing at a type outside that set could never refuse, because the
  gate would never report it absent: the router would mark the question
  commercial and the classifier would find nothing missing. That is a silent
  no-op, so the assertion at the foot of this file makes it an error instead.
*/

create table if not exists question_triggers (
  /*
    Matched against the question after NFC and Thai-digit folding — the same
    normalisation ingest applies, so a term stored here matches text that went
    through the pipeline. Stored lower-case; the router lower-cases the
    question. Thai has no case, so this costs nothing there.
  */
  term     text not null,
  /*
    Decides HOW the term is matched, which is not a detail:

      'en' -> word boundaries. `fine` must not fire inside `define`, and
              `cost` must not fire inside `costume`
      'th' -> plain substring. Thai is written without spaces between words, so
              a boundary regex has nothing to anchor to and would match nothing

    Getting this backwards fails silently in both directions, which is why it
    is a stored column rather than a guess made from the characters.
  */
  lang     text not null check (lang in ('th', 'en')),
  doc_type text not null references doc_type_labels (doc_type) on delete cascade,
  primary key (lang, term, doc_type)
);

alter table question_triggers enable row level security;
alter table question_triggers force row level security;

/*
  Readable by any signed-in user, writable by no one through the API — the same
  shape as 0031. This is vocabulary, not tenant data: it describes the Thai
  procurement domain, not one client's documents. There is deliberately no
  insert, update or delete policy, so PostgREST refuses every write.
*/
drop policy if exists question_triggers_sel on question_triggers;
create policy question_triggers_sel on question_triggers
  for select to authenticated
  using (true);

/* ------------------------------------------------------------------ contract */
insert into question_triggers (term, lang, doc_type) values
  ('penalty',              'en', 'contract'),
  ('penalties',            'en', 'contract'),
  ('liquidated damages',   'en', 'contract'),
  ('late delivery',        'en', 'contract'),
  ('termination',          'en', 'contract'),
  ('terminate',            'en', 'contract'),
  ('breach',               'en', 'contract'),
  ('liability',            'en', 'contract'),
  ('indemnity',            'en', 'contract'),
  ('warranty',             'en', 'contract'),
  ('payment terms',        'en', 'contract'),
  ('contract',             'en', 'contract'),
  ('contractual',          'en', 'contract'),
  -- guard-allow:no-thai-in-ui — domain vocabulary, not an interface string
  ('ค่าปรับ',                'th', 'contract'),
  ('ปรับล่าช้า',              'th', 'contract'),
  ('ผิดสัญญา',               'th', 'contract'),
  ('บอกเลิกสัญญา',            'th', 'contract'),
  ('ยกเลิกสัญญา',             'th', 'contract'),
  ('รับประกัน',               'th', 'contract'),
  ('ความรับผิด',              'th', 'contract'),
  ('หลักประกัน',              'th', 'contract'),
  ('เงื่อนไขการชำระเงิน',        'th', 'contract'),
  ('สัญญา',                  'th', 'contract')
on conflict do nothing;

/* ----------------------------------------------------------------- cost_sheet */
insert into question_triggers (term, lang, doc_type) values
  ('how much does',        'en', 'cost_sheet'),
  ('unit price',           'en', 'cost_sheet'),
  ('pricing',              'en', 'cost_sheet'),
  ('quotation',            'en', 'cost_sheet'),
  ('budget',               'en', 'cost_sheet'),
  ('cost breakdown',       'en', 'cost_sheet'),
  ('contract value',       'en', 'cost_sheet'),
  -- guard-allow:no-thai-in-ui — domain vocabulary, not an interface string
  ('ราคา',                  'th', 'cost_sheet'),
  ('ใบเสนอราคา',             'th', 'cost_sheet'),
  ('งบประมาณ',               'th', 'cost_sheet'),
  ('ค่าจ้าง',                 'th', 'cost_sheet'),
  ('ค่าใช้จ่าย',               'th', 'cost_sheet'),
  ('มูลค่าสัญญา',              'th', 'cost_sheet')
on conflict do nothing;

/* ------------------------------------------------------------------------ sow */
insert into question_triggers (term, lang, doc_type) values
  ('scope of work',        'en', 'sow'),
  ('deliverable',          'en', 'sow'),
  ('deliverables',         'en', 'sow'),
  ('milestone',            'en', 'sow'),
  ('milestones',           'en', 'sow'),
  ('statement of work',    'en', 'sow'),
  -- guard-allow:no-thai-in-ui — domain vocabulary, not an interface string
  ('ขอบเขตของงาน',           'th', 'sow'),
  ('งวดงาน',                'th', 'sow'),
  ('ส่งมอบงาน',              'th', 'sow'),
  ('แผนการส่งมอบ',           'th', 'sow')
on conflict do nothing;

/* ------------------------------------------------------------------------ tor */
insert into question_triggers (term, lang, doc_type) values
  ('terms of reference',   'en', 'tor'),
  ('evaluation criteria',  'en', 'tor'),
  ('bidder',               'en', 'tor'),
  ('procurement',          'en', 'tor'),
  -- guard-allow:no-thai-in-ui — domain vocabulary, not an interface string
  ('ขอบเขตงาน',              'th', 'tor'),
  ('เกณฑ์การพิจารณา',          'th', 'tor'),
  ('คุณสมบัติผู้เสนอราคา',        'th', 'tor'),
  ('จัดซื้อจัดจ้าง',             'th', 'tor')
on conflict do nothing;

/*
  A COLUMN THAT COULD NOT AFFECT ANYTHING, corrected.

  0031 seeded `doc_type_labels.commercial` and its comment says it "is seeded to
  agree with 0017 and check 7 of `npm run db-checks` would catch it drifting".

  Both halves were wrong, and measured so on 2026-08-03:

    - it does NOT agree. Labels marked commercial: contract, cost_sheet, sla,
      sow, tor. `karant_commercial_doc_types()`: sow, contract, tor, cost_sheet.
      `sla` is in one and not the other
    - check 7 does not test this. It tests that anon and PUBLIC hold no grants
      (0008, 0009, 0011). No check compared the two sets, so nothing could have
      caught the drift

  `sla` being flagged there had no effect — the column only orders the absent
  list, and `absent_doc_types` can only ever contain members of the gate's set —
  which is precisely why it survived: a wrong value in a column nothing reads
  looks exactly like a right one.

  The gate's set is the authority; an SLA is commonly folded into the TOR on
  these projects, and demanding one would refuse commercial questions across
  most of the corpus. So the label follows the gate, and `db-checks` check 9
  now actually compares them.
*/
update doc_type_labels set commercial = false
 where doc_type = 'sla' and commercial;

/*
  A trigger for a type the gate cannot report absent is a no-op, not a warning.
  Fail the migration instead of shipping vocabulary that silently does nothing.
*/
do $$
declare
  v_orphan text;
begin
  select string_agg(distinct t.doc_type, ', ')
    into v_orphan
    from question_triggers t
   where t.doc_type <> all (karant_commercial_doc_types());

  if v_orphan is not null then
    raise exception
      'question_triggers references doc_type(s) the coverage gate cannot report absent: %',
      v_orphan;
  end if;
end $$;

/*
  0031 — what a document type is CALLED, in the language the client uses.

  ---------------------------------------------------------------------------
  WHY THIS IS A TABLE AND NOT A MAP IN TYPESCRIPT
  ---------------------------------------------------------------------------

  S5's first box requires a refusal that names the missing document:

      "Asking about penalty terms on the ทุ่นทะเล project REFUSES and names
       สัญญาจ้างทำของ as missing — refusal sentence in English, filename verbatim"

  The gate already knows WHICH types are absent — `coverage_gate` returns
  `absent_doc_types`, and on that project it is `{contract, cost_sheet, sow}`.
  What it cannot do is say `contract` in the words the client would use, because
  the vocabulary is English keys.

  Putting that Thai in `src/` is exactly what `npm run guards`' `no-thai-in-ui`
  rule refuses, and the rule is right: real Thai reaches the screen from the
  database at runtime, never from a source file. A hard-coded Thai label is how
  an interface stops being translatable and starts being one developer's guess.

  So the label is DATA. The refusal sentence stays English and interpolates a
  name read from here.

  ---------------------------------------------------------------------------
  WHY IT IS GLOBAL AND NOT PER-ORG
  ---------------------------------------------------------------------------

  These are the names of Thai government procurement artefacts. `สัญญาจ้างทำของ`
  is what a hire-of-work contract is called under the Public Procurement Act,
  not a preference one tenant expresses differently from another. A per-org
  table would invite thirty tenants to disagree about the name of a statute's
  document, and the first client to see two spellings would be right to ask
  which one the system believes.

  Readable by any authenticated user; writable by no one through the API. It
  changes when the vocabulary in `documents.doc_type` changes, which is a
  migration, not a setting.
*/

create table if not exists doc_type_labels (
  doc_type   text primary key,
  label_en   text not null,
  /*
    The Thai name. NULL where no settled Thai term exists — an English-only
    label is honest, an invented Thai one is not, and a refusal that names a
    document nobody calls that is worse than one that names it in English.
  */
  label_th   text,
  /*
    True where a question about money, penalties, liability or scope would have
    to rest on this type. `karant_commercial_doc_types()` in 0017 already owns
    that judgement for the coverage gate; this column is for PRESENTATION —
    ordering the absent list so the contract is named before the meeting record.
    It is seeded to agree with 0017 and check 7 of `npm run db-checks` would
    catch it drifting.
  */
  commercial boolean not null default false
);

comment on table doc_type_labels is
  'Display names for documents.doc_type. Exists so a refusal can name a missing document in Thai without a Thai literal in src/ — see 0031 header.';

alter table doc_type_labels enable row level security;

/*
  Read-only to the application. No INSERT, UPDATE or DELETE policy exists, so
  PostgREST refuses every write regardless of role — the vocabulary moves by
  migration.
*/
drop policy if exists sel on doc_type_labels;
create policy sel on doc_type_labels for select to authenticated using (true);

grant select on doc_type_labels to authenticated;

insert into doc_type_labels (doc_type, label_en, label_th, commercial) values
  ('sow',                    'Statement of work',        'ขอบเขตของงาน',                 true),
  ('contract',               'Contract',                 'สัญญาจ้างทำของ',                true),
  ('tor',                    'Terms of reference',       'ขอบเขตงาน (TOR)',              true),
  ('cost_sheet',             'Cost sheet',               'ใบเสนอราคา',                   true),
  ('sla',                    'Service level agreement',  'ข้อตกลงระดับการให้บริการ',      true),
  ('project_plan',           'Project plan',             'แผนการดำเนินงาน',              false),
  ('risk_register',          'Risk register',            'ทะเบียนความเสี่ยง',             false),
  ('meeting_record',         'Meeting record',           'รายงานการประชุม',              false),
  ('change_request',         'Change request',           'ใบขอเปลี่ยนแปลง',              false),
  ('correction_register',    'Correction register',      'ทะเบียนการแก้ไข',               false),
  ('backup_record',          'Backup record',            null,                          false),
  ('srs',                    'Requirements specification','ข้อกำหนดความต้องการ',          false),
  ('ver_val',                'Verification and validation', null,                       false),
  ('software_design',        'Software design',          'เอกสารออกแบบระบบ',             false),
  ('prototype',              'Prototype',                'ต้นแบบระบบ',                   false),
  ('traceability',           'Traceability matrix',      null,                          false),
  ('test_case',              'Test cases',               'กรณีทดสอบ',                    false),
  ('test_report',            'Test report',              'รายงานผลการทดสอบ',             false),
  ('uat',                    'User acceptance test',     null,                          false),
  ('uat_report',             'UAT report',               null,                          false),
  ('operation_guide',        'Operation guide',          'คู่มือการปฏิบัติงาน',            false),
  ('user_manual',            'User manual',              'คู่มือผู้ใช้งาน',                false),
  ('delivery_doc',           'Delivery document',        'เอกสารส่งมอบงาน',              false),
  ('closure',                'Closure document',         'เอกสารปิดโครงการ',             false),
  ('repository_record',      'Repository record',        null,                          false),
  ('software_configuration', 'Software configuration',   null,                          false),
  ('source_code',            'Source code',              'ชุดคำสั่งของระบบ',              false),
  ('email',                  'Email',                    null,                          false),
  ('note',                   'Note',                     null,                          false),
  ('image',                  'Image',                    null,                          false),
  ('unclassified',           'Unclassified',             null,                          false),
  ('other',                  'Other',                    null,                          false)
on conflict (doc_type) do update
  set label_en = excluded.label_en,
      label_th = excluded.label_th,
      commercial = excluded.commercial;

/*
  No routine is created here, so `karant_lock_down_routines()` has nothing to
  revoke. Named explicitly because its absence in a migration is normally the
  defect `npm run db-checks` check 7 looks for.
*/

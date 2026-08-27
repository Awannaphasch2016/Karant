-- ============================================================================
-- Karant — seed.sql
--
-- Demo data built from the three real corpora, chosen so the MOST IMPORTANT
-- behaviour is demonstrable on a fresh database: the coverage gate refusing to
-- answer a commercial question because the contract was never uploaded.
--
-- Thai text below is verbatim from the real documents. text_seg is the same
-- text hand-segmented on word boundaries — in production the ingest worker
-- writes it via Intl.Segmenter('th'). It is here so Thai full-text search is
-- testable the moment the seed is applied, without an ingest pipeline.
--
-- embedding is NULL throughout: SQL cannot call an embedding model. Lexical
-- search works immediately; dense search starts working after the first real
-- ingest run.
--
-- Seeding cannot create auth users, so instead of shipping a hardcoded login
-- this installs join_demo_org(email) for an operator to call.
--
-- HOSTED SUPABASE ONLY — there is no local stack in this project.
-- Apply AFTER `supabase db push`, and ONLY to karant-stage. (This said
-- karant-dev; the estate was cut to two projects on 2026-08-01 — karant-stage
-- and karant-prod — and karant-dev has not existed since.)
--     psql "$DIRECT_URL" -f supabase/seed.sql
-- Use the session pooler string (port 5432). Never run this against prod.
-- ============================================================================

begin;

-- ---------------------------------------------------------------- org --------
insert into orgs (id, slug, name, plan, monthly_usd_cap) values
  ('11111111-1111-1111-1111-111111111111', 'demo', 'Demo Software House', 'agency', 100.00);

-- ------------------------------------------------------------- clients -------
insert into clients (id, org_id, slug, name) values
  ('22222222-2222-2222-2222-222222222221',
   '11111111-1111-1111-1111-111111111111',
   'dmcr', 'กรมทรัพยากรทางทะเลและชายฝั่ง (DMCR)'),
  ('22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111',
   'git',  'สถาบันวิจัยและพัฒนาอัญมณีและเครื่องประดับแห่งชาติ (GIT)');

-- ------------------------------------------------------------ projects -------
-- Two projects under ONE client. This is the shape project-brain could not
-- represent, and it is what makes "what does DMCR always require of us?"
-- answerable.
insert into projects (id, org_id, client_id, slug, name, status, contract_value_thb, started_on, ended_on) values
  ('33333333-3333-3333-3333-333333333331',
   '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222221',
   'tunthalay', 'ระบบเฝ้าระวังปะการังฟอกขาว (ทุ่นทะเล)', 'bidding', null, null, null),

  ('33333333-3333-3333-3333-333333333332',
   '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222221',
   'dmcr-mou',  'ระบบทะเบียน MOU กรมทะเลฯ', 'active', null, '2026-05-01', null),

  ('33333333-3333-3333-3333-333333333333',
   '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   'git-omni',  'GIT Omni Channel', 'warranty', 470800.00, '2024-10-10', '2025-01-13');

-- ----------------------------------------------------------- documents -------
insert into documents
  (id, org_id, project_id, source_type, sha256, storage_key, filename, mime,
   size_bytes, doc_type, title, tags, status, extractor, extractor_version,
   extraction_confidence, page_count, image_count, has_text_layer,
   is_fragment, fragment_note, embedded_at)
values

-- ทุ่นทะเล: a scanned TOR fragment. EMBEDDED, but flagged as a fragment.
('44444444-0000-0000-0000-000000000001',
 '11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333331',
 'file','a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
 'org/demo/proj/tunthalay/a1b2c3d4.pdf',
 'ขอบเขตงาน (TOR) - Dev.pdf','application/pdf',
 4088734,'tor','TOR ระบบเฝ้าระวังปะการังฟอกขาว','{ทุ่นลอยน้ำ,ThaID,PDPA}',
 'embedded','azure-di-layout','4.0',0.91,10,10,false,
 true,'หน้า ๑๔–๒๓ ของ TOR ฉบับเต็ม — ไม่มีราคากลาง งวดงาน เกณฑ์ตรวจรับ ค่าปรับ ระยะรับประกัน',
 now()),

-- ทุ่นทะเล: the actual contract. NEVER UPLOADED — this is what makes the
-- coverage gate fire, and it is the whole point of the demo.
('44444444-0000-0000-0000-000000000002',
 '11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333331',
 'file','b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1',
 'org/demo/proj/tunthalay/b2c3d4e5.pdf',
 'สัญญาจ้างทำของ (ยังไม่ได้อัปโหลด).pdf','application/pdf',
 0,'contract','สัญญาจ้างทำของ','{}',
 'pending',null,'v0',null,null,null,null,false,null,null),

-- DMCR MOU: SOW excerpt, embedded.
('44444444-0000-0000-0000-000000000003',
 '11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333332',
 'file','c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2',
 'org/demo/proj/dmcr-mou/c3d4e5f6.docx',
 'SOW-DMCR-MOU.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 17159,'sow','ข้อกำหนดระบบทะเบียน MOU','{SSO,ThaID,PDPA}',
 'embedded','ooxml-inproc','1.0',1.0,2,0,true,
 true,'เริ่มที่ข้อ 4.3.1.2.14 จบกลางข้อ 4.3.1.2.16(1) — ข้อ 1–13 และหมวดอื่นไม่อยู่ในไฟล์',
 now()),

-- A manual note. The cheapest and most valuable input in the system.
('44444444-0000-0000-0000-000000000004',
 '11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333',
 'manual',null,null,
 'อุปสรรคจริงที่ไม่ได้อยู่ในทะเบียนความเสี่ยง','text/markdown',
 null,'note','บทเรียนจากโครงการ GIT','{ลูกค้า,credential,go-live}',
 'embedded',null,'manual',1.0,null,null,true,false,null,now()),

-- GIT: a 141-page screenshot manual. Indexed at SECTION level only.
('44444444-0000-0000-0000-000000000005',
 '11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333',
 'file','d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3',
 'org/demo/proj/git-omni/d4e5f607.pdf',
 '29.WP-SI-SUD-01_User Manual_GIT Omni Channel.pdf','application/pdf',
 25520972,'user_manual','คู่มือผู้ใช้งาน','{}',
 'embedded','azure-di-layout','4.0',0.74,141,1503,true,false,null,now()),

-- GIT: a byte-identical duplicate, caught before a single byte was uploaded.
('44444444-0000-0000-0000-000000000006',
 '11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333',
 'file','e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4',
 'org/demo/proj/git-omni/e5f60718.pdf',
 '30.WP-PD-PR-01_Delivery Doc P.2_GIT Omni Channel.pdf','application/pdf',
 18654033,'delivery_doc','เอกสารส่งมอบงานงวดที่ 2','{}',
 'skipped_duplicate',null,'v0',null,null,null,null,false,null,null);

update documents set thai_glyph_corrupt = true
  where id = '44444444-0000-0000-0000-000000000005';

-- -------------------------------------------------------------- chunks -------
-- text_seg is hand-segmented so `to_tsvector('simple', text_seg)` produces real
-- lexemes. Compare with a raw-Thai insert and you will see the whole sentence
-- collapse into ONE lexeme — the silent failure 0001 warns about.
insert into chunks
  (org_id, project_id, document_id, ordinal, text, text_seg, lang,
   anchor_kind, anchor, page_index, citable, quality_flag, char_length)
values

-- The single hardest number in the ทุ่นทะเล TOR, written in Thai numerals.
('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333331',
 '44444444-0000-0000-0000-000000000001', 1,
 'ระบบต้องแจ้งเตือนเมื่อทุ่นลอยเลื่อนออกจากตำแหน่งเกิน ๕๐๐ เมตร',
 'ระบบ ต้อง แจ้งเตือน เมื่อ ทุ่น ลอย เลื่อน ออก จาก ตำแหน่ง เกิน 500 เมตร',
 'th','pdf_ocr',
 '{"kind":"pdf_ocr","page":8,"bbox":[112,340,478,392],"ocr_confidence":0.93}'::jsonb,
 8, true, 'clean', 61),

('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333331',
 '44444444-0000-0000-0000-000000000001', 2,
 'ข้อมูลขั้นต่ำที่ต้องส่ง ได้แก่ Timestamp, Latitude/Longitude, Online/Offline status, '
 'Battery Status, Air Temperature, Sea Surface Temperature, Relative Humidity, '
 'Salinity, Dissolved Oxygen ผ่านโปรโตคอล HTTPS HTTP หรือ MQTT',
 'ข้อมูล ขั้นต่ำ ที่ ต้อง ส่ง ได้แก่ Timestamp Latitude Longitude Online Offline status '
 'Battery Status Air Temperature Sea Surface Temperature Relative Humidity '
 'Salinity Dissolved Oxygen ผ่าน โปรโตคอล HTTPS HTTP หรือ MQTT',
 'th','pdf_ocr',
 '{"kind":"pdf_ocr","page":9,"bbox":[100,180,500,420],"ocr_confidence":0.88}'::jsonb,
 9, true, 'clean', 205),

('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333331',
 '44444444-0000-0000-0000-000000000001', 3,
 'สามารถรองรับการเข้าสู่ระบบผ่านระบบบริหารจัดการผู้ใช้งานแบบรวมศูนย์ (Single Sign On : SSO) '
 'ของกรม ในรูปแบบของการเข้าสู่ระบบโดย ThaID ที่เชื่อมกับข้อมูลของระบบกรมการปกครองได้',
 'สามารถ รองรับ การ เข้าสู่ ระบบ ผ่าน ระบบ บริหาร จัดการ ผู้ใช้งาน แบบ รวมศูนย์ Single Sign On SSO '
 'ของ กรม ใน รูปแบบ ของ การ เข้าสู่ ระบบ โดย ThaID ที่ เชื่อม กับ ข้อมูล ของ ระบบ กรมการปกครอง ได้',
 'th','pdf_ocr',
 '{"kind":"pdf_ocr","page":19,"bbox":[98,220,502,318],"ocr_confidence":0.91}'::jsonb,
 19, true, 'clean', 168),

-- The same requirement, different project, same client. This pair is what makes
-- "what does DMCR always require of us?" a real answer instead of a slogan.
('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333332',
 '44444444-0000-0000-0000-000000000003', 1,
 'จัดทำระบบป้องกันการอ่านเนื้อหาโดยระบบจะต้องสามารถรองรับการเข้าสู่ระบบก่อนการเข้าชมเนื้อหา',
 'จัดทำ ระบบ ป้องกัน การ อ่าน เนื้อหา โดย ระบบ จะ ต้อง สามารถ รองรับ การ เข้าสู่ ระบบ ก่อน การ เข้าชม เนื้อหา',
 'th','ooxml_docx',
 '{"kind":"ooxml_docx","part":"word/document.xml","paragraph_index":14,"char_start":0,"char_end":89,"clause":"4.3.1.2.14(15)"}'::jsonb,
 null, true, 'clean', 89),

('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333332',
 '44444444-0000-0000-0000-000000000003', 2,
 'จัดทำระบบป้องกันการเข้ามาอ่านเนื้อหาของ Google Search เพื่อป้องกันการเอาเนื้อหาไปเผยแพร่ผ่าน Google Search',
 'จัดทำ ระบบ ป้องกัน การ เข้า มา อ่าน เนื้อหา ของ Google Search เพื่อ ป้องกัน การ เอา เนื้อหา ไป เผยแพร่ ผ่าน Google Search',
 'th','ooxml_docx',
 '{"kind":"ooxml_docx","part":"word/document.xml","paragraph_index":15,"char_start":0,"char_end":104,"clause":"4.3.1.2.14(16)"}'::jsonb,
 null, true, 'clean', 104),

('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333332',
 '44444444-0000-0000-0000-000000000003', 3,
 'จัดทำระบบกำหนดสิทธิ์ของหน่วยงานที่สามารถเข้าถึงเนื้อหาของข้อมูลได้',
 'จัดทำ ระบบ กำหนด สิทธิ์ ของ หน่วยงาน ที่ สามารถ เข้าถึง เนื้อหา ของ ข้อมูล ได้',
 'th','ooxml_docx',
 '{"kind":"ooxml_docx","part":"word/document.xml","paragraph_index":16,"char_start":0,"char_end":66,"clause":"4.3.1.2.14(17)"}'::jsonb,
 null, true, 'clean', 66),

-- The manual note: perfect provenance, zero extraction cost, and it holds the
-- one thing no delivered document records.
('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333',
 '44444444-0000-0000-0000-000000000004', 1,
 'ทะเบียนความเสี่ยง 30 ข้อไม่ได้ทำนายอุปสรรคจริงเลยสักข้อ อุปสรรคจริงมี 3 เรื่อง '
 'และ 2 เรื่องเกิดจากลูกค้า: 26 พ.ย. 2567 deploy production ไม่ได้เพราะลูกค้ายังไม่ให้ VPN credential '
 '(ปิด 27 พ.ย.) และ 30 พ.ย. 2567 ติดตั้ง GA4 ไม่ได้เพราะลูกค้ายังไม่ให้ tag (ค้าง 15 วัน) '
 'ครั้งหน้าให้ใส่การส่งมอบ credential เป็นหน้าที่ลูกค้าพร้อมวันที่กำกับลงใน SOW',
 'ทะเบียน ความเสี่ยง 30 ข้อ ไม่ ได้ ทำนาย อุปสรรค จริง เลย สัก ข้อ อุปสรรค จริง มี 3 เรื่อง '
 'และ 2 เรื่อง เกิด จาก ลูกค้า 26 พ.ย. 2567 deploy production ไม่ ได้ เพราะ ลูกค้า ยัง ไม่ ให้ VPN credential '
 'ปิด 27 พ.ย. และ 30 พ.ย. 2567 ติดตั้ง GA4 ไม่ ได้ เพราะ ลูกค้า ยัง ไม่ ให้ tag ค้าง 15 วัน '
 'ครั้ง หน้า ให้ ใส่ การ ส่งมอบ credential เป็น หน้าที่ ลูกค้า พร้อม วันที่ กำกับ ลง ใน SOW',
 'th','manual',
 '{"kind":"manual","author":"delivery-lead","written_at":"2025-01-20"}'::jsonb,
 null, true, 'clean', 372),

-- A glyph-corrupted chunk: retrievable, but NOT quotable. This is what a broken
-- font CMap actually looks like coming out of a Thai PDF.
('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333',
 '44444444-0000-0000-0000-000000000005', 1,
 'คลิกสถานะแสดงผล ดังภาพประกอบดfานลJาง เพื่อบันทึกขfอมูล',
 'คลิก สถานะ แสดงผล ดัง ภาพประกอบ ดfาน ลJาง เพื่อ บันทึก ขfอมูล',
 'th','pdf_text',
 '{"kind":"pdf_text","page":18,"page_label":"หน้า 15","char_start":0,"char_end":54}'::jsonb,
 18, false, 'glyph_corrupt', 54);

-- ----------------------------------------------------------- decisions -------
insert into decisions
  (id, org_id, client_id, project_id, display_no, slug, decision_point, risk_key,
   question, outcome, rationale, status, valid_from, resolved_at)
values
('55555555-0000-0000-0000-000000000001',
 '11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222221',
 '33333333-3333-3333-3333-333333333332', 1, 'thaid-mock-first',
 'feature_development.design_tradeoffs','touches_auth|external_dependency',
 'TOR สั่งให้เชื่อม ThaID แต่ไม่ให้ endpoint ไม่ให้ credential จะเริ่มงานอย่างไร',
 'สร้าง IdentityProvider interface พร้อม MockThaIDProvider ใช้พัฒนา และใส่การส่งมอบ credential '
 'ภายใน 14 วันหลังเซ็นสัญญาเป็นหน้าที่ลูกค้าใน SOW',
 'โครงการ GIT ก่อนหน้านี้เสียเวลา 15 วันรอ credential จากลูกค้าจน block go-live '
 'ปัญหาเดียวกันนี้เกิดกับกรมทะเลฯ ทั้งสองโครงการ',
 'accepted','2026-05-10', now() - interval '30 days');

update projects set decision_counter = 1
  where id = '33333333-3333-3333-3333-333333333332';

-- ------------------------------------------------- a run blocked on an ask ---
insert into runs
  (id, org_id, client_id, project_id, mode, workflow_row, prompt, status,
   current_function, open_items, budget_usd, spend_usd)
values
('66666666-0000-0000-0000-000000000001',
 '11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222221',
 '33333333-3333-3333-3333-333333333331','run','requirement_discovery',
 'สร้าง ABC จากศูนย์โดยอ้างอิง requirement จากโครงการทุ่นทะเล',
 'blocked_ask', 4,
 '[{"id":"oi-1","text":"ยืนยันขอบเขต ABC"},{"id":"oi-2","text":"หาเงื่อนไขเชิงพาณิชย์"}]'::jsonb,
 5.0000, 0.3120);

insert into asks
  (id, org_id, client_id, project_id, run_id, reason, risk_keys, decision_point,
   headline, options, recommended_option_id, precedent, lookup_audit, state)
values
('77777777-0000-0000-0000-000000000001',
 '11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222221',
 '33333333-3333-3333-3333-333333333331','66666666-0000-0000-0000-000000000001',
 'missing_document','{}','requirement_discovery.need_validation',
 'TOR ทุ่นทะเลที่มีในระบบเป็นเพียงหน้า ๑๔–๒๓ — ไม่มีเงื่อนไขเชิงพาณิชย์เลย',
 '[{"id":"proceed","label":"ทำต่อโดยใช้เฉพาะข้อกำหนดทางเทคนิค",
    "consequence":"ผลลัพธ์จะไม่มีข้อมูลงบประมาณ งวดงาน เกณฑ์ตรวจรับ และค่าปรับ"},
   {"id":"wait","label":"รออัปโหลด TOR ฉบับเต็มและสัญญาก่อน",
    "consequence":"run หยุดไว้ ไม่มีค่าใช้จ่ายเพิ่ม"}]'::jsonb,
 'wait',
 null,
 '{"checked":["contract","tor","cost_sheet","sow"],
   "missing":["สัญญาจ้างทำของ (ยังไม่ได้อัปโหลด).pdf"],
   "fragments":["ขอบเขตงาน (TOR) - Dev.pdf — หน้า ๑๔–๒๓ ของ TOR ฉบับเต็ม"]}'::jsonb,
 'open');

update runs set pending_ask_id = '77777777-0000-0000-0000-000000000001'
  where id = '66666666-0000-0000-0000-000000000001';

insert into run_events (org_id, client_id, run_id, type, function_id, payload) values
('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222221',
 '66666666-0000-0000-0000-000000000001','run.created',1,'{}'::jsonb),
('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222221',
 '66666666-0000-0000-0000-000000000001','segment.done',4,
 '{"artifact":"requirements.md","tokens":18400}'::jsonb),
('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222221',
 '66666666-0000-0000-0000-000000000001','ask.raised',4,
 '{"reason":"missing_document"}'::jsonb);

commit;


-- ============================================================================
-- Operator-only: attach a real signed-up user to the demo org.
-- Seeding cannot create auth users, so this replaces shipping a hardcoded login.
--   select join_demo_org('you@example.com');
-- ============================================================================
create or replace function join_demo_org(user_email text)
returns text
language plpgsql security definer
set search_path = public, auth, pg_temp
as $$
declare target uuid;
begin
  select id into target from auth.users where email = user_email;
  if target is null then
    return 'no such user — sign up first, then run this again';
  end if;

  insert into org_members (org_id, user_id, role)
  values ('11111111-1111-1111-1111-111111111111', target, 'admin')
  on conflict (org_id, user_id) do nothing;

  return 'attached ' || user_email || ' to the demo org';
end;
$$;

-- Not callable by application users. Operator runs it from the SQL editor.
revoke all on function join_demo_org(text) from public, authenticated, anon;


-- ============================================================================
-- WHAT THIS SEED IS FOR — try these in order.
--
-- 1. THE COVERAGE GATE, which is the whole demo:
--      select * from check_coverage('33333333-3333-3333-3333-333333333331');
--    → ready = false, reason = commercial_documents_not_ready,
--      missing_files = {สัญญาจ้างทำของ (ยังไม่ได้อัปโหลด).pdf}
--    Asking "what are the penalty terms?" must refuse and name that file.
--    A naive RAG system answers confidently from a rich, authoritative-looking
--    TOR that contains nothing about penalties.
--
-- 2. THAI LEXICAL SEARCH ACTUALLY WORKING:
--      select * from search_chunks(
--        array['33333333-3333-3333-3333-333333333331']::uuid[],
--        'ทุ่น เลื่อน ตำแหน่ง เกิน เมตร');
--    Note the query is SEGMENTED. Pass raw Thai and you get nothing, silently.
--
-- 3. THE SEGMENTATION FAILURE, so you have seen it once:
--      select to_tsvector('simple','ระบบต้องแจ้งเตือนเมื่อทุ่นลอยเลื่อน');   -- 1 lexeme
--      select to_tsvector('simple','ระบบ ต้อง แจ้งเตือน เมื่อ ทุ่น ลอย เลื่อน'); -- 7 lexemes
--
-- 4. CROSS-PROJECT, SAME CLIENT — the real payoff:
--      select * from search_chunks(
--        array['33333333-3333-3333-3333-333333333331',
--              '33333333-3333-3333-3333-333333333332']::uuid[],
--        'ThaID SSO เข้าสู่ ระบบ');
--
-- 5. PRECEDENT LOOKUP:
--      select * from find_precedent(
--        '22222222-2222-2222-2222-222222222221',
--        '33333333-3333-3333-3333-333333333331',
--        'feature_development.design_tradeoffs',
--        'touches_auth|external_dependency');
--
-- 6. A CHUNK THAT IS RETRIEVABLE BUT NOT QUOTABLE:
--      select text, citable, quality_flag from chunks where quality_flag='glyph_corrupt';
-- ============================================================================

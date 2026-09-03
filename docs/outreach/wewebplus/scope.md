```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

# ขอบเขตงาน (ข้อเสนอเพื่อพิจารณา) — ระบบติดตามปะการังฟอกขาว
# Project Scope (Proposal for Review) — Coral-Bleaching Monitoring System

**หน่วยงานเจ้าของงาน / Client:** กรมทรัพยากรทางทะเลและชายฝั่ง (DMCR) —
Department of Marine and Coastal Resources
**ผู้จัดทำ / Prepared for the delivery team:** Wewebplus (P'Tar, P'Pilat, P'Jojo)
**สถานะ / Status:** ข้อเสนอขอบเขตงานเพื่อพิจารณา — **ยังไม่ใช่สัญญาว่าจ้าง (SOW) ที่ลงนามแล้ว**
Scope **proposal** for the team to receive and work against — **not a signed
Statement of Work.** Every line below is either a **verbatim quote from the
ToR** (marked ◦ ToR) or an **inferred assumption** we are asking the client to
confirm (marked ⚑ ASSUMPTION). Nothing here creates an obligation the ToR does
not; where we could not see the exact clause text, that is said so.

> **How to read this document.** Thai leads, English glosses beneath. The
> product requirement is only ever what the ToR says. Our reading of it — what
> we think it means for the build — is separated out and flagged, so the team
> can correct our reading without touching the requirement.

---

## ๐. ข้อจำกัดของเอกสารนี้ / Provenance of this document

- ข้อความ ToR ที่ยกมา **แบบคำต่อคำ (verbatim)** ในเอกสารนี้ มาจากข้อ **๑.๕** และ
  **๑.๖** ที่เรามีต้นฉบับภาษาไทยอยู่จริง
  Verbatim Thai clause text below exists **only for §1.5 and §1.6**, which we
  hold in the source.
- สำหรับข้อ **๑.๑–๑.๔ และข้อ ๒** เรามี **หัวข้อ (ชื่อระบบ) แบบคำต่อคำ** แต่
  **รายละเอียดข้อกำหนดย่อยเป็นการสรุปความ** — ต้องนำไปเทียบกับ ToR ต้นฉบับก่อนยึดถือ
  For §1.1–§1.4 and §2 we hold the **verbatim system titles** but the
  sub-requirement detail is our **summary** and must be reconciled against the
  original ToR before it is relied on. Those lines are flagged ⚑ where the exact
  wording is not yet confirmed.
- ห้ามสร้างข้อผูกพันที่ ToR ไม่ได้ระบุ — A requirement with no ToR quote behind it
  is an assumption, and it is labelled as one.
- **เรื่องเลขหัวข้อ / On numbering.** เลข **๑.๑–๒.๒ (§1.1–§2.2)** คือเลขข้อของ
  **ToR**; ส่วน §0/§1/§3–§6 คือหัวข้อของ**เอกสารฉบับนี้เอง** — คนละระบบเลข.
  §1.1–§2.2 (ToR clause numbers) live under this document's section "๒ / Scope";
  do not confuse "§1.5" (a ToR subsystem) with this document's "§1 Objective".

---

## ๑. วัตถุประสงค์และผู้ใช้งาน / Objective and audience

**วัตถุประสงค์ / Objective.** สร้างระบบสารสนเทศที่ **นำเข้า จัดเก็บ ประมวลผล
วิเคราะห์ แสดงผล และส่งต่อ** ข้อมูลสิ่งแวดล้อมทางทะเล เพื่อ **ติดตามและคาดการณ์การเกิด
ปะการังฟอกขาว** และสนับสนุนการบริหารจัดการทรัพยากรทางทะเลและชายฝั่ง
Build an information system that **ingests, stores, processes, analyses,
displays, and shares** marine environmental data in order to **monitor and
forecast coral-bleaching events** and support coastal-resource management.

**ผู้ใช้งาน / Audience (⚑ ASSUMPTION — ขอยืนยันจากลูกค้า).** เจ้าหน้าที่และนักวิชาการ
ของกรมฯ ที่ต้องดูสถานะปัจจุบันแบบ real-time และแนวโน้มการฟอกขาว; ผู้บริหารที่ต้องการ
รายงานสรุปและไฟล์ส่งออก; และผู้ดูแลระบบ (CMS) สำหรับเว็บไซต์สาธารณะสองภาษา
We assume three user groups — operational/technical staff watching real-time
state and bleaching risk, management consuming summary reports and exports, and
a content editor maintaining the public bilingual site via CMS. **Roles,
permissions, and who sees which data are not in the material we hold — please
confirm.**

---

## ๒. ขอบเขตงานแยกตามระบบย่อย / Scope by subsystem

Each subsystem lists **what it delivers** and the **ToR clause it traces to**.
◦ = verbatim / titled ToR trace. ⚑ = our inferred reading, to confirm.

### ๑.๑ ระบบนำเข้าข้อมูล / Data-ingestion subsystem
◦ **ToR trace:** ข้อ ๑.๑ "ระบบนำเข้าข้อมูล" (verbatim title).

**ส่งมอบ / Delivers**
- รับข้อมูลจากแหล่ง **ปฐมภูมิและทุติยภูมิ** — ทุ่นสมุทรศาสตร์ (buoys), ยานผิวน้ำไร้คนขับ
  (USV), เซนเซอร์อุณหภูมิ ⚑ *(สรุปจาก ToR — ขอยืนยันรายการอุปกรณ์/โปรโตคอลจริง)*
  Ingest from **primary and secondary sources** — oceanographic buoys, USVs,
  temperature sensors. ⚑ *Device list and protocols are our summary; confirm.*
- **การตรวจสอบและคัดกรองความถูกต้องของข้อมูล** ก่อนจัดเก็บ (validation/screening).
  ⚑ *เกณฑ์การคัดกรอง (ช่วงค่าที่ยอมรับ, การจัดการค่าขาด/ค่าผิดปกติ) ยังไม่ระบุ — ขอยืนยัน*
  Validation/screening of incoming data before storage. ⚑ *Acceptance ranges
  and handling of missing/outlier values are not specified — confirm.*

### ๑.๒ ระบบจัดเก็บข้อมูล / Data-storage subsystem (big data)
◦ **ToR trace:** ข้อ ๑.๒ "ระบบจัดเก็บข้อมูล/ฐานข้อมูล" (verbatim title).

**ส่งมอบ / Delivers**
- ฐานข้อมูลสำหรับข้อมูลเซนเซอร์ปริมาณมาก **รองรับการขยายตัว (scalable big-data store)**.
  A store for high-volume sensor data, designed to scale. ⚑ *ปริมาณข้อมูลต่อวัน,
  ความถี่การบันทึก และระยะเก็บย้อนหลัง ยังไม่ทราบ — ขอตัวเลขจากลูกค้า.* Data
  volume/day, sampling frequency and retention are unknown — need client figures.
- ⚑ *ทางเลือกเทคโนโลยี (time-series DB ฯลฯ) เป็นข้อเสนอทางเทคนิค ไม่ใช่ข้อบังคับจาก ToR.*
  Technology choice (e.g. a time-series store) is our engineering proposal, not a
  ToR obligation.

### ๑.๓ ระบบประมวลผล / Processing subsystem
◦ **ToR trace:** ข้อ ๑.๓ "ระบบประมวลผล" (verbatim title).

**ส่งมอบ / Delivers**
- แปลง/ปรับแก้ข้อมูลดิบให้พร้อมวิเคราะห์และแสดงผล (cleaning, transformation).
  Turn validated raw data into analysis- and display-ready form. ⚑ *ขั้นตอนการ
  ปรับแก้ที่ต้องการยังไม่ระบุรายละเอียด — ขอยืนยัน.* The exact processing steps are
  not detailed in the material we hold — confirm.

### ๑.๔ ระบบวิเคราะห์ผล / Analysis subsystem
◦ **ToR trace:** ข้อ ๑.๔ "ระบบวิเคราะห์ผล" (verbatim title); และ verbatim (ข้อ ๑.๕):
"ระบบคาดการณ์การเกิดปะการังฟอกขาว — แสดงผลลัพธ์จากการวิเคราะห์**แบบจำลองพยากรณ์การเกิด
ปะการังฟอกขาว โดยใช้ข้อมูลการสะสมความร้อน**".

**ส่งมอบ / Delivers**
- **แบบจำลองพยากรณ์การฟอกขาว** จากการ **คำนวณการสะสมความร้อน (heat accumulation / DHW)**
  โดยใช้ **อุณหภูมิน้ำจากทุ่นแบบ real-time** ⚑ *(สูตร/เกณฑ์ DHW และ threshold เป็นการ
  สรุป — ขอยืนยันวิธีคำนวณและค่าฐาน MMM ที่กรมฯ ใช้)*
  A bleaching-forecast model driven by heat-accumulation (Degree Heating Weeks)
  computed from real-time buoy temperature. ⚑ *The DHW formula, baseline (MMM),
  and thresholds are our summary — confirm the method the Department uses.*
- **ระดับความเสี่ยง (risk tiers)** ⚑ *จำนวนและเกณฑ์ระดับยังไม่ระบุ — ขอยืนยัน.*
  Risk tiers ⚑ *number of tiers and cut-offs not specified — confirm.*
- **บูรณาการข้อมูล remote sensing และผลสำรวจภาคสนาม** เข้ากับการวิเคราะห์ ⚑ *(รูปแบบ/
  แหล่งข้อมูล remote sensing และ schema ผลสำรวจ ขอยืนยัน).*
  Integrate remote-sensing data and field-survey results into the analysis.
  ⚑ *Sources/formats to confirm.*

> **หมายเหตุความรับผิดชอบ / Boundary note.** ความ**ถูกต้องเชิงวิทยาศาสตร์**ของแบบจำลอง
> พยากรณ์เป็นการตัดสินของผู้เชี่ยวชาญกรมฯ ระบบ**คำนวณและแสดงผล**ตามสูตรที่ตกลงกัน
> ไม่ใช่การรับรองว่าคำพยากรณ์ถูกต้อง The system computes and displays a forecast per
> an agreed formula; the **scientific validity** of that forecast is the
> Department's expert judgement, not something the software certifies.

### ๑.๕ ระบบแสดงผล / Display subsystem
◦ **ToR trace (verbatim, ข้อ ๑.๕):**
- "แดชบอร์ดอัจฉริยะแบบ Real-time — แสดงผลข้อมูลสิ่งแวดล้อมทางทะเลที่ผ่านกระบวนการปรับแก้และ
  ประมวลผลแล้วในรูปแบบปัจจุบัน (Real-time)"
- "พัฒนาให้ผู้ใช้งานสามารถปรับแต่งหน้าจอแสดงผลได้เอง เช่น เลือกพารามิเตอร์ที่ต้องการตรวจสอบ
  เลือกรูปแบบกราฟ หรือการจัดวางข้อมูลที่สำคัญไว้ในหน้าแรก"
- "พร้อมแสดงผลผ่านเครื่องมือที่หลากหลาย เช่น กราฟเส้น ตารางข้อมูล และแผนที่สารสนเทศ"
- "ระบบคาดการณ์การเกิดปะการังฟอกขาว — แสดงผลลัพธ์จากการวิเคราะห์แบบจำลองพยากรณ์การเกิด
  ปะการังฟอกขาว โดยใช้ข้อมูลการสะสมความร้อน"

**ส่งมอบ / Delivers**
- **แดชบอร์ด real-time** ของข้อมูลที่ปรับแก้/ประมวลผลแล้ว.
  A real-time smart dashboard of processed marine-environment data.
- **ผู้ใช้ปรับแต่งหน้าจอเองได้** — เลือกพารามิเตอร์, เลือกชนิดกราฟ, จัดวางสิ่งสำคัญไว้หน้าแรก.
  User-customisable layout — choose parameters, chart type, and what pins to the
  landing view.
- **เครื่องมือแสดงผลหลากหลาย** — กราฟเส้น, ตารางข้อมูล, แผนที่สารสนเทศ.
  Multiple display tools — line charts, data tables, GIS maps.
- **มุมมองคาดการณ์การฟอกขาว** — แสดงผลลัพธ์แบบจำลองที่ใช้ข้อมูลสะสมความร้อน.
  A bleaching-forecast view rendering the heat-accumulation model output.

### ๑.๖ ระบบการแชร์และส่งต่อข้อมูล / Export & sharing subsystem
◦ **ToR trace (verbatim, ข้อ ๑.๖):** "พัฒนาฟังก์ชันการแปลงข้อมูลผลการวิเคราะห์ให้เป็น
ไฟล์เอกสารที่พร้อมใช้งาน ได้แก่ Microsoft Word (.docx), Microsoft Excel (.xlsx) และ
PDF (.pdf)".

**ส่งมอบ / Delivers**
- ส่งออกผลการวิเคราะห์เป็น **.docx, .xlsx, .pdf** พร้อมใช้งาน.
  Export analysis results to ready-to-use **.docx, .xlsx, .pdf** files.
  ⚑ *เทมเพลต/รูปแบบรายงานราชการ และตราครุฑ/หัวกระดาษ ขอยืนยันจากลูกค้า.* Government
  report templates and letterhead are our open question — confirm.

### ๒. ระบบติดตามและบริหารจัดการทรัพยากรทางทะเลและชายฝั่ง / Monitoring & management site
◦ **ToR trace:** ข้อ ๒ (verbatim title); ๒.๑ และ ๒.๒ (verbatim titles below).

**๒.๑ — ส่งมอบ / Delivers**
- **ศึกษาและออกแบบสถาปัตยกรรมระบบ** (architecture study/design). ⚑ *ส่งมอบเป็นเอกสาร
  ออกแบบ — ขอบเขตความละเอียดขอยืนยัน.* An architecture study/design deliverable —
  depth to confirm.
- **เว็บไซต์สองภาษา ไทย/อังกฤษ ผ่านระบบจัดการเนื้อหา (CMS)**.
  A bilingual **Thai/English website** managed through a CMS.

**๒.๒ — ส่งมอบ / Delivers**
- **CMS แบบ web-based** สำหรับจัดการเนื้อหาเว็บไซต์.
  A **web-based CMS** for the site's content. ⚑ *ใช้ CMS สำเร็จรูปหรือพัฒนาเอง เป็น
  ข้อเสนอทางเทคนิค — ขอตกลงร่วมกัน.* Off-the-shelf vs. custom CMS is an engineering
  choice to agree jointly, not a ToR obligation.

---

## ๓. สิ่งที่อยู่นอกขอบเขต / Explicitly out of scope

รายการต่อไปนี้ **ไม่รวม**อยู่ในขอบเขตนี้ เว้นแต่จะตกลงเป็นลายลักษณ์อักษรเพิ่มเติม —
The following are **out of scope** unless separately agreed in writing:

- **การจัดหา/ติดตั้ง/บำรุงรักษาฮาร์ดแวร์เซนเซอร์** (ทุ่น, USV, เซนเซอร์อุณหภูมิ). ระบบ
  **รับข้อมูล**จากอุปกรณ์เหล่านั้น ไม่ได้จัดหาอุปกรณ์.
  Supply, installation, or maintenance of sensor hardware (buoys, USVs,
  temperature sensors). The system **consumes** their data; it does not procure
  them.
- **การรับรองความถูกต้องเชิงวิทยาศาสตร์**ของแบบจำลองพยากรณ์ (เป็นการตัดสินของผู้เชี่ยวชาญ).
  Scientific certification of the forecast model — an expert judgement, not a
  software deliverable.
- **การจัดหาข้อมูล remote sensing เชิงพาณิชย์/ดาวเทียม** และค่าลิขสิทธิ์ข้อมูล.
  Procurement/licensing of commercial or satellite remote-sensing data.
- **การเชื่อมต่อระบบภายนอกของกรมฯ** (SSO, ระบบสารบรรณ ฯลฯ) ที่ ToR ไม่ได้ระบุ.
  Integration with the Department's other internal systems (SSO, records, etc.)
  not named in the ToR.
- **แอปมือถือ native** — ToR ระบุเว็บ; ตอบสนอง (responsive) บนมือถือถือว่ารวมในเว็บ.
  Native mobile apps — the ToR names a website; mobile-responsive web is included.
- **การโฮสต์/โครงสร้างพื้นฐานคลาวด์ระยะยาวและค่าใช้จ่ายต่อเนื่อง** เว้นแต่ตกลงแยก.
  Long-term hosting/cloud infrastructure and recurring costs, unless separately
  agreed.
- **การแปลเนื้อหา/คอนเทนต์** ของเว็บไซต์เป็นภาษาอังกฤษ — ระบบ**รองรับสองภาษา**, การ
  **จัดทำคำแปลเนื้อหา**เป็นหน้าที่ผู้ดูแลเนื้อหา.
  Translating site content into English — the system is bilingual-capable, but
  authoring the translations is the content editor's task.

---

## ๔. ข้อสมมติฐานและคำถามที่ต้องยืนยันกับลูกค้า / Assumptions & open questions

ทุกข้อ ⚑ ในหัวข้อ ๒ สรุปมารวมที่นี่เพื่อยืนยันก่อนเริ่มสร้าง —
Every ⚑ above, gathered here to confirm before build starts:

| # | คำถาม / Question | ผูกกับข้อ / Ties to |
|---|---|---|
| Q1 | รายการอุปกรณ์/โปรโตคอลนำเข้าจริง และรูปแบบข้อมูล (buoy/USV/sensor) — Actual device list, protocols, and payload formats | ๑.๑ |
| Q2 | เกณฑ์ validation/screening (ช่วงค่าที่รับได้, การจัดการค่าขาด/ผิดปกติ) — Validation rules | ๑.๑ |
| Q3 | ปริมาณข้อมูล/วัน, ความถี่บันทึก, ระยะเก็บย้อนหลัง — Volume, sampling rate, retention | ๑.๒ |
| Q4 | สูตร DHW, ค่าฐาน MMM, threshold, จำนวน/เกณฑ์ระดับความเสี่ยง — Forecast method + risk tiers | ๑.๔ |
| Q5 | แหล่ง/รูปแบบข้อมูล remote sensing และ schema ผลสำรวจภาคสนาม — RS + field-survey sources | ๑.๔ |
| Q6 | เทมเพลตรายงานราชการ/ตราครุฑ/หัวกระดาษ สำหรับไฟล์ส่งออก — Export report templates | ๑.๖ |
| Q7 | บทบาทผู้ใช้และสิทธิ์การเข้าถึงข้อมูล — User roles & data-access permissions | ๑, ๒ |
| Q8 | CMS สำเร็จรูปหรือพัฒนาเอง; โฮสต์ที่ไหน; ใครดูแลหลังส่งมอบ — CMS choice, hosting, ownership | ๒.๑–๒.๒ |
| Q9 | ระยะเวลาส่งมอบและเกณฑ์ตรวจรับ (UAT) — Timeline and acceptance/UAT criteria | ทั้งโครงการ / whole project |

**ข้อสมมติฐานทั่วไป / General assumptions (⚑, to confirm):** ลูกค้าจัดหาข้อมูลตัวอย่าง
จริงสำหรับพัฒนา/ทดสอบ; มีสภาพแวดล้อมทดสอบเข้าถึงได้; UAT ดำเนินการโดยกรมฯ. Client
supplies real sample data for development/testing, a reachable test environment,
and runs UAT.

---

## ๕. การแบ่งเฟส (ข้อเสนอ) / Proposed phasing

แยกให้ชัดว่า **อะไรที่ Karant/ทีมร่างได้ทันทีโดยไม่ต้องมีข้อมูลจริง** กับ **อะไรที่ต้องรอ
ข้อมูล/การยืนยัน/UAT จากลูกค้า** — Separating what can be **drafted now without the
client's live data** from what **needs their data, confirmation, or UAT**.

### เฟส A — ร่างได้ทันที / Draftable now (mock data, no client dependency)
- โครง UI ระบบแสดงผล ๑.๕: แดชบอร์ด real-time, กราฟเส้น/ตาราง/แผนที่, การปรับแต่งหน้าจอ,
  มุมมองพยากรณ์ — ด้วย **ข้อมูล mock** (อุณหภูมิน้ำ + ดัชนีสะสมความร้อน). Stack: Next.js +
  Tailwind. *(มีต้นแบบเชิงภาพแล้ว — ข้อมูล mock, ยังไม่ใช่ระบบที่รันจริง)*
  Display-subsystem (§1.5) UI on mock data — **an AI-drafted visual prototype
  has been produced** to show the target. It is a mockup (mock data, not run,
  not tested), a picture of the display system — **not a running system.**
- ฟังก์ชันส่งออก ๑.๖ (.docx/.xlsx/.pdf) จากข้อมูลตัวอย่าง.
  Export functions (§1.6) driven by sample data.
- เอกสารออกแบบสถาปัตยกรรม ๒.๑ (ฉบับร่างเพื่อทบทวน).
  Architecture-design document (§2.1), draft for review.
- โครงเว็บไซต์สองภาษา + โครง CMS ๒.๑–๒.๒ (โครงเปล่า/mock content).
  Bilingual site + CMS skeleton (§2.1–2.2), empty/mock content.

### เฟส B — ต้องมีข้อมูล/การยืนยันจากลูกค้า / Needs client data & confirmation
- นำเข้าจริง ๑.๑ + validation ตามเกณฑ์ที่ยืนยัน (Q1, Q2).
- จัดเก็บ ๑.๒ ตามปริมาณ/ความถี่จริง (Q3).
- ประมวลผล ๑.๓ ตามขั้นตอนที่ตกลง.
- แบบจำลองพยากรณ์ ๑.๔ ตามสูตร DHW/threshold ที่กรมฯ ยืนยัน + บูรณาการ RS/field (Q4, Q5).
- ผูกแดชบอร์ด ๑.๕ กับข้อมูลจริงแทน mock.
  Real ingestion, storage sizing, processing steps, the confirmed forecast model,
  and binding the dashboard to live data instead of mock.

### เฟส C — ส่งมอบและตรวจรับ / Handover & acceptance
- ติดตั้งบนสภาพแวดล้อมจริง, ทดสอบร่วม, **UAT โดยกรมฯ**, ส่งมอบเอกสาร/CMS/สิทธิ์ (Q7, Q8, Q9).
  Deployment, joint testing, **client-run UAT**, and handover of docs, CMS access,
  and ownership.

> **ข้อจำกัดที่ต้องพูดให้ชัด / Honest limitation.** เฟส A เป็น **ฉบับร่างเพื่อทบทวน**
> เท่านั้น — ยังไม่ได้รัน ไม่ได้ทดสอบกับข้อมูลจริง และยังไม่ผ่าน UAT. งานจะถือว่า
> "ตรงตาม ToR" ได้ **ก็ต่อเมื่อผ่านการตรวจรับของกรมฯ** เท่านั้น. Phase A output is a
> **draft for review** — not run against live data and not UAT-passed. Work counts
> as meeting the ToR **only after the Department's acceptance**, never on our say-so.

---

## ๖. สิ่งที่ทีมจะได้รับไปทำงานต่อ / What the team receives

1. เอกสารขอบเขตนี้ (ฉบับร่างเพื่อพิจารณา) — this scope proposal.
2. ต้นแบบ **เชิงภาพ** ของระบบแสดงผล ๑.๕ (Next.js + Tailwind, ข้อมูล mock) — a
   **visual** §1.5 display prototype (mock data, AI-drafted; a picture of the
   target, not a running system).
3. รายการคำถาม Q1–Q9 เพื่อส่งกลับลูกค้า — the Q1–Q9 list to take back to the client.

**ขั้นถัดไป / Next step:** ทีม Wewebplus ทบทวนข้อ ⚑ ทั้งหมด, แก้ส่วนที่อ่าน ToR คลาด,
และช่วยยืนยัน Q1–Q9 กับกรมฯ ก่อนตกลงขอบเขตเป็น SOW. Review every ⚑, correct any
misreading of the ToR, and help confirm Q1–Q9 with the client before this scope
is agreed as an SOW.

---

*เอกสารนี้เป็นข้อเสนอเพื่อพิจารณา ไม่ใช่ SOW ที่ลงนามแล้ว — This is a proposal for
review, not a signed Statement of Work.*

# Karant — golden set worksheet

Fill in what you can. **Leave anything blank and it is simply skipped** — a
partial set of real questions beats a complete set of rubber-stamped ones.

## How to write these

- **Write the question a client would actually ask.** Not one derived from the
  passage. The existing machine-drafted set scores **100% vocabulary leak**, and
  its 84% recall is the index agreeing with its own wording.
- `npm run eval` flags any question sharing more than 50% of its character
  trigrams with its own passage. Easier not to write one than to fix it.
- **The answer is written as a person would give it** — plain, complete, in the
  language the question was asked in. It does not have to be a verbatim quote.
- **If the documents do not answer it, that IS the answer.** Record that, and
  name the file that would have said so. Those cases are the most valuable ones
  in the set: reporting absence of a clause as absence of an obligation is the
  worst output this product can produce.
- Thai or English, either is fine. Both is better.

Then run `npm run golden:import` to fold the filled entries into `eval/golden.json`.

---

## `risk-10-third-party-dependen`

**5.WP-SE-RISK-01_Risk Assess_GIT Omni Channel .xlsx**

*Typed row — already verified by:* `select * from risks where ref = '10'`
*Machine-drafted question:* ความเสี่ยงเรื่อง Third-Party Dependencies ถูกประเมินไว้อย่างไร
*Machine-drafted answer:* การพึ่งพาบริการหรือเครื่องมือของบุคคลที่สามที่อาจไม่พร้อมใช้งานหรือไม่น่าเชื่อถือ — likelihood 2, impact 3 (exposure 6).

These two are usually close to right. Approve or rewrite.

> การพึ่งพาบริการหรือเครื่องมือของบุคคลที่สามที่อาจไม่พร้อมใช้งานหรือไม่น่าเชื่อถือ

<details><summary>surrounding text</summary>

```
การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): Third-Party Dependencies A: 10 การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): การพึ่งพาบริการหรือเครื่องมือของบุคคลที่สามที่อาจไม่พร้อมใช้งานหรือไม่น่าเชื่อถือ การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): จัดเตรียมผู้ให้บริการสำรองที่ยังไม่เพียงพอ การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): 2 การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): 3 การประเม …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `blocker-2`

**11.WP-SE-Correction-01_GIT Ommi Channel.xlsx**

*Typed row — already verified by:* `select * from corrections where ref = '2'`
*Machine-drafted question:* What blocked delivery on this project, and how long did it take to clear?
*Machine-drafted answer:* ไม่สามารถเข้าสู่ Server Production ได้ เนื่องจากยังไม่มีข้อมูล VPN ในการเข้าถึง — raised 2024-11-26, closed 2024-11-27 (High).

These two are usually close to right. Approve or rewrite.

> ไม่สามารถเข้าสู่ Server Production ได้ เนื่องจากยังไม่มีข้อมูล VPN ในการเข้าถึง

<details><summary>surrounding text</summary>

```
Project Name: 2 โครงการงานพัฒนาปรับปรุง GIT Omni Channel: ไม่สามารถเข้าสู่ Server Production ได้ เนื่องจากยังไม่มีข้อมูล VPN ในการเข้าถึง C: วิทยพงษ์ D: ภานุวัตร E: 2024-11-26 F: 2024-11-27 G: Done H: High I: 2024-11-27 K: ไม่สามารถ Deploy เว็บไซต์บน Production ได้ L: ขอข้อมูลการเข้าใช้งาน VPN ผ่านทางลูกค้า
```
</details>

- question_th: 
- question_en: 
- answer: 

## `blocker-1`

**11.WP-SE-Correction-01_GIT Ommi Channel.xlsx**

*Typed row — already verified by:* `select * from corrections where ref = '1'`
*Machine-drafted question:* What blocked delivery on this project, and how long did it take to clear?
*Machine-drafted answer:* นามสกุลไฟล์วิดีโอ .AVI บราวเซอร์ไม่รองรับการแสดงผลแล้ว ยืนยันการตัดฟังก์ชันออก — raised 2024-11-20, closed 2024-11-21 (Medium).

These two are usually close to right. Approve or rewrite.

> นามสกุลไฟล์วิดีโอ .AVI บราวเซอร์ไม่รองรับการแสดงผลแล้ว ยืนยันการตัดฟังก์ชันออก

<details><summary>surrounding text</summary>

```
Project Name: 1 โครงการงานพัฒนาปรับปรุง GIT Omni Channel: นามสกุลไฟล์วิดีโอ .AVI บราวเซอร์ไม่รองรับการแสดงผลแล้ว ยืนยันการตัดฟังก์ชันออก C: วิทยพงษ์ D: ภานุวัตร E: 2024-11-20 F: 2024-11-23 G: Done H: Medium I: 2024-11-21 K: ฟังก์ชันทำงานผิดพลาด L: ยืนยันการแก้ไข และแก้ไขฟังก์ชัน
```
</details>

- question_th: 
- question_en: 
- answer: 

## `risk-12-incomplete-requireme`

**5.WP-SE-RISK-01_Risk Assess_GIT Omni Channel .xlsx**

*Typed row — already verified by:* `select * from risks where ref = '12'`
*Machine-drafted question:* ความเสี่ยงเรื่อง Incomplete Requirements ถูกประเมินไว้อย่างไร
*Machine-drafted answer:* ข้อกำหนดโครงการที่คลุมเครือหรือไม่สมบูรณ์ทำให้เกิดการเปลี่ยนแปลงขอบเขต — likelihood 2, impact 4 (exposure 8).

These two are usually close to right. Approve or rewrite.

> ข้อกำหนดโครงการที่คลุมเครือหรือไม่สมบูรณ์ทำให้เกิดการเปลี่ยนแปลงขอบเขต

<details><summary>surrounding text</summary>

```
การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): Incomplete Requirements A: 12 การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): ข้อกำหนดโครงการที่คลุมเครือหรือไม่สมบูรณ์ทำให้เกิดการเปลี่ยนแปลงขอบเขต การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): จัดการประชุมร่วมกันเพื่อรวบรวมความต้องการ (Requirements) ของผู้ใช้งานที่ไม่ครบถ้วน หรือเกิดการเปลี่ยนแปลงขอบเขตโครงการ การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): 2 การประ …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `blocker-3`

**11.WP-SE-Correction-01_GIT Ommi Channel.xlsx**

*Typed row — already verified by:* `select * from corrections where ref = '3'`
*Machine-drafted question:* What blocked delivery on this project, and how long did it take to clear?
*Machine-drafted answer:* ไม่สามารถติดตั้ง Analytics GA4 เนื่องจากขาดข้อมูล Tag ในการติดตั้ง — raised 2024-11-30, closed 2024-12-15 (Low).

These two are usually close to right. Approve or rewrite.

> ไม่สามารถติดตั้ง Analytics GA4 เนื่องจากขาดข้อมูล Tag ในการติดตั้ง

<details><summary>surrounding text</summary>

```
Project Name: 3 โครงการงานพัฒนาปรับปรุง GIT Omni Channel: ไม่สามารถติดตั้ง Analytics GA4 เนื่องจากขาดข้อมูล Tag ในการติดตั้ง C: วิทยพงษ์ D: ภานุวัตร E: 2024-11-30 F: 2024-12-15 G: Done H: Low I: 2024-12-15 K: ไม่สามารถเก็บข้อมูลสถิติการเข้าถึงข้อมูลบนเว็บไซต์ได้ L: Gen Analytics GA4 สำหรับติดตั้งบนเว็บไซต์
```
</details>

- question_th: 
- question_en: 
- answer: 

## `risk-3-supply-chain-disrupt`

**5.WP-SE-RISK-01_Risk Assess_GIT Omni Channel .xlsx**

*Typed row — already verified by:* `select * from risks where ref in ('3', '4')`
*Machine-drafted question:* ความเสี่ยงเรื่อง Supply Chain Disruptions ถูกประเมินไว้อย่างไร
*Machine-drafted answer:* ภาวะเศรษฐกิจถดถอยที่ส่งผลกระทบต่อการจัดหาเงินทุนสำหรับโครงการ — likelihood 2, impact 4 (exposure 8).

These two are usually close to right. Approve or rewrite.

> ภาวะเศรษฐกิจถดถอยที่ส่งผลกระทบต่อการจัดหาเงินทุนสำหรับโครงการ

<details><summary>surrounding text</summary>

```
การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): Supply Chain Disruptions A: 3 การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): ภาวะเศรษฐกิจถดถอยที่ส่งผลกระทบต่อการจัดหาเงินทุนสำหรับโครงการ การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): สำรองวัสดุหรืออุปกรณ์สำคัญเพื่อให้สามารถทำการส่งมอบงาน ได้เร็วที่สุดเมื่อเกิดภาวะทางเศรษฐกิจ การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): 2 การประเมินความเสี่ยงของโครงการ (Risk Asse …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `risk-4-economic-factors`

**5.WP-SE-RISK-01_Risk Assess_GIT Omni Channel .xlsx**

*Typed row — already verified by:* `select * from risks where ref in ('3', '4')`
*Machine-drafted question:* ความเสี่ยงเรื่อง Economic Factors ถูกประเมินไว้อย่างไร
*Machine-drafted answer:* ภาวะเศรษฐกิจถดถอยที่ส่งผลกระทบต่อการจัดหาเงินทุนสำหรับโครงการ — likelihood 2, impact 3 (exposure 6).

These two are usually close to right. Approve or rewrite.

> ภาวะเศรษฐกิจถดถอยที่ส่งผลกระทบต่อการจัดหาเงินทุนสำหรับโครงการ

<details><summary>surrounding text</summary>

```
การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): Supply Chain Disruptions A: 3 การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): ภาวะเศรษฐกิจถดถอยที่ส่งผลกระทบต่อการจัดหาเงินทุนสำหรับโครงการ การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): สำรองวัสดุหรืออุปกรณ์สำคัญเพื่อให้สามารถทำการส่งมอบงาน ได้เร็วที่สุดเมื่อเกิดภาวะทางเศรษฐกิจ การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): 2 การประเมินความเสี่ยงของโครงการ (Risk Asse …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `risk-11-market-competition`

**5.WP-SE-RISK-01_Risk Assess_GIT Omni Channel .xlsx**

*Typed row — already verified by:* `select * from risks where ref = '11'`
*Machine-drafted question:* ความเสี่ยงเรื่อง Market Competition ถูกประเมินไว้อย่างไร
*Machine-drafted answer:* การแข่งขันที่เพิ่มขึ้นจากผู้เข้าใหม่หรือคู่แข่งที่มีอยู่ — likelihood 2, impact 4 (exposure 8).

These two are usually close to right. Approve or rewrite.

> การแข่งขันที่เพิ่มขึ้นจากผู้เข้าใหม่หรือคู่แข่งที่มีอยู่

<details><summary>surrounding text</summary>

```
การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): Market Competition A: 11 การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): การแข่งขันที่เพิ่มขึ้นจากผู้เข้าใหม่หรือคู่แข่งที่มีอยู่ การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): วิเคราะห์ตลาดและคู่แข่งที่ยังไม่เพียงพอ จัดทำการพัฒนาผลิตภัณฑ์ /บริการให้ทันสมัยและสอดคล้องกับความต้องการลูกค้ามากขึ้น และสร้างความสัมพันธ์ที่ดีกับลูกค้า การประเมินความเสี่ยงของโครงการ (Risk Assessm …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `risk-6-budget-overruns`

**5.WP-SE-RISK-01_Risk Assess_GIT Omni Channel .xlsx**

*Typed row — already verified by:* `select * from risks where ref = '6'`
*Machine-drafted question:* ความเสี่ยงเรื่อง Budget Overruns ถูกประเมินไว้อย่างไร
*Machine-drafted answer:* การประมาณการต้นทุนและการวางแผนงบประมาณที่ไม่ถูกต้อง — likelihood 2, impact 4 (exposure 8).

These two are usually close to right. Approve or rewrite.

> การประมาณการต้นทุนและการวางแผนงบประมาณที่ไม่ถูกต้อง

<details><summary>surrounding text</summary>

```
การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): Budget Overruns A: 6 การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): การประมาณการต้นทุนและการวางแผนงบประมาณที่ไม่ถูกต้อง การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): มีการเปลี่ยนแปลงขอบเขตของงานโดยไม่ปรับงบประมาณตาม หรือประมาณการต้นทุนไม่แม่นยำ การประเมินความเสี่ยงของโครงการ (Risk Assessment of Project): 2 การประเมินความเสี่ยงของโครงการ (Risk Assessment of Proje …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `defect-def-003`

**24.WP-SI-TCTP-01_Test Report_Result_GIT Ommi Channel.xlsx**

*Typed row — already verified by:* `select * from defects where ref = 'DEF-003'`
*Machine-drafted question:* DEF-003 คืออะไร และเกี่ยวข้องกับ test case ใด
*Machine-drafted answer:* ระบบไม่สามารถแสดงข้อมูลตามที่ค้นหาจาก Keyword ได้ (TC_Service fee_11)

These two are usually close to right. Approve or rewrite.

> ระบบไม่สามารถแสดงข้อมูลตามที่ค้นหาจาก Keyword ได้

<details><summary>surrounding text</summary>

```
หน้าเว็บไซต์ E: Pass F: 2024-11-26 I: Pass A: TC_Service fee_11 B: กรณีค้นหาจาก Keyword C: กรอก Keyword ที่ต้องการค้นหา D: ระบบจะแสดงเฉพาะข้อมูลที่มี Keyword ตามที่ค้นหา E: Fail F: 2024-11-26 G: ระบบไม่สามารถแสดงข้อมูลตามที่ค้นหาจาก Keyword ได้ I: Pass A: ตารางหลักสูตรฝึกอบรม A: TC_Training_1 B: กรณีเพิ่มข้อมูล โดยกรอกข้อมูลครบถ้วนและถูกต้อง C: กดปุ่ม "เพิ่ม" กรอกข้อมูลครบถ้วนและถูกต้อง กดปุ่ม "บันทึก" D: ระบบจะทำการจัดเก็บข้อมูล และแสดงผลหน้ารายการ E: Pass F: 2024-11-26 I: Pass A: TC_Training_2 B:  …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `defect-def-002`

**24.WP-SI-TCTP-01_Test Report_Result_GIT Ommi Channel.xlsx**

*Typed row — already verified by:* `select * from defects where ref = 'DEF-002'`
*Machine-drafted question:* DEF-002 คืออะไร และเกี่ยวข้องกับ test case ใด
*Machine-drafted answer:* ระบบแจ้งเตือนแต่ยังสามารถบันทึกข้อมูลได้ (TC_GIT Channel_4)

These two are usually close to right. Approve or rewrite.

> ระบบแจ้งเตือนแต่ยังสามารถบันทึกข้อมูลได้

<details><summary>surrounding text</summary>

```
ข้อมูลไม่ถูกต้อง C: กดปุ่ม "เพิ่ม" กรอกข้อมูลไม่ถูกต้อง กดปุ่ม "บันทึก" D: ระบบจะแจ้งเตือนให้กรอกข้อมูลในช่องนั้นๆ ไม่สามารถบันทึกข้อมูลได้ E: Fail F: 2024-11-26 G: ระบบแจ้งเตือนแต่ยังสามารถบันทึกข้อมูลได้ I: Pass Areeya: ระบบแจ้งเตือนให้กรอกข้อมูลในช่องนั้นๆ และไม่สามารถบันทึกข้อมูลได้ A: TC_GIT Channel_5 B: กรณีลบข้อมูล 1 รายการ C: เลือกรายการที่ต้องการลบ กดปุ่ม "ลบ" ที่รายการนั้นๆ D: ระบบแสดง Popup ยืนยันการลบข้อมูล กด "ตกลง" ระบบจะลบข้อมูลนั้นๆ กด "ยกเลิก"  …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `failed-tc_git-channel_4`

**24.WP-SI-TCTP-01_Test Report_Result_GIT Ommi Channel.xlsx**

*Typed row — already verified by:* `select * from failed_test_cases()`
*Machine-drafted question:* ทำไม TC_GIT Channel_4 ถึงไม่ผ่านการทดสอบ
*Machine-drafted answer:* กรณีเพิ่มข้อมูล โดยกรอกข้อมูลไม่ถูกต้อง

These two are usually close to right. Approve or rewrite.

> กรณีเพิ่มข้อมูล โดยกรอกข้อมูลไม่ถูกต้อง

<details><summary>surrounding text</summary>

```
Created by: 2024-12-04 A: TC_Service fee_01 B: กรณีเพิ่มข้อมูล โดยกรอกข้อมูลครบถ้วนและถูกต้อง C: กดปุ่ม "เพิ่ม" กรอกข้อมูลครบถ้วนและถูกต้อง กดปุ่ม "บันทึก" D: ระบบจะทำการจัดเก็บข้อมูล และแสดงผลหน้ารายการ E: Pass F: 2024-11-26 A: TC_Service fee_02 B: กรณีเพิ่มข้อมูล โดยกรอกข้อมูลไม่ถูกต้อง C: กดปุ่ม "เพิ่ม" กรอกข้อมูลไม่ถูกต้อง กดปุ่ม "บันทึก" D: ระบบจะแจ้งเตือนให้กรอกข้อมูลในช่องนั้นๆ ไม่สามารถบันทึกข้อมูลได้ E: Pass F: 2024-11-26 A: TC_Service fee_03 B: กรณีลบข้อมูล 1 รายการ C: เลือกรายการที่ต้องการลบ กดปุ่ม "ลบ" ที่รายการนั้นๆ D: ระบบแสดง Po …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `defect-def-001`

**24.WP-SI-TCTP-01_Test Report_Result_GIT Ommi Channel.xlsx**

*Typed row — already verified by:* `select * from defects where ref = 'DEF-001'`
*Machine-drafted question:* DEF-001 คืออะไร และเกี่ยวข้องกับ test case ใด
*Machine-drafted answer:* ระบบไม่สามารถจัดลำดับข้อมูลปฏิทินได้ (TC_Calendar_8)

These two are usually close to right. Approve or rewrite.

> ระบบไม่สามารถจัดลำดับข้อมูลปฏิทินได้

<details><summary>surrounding text</summary>

```
โครงการงานพัฒนาปรับปรุง GIT Omni Channel: DEF-001 โครงการงานพัฒนาปรับปรุง GIT Omni Channel: TC_Calendar_8 โครงการงานพัฒนาปรับปรุง GIT Omni Channel: ระบบไม่สามารถจัดลำดับข้อมูลปฏิทินได้ โครงการงานพัฒนาปรับปรุง GIT Omni Channel: เมื่อกดปุ่ม "จัดเรียง" แล้วระบบไม่ทำการบันทึกข้อมูล โครงการงานพัฒนาปรับปรุง GIT Omni Channel: 1. กดปุ่ม "จัดเรียง" 2. เรียงข้อมูล 3. กดปุ่ม "บันทึก" โครงการงานพัฒนาปรับปรุง GIT Omni Channel: ข้อมูลถูกบันทึกและแสดงรายก …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `failed-tc_service-fee_11`

**24.WP-SI-TCTP-01_Test Report_Result_GIT Ommi Channel.xlsx**

*Typed row — already verified by:* `select * from failed_test_cases()`
*Machine-drafted question:* ทำไม TC_Service fee_11 ถึงไม่ผ่านการทดสอบ
*Machine-drafted answer:* กรณีค้นหาจาก Keyword

These two are usually close to right. Approve or rewrite.

> กรณีค้นหาจาก Keyword

<details><summary>surrounding text</summary>

```
… รใช้งาน/แสดงผลข้อมูลบนหน้าเว็บไซต์ E: Pass F: 2024-11-26 A: TC_Service fee_10 B: กรณีปิดการใช้งาน/แสดงผลข้อมูล C: กดปุ่ม "Enable" D: ระบบจะเปลี่ยนสถานะเป็น "Disable" เพื่อปิดการใช้งาน/ไม่แสดงผลข้อมูลบนหน้าเว็บไซต์ E: Pass F: 2024-11-26 A: TC_Service fee_11 B: กรณีค้นหาจาก Keyword C: กรอก Keyword ที่ต้องการค้นหา D: ระบบจะแสดงเฉพาะข้อมูลที่มี Keyword ตามที่ค้นหา E: Pass F: 2024-11-26
```
</details>

- question_th: 
- question_en: 
- answer: 

## `failed-tc_calendar_8`

**24.WP-SI-TCTP-01_Test Report_Result_GIT Ommi Channel.xlsx**

*Typed row — already verified by:* `select * from failed_test_cases()`
*Machine-drafted question:* ทำไม TC_Calendar_8 ถึงไม่ผ่านการทดสอบ
*Machine-drafted answer:* กรณีจัดลำดับข้อมูล

These two are usually close to right. Approve or rewrite.

> กรณีจัดลำดับข้อมูล

<details><summary>surrounding text</summary>

```
… s F: 2024-11-26 A: TC_Service fee_06 B: กรณีแก้ไขข้อมูลไม่ถูกต้อง C: กดปุ่ม "แก้ไข" ข้อมูลที่ต้องการ แก้ไขโดยกรอกข้อมูลไม่ถูกต้อง กดปุ่ม "บันทึก" D: ระบบจะแจ้งเตือนให้กรอกข้อมูลในช่องนั้นๆ ไม่สามารถบันทึกข้อมูลได้ E: Pass F: 2024-11-26 A: TC_Service fee_07 B: กรณีจัดลำดับข้อมูล C: กดปุ่ม "จัดเรียง" คลิกและลากข้อมูลเพื่อทำการจัดเรียงลำดับ กดปุ่ม "บันทึก" D: ระบบจะแสดงข้อมูลตามลำดับที่จัดเรียง E: Pass F: 2024-11-26 A: TC_Service fee_08 B: การจัดเรียง Top C: กดปุ่ม "Top" ข้อมูลที่ต้องการให้อยู่ด้านบนสุด D: ระบบแสดงข้อมูลที่เลือกอยู่ด้า …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-1563`

**5.WP-PS-PLAN-02_Project Plan_GIT Omni Channel.pdf** · page 2 · commercial

*The passage this question must be answerable from:*

> Doc_Control_RevisionProject Code : GIT_Omni_Channel_67 Project Name : โครงการงานพัฒนาปรับปรุง GIT Omni Channel Project M

<details><summary>surrounding text</summary>

```
Doc_Control_RevisionProject Code : GIT_Omni_Channel_67 Project Name : โครงการงานพัฒนาปรับปรุง GIT Omni Channel Project Manager : นายวิทยพงษN ทองพันธNRe-plan Version No. Description Change by Date01 Create Project Plan วิทยพงษ6 30/09/67 02 Edit แผนการดำเนินงานวันที่สMงมอบงานงวดที่ 1 วิทยพงษ6 09/10/67Revision Document Ve …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-141`

**Project_ DMCR MOU.docx** · commercial

*The passage this question must be answerable from:*

> DMCR MOU (CI/CD) Repo frontend : https://github.com/Wewebplus/next26-dmcr-mou Branch : develop Stack : Next.js Repo back

<details><summary>surrounding text</summary>

```
DMCR MOU (CI/CD) Repo frontend : https://github.com/Wewebplus/next26-dmcr-mou Branch : develop Stack : Next.js Repo backend : https://github.com/Wewebplus/backoffice26-dmcr-mou Branch : develop Stack : React Repo api : https://github.com/Wewebplus/api26-dmcr-mou Branch : develop Stack : Nest.js Develop Document https:/ …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-1965`

**WP_SLA2412_01 GIT Omni Channel_68.pdf** · page 1 · commercial

*The passage this question must be answerable from:*

> WP_SLA2412_01ข้อมูลลูกค้ารายการและระยะเวลารับประกันชื่อผู้ติดต่อ คุณปิงอีเมล bseksan@git.or.thระยะเวลาการรับประกัน1 มกรา

<details><summary>surrounding text</summary>

```
WP_SLA2412_01ข้อมูลลูกค้ารายการและระยะเวลารับประกันชื่อผู้ติดต่อ คุณปิงอีเมล bseksan@git.or.thระยะเวลาการรับประกัน1 มกราคม 2568 ถึง 31 ธันวาคม 2568การบริการประเภทSLA - Warrantyระยะเวลาตรวจสอบและจัดสงรายงานตรวจสอบและส่งรายงาน ครั้งที่ 1ตรวจสอบและส่งรายงาน ครั้งที่ 2ตรวจสอบและส่งรายงาน ครั้งที่ 3ตรวจสอบและส่งรายงาน ครั้ …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-174`

**5.WP-PS-PLAN-02_Project Plan_GIT Omni Channel.docx** · commercial

*The passage this question must be answerable from:*

> Project Code : GIT_Omni_Channel_67 Project Name : โครงการงานพัฒนาปรับปรุง GIT Omni Channel Project Manager : นายวิทยพงษ์

<details><summary>surrounding text</summary>

```
Project Code : GIT_Omni_Channel_67 Project Name : โครงการงานพัฒนาปรับปรุง GIT Omni Channel Project Manager : นายวิทยพงษ์ ทองพันธ์ Re-plan Version No. Description Change by Date 01 Create Project Plan วิทยพงษ์ 30/09/67 02 Edit แผนการดำเนินงานวันที่ส่งมอบงานงวดที่ 1 วิทยพงษ์ 09/10/67 Revision Document Version No. Descrip …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-144`

**SOW-DMCR-MOU.docx** · commercial

*The passage this question must be answerable from:*

> เนื้อหาของ Google Search เพื่อป้องกันการเอาเนื้อหาไปเผยแพร่ผ่าน Google Search (17) จัดทำระบบกำหนดสิทธิ์ของหน่วยงานที่สาม

<details><summary>surrounding text</summary>

```
… ดการผู้ใช้งานแบบรวมศูนย์ (Single Sign On : SSO) ของกรม ในรูปแบบของการเข้าสู่ระบบโดย ThaID ที่เชื่อมกับข้อมูลของระบบกรมการปกครองได้ (15) จัดทำระบบป้องกันการอ่านเนื้อหาโดยระบบจะต้องสามารถรองรับการเข้าสู่ระบบก่อนการเข้าชมเนื้อหา (16) จัดทำระบบป้องกันการเข้ามาอ่านเนื้อหาของ Google Search เพื่อป้องกันการเอาเนื้อหาไปเผยแพร่ผ่าน Google Search (17) จัดทำระบบกำหนดสิทธิ์ของหน่วยงานที่สามารถเข้าถึงเนื้อหาของข้อมูลได้
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-1566`

**5.WP-PS-PLAN-02_Project Plan_GIT Omni Channel.pdf** · page 4 · commercial

*The passage this question must be answerable from:*

> เปlนการเชื่อมโยงชMองทางตMาง ๆ รวมให`เปlนหนึ่งเดียวบนเว็บไซต6ของสถาบันวัตถุประสงคN2.1 เพื่อปรับปรุงเว็บไชต6ของสถาบันให`มี

<details><summary>surrounding text</summary>

```
… ัฒนาปรับปรุงระบบเว็บไซต6สถาบันขึ้นขึ้นเพื่อ ยกระดับการให`บริการประชาชนผMานบริการอิเล็กทรอนิกส6ภาครัฐ สามารถแสดงผลข`อมูลและค`นหาข`อมูลได`โดยงMาย สะดวก รวดเร็ว และมีความมั่นคงปลอดภัยตMอผู`ใช`งาน อีกทั้งเปlนชMองทางการติดตMอสื่อสารกับประชาชนที่ หลากหลายชMองทาง และเปlนการเชื่อมโยงชMองทางตMาง ๆ รวมให`เปlนหนึ่งเดียวบนเว็บไซต6ของสถาบันวัตถุประสงคN2.1 เพื่อปรับปรุงเว็บไชต6ของสถาบันให`มีรูปแบบการเข`าถึงและเทคโนโลยีการ
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-1968`

**WP_SLA2412_01 GIT Omni Channel_68.pdf** · page 3 · commercial

*The passage this question must be answerable from:*

> การบริการ Onsite-Serviceรายละเอียดการรับประกันในกรณีที่ลูกค้ามีความต้องการให้ทางบริษัทฯ ดำเนินการให้บริการในช่วงของการรั

<details><summary>surrounding text</summary>

```
การบริการ Onsite-Serviceรายละเอียดการรับประกันในกรณีที่ลูกค้ามีความต้องการให้ทางบริษัทฯ ดำเนินการให้บริการในช่วงของการรับประกันงาน และ/หรือระหว่างการดูแล รักษาระบบ ภายในสถานที่ของลูกค้า ทางบริษัทฯ จะทำการเรียกเก็บค่าบริการเพิ่มเติม ซึ่งทางบริษัท ฯ จะมีการจัดส่งใบเสนอราคาให้ พิจารณาก่อนเข้าเริ่มดำเนินการดังกล่าวข้อมูลกา …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-1567`

**5.WP-PS-PLAN-02_Project Plan_GIT Omni Channel.pdf** · page 5 · commercial

*The passage this question must be answerable from:*

> WP-PS-PLAN-02 แผนการดำเนินงาน (Project Plan)โครงการงานพัฒนาปรับปรุง GIT Omni Channel 21. แผนการดำเนินงานทางบริษัทฯ ได`ปร

<details><summary>surrounding text</summary>

```
WP-PS-PLAN-02 แผนการดำเนินงาน (Project Plan)โครงการงานพัฒนาปรับปรุง GIT Omni Channelหลักการและเหตุผลสถาบันวิจัยและพัฒนาอัญมณีและเครื่องประดับแหMงชาติ (องค6การมหาชน) หรือ สวอ. เปlนหนMวยงานหลัก ในการสMงเสริมและสนับสนุนธุรกิจอัญมณีและเครื่องประดับไทยให`สามารถแขMงขันได`ในตลาดโลก โดยมีหน`าที่ในการ วิเคราะห6 ตรวจสอบ จัดระดับ …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-1570`

**5.WP-PS-PLAN-02_Project Plan_GIT Omni Channel.pdf** · page 8 · commercial

*The passage this question must be answerable from:*

> WP-PS-PLAN-02 แผนการดำเนินงาน (Project Plan)โครงการงานพัฒนาปรับปรุง GIT Omni Channel3. โครงสรlางคณะทำงาน4. Project Envir

<details><summary>surrounding text</summary>

```
WP-PS-PLAN-02 แผนการดำเนินงาน (Project Plan)โครงการงานพัฒนาปรับปรุง GIT Omni Channelหลักการและเหตุผลสถาบันวิจัยและพัฒนาอัญมณีและเครื่องประดับแหMงชาติ (องค6การมหาชน) หรือ สวอ. เปlนหนMวยงานหลัก ในการสMงเสริมและสนับสนุนธุรกิจอัญมณีและเครื่องประดับไทยให`สามารถแขMงขันได`ในตลาดโลก โดยมีหน`าที่ในการ วิเคราะห6 ตรวจสอบ จัดระดับ …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7757`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> ชื่อโครงการ: Plan review by Project team (same as Seq. 15) C: Meeting Record_Kick off Internal _GIT URL: Onedrive E: วิท

<details><summary>surrounding text</summary>

```
ชื่อโครงการ: Plan review by Project team (same as Seq. 15) C: Meeting Record_Kick off Internal _GIT URL: Onedrive E: วิทยพงษ์ (PM) F: Kick off plan ภายใน ลายเซ็นพี่จอร์
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7758`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> ชื่อโครงการ: Plan agreed by Customer **** C: Meeting Record_Kick off_GIT_101068 URL: Onedrive E: วิทยพงษ์ (PM) F: ทำเทมเ

<details><summary>surrounding text</summary>

```
ชื่อโครงการ: Plan agreed by Customer **** C: Meeting Record_Kick off_GIT_101068 URL: Onedrive E: วิทยพงษ์ (PM) F: ทำเทมเพลตไว้ ไม่ตองใส่ลายเซ็น
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7769`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> ชื่อโครงการ: Change Request => Cost, schedule, technical impact (Must define with change information) can't use blank fo

<details><summary>surrounding text</summary>

```
ชื่อโครงการ: Change Request => Cost, schedule, technical impact (Must define with change information) can't use blank form A: 10 C: Change Request Form_GIT E: เศรษฐกิจ (SI)
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7774`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> ชื่อโครงการ: Project Closure A: 14 C: รายงานการประชุม วันจันทร์ ปิดโครงการ E: เศรษฐกิจ (SI) F: แบบสรุปปิดโครงการ E: เศรษ

<details><summary>surrounding text</summary>

```
ชื่อโครงการ: Project Closure A: 14 C: รายงานการประชุม วันจันทร์ ปิดโครงการ E: เศรษฐกิจ (SI) F: แบบสรุปปิดโครงการ E: เศรษฐกิจ (SI) E: เศรษฐกิจ (SI) E: เศรษฐกิจ (SI) E: เศรษฐกิจ (SI) E: เศรษฐกิจ (SI) E: เศรษฐกิจ (SI)
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7776`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> ชื่อโครงการ: Plan reviewed by project team A: 15 C: Project Plan and Project Schedule Plan by Instagratt_GIT Ommi Channe

<details><summary>surrounding text</summary>

```
ชื่อโครงการ: Plan reviewed by project team A: 15 C: Project Plan and Project Schedule Plan by Instagratt_GIT Ommi Channel URL: อันเดียวกันกับข้อ6 E: เศรษฐกิจ (SI)
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7781`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> ชื่อโครงการ: Requirements Specification (RS) Baseline A: 17 C: SRS&Validation Result_GIT Ommi Channel E: เศรษฐกิจ (SI) F

<details><summary>surrounding text</summary>

```
ชื่อโครงการ: Requirements Specification (RS) Baseline A: 17 C: SRS&Validation Result_GIT Ommi Channel E: เศรษฐกิจ (SI) F: เวอร์ชั่นของเอกสาร
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7801`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> ชื่อโครงการ: Defect from Ver, Val, Test A: 25 C: Test Report_GIT Ommi Channel URL: Defect ที่ test บน Wewebserver E: เศร

<details><summary>surrounding text</summary>

```
ชื่อโครงการ: Defect from Ver, Val, Test A: 25 C: Test Report_GIT Ommi Channel URL: Defect ที่ test บน Wewebserver E: เศรษฐกิจ (SI) F: Test Report
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7812`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> ชื่อโครงการ: Baselined C: เอกสารส่งมอบงานงวดที่ 2_GIT Omni Channel E: เศรษฐกิจ (SI) C: คู่มือการใช้งานผู้ดูแลระบบ_GIT Om

<details><summary>surrounding text</summary>

```
ชื่อโครงการ: Baselined C: เอกสารส่งมอบงานงวดที่ 2_GIT Omni Channel E: เศรษฐกิจ (SI) C: คู่มือการใช้งานผู้ดูแลระบบ_GIT Ommi Channel E: เศรษฐกิจ (SI) C: รายงานการจัดฝึกอบรม_GIT Ommi Channel E: เศรษฐกิจ (SI) C: ชุดคำสั่งของระบบ (Source Code) E: เศรษฐกิจ (SI) C: WP_SLA2412_01 GIT Omni Channel_68 E: เศรษฐกิจ (SI) C: ER Diag …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7815`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> Project name : GIT Omni Channel / Seq.: 2 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Goods, Servi

<details><summary>surrounding text</summary>

```
Project name : GIT Omni Channel / Seq.: 2 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Goods, Service, and infrastructure D: PP ชื่อไฟล์เอกสารโครงการ: WP-PP-COST-01_Cost sheet_GIT Omni Channel ที่จัดเก็บ: https://1drv.ms/b/c/F677E891E61BF585/EXUGBcipnABBvPoKJDnHQf8B6DO_BTScK3dzeuHEXOTiJg?e=XBn58D ผ …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7816`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> Project name : GIT Omni Channel / Seq.: 3 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Project Mana

<details><summary>surrounding text</summary>

```
Project name : GIT Omni Channel / Seq.: 3 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Project Manager Assignment D: PP ชื่อไฟล์เอกสารโครงการ: WP-PP-COST-01_Cost sheet_GIT Omni Channel ที่จัดเก็บ: https://1drv.ms/b/c/F677E891E61BF585/EXUGBcipnABBvPoKJDnHQf8B6DO_BTScK3dzeuHEXOTiJg?e=XBn58D ผู้รับผิด …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7818`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> Project name : GIT Omni Channel / Seq.: 4 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Scope Of Wor

<details><summary>surrounding text</summary>

```
Project name : GIT Omni Channel / Seq.: 4 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Scope Of Work and deliverables items ชื่อไฟล์เอกสารโครงการ: WP-PS-SOW-01_SOW_GIT Omni Channel D: PP ที่จัดเก็บ: https://1drv.ms/b/c/F677E891E61BF585/ESZ5hj2MnOJLlW92k_cx2ZkBUJaOSlPIpYHSKfbBCROndQ?e=a4aGl4 ผู้รับผ …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7823`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> Project name : GIT Omni Channel / Seq.: 7 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Project Repo

<details><summary>surrounding text</summary>

```
Project name : GIT Omni Channel / Seq.: 7 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Project Repository ชื่อไฟล์เอกสารโครงการ: WP-PS-PR-01_Repository_GIT Omni Channel D: NN ที่จัดเก็บ: https://1drv.ms/f/c/F677E891E61BF585/Ej6HawqTQ25Jg0cnhLpd_rMB0vinq3jK7ZnGacn_kMl65g?e=UBMlzH ผู้รับผิดชอบ: ศุภนิ …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7825`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> Project name : GIT Omni Channel / Seq.: 8 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Meeting Reco

<details><summary>surrounding text</summary>

```
Project name : GIT Omni Channel / Seq.: 8 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Meeting Record Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Project Team #1 ชื่อไฟล์เอกสารโครงการ: Meeting Record_Kick off Internal _GIT D: amwa ที่จัดเก็บ: https://1drv.ms/f/c/F677E891E61BF5 …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7828`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> Project name : GIT Omni Channel / Seq.: 10 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Change Requ

<details><summary>surrounding text</summary>

```
Project name : GIT Omni Channel / Seq.: 10 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Change Request => Cost, schedule, technical impact (Must define with change information) can't use blank form ชื่อไฟล์เอกสารโครงการ: WPChange Request Form-01_GIT Ommi Channel D: NN ที่จัดเก็บ: https://1drv.ms/f/ …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7830`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> Project name : GIT Omni Channel / Seq.: 12 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Project Rep

<details><summary>surrounding text</summary>

```
Project name : GIT Omni Channel / Seq.: 12 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Project Repository Backup ชื่อไฟล์เอกสารโครงการ: WP-PA-BK-01_Backup_GIT Omni Channel D: NN ที่จัดเก็บ: https://1drv.ms/f/c/F677E891E61BF585/ElJrz_rkmIxBvrr--WZcbswBMfWotNjSC01cZgTZUUBx_A?e=a9EHRy ผู้รับผิดชอบ: ศ …
```
</details>

- question_th: 
- question_en: 
- answer: 

## `clause-7833`

**WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx** · commercial

*The passage this question must be answerable from:*

> Project name : GIT Omni Channel / Seq.: 14 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Project Clo

<details><summary>surrounding text</summary>

```
Project name : GIT Omni Channel / Seq.: 14 Project name : GIT Omni Channel / ISO/IEC29110 Standard Document: Project Closure ชื่อไฟล์เอกสารโครงการ: WP-PC-MEET-01_Closure_GIT Omni Channel_010268 D: amwa ที่จัดเก็บ: https://1drv.ms/f/c/F677E891E61BF585/Eu3WYatbfwRGiJiR5Jh3mIABkUFveVPCdRGvyRvDqpQfRg?e=p1efOu ผู้รับผิดชอบ: …
```
</details>

- question_th: 
- question_en: 
- answer: 

---

40 passage(s) above — 15 typed, 25 clause.

**80 candidate(s) are NOT in this worksheet.** Raise `--limit` to include
more. They are omitted to keep this human-sized, not because they are unusable —
`npm run golden:lint` reports 0 unusable candidates.

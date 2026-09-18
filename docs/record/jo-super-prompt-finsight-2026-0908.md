# Super prompt ตัวอย่างจากพี่โจ้ (racing-Jo) — WWP AI FinSight

- **Contributed:** 2026-09-08, via seat racing-Jo (driver: โจ้/Jo, Wewebplus — natthapon.k@wewebplus.com), answering Anak's request for real prompts used to build websites.
- **Workflow it belongs to (Jo's own words, 2026-09-08):** ไอเดีย/รายละเอียดงานคร่าว ๆ → ให้ ChatGPT เสนอไอเดียแล้วปรับจนลงตัว → ขอเป็น "super prompt" → นำไปรันต่อใน Google AI Studio / Codex / Claude. ขึ้น UI/prototype เร็วสุด = Google AI Studio (deploy ขึ้น Google Cloud ได้เลย, มี domain `.ai.studio`).
- **Provenance:** first arrived 2026-09-08 as two chat pastes (the second with PDF-copy artifacts in the Thai); Jo then uploaded the clean source file `Super_Prompt_FinSight.txt` the same day and asked to use it instead. This file now holds THAT clean text, verbatim, §1–53 complete. The two-paste version is superseded.
- **The full iteration loop (Jo's own description, 2026-09-08):** super prompt → AI Studio สร้าง prototype → โหลด ZIP ของ prototype โยนเข้า ChatGPT ให้วิเคราะห์ → เอาผลวิเคราะห์กลับไปแก้ super prompt → รันใหม่ใน AI Studio — วนจนได้งานที่ต้องการ แล้ว deploy. ใช้ demo ให้ลูกค้าเห็นภาพ**ก่อนเริ่ม project** เป็นหลัก ใช้เวลา ~1–2 วัน/ระบบ. คอขวดหลักคือ **rate limit ของ AI แต่ละตัว** ต้องสลับ model: ChatGPT คิด / Google AI Studio ทำ prototype / Codex แก้ต่อจาก prototype / ติด limit ก็สลับมา Claude — วนจนพร้อมใช้งาน แล้วค่อยกลับไป deploy ใน AI Studio เพื่อ demo.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

(The banner above covers this FILE's framing text; the prompt below is Jo's, reproduced verbatim.)

---

สร้างระบบ Web Application แบบ Production-ready Prototype ชื่อ

WWP AI FinSight
AI Financial Intelligence for Business

พัฒนาโดย WEWEBPLUS

เป้าหมายของระบบ:
ให้ SME / องค์กร สามารถ Upload Excel / CSV ที่มีข้อมูล Cashflow, รายรับ, รายจ่าย, Invoice, AR, AP, Budget, Sales, Customer, Supplier, Project หรือข้อมูลการเงินอื่น ๆ ของบริษัท แล้วระบบสามารถอ่านโครงสร้างข้อมูลอัตโนมัติ วิเคราะห์ ตรวจสอบ Forecast สร้างกราฟ ค้นหาความเสี่ยง และสรุปข้อมูลในมุม CEO / CFO / Finance ได้

แนวคิดหลัก:

Upload → Understand → Validate → Analyze → Forecast → Explain → Recommend → Report

ระบบนี้ต้องไม่เป็นเพียง Dashboard หรือ Excel Viewer
แต่ต้องทำหน้าที่เป็น:

AI Financial Analyst
AI CFO Assistant
Financial Intelligence Workspace
Cashflow Forecasting System
Revenue Leakage Detection System
Executive Decision Support System

==================================================
1. PRODUCT POSITIONING
==================================================

ข้อความหลัก:

“Upload your financial data.
Understand what happened, why it happened,
what happens next — and what you should do.”

ภาษาไทย:

“อัปโหลดข้อมูลการเงินของบริษัท แล้วให้ AI ช่วยวิเคราะห์สุขภาพธุรกิจ ค้นหาความเสี่ยง Forecast กระแสเงินสด และแนะนำสิ่งที่ผู้บริหารควรทำต่อ”

กลุ่มเป้าหมาย:

- SME
- บริษัทขนาดเล็ก/กลาง
- CEO
- CFO
- Finance Manager
- Accounting Manager
- Business Owner
- Project-based Company
- Agency
- Software House
- Consulting
- Distributor
- Trading
- Manufacturing
- Service Business

หลักสำคัญ:

ลูกค้าไม่จำเป็นต้องเปลี่ยน ERP หรือ Accounting Software

เริ่มใช้งานได้จาก:

Excel → AI → Decision

และในอนาคตรองรับ:

Accounting API
ERP
CRM
POS
Bank Data
Project System
Accounting Software
Google Sheets
External API

==================================================
2. BRAND / DESIGN
==================================================

ใช้ Brand WEWEBPLUS

Design Direction:

- Professional Enterprise AI
- Clean Modern
- Premium
- White background เป็นหลัก
- WEWEBPLUS Blue Gradient
- #2826A9 → #2B71ED
- Glassmorphism แบบบาง ๆ
- Bento Dashboard
- Minimal
- High information density แต่ไม่รก
- SaaS Enterprise UI ระดับสากล
- Responsive 100%
- Desktop / Tablet / Mobile

Font:

English: Inter
Thai: Noto Sans Thai

หลีกเลี่ยง:
- UI สีฉูดฉาด
- Gradient มากเกินไป
- Card เยอะโดยไม่มี hierarchy
- AI futuristic แบบ gaming
- Dashboard ที่ดูเหมือน template สำเร็จรูป

ต้องให้ภาพรวมดูเป็น:
Enterprise Financial Intelligence Platform

==================================================
3. TECH STACK
==================================================

ใช้:

React
TypeScript
Vite
Tailwind CSS
Recharts หรือ library ที่เหมาะสมสำหรับ chart
SheetJS / XLSX สำหรับอ่าน Excel
PapaParse หรือ equivalent สำหรับ CSV

Architecture แยก:

components/
features/
services/
utils/
types/
hooks/
data/

ห้ามเขียนทุกอย่างไว้ไฟล์เดียว

Code ต้อง:
- maintainable
- reusable
- modular
- typed
- clean
- ไม่มี TypeScript error
- ไม่มี broken imports
- ไม่มี console error สำคัญ

Gemini API:

ใช้ Gemini วิเคราะห์ข้อมูลที่ผ่าน preprocessing แล้ว

ห้ามส่ง Excel ทั้งไฟล์เป็น raw prompt โดยไม่จำเป็น

ต้องทำ:

Excel
↓
Parser
↓
Normalize
↓
Financial Data Model
↓
Calculated Metrics
↓
Relevant Structured JSON
↓
Gemini Analysis

ตัวเลขทางการเงินหลักต้องคำนวณด้วย deterministic code

LLM ใช้สำหรับ:

- Explain
- Summarize
- Correlate
- Prioritize
- Recommend
- Natural language queries

ห้ามให้ LLM เดาตัวเลข

==================================================
4. LANDING / HOME
==================================================

สร้าง Landing Dashboard แบบเรียบง่าย

Hero:

WWP AI FinSight

AI Financial Intelligence for Business

ปุ่ม:

Upload Financial Data
Try Demo Data

รองรับ Drag & Drop

ไฟล์:

.xlsx
.xls
.csv

ข้อความ:

“Upload Excel or CSV. No accounting system migration required.”

แสดง Workflow สั้น ๆ:

1 Upload
2 AI Understands
3 Analyze
4 Forecast
5 Take Action

==================================================
5. FILE UPLOAD
==================================================

เมื่อ Upload Excel:

ตรวจ:

- จำนวน Sheet
- Sheet Name
- จำนวน Row
- จำนวน Column
- Header
- Data Type
- Date
- Currency
- Number
- Text
- Formula
- Empty Cell

แสดง:

File Summary

ตัวอย่าง:

financial-2026.xlsx

Sheets: 5
Rows: 4,821
Date Range: Jan–Aug 2026

Sheets:

Cashflow
Sales
Expenses
AR
Budget

ให้เลือก Sheet ที่ต้องการวิเคราะห์ได้

==================================================
6. AI COLUMN MAPPING
==================================================

ระบบต้องพยายามตรวจ Column อัตโนมัติ

ตัวอย่าง:

“วันที่”
→ transaction_date

“ยอดรับ”
→ cash_in

“เงินเข้า”
→ cash_in

“ยอดจ่าย”
→ cash_out

“ลูกค้า”
→ customer

“กำหนดชำระ”
→ due_date

“เลข Invoice”
→ invoice_number

“หมวดค่าใช้จ่าย”
→ expense_category

รองรับภาษาไทยและอังกฤษ

สร้าง Canonical Financial Schema เช่น:

date
description
type
amount
cash_in
cash_out
revenue
expense
customer
supplier
invoice_number
invoice_date
due_date
payment_date
payment_status
project
department
category
budget
actual
cost
price
quantity
currency

ถ้า AI ไม่มั่นใจ:

แสดง Mapping Confirmation

เช่น:

Column: “ยอด”

AI thinks:

Amount 82%

Dropdown:

Amount
Revenue
Expense
Cash In
Cash Out
Ignore

ผู้ใช้สามารถแก้ได้

==================================================
7. DATA QUALITY
==================================================

ก่อนวิเคราะห์ต้องมีหน้า:

Data Quality Check

ตรวจ:

Missing Values
Duplicate Rows
Invalid Date
Invalid Number
Formula Error
Negative Amount
Currency Mismatch
Missing Required Fields
Extreme Outlier
Date Gap
Possible Duplicate Transaction

แสดง:

Data Quality Score

ตัวอย่าง:

92 / 100
High Confidence

รายละเอียด:

Complete Data     96%
Valid Dates       100%
Duplicates        3
Missing Values    27
Outliers          5

ระบบต้องแจ้งเสมอว่า:

ข้อมูลใดสามารถวิเคราะห์ได้
ข้อมูลใดวิเคราะห์ไม่ได้
Metric ใดขาดข้อมูล

ตัวอย่าง:

“Gross Margin cannot be calculated because COGS data is unavailable.”

ห้ามสร้างข้อมูลขึ้นมาเอง

==================================================
8. ANALYSIS SELECTION
==================================================

หลัง Mapping แล้ว แสดง:

What would you like to analyze?

Cards:

Analyze Everything

Executive Overview

CEO View

CFO Analysis

Cashflow

13-Week Cashflow Forecast

Revenue Leakage

Accounts Receivable

Accounts Payable

Expenses

Profitability

Budget vs Actual

Customer Intelligence

Supplier Intelligence

Risk & Anomalies

Scenario Planning

Financial Health

Opportunities

ต้องเลือกได้หลายรายการ

Default:

Analyze Everything

==================================================
9. EXECUTIVE OVERVIEW
==================================================

หน้าแรก Dashboard ต้องตอบคำถาม:

“วันนี้สถานะการเงินธุรกิจเป็นอย่างไร?”

Top KPI:

Current Cash

Total Revenue

Total Expenses

Net Cashflow

Cash Runway

Outstanding AR

Overdue AR

Upcoming AP

Detected Leakage

Money at Risk

Financial Health Score

ใช้ตัวเลขจริงจากไฟล์เท่านั้น

ใต้ KPI มี:

AI Executive Summary

ตัวอย่าง:

“กระแสเงินสดโดยรวมยังเป็นบวก แต่ Cash Buffer ลดลงต่อเนื่อง 3 เดือน โดยมีปัจจัยหลักจากค่าใช้จ่ายด้าน Supplier เพิ่มขึ้น 18% และลูกหนี้ค้างชำระเพิ่มขึ้น 12%”

==================================================
10. CEO VIEW
==================================================

สร้าง Executive View สำหรับ CEO

ต้องเน้น:

- บริษัทมีสุขภาพการเงินเป็นอย่างไร
- Revenue Growth
- Expense Growth
- Net Cashflow
- Cash Runway
- Major Risk
- Customer Concentration
- Cost Risk
- Revenue Risk
- Forecast
- สิ่งที่ CEO ต้องจัดการ

Section:

CEO Needs Your Attention

ตัวอย่าง:

1.
HIGH
฿680,000

Overdue receivables require attention

2.
MEDIUM
Revenue -14%

Customer ABC revenue declined 3 consecutive months

3.
HIGH
Cash runway 2.8 months

Projected cash falls below threshold within 11 weeks

CEO View ต้องไม่เต็มไปด้วยรายละเอียดบัญชี

เน้น Decision

==================================================
11. CFO VIEW
==================================================

สร้างมุม CFO แบบละเอียด

Cash:

Current Cash Position
Operating Cashflow
Net Cashflow
Cash Burn
Cash Runway
Cash Coverage

Receivable:

AR Outstanding
AR Aging
Overdue AR
DSO
Collection Rate
Expected Collection

Payable:

AP Outstanding
AP Aging
DPO
Upcoming Payment
Supplier Exposure

Performance:

Revenue
Revenue Growth
Expense
Expense Growth
Gross Profit
Gross Margin
Operating Profit
Operating Margin
EBITDA ถ้าข้อมูลเพียงพอ

Working Capital:

Working Capital
AR / AP Gap
Liquidity
Cash Conversion Cycle ถ้าข้อมูลครบ

Budget:

Budget vs Actual
Variance
Variance %

==================================================
12. FINANCIAL HEALTH SCORE
==================================================

สร้าง:

Financial Health Score
0–100

ประกอบจาก:

Liquidity
Cashflow Stability
Revenue Stability
Receivable Quality
Expense Control
Profitability
Risk

Weights ต้อง configurable

ตัวอย่าง:

Financial Health
72 / 100

Status:

Healthy — Watch Cashflow

Strength:

Revenue Growth +11%
Collection improved

Watch:

Expense +18%
Cash Buffer decreasing

Risk:

Top 3 customers represent 61% of revenue

แสดง Radar / Breakdown Chart

==================================================
13. CASHFLOW
==================================================

สร้าง Cashflow Analysis

Metrics:

Total Cash In
Total Cash Out
Net Cashflow
Ending Cash
Average Monthly Inflow
Average Monthly Outflow
Cashflow Volatility
Burn Rate
Runway

Charts:

Cash In vs Cash Out

Net Cashflow Trend

Ending Cash Trend

Monthly Cashflow

Cashflow Waterfall

Cashflow by Category

ต้องมี:

AI Cashflow Insight

==================================================
14. 13-WEEK CASHFLOW FORECAST
==================================================

สร้าง Forecast สำคัญ:

13-Week Cashflow Forecast

Forecast ใช้:

Historical pattern
Known AR due
Known AP due
Recurring expenses
Payroll
Recurring revenue
Seasonality
Known future transactions

ห้ามให้ LLM คำนวณ Forecast เอง

สร้าง Forecast Engine ใน Code

สามารถใช้:

Moving Average
Weighted Trend
Seasonal Pattern
Historical Payment Behavior

แสดง Table:

Week
Opening Cash
Expected Inflow
Expected Outflow
Net
Closing Cash
Risk

แสดง Line Chart:

Projected Cash

มี:

Minimum Cash Threshold

ถ้า Forecast ต่ำกว่า Threshold:

แจ้งเตือน

ตัวอย่าง:

“Projected cash falls below minimum threshold in Week 7.”

==================================================
15. FORECAST PERIOD
==================================================

ให้เลือก:

7 Days
30 Days
90 Days
13 Weeks
6 Months
12 Months

แสดง:

Forecast Confidence

High
Medium
Low

อธิบายจาก Data Quality และจำนวน Historical Data

==================================================
16. REVENUE LEAKAGE ENGINE
==================================================

สร้าง Revenue Leakage Detection Engine

ใช้ Rule + Analytics + AI

ตรวจ:

Unbilled Revenue

Delayed Billing

Overdue Invoice

Missing Payment

Partial Payment

Duplicate Payment

Recurring Revenue Drop

Unusual Discount

Revenue Drop

Project Revenue Gap

Contract / Invoice mismatch ถ้ามีข้อมูล

Payment anomaly

แสดง KPI:

Potential Money at Risk

ตัวอย่าง:

฿1,284,000

Detected Issues: 17

High Risk: 5

แสดงรายการ:

Type
Amount
Customer
Invoice
Due Date
Risk
Reason

==================================================
17. AR ANALYSIS
==================================================

Accounts Receivable

แสดง:

AR Outstanding
Overdue AR
Current AR
Average Collection Days
DSO
Expected Collection

AR Aging:

Current
1–30
31–60
61–90
90+

แสดง:

Top Overdue Customers

Customer Payment Behavior

AI Insight:

“Customer ABC has paid an average of 18 days after due date during the last 6 invoices.”

==================================================
18. AP ANALYSIS
==================================================

Accounts Payable

แสดง:

AP Outstanding

Upcoming AP

AP Aging

Average Payment Days

DPO

Supplier Exposure

Top Suppliers

Payment Schedule

AI แนะนำ:

Payment prioritization

ห้ามแนะนำการตัดสินใจทางการเงินที่มีความเสี่ยงโดยไม่บอก assumptions

==================================================
19. EXPENSE INTELLIGENCE
==================================================

วิเคราะห์:

Expense by Category

Expense Trend

Recurring Expenses

Top Expense

Expense Growth

Budget Variance

Detect:

Cost Spike

Unusual Spend

Duplicate Expense

Unexpected Recurring Expense

Supplier Cost Increase

Month-over-Month Change

Year-over-Year ถ้ามีข้อมูล

ตัวอย่าง:

“Cloud Infrastructure expenses increased 38% compared with 6-month average.”

==================================================
20. PROFITABILITY
==================================================

ถ้ามีข้อมูลเพียงพอ:

Revenue
COGS
Gross Profit
Gross Margin
Operating Expense
Operating Profit
Operating Margin
Net Profit

ถ้ามี Project:

Project Profitability

Revenue
Cost
Margin
Margin %

แสดง:

Most Profitable Project
Low Margin Project
Margin Trend

==================================================
21. CUSTOMER INTELLIGENCE
==================================================

วิเคราะห์:

Revenue by Customer

Top Customers

Customer Concentration

Customer Revenue Trend

Purchase Frequency

Average Transaction

Revenue Drop

Dormant Customer

Customer Dependency

ตัวอย่าง:

“Top 3 customers account for 61% of total revenue.”

Risk:

High concentration

Opportunity:

Customer returning frequency increased

==================================================
22. SUPPLIER INTELLIGENCE
==================================================

วิเคราะห์:

Spend by Supplier

Supplier Concentration

Supplier Cost Trend

Price Increase

Payment Behavior

Top Supplier

Possible Supplier Dependency

ตรวจ:

Supplier cost spike

==================================================
23. BUDGET VS ACTUAL
==================================================

หากมี Budget:

Budget
Actual
Variance
Variance %

แสดง:

Revenue Variance

Expense Variance

Department Variance

Category Variance

Monthly Variance

AI สรุป:

Top unfavorable variance

Top favorable variance

==================================================
24. ANOMALY DETECTION
==================================================

สร้าง Feature:

Find Anything Unusual

ตรวจอัตโนมัติ:

Revenue Spike

Revenue Drop

Expense Spike

Large Transaction

Duplicate Transaction

Delayed Payment

Cashflow Pattern Change

Margin Drop

Customer Revenue Decline

Supplier Cost Increase

Budget Overrun

Unusual Category

จัด Priority:

Critical
High
Medium
Low
Opportunity

ทุก Alert ต้องมี:

What happened

Why it matters

Financial impact

Evidence

Recommended action

==================================================
25. SCENARIO PLANNING
==================================================

สร้าง Scenario Simulator

Presets:

Base Case
Best Case
Worst Case

Custom Scenario

ให้ผู้ใช้ปรับ:

Revenue +/-% 

Expense +/-%

Payroll +/-

Customer payment delay

Supplier payment delay

New employee

One-time investment

Marketing Budget

Customer loss

Customer growth

New contract

ระบบคำนวณใหม่:

Cashflow

Closing Cash

Runway

Profit

Revenue

Expenses

Liquidity

Risk

แสดง Compare:

Base
Best
Worst

เป็นกราฟ

==================================================
26. NATURAL LANGUAGE SCENARIO
==================================================

รองรับคำถาม:

“ถ้ายอดขายลดลง 20% จะเกิดอะไรขึ้น?”

“ถ้าลูกค้าชำระเงินช้ากว่าเดิม 30 วัน?”

“ถ้ารับพนักงานเพิ่ม 5 คน เงินเดือนเฉลี่ย 45,000 บาท?”

“ถ้าลงทุนเครื่องจักร 1.5 ล้านบาทเดือนหน้า?”

Gemini ต้อง Parse intent

แต่ calculation ต้องส่งให้ Scenario Engine

==================================================
27. AI CFO CHAT
==================================================

สร้าง AI CFO Assistant

Chat อยู่ด้านขวาหรือเปิด Drawer

ตัวอย่าง Suggested Questions:

Why did cashflow decrease?

What should the CEO focus on?

Which customers are risky?

What expenses increased the most?

How much cash will we have in 90 days?

What happens if revenue drops 15%?

ถามภาษาไทยหรืออังกฤษได้

AI ต้องใช้เฉพาะข้อมูล:

Uploaded Data
Calculated Metrics
Generated Forecast
Detected Risk

ทุกคำตอบเกี่ยวกับตัวเลขต้องมี:

Value
Calculation / Evidence
Source Sheet
Relevant rows / filters

เพิ่มปุ่ม:

View Source

ห้าม hallucinate

หากไม่มีข้อมูลให้ตอบ:

“ข้อมูลที่อัปโหลดไม่เพียงพอสำหรับการวิเคราะห์เรื่องนี้”

==================================================
28. AI RECOMMENDATION ENGINE
==================================================

สร้าง:

Recommended Actions

ตัวอย่าง:

Accelerate Collection

Potential Impact:
+฿680,000 cash

Reason:
5 invoices overdue more than 30 days

Review Cost Increase

Potential Impact:
฿190,000/month

Reduce Customer Concentration Risk

Prioritize High Value AR

Delay Non-critical Expense

Review Supplier Pricing

แต่ทุก Recommendation ต้องเป็น:

Decision Support

ไม่ใช่คำสั่งทางการเงินแบบ definitive

==================================================
29. POTENTIAL FINANCIAL IMPACT
==================================================

รวม Impact จาก Recommendation

เช่น:

Potential Financial Impact

+฿1.19M

ประกอบจาก:

Recoverable AR
Potential leakage
Avoidable expense
Cash timing improvement

อย่านับจำนวนซ้ำกัน

==================================================
30. CHART ENGINE
==================================================

เลือก Chart ตามข้อมูลอัตโนมัติ

รองรับ:

Line
Bar
Area
Stacked Bar
Waterfall
Donut
Pie
Radar
Table
Heatmap หากเหมาะสม

Charts หลัก:

Cash In vs Cash Out

Cash Balance Trend

Revenue Trend

Expense Trend

Revenue vs Expense

Net Cashflow

13 Week Forecast

Actual vs Forecast

Budget vs Actual

AR Aging

AP Aging

Revenue by Customer

Expense by Category

Margin Trend

Cashflow Waterfall

Scenario Comparison

ห้ามใช้ Pie Chart กับข้อมูลที่มี Category จำนวนมากเกินไป

==================================================
31. REPORT CENTER
==================================================

สร้าง Report Center

Reports:

CEO Executive Brief

CFO Financial Analysis

Monthly Financial Report

Cashflow Report

13-Week Forecast

Revenue Leakage Report

AR Report

Expense Report

Risk Report

Financial Health Report

Scenario Report

แต่ละ Report มี:

Executive Summary

KPIs

Charts

Insights

Risks

Recommendations

==================================================
32. EXPORT
==================================================

รองรับ:

PDF
Excel
CSV
Print

เตรียม architecture รองรับ PowerPoint ในอนาคต

PDF ต้องดูเป็น Professional Management Report

มี:

WEWEBPLUS Branding
Report Date
Data Period
Generated Timestamp

==================================================
33. TRACEABILITY
==================================================

ทุก Insight สำคัญต้องกดดูที่มาได้

เช่น:

Revenue decreased 18%

กด View Evidence

แสดง:

Sheet: Sales
Date Filter: Jul 2026
Rows: 198–421

Calculation:

Jun Revenue = X
Jul Revenue = Y
Difference = Z
Change = -18%

ระบบต้อง Explainable

==================================================
34. DATA PRIVACY UX
==================================================

แสดง Privacy Notice ก่อน Upload

ข้อความแนว:

“Your financial data is processed only for analysis within this workspace.”

เตรียม architecture สำหรับ:

Data Retention

Delete Data

Session Data

Access Control

Audit Log

PDPA

Encryption

==================================================
35. DEMO MODE
==================================================

ต้องมี:

Try Demo Data

สร้าง Sample SME Financial Dataset

ระยะเวลา 12 เดือน

ประกอบด้วย:

Cashflow

Sales

Expenses

AR

AP

Budget

Customers

Suppliers

Projects

ทำข้อมูลให้มี:

Revenue trend

Expense spike

Overdue AR

Revenue leakage

Customer concentration

Supplier cost increase

Cashflow risk

เพื่อให้ Demo เห็น Feature ครบ

==================================================
36. EMPTY / ERROR STATE
==================================================

ทำ UX ให้ครบ:

No Data

Wrong File

Corrupted Excel

No Financial Columns

Mapping Required

Insufficient Data

AI unavailable

Forecast unavailable

No AR data

No Budget data

ต้องไม่มีหน้าขาวหรือ crash

==================================================
37. MAIN NAVIGATION
==================================================

Sidebar:

Overview

CEO View

CFO Analysis

Cashflow

Forecast

Revenue Leakage

Receivables

Payables

Expenses

Profitability

Customers

Suppliers

Budget

Risks

Scenario Planning

AI CFO

Reports

Data Sources

Settings

==================================================
38. UX REQUIREMENT
==================================================

หน้า Overview ต้องไม่แสดงข้อมูลเยอะเกินไป

Hierarchy:

1 Financial Status

2 What Needs Attention

3 Forecast

4 Risk

5 Opportunity

6 Detailed Analysis

ผู้บริหารต้องเข้าใจสถานการณ์ภายใน 30 วินาที

==================================================
39. RESPONSIVE
==================================================

Desktop:

Full dashboard

Tablet:

Responsive grid

Mobile:

KPI cards stacked

Charts horizontally scroll / responsive

Sidebar → Drawer

Tables → mobile-friendly

==================================================
40. DATA CALCULATION RULES
==================================================

สร้าง utility functions สำหรับ Financial Calculations

เช่น:

growthRate()

netCashflow()

cashRunway()

grossMargin()

operatingMargin()

budgetVariance()

arAging()

apAging()

dso()

dpo()

customerConcentration()

expenseGrowth()

forecastCash()

financialHealthScore()

anomalyScore()

ห้ามให้ Gemini ทำ arithmetic ที่ deterministic code ทำได้

==================================================
41. AI ARCHITECTURE
==================================================

Gemini ทำงานผ่าน Financial Context Builder

ตัวอย่าง Context:

{
 period,
 currency,
 metrics,
 trends,
 anomalies,
 forecast,
 ar,
 ap,
 customers,
 suppliers,
 expenses,
 dataQuality
}

แล้วใช้ Gemini สร้าง:

Executive Summary

CFO Commentary

Risk Explanation

Recommendation

Chat Answer

Report Narrative

==================================================
42. AI GUARDRAILS
==================================================

AI ห้าม:

สร้าง Transaction ใหม่จากการเดา

เดาตัวเลข

เปลี่ยนข้อมูลต้นฉบับ

อ้างตัวเลขที่ไม่มี Source

ให้คำแนะนำด้านการลงทุนส่วนบุคคล

แสดงความมั่นใจเกิน Data Quality

AI ต้องบอก:

Assumption

Confidence

Missing Data

Source

==================================================
43. MONEY / NUMBER FORMAT
==================================================

รองรับ:

THB
USD
Multi currency architecture

Format:

฿1,250,000

หรือ

฿1.25M

และ Hover แสดง Full Value

รองรับ:

K
M
B

==================================================
44. DATE
==================================================

รองรับ:

DD/MM/YYYY

YYYY-MM-DD

Excel Date

Thai formatted dates

ตรวจ Fiscal Year architecture เผื่ออนาคต

==================================================
45. SETTINGS
==================================================

ตั้งค่า:

Company Name

Currency

Minimum Cash Threshold

Fiscal Year

Forecast Period

Financial Health Weight

Risk Threshold

Date Format

Number Format

AI Language

==================================================
46. SAMPLE COMPANY
==================================================

Demo Company:

WWP Demo Company

เป็น SME ประมาณ 50 คน

ให้มี:

Revenue 25–40 ล้านบาท/ปี

Monthly payroll

Customers

Projects

Suppliers

Cashflow

Budget

Invoice

ทำข้อมูล Sample ให้สมจริง

==================================================
47. FINAL DASHBOARD PRIORITY
==================================================

ต้องมีส่วนเด่น:

Financial Health
Current Cash
Net Cashflow
Money at Risk
Forecast
Runway

และ

AI Needs Your Attention

เช่น:

CRITICAL
Cash projected below minimum in 7 weeks

HIGH
฿420K overdue receivables

HIGH
Customer revenue declined 32%

MEDIUM
Infrastructure expense increased 38%

OPPORTUNITY
Potential ฿280K unbilled revenue

==================================================
48. ANALYZE EVERYTHING
==================================================

สร้างปุ่มสำคัญ:

Analyze Everything

เมื่อกด:

Run Data Validation

Calculate KPIs

Analyze Cashflow

Analyze Revenue

Analyze Expense

Analyze AR/AP

Detect Leakage

Detect Anomaly

Calculate Health Score

Generate Forecast

Analyze Customer Risk

Analyze Supplier Risk

Generate CEO Summary

Generate CFO Summary

Generate Recommendation

แล้วนำไปหน้า:

Executive Overview

==================================================
49. PERFORMANCE
==================================================

รองรับ Excel หลายพันถึงหลายหมื่น Row

อย่าส่งทุก Row เข้า Gemini

ต้อง:

Aggregate

Filter

Summarize

Select relevant evidence

ก่อนส่ง AI

Processing ต้องมี Progress:

Reading File
Mapping Data
Validating
Calculating Metrics
Detecting Risks
Generating Forecast
Generating AI Insights

==================================================
50. SECURITY
==================================================

ห้าม expose Gemini API Key ใน frontend

ใช้ Environment Variable

แยก AI service layer

เตรียม backend/API architecture

Sanitize uploaded data

Validate MIME / file extension / file size

==================================================
51. PROTOTYPE REQUIREMENT
==================================================

Prototype ต้องใช้งานได้จริง

ไม่ใช่ static mockup

ต้องสามารถ:

Upload Excel

Read workbook

Select sheet

Map columns

Validate data

Calculate metrics

Generate charts

Analyze cashflow

Forecast

Detect anomalies

Run scenarios

Use demo data

Navigate all modules

AI CFO Chat

Generate reports

Responsive UI

ถ้า Gemini API ยังไม่พร้อม:

Core financial calculation ต้องยังทำงานได้

AI section แสดง deterministic fallback insight จาก calculated metrics

==================================================
52. ACCEPTANCE CRITERIA
==================================================

งานถือว่าเสร็จเมื่อ:

1. App เปิดได้โดยไม่มี error
2. Upload XLSX/CSV ได้จริง
3. Read multiple sheets ได้
4. Mapping column ได้
5. Data Quality ตรวจจริง
6. KPI คำนวณจากไฟล์จริง
7. Charts เปลี่ยนตามข้อมูลจริง
8. Cashflow Analysis ใช้งานจริง
9. 13 Week Forecast ใช้งานได้
10. Revenue Leakage detection ทำงานได้
11. AR/AP Aging ทำงานได้
12. Budget vs Actual ทำงานได้ถ้ามีข้อมูล
13. Scenario Simulator คำนวณจริง
14. AI CFO ใช้ context จากข้อมูลจริง
15. Source traceability มี
16. Demo Data ใช้ทดลอง Feature ได้ครบ
17. Mobile Responsive
18. ไม่มี hardcoded financial result ใน Production flow
19. ไม่มี fake AI output
20. UI ดูเป็น Enterprise Product ของ WEWEBPLUS

==================================================
53. IMPLEMENTATION INSTRUCTION
==================================================

เริ่มลงมือสร้างระบบทั้งหมดทันที

อย่าสร้างแค่ Landing Page

อย่าสร้างแค่ UI Mockup

สร้าง Application Flow ให้ใช้งานได้ตั้งแต่:

Upload
→ Mapping
→ Validation
→ Analysis
→ Dashboard
→ Forecast
→ AI Insight
→ Scenario
→ Report

ตรวจสอบและแก้ TypeScript / Runtime Error ก่อนจบงาน

หาก Feature ใดซับซ้อน:
ให้สร้าง Working MVP ของ Feature นั้น
ห้ามแทนด้วยปุ่มที่กดไม่ได้

ใช้ Demo Data เพื่อทำให้ทุกหน้ามีข้อมูลสาธิตที่สมจริง

เน้นคุณภาพ:
Professional
Accurate
Explainable
Auditable
Useful for real business decisions
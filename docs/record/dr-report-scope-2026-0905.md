# DR daily-report capability — scoping recon (NOT a build)

**Date:** 2026-09-05 · **For:** #124 (shape decision) / #117 (P'Top's DR bot request)
**Author:** Karant agent, for Anak. Recon only — nothing built, nothing run.

> ⚠ AI draft · not run · not tested · not reviewed
> Karant reads documents and proposes approaches. It cannot execute code.

---

## TL;DR

- **Recommended shape:** a blend of #124's (b) and (d) — **P'Top's existing
  AWS `dr-daily-report` system stays where it is and keeps producing the daily
  DR data/report; Karant ingests that output as a document and adds the
  conversation, the citations, the coverage gate and the human approval gate on
  top.** Do NOT rebuild the pipeline in Karant, and do NOT stand up a Karant
  workflow-line (shape (a)) as the first move — it is the slowest and P'Top has
  not yet said he needs gated multi-step publishing.
- **Smallest first deliverable:** P'Top uploads one day's DR report (the
  artifact his AWS system already emits, e.g. the DELL19 daily) into a Yuanta
  project in Karant; he then asks questions of it on `/ask` and gets
  cited, EN/TH answers. Zero new build if the file is a supported free format
  (`.pdf` text-layer / `.xlsx` / `.docx` / `.md`). This proves value in a day
  and tells us what the AWS output actually contains.
- **Blocked on P'Top.** Do not build past the upload-and-ask step until he
  answers the four questions in §5. His feedback email went out 2026-09-04
  (#124) — wait for it.

---

## 1. WHAT the capability is — KNOWN vs NEEDS P'TOP

**DR = Depositary Receipt** (Yuanta's foreign-stock DRs, e.g. **DELL19**), NOT
disaster-recovery — corrected by P'Top himself 2026-09-04 (#117, seat-casting
note, racing-Top = Chetathorn Songmuang, Chetathorn.S@yuanta.co.th).

**KNOWN:**
- P'Top **already produces DR investor content by hand** — a DELL19 investor
  article is the reference example (#117). The bot is to *support that work*,
  not replace it.
- A deployed AWS system already generates DR data and reports (see §2). Its
  README describes a **Thai-language** LINE bot for ticker analysis — technical
  indicators, fundamentals, analyst views — aimed at day traders and investors.
- So the "daily report" plausibly contains, per DR: price, the usual technical
  indicators, fundamentals, and analyst views — and, for a DR specifically,
  likely NAV / premium-discount vs the underlying and an FX leg (a DR tracks a
  foreign stock). This last part is **inferred, not confirmed.**

**NEEDS P'TOP TO CONFIRM (do not assume):**
- **Which DRs** — only DELL19, or the full Yuanta DR list?
- **What fields** the daily report actually carries (price / NAV /
  premium-discount / FX / indicators / analyst view — which of these are real).
- **For whom** — is the output an investor-facing piece (article/factsheet), or
  P'Top's own working input that he then edits into a piece? This decides
  whether the AI-draft banner is enough or whether a human-approval gate is
  mandatory before anything leaves.
- **Cadence** — genuinely daily, and who triggers it.

## 2. THE EXISTING AWS SYSTEM

Per #124, verified against the live AWS account 2026-09-04:

- Complete, deployed, three-environment system **`dr-daily-report`** in AWS
  account `755283537543` (ap-southeast-1), Terraform-managed, ~21 Lambdas per
  env (dev · staging · prod). **Dev is designated source of truth**; the public
  GitHub repo of the same name (last push 2026-05-06) may be stale.
- Ingestion: `ticker-fetcher`, `ticker-scheduler`, `fund-data-sync`,
  `model-catalog-sync`, S3 data lake.
- Compute: `report-worker`, `pdf-worker`, `pattern-precompute`,
  `precompute-controller`, `precompute-consumer`, `quant-agent`.
- Query: `query-tool`, `schema-manager`, `get-report-list`, `get-ticker-list`,
  `static-api-generator`, **`sec-edgar-mcp-server`**.
- Delivery channels already built: **`line-bot`, `telegram-api`, `slack-bot`,
  `slack-notifier`** — credentials present in `doppler rag-chatbot-worktree/dev`.

**So the shape is NOT "rebuild in Karant."** The report already exists and runs.
The real choice is between wrapping/invoking it (b), reusing parts (d), and
letting P'Top hand Karant the output (the upload path). Rebuilding the
ingestion+compute pipeline inside Karant would be the most expensive answer and
buys nothing P'Top doesn't already have.

**Commercial constraint (from #124):** the code was built for Yuanta. Reuse
inside Karant *for the same client* is authorized; reuse elsewhere is not. Keep
DR machinery scoped to the Yuanta org.

## 3. FIT with Karant's spine

Karant is a document knowledge layer: **ingest (upload → NFC → segment →
chunk → embed) → answer (coverage gate → retrieve → generate → validate →
cite).** Every answer resolves to a page/clause/cell in a real file, or names
the file that is missing.

- **The daily DR report is a document.** If P'Top's AWS system already emits a
  `.pdf` / `.xlsx` / `.docx`, that file rides the existing free ingest path
  (text-layer PDF pages, xlsx, docx are all free; upload without limit). Then
  `/ask` answers over it with verbatim quotes and resolvable anchors, in EN or
  TH. **This is zero new build.**
- **Thai matters and Karant already handles it** — the AWS bot is Thai-language;
  Karant's ingest does `Intl.Segmenter('th')`, NFC-once, Thai-numeral folding.
  A raw Thai report dropped into a generic RAG loses ranking; Karant does not.
- **The answer contract protects P'Top from the worst failure:** if a DR fact
  isn't in the uploaded report, Karant says *silent* or *absent* and names what
  is missing, rather than inventing a number. For investor-facing content that
  is exactly the guardrail you want.
- **Watch `0061`:** any report **Karant generates** is Karant's own output and is
  **not citable as evidence**. So Karant can help P'Top *draft* a DR piece, but
  it must cite the AWS report / underlying documents as the source — never quote
  its own prior draft back as fact.
- **Channels (#122) overlap but are a separate build.** The AWS system's
  LINE/Telegram/Slack bots are a delivery capability Karant lacks (Karant's
  agent has only email today). Tempting, but do NOT fold channel work into the
  first DR deliverable — it widens scope and isn't needed to prove value.

**Smallest first deliverable (names the thing to do first):**
> A Yuanta project in Karant + P'Top uploads one day's DR report (whatever his
> AWS system emits) + he asks questions of it on `/ask` and gets cited EN/TH
> answers. If the file is a supported free format, no code is written. Deliver
> this, watch what the file contains, then decide whether (b)/(c)/(d) is worth
> building.

## 4. Candidate shapes, judged (from #124)

| shape | verdict |
|---|---|
| (a) Karant workflow-line with gates | Defer. Fits the spine but slowest; only justified once P'Top needs gated *publishing* of a DR piece, which he has not yet asked for. |
| (b) Harness calls the existing Lambdas | **Second step.** Right long-term shape for *fresh* data on demand; needs auth into AWS `755283537543` + P'Top's confirmation. Build after the upload path proves the content. |
| (c) MCP surface | Plausible — the system already ships `sec-edgar-mcp-server`, and Karant already has an MCP server (read-only tools). A DR MCP tool could expose the AWS `query-tool`/`get-report-list`. Attractive but still gated behind knowing what P'Top needs. |
| (d) Reuse pieces (ingestion + channel adapters), drop the rest | **First move, in its lightest form:** reuse the *output*, not the code — P'Top uploads the report. Reusing channel adapters is #122's problem, not this one's. |

## 5. THE MISSING INPUT — questions for P'Top (racing-Top seat, answer in Thai)

Ask before building anything past upload-and-ask:

1. **ตอนนี้ระบบ AWS ออก "รายงาน DR รายวัน" มาเป็นไฟล์อะไร** (PDF / Excel / ข้อความ
   ในบอท LINE) — และขอไฟล์ตัวอย่างของวันหนึ่งได้ไหม (เช่น DELL19)?
   *(What artifact does the AWS system actually emit today, and can he share one
   day's sample?)*
2. **บอท DR ที่อยากได้ ให้ช่วย "ร่างบทความ/factsheet สำหรับนักลงทุน"
   หรือให้เป็น "ข้อมูลตั้งต้นให้พี่ทอปเอาไปเขียนเอง"?**
   *(Is the bot to draft investor-facing content, or to feed P'Top's own
   writing? This decides whether a human-approval gate is mandatory.)*
3. **ระบบเดิมยังขาดอะไร ที่อยากให้ Karant เติม** — คือถ้ามันทำได้อยู่แล้ว
   Karant ควรเพิ่มมุมไหน (การถามตอบพร้อมอ้างอิงหน้า/ตาราง? สองภาษา? การรวมหลาย DR?)
   *(What does the existing system NOT do that Karant should add? — #124's own
   open question.)*
4. **ครอบคลุมกี่ตัว** — DELL19 ตัวเดียว หรือ DR ทั้งลิสต์ของ Yuanta และรายวันจริง
   ไหม ใครเป็นคนสั่งให้ออกรายงาน?
   *(How many DRs, truly daily, who triggers it.)*

---

### Cross-references
#124, #117, #122 (channels), #119 (computer-use), seat-casting note
(racing-Top = P'Top), `docs/record/recon-messaging-channels-2026-0904.md`.

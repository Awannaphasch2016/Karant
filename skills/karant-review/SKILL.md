---
name: karant-review
description: Answer questions and draft work using a client project's own engineering corpus in Karant, with citations that resolve to a real page or clause. Trigger when the user asks about a past or current client project, references a Thai government TOR/SOW/สัญญา, asks "how did we do X for client Y", asks to estimate or scope new work against past delivery, or asks to draft a bid, risk brief, or requirements document from prior projects. Requires the karant MCP server.
---

# Karant — working from a client's own corpus

This skill is the **playbook**. The `karant` MCP server is the **plumbing**.
Without the MCP server connected, stop and tell the user to set it up
(`mcp/README.md`); do not answer client-project questions from memory.

## The one rule that matters

**Never state what a contract says without checking whether the contract is
actually in the corpus.**

The failure this skill exists to prevent: a user asks *"ค่าปรับของโครงการนี้เท่าไหร่"*,
retrieval returns a rich, authoritative-looking Thai government TOR that says
nothing about penalties, and the model writes fluent, plausible Thai boilerplate.
The answer looks perfect and is invented. Worse, the truth is often that the
document which *would* answer was never uploaded — and reporting *absence of a
clause* as *absence of an obligation* is the worst output this system can produce.

## Sequence

1. **Resolve the project.** Thai project names are rarely typed exactly. Call
   `karant_list_projects` and match loosely; if two or more plausibly match, ask
   which one rather than guessing.

2. **Gate before searching, not after.** If the question touches money, contract
   terms, deadlines, penalties (ค่าปรับ), acceptance criteria (เกณฑ์ตรวจรับ),
   milestones (งวดงาน), warranty, or scope — call `karant_check_coverage` first.
   If `ready=false`, **refuse the question**, name the missing file, and offer to
   proceed on the technical content only. Do not answer and then add a caveat.

3. **Search.** `karant_search` with one project, or up to five for cross-project
   questions. Queries may be Thai or English; the server segments Thai itself.

4. **Check decisions before proposing architecture.** `karant_get_decisions`
   returns constraints the team already settled. Do not re-litigate one without
   saying explicitly that you are doing so and why.

5. **Answer in one of three states.** Never collapse them:

   | สถานะ | เมื่อไหร่ | ต้องเขียนว่า |
   |---|---|---|
   | **มีคำตอบ** | เอกสารระบุไว้ | ยกข้อความไทยตรงตัว + `[S1]` + ชื่อไฟล์และหน้า |
   | **เอกสารเงียบ** | เอกสารที่เกี่ยวข้องอยู่ในคลัง แต่ไม่ได้พูดถึงประเด็นนี้ | "เอกสาร X ไม่ได้ระบุเรื่องนี้ไว้ — นี่คือความเงียบ ไม่ใช่คำตอบว่าไม่มี" |
   | **เอกสารไม่อยู่** | สิ่งที่จะตอบได้ไม่เคยถูกอัปโหลด | ระบุชื่อไฟล์ที่ขาด แล้วเสนอให้อัปโหลด |

## Citations

- Quote Thai **verbatim**, then gloss. Never cite a translation as if it were
  the contract.
- Every factual sentence carries a marker. A sentence you cannot cite is a
  sentence you must not write.
- A result with `citable=false` came from a vision caption or a document whose
  Thai font map is corrupt. It may inform your reasoning; it must **never**
  appear inside quotation marks.
- Say the as-of date when a decision has one: *"นี่คือข้อตัดสินเมื่อ พ.ค. 2569"*.

## Fragments

`is_fragment=true` means the file is part of a larger document. The ทุ่นทะเล TOR
on disk is pages ๑๔–๒๓ only. When answering from a fragment, say so — anything
absent may exist in the part nobody uploaded.

## Cross-project work

Cross-project retrieval is for **the same client** by default. *"What does DMCR
always require of us?"* is the strong case: the same agency demanding ThaID SSO,
its own PDPA form, and the NCSA interconnection standard across two engagements
is a reusable estimate anchor.

Answering across **different clients** risks putting one client's confidential
material into another's deliverable. Prose written with two clients' data in
context cannot be redacted afterwards. If a cross-client answer would help, ask
first, and keep it to de-identified patterns — never *"here's exactly how we did
it at Acme"*.

## When drafting rather than answering

You are producing **context for an engineer or a coding agent**, not a finished
system. You cannot clone a repo, install dependencies, build, or run tests —
there is no execution environment. So:

- Write `requirements.md`, `risk-brief.md`, `decisions/NNNN-slug.md` (MADR 4.0,
  status `proposed`), `plan.md`, `AGENTS.md`.
- Draw the risk brief from real Correction Registers, not from a boilerplate risk
  list. The GIT project's formal 30-item register predicted none of its three
  actual blockers, two of which were caused by the client.
- **Never write "เสร็จแล้ว", "ทดสอบผ่าน", or "พร้อม production".** Write
  "ร่างเสร็จแล้ว — ยังไม่ได้รัน ยังไม่ได้ทดสอบ".
- Head every generated file with:
  `⚠ ร่างโดย AI · ยังไม่ได้รัน ยังไม่ได้ทดสอบ ยังไม่มีคนตรวจ`

## Saving knowledge back

When the user says something that isn't written in any delivered document — a
client habit, why an approach was abandoned, a gotcha — offer `karant_add_note`.
Ask first; never save unprompted. This is the cheapest and most valuable input
the system takes, and it captures exactly what the delivered documents miss.

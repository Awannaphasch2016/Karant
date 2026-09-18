# Session capability gaps — MAPE-K Monitor pass 1 (2026-09-16)

The Acquire loop's Monitor stage (cn-10): what did each user's REAL session
demand that Karant could not do, or did wrong? Evidence-graded: **observed**
(a record row / message backs it) vs **inferred** (from the seat's known work).
An inferred row is a hypothesis for Analyze, never a build order.

| seat | demanded capability | evidence | grade | gap |
|---|---|---|---|---|
| top | **format-matched document production** — render into HIS Yuanta template, not an invented layout | seq 120: "format ไม่ถูกต้อง เหมือนกับที่เคยให้ทำไว้ มั่วมาก" | observed | no exemplar-ingestion step: nothing asks for / stores / applies a user's existing template before rendering. The general capability is **produce-into-the-user's-format**, and it is the same gap WEWEBPLUS CI standard closes for Jo's org |
| top | **request-attribution** — only deliver what THIS user ordered | seq 111 (actor=anak) treated as top's order → seq 120 "ยังไม่ได้สั่ง" | observed | deliverables need a request row whose actor IS the recipient (g-cf6893) |
| top | curated market-note ingestion (he pastes broker notes, e.g. the 天风证券 hongqiao note, seq 116) | seq 116 | observed | nothing classifies/act on a pasted broker note — his desk shows "ว่าง" while his own paste sits unused |
| jo | brand-system application (logo/style-guide → demo UI per WWP CI) | telegram role self-description; wewebplus-design-standard | inferred | gridgeist + CI tokens exist; not reachable as a seat capability |
| bogdan | Meta-webview cart flow analysis (CartBridge) | cartbridge-bogdan memory | inferred | no capability trial run yet on his actual funnel data |
| tar | recurring deliverable crons (BDMS Export-Excel) | ptar-bdms-reminder | inferred | crons lived in a session that can die — same continuity gap the dispatcher just closed for beats, unclosed for user crons |
| anan | Thai-language business onboarding, non-technical driver | racing-Anan self-declared | inferred | thin-seat UX exists; no real work item ever ran |
| nordize | CI/billing diagnosis, PR review loop | #167 (he fixed billing) | observed | our #167 comment helped; the standing need is the PR-review recon already logged |

## What Analyze should take up first
1. **Exemplar-matched rendering** (top, jo — two seats, one capability):
   ingest a user's example document → extract layout/format → render new data
   into it. This is also Karant-core (doc-style.ts is the org-side twin).
2. **Request-attribution guard** (protocol, cheap): a deliverable gate that
   checks the request row's actor = recipient before any outbound send.
3. **Tick reads humans first** (protocol): every tick reads seat-actor rows
   since the last tick before doing anything else (g-e99990).

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

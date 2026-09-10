# Phantom member roster — mocked addresses, 2026-09-01

**Record.** The sponsor mocked these six addresses ("when it is required, I
will feed it to you then") so client-org member wiring can proceed without
waiting on real people. Per the phantom-human ruling these are **declared,
never disguised**: the domain says what they are, and a phantom may exercise
permissions but never originate binding judgment. Replace each line with the
real address when the sponsor supplies it; the role column is CL-2's suggested
default, sponsor-overridable.

| person | phantom address | org | suggested role |
|---|---|---|---|
| Robert | robert@phantom.karant.invalid | robert | manager |
| Bogdan | bogdan@phantom.karant.invalid | bogdan | manager |
| P'Tar | tar@phantom.karant.invalid | wewebplus | manager |
| P'Jojo | jojo@phantom.karant.invalid | wewebplus | senior |
| P'Kob | kob@phantom.karant.invalid | yuanta | manager |
| P'Top | top@phantom.karant.invalid | yuanta | senior |
| Pico | pico@phantom.karant.invalid | yuanta | **admin** (sponsor's word, 2026-09-02; id f1…07) |
| P'Pilat | pilat@phantom.karant.invalid | wewebplus | manager (added 2026-09-03 pre-demo, sponsor's word — detail-oriented on specification, sets project scope; id f1…08; role overridable) |

`.invalid` is the reserved TLD that can never resolve or receive mail — a
phantom address that cannot accidentally become an outreach.

**Provisioned 2026-09-01.** The earlier deferral (post-freeze or away from
demo data) was superseded by the sponsor's explicit ruling: *"mock it up for
now. only I and Nordize will actually use and try it."* All six phantoms now
exist as confirmed auth accounts in **karant-stage** (target verified by ref
comparison, `exdhpltvkxgimdgvzagv`), created directly over `DIRECT_URL` in one
transaction — additive inserts only, no migration touched:

- `auth.users` rows mirroring a real email signup's column shape
  (instance_id zeros, aud/role `authenticated`, bcrypt password,
  `email_confirmed_at` set, empty-string GoTrue tokens; `confirmed_at` is
  GENERATED and was omitted), plus matching `auth.identities` rows
  (provider `email`). `raw_user_meta_data` carries
  `{"phantom": true, "roster": "docs/record/phantom-roster-2026-0901.md"}` —
  declared, never disguised. User ids follow
  `f1000000-0000-4000-8000-00000000000N` (N = roster order).
- The `profiles` mirror populated via 0007's `auth_users_sync_profile`
  trigger (asserted inside the transaction: 6/6).
- `org_members` seated per the table above (robert/bogdan/tar/kob manager,
  jojo/top senior); `project_members` assigns jojo and top to their org's
  Intake project, since seniors see only assigned projects.

**Password:** one shared password for all six, stored as `PHANTOM_PASSWORD`
in Doppler project `ai-pilot`, config `dev`. Never written anywhere else.

**Verified 2026-09-01:** (a) membership re-queried joined to profiles — six
rows, each phantom in its roster org with its roster role; both
project_members rows present. (b) RLS impersonation using the
`scripts/rls-test.mjs` pattern (`set local role authenticated` + forged
`request.jwt.claims`, rolled back): as jojo@ (senior, wewebplus), `select
from projects` returned only the wewebplus Intake project and `select from
orgs` only the wewebplus org.

The remaining step from the old plan — the Decision-Surface routing demo
(CL-4) against these accounts — is still open.

---

## Real digital identities for reach-out (supplied by Anak 2026-09-03)

These are REAL email addresses for the reach-out channel — distinct from the
`.invalid` phantom LOGIN seats above (different use: emailing a person vs a
Karant test login). Do NOT auto-replace the phantom login accounts with these.
Sending to any of them is OUTWARD-FACING and stays behind the human consent
gate (agent prepares → Anak says yes → send); the only send done so far is a
self-test to Anak's own Gmail.

| person | nickname | real email | org | note |
|---|---|---|---|---|
| P'Tar | Pita / Wata | wattar@wewebplus.com | wewebplus | board director |
| P'Jo (Jojo) | Nattapon | natthapon.k@wewebplus.com | wewebplus | board director; created the recurring "WWP AI Enterprise (Onsite)" weekly Thu 10:00–11:00 Google Meet |
| P'Kob | Quan / Visarut | Visarut.P@yuanta.co.th | yuanta | Visarut Pugdeepunt — **note only, ping NEXT time, do not send now** (Anak 2026-09-03) |

P'Pilat's real email is not yet supplied (the calendar screenshot showed only
P'Tar + P'Jo; the invite named "P'Tar, Jojo, Terng").

**Identity correction + first direct reach-out (2026-09-03 ~22:45 BKK):**
Anak confirmed **GitHub `k0b126` (the HFT repo author) = P'Kob** (Visarut
"Quan" Pugdeepunt, Visarut.P@yuanta.co.th) — the earlier note "Pico ≠ P'Kob"
was the agent's wrong inference; "Pico" as a separate person is now doubtful
(treat k0b126/HFT work as P'Kob's unless Anak says otherwise). First
agent-sent third-party email went to him (HFT issues reminder, Gmail id
1a067fc32bd09ef0), under the per-send gate — Anak approved recipient+content
explicitly. Click-tracking rung was proven the same evening (Anak's own click
logged: anak-test-02, iPhone, 15:32Z).

## Name-accent registry — corrections (2026-09-04, Anak)

Outward reach resolves through the WRITTEN name, never the agent's accent.
- **"Pico" = my accent for P'Kob.** Written name: **P'Kob**. The "Pico project" = P'Kob's (HFT / yuanta-quant). Seat: racing-Kob. NEVER reach out as "Pico".
- **P'Bank → address confirmed by Anak: Charnwit.T@yuanta.co.th.** DISCREPANCY held open: the email display name is "Charnwit Teekawatthanathikul (Quan)" — nickname shown is *Quan*, Anak refers to him as *P'Bank*. Salutation NOT resolved; asked Anak before sending. Address is trusted (Anak gave it); the greeting word is not yet.

## Two-Quan disambiguation (2026-09-04, Anak confirmed)

Two DIFFERENT Yuanta people share the nickname "Quan" — do not conflate:
- **P'Bank** = Charnwit Teekawatthanathikul (Quan) = **Charnwit.T@yuanta.co.th**.
  Alignment email (Pico-first/Vietnam) sent here 2026-09-04 — CONFIRMED correct by Anak.
- **P'Top / Peteop** = Chetathorn Songmuang (Quan) = **Chetathorn.S@yuanta.co.th**.
  = the racing-Top seat driver (self-declared พี่ทอป), and the DR requester.
  ("Peteop" and "JR Thornton" are Anak's/agent's accent renderings of P'Top / Chetathorn.)
Salutation: address as Anak names them — P'Bank, P'Top.

## Different Gravy — Bogdan (2026-09-04)

- **Org:** Different Gravy · orgId `4d58df51-2676-47f6-ad9e-a5ddecb6e457` (karant-stage)
- **Owner identity:** Bogdan — marketing, **media buyer specialist**
- **Karant account:** `anakwannaphaschaiyong+differentgravy-bogdan@gmail.com`
- **Onboarded:** 2026-09-04, at Bogdan's own request for a seat. Also on the
  Vibe Coding invite roster (#121, later round).
- **Why he matters to the roadmap:** the first org whose owner is a *media
  buyer* — the closest real user to the cohort/Meta-Ads funnel work
  ([[meta-ad-pipeline-reminder]]), so his usage is the best early signal for
  whether Karant serves marketing workflows at all.

## Wewebplus — Nordize (2026-09-05)

- **Org:** wewebplus · orgId `ac26457b-b226-44e1-a1c8-8f16054bd43e` (karant-stage)
- **Identity:** Nordize — Panupong Wongsupa, driver of the racing-Nordize seat
- **Karant account:** `anakwannaphaschaiyong+wewebplus-nordize@gmail.com`
  (uid `8cbec2ab-b1a0-4113-a423-11f1d5f25f38`), role **manager**
- **Onboarded:** 2026-09-05, at Nordize's own request from his seat, per the
  phantom-provisioning shape (additive transaction over `DIRECT_URL`;
  profiles trigger and org_members insert asserted before commit). Password
  is the shared `PHANTOM_PASSWORD` (Doppler ai-pilot/dev).
- **Verified:** GoTrue `signInWithPassword` succeeded the same minute, and a
  recovery email from `noreply@mail.app.supabase.io` was confirmed DELIVERED
  to the address (Gmail thread `1a06ff749b216fd2`, 05:07Z) — the first
  proven Karant→user email round-trip for a seat driver.
- **Note:** the `+` alias delivers into Anak's inbox — emailing Nordize's
  real inbox is a separate, outward-facing act behind the per-send gate.

## Reach Global Media — the robert org, renamed (2026-09-05)

- **Org:** Reach Global Media · orgId `a1000000-0000-4000-8000-000000000001`
  (karant-stage, target verified by ref comparison, `exdhpltvkxgimdgvzagv`)
- **What happened:** #123 step 2 ("bootstrap the Reach Global Media org before
  ingest"). Audit showed the placeholder org `robert` (name "Robert", slug
  `robert`) already carried everything #123 asks for — Anak as owner
  (`anakwannaphaschaiyong@gmail.com`), the robert phantom
  (`robert@phantom.karant.invalid`, uid `f1…01`) seated manager, and an
  Intake project (`c1000000-0000-4000-8000-000000000001`) — with zero
  documents and zero usage_ledger rows. The smaller correct move was a
  RENAME, not a new org: one `UPDATE` over `DIRECT_URL` in a transaction,
  preconditions checked (no org holds slug `reachglobal`; no pending
  `org_join_requests` reference slug `robert`), asserted before commit
  (name+slug landed; membership still exactly 2; Intake project intact).
  No migration touched, no policy changed.
- **Now reads:** name **Reach Global Media**, slug **reachglobal**, plan
  trial, `monthly_usd_cap` 50.00. `ai_settings`: none — like every client
  org except test-org; defaults apply until a per-org model choice is made.
- **Verified 2026-09-05** (rls-test.mjs pattern, `set local role
  authenticated` + forged `request.jwt.claims`, rolled back): as robert@
  (manager), `orgs` returns exactly the renamed org and `projects` exactly
  Intake; as jojo@ (wewebplus senior), `orgs` returns only wewebplus and
  the reachglobal org id counts 0 — cross-tenant isolation holds.
- **Spend caps (same day, second additive transaction):** reachglobal had no
  `spend_caps` rows, and `spend_gate` treats that as `no_cap_configured` =
  allowed — `orgs.monthly_usd_cap` is enforced nowhere. Inserted two
  project-scoped rows on Intake mirroring test-org's ingest shape:
  `ocr_page` $2.50 and `vision_image` $0.60, asserted (2/2) before commit.
- **Still open:** the ingest itself (handwritten-note photos, the paid OCR
  path) waits on Anak supplying the pages — #123 steps 1 and 3. Photos must
  arrive as a PDF: raw `.jpg`/`.png` uploads throw `UnsupportedFile` in
  `src/lib/ingest/extract.ts` despite `file-types.ts` claiming ready, and
  OCR runs only via `scripts/s4-ocr-run.mts`, org-unselectable.

## Golden Onnut — P'Ple (2026-09-06)

- **Org:** Golden Onnut · orgId `6edfbe6e-88c2-410d-b7c9-54b6ab60fd94` · slug `golden-onnut` (karant-stage)
- **Identity:** พี่เปิ้ล / P'Ple — manager of Golden On-nut Apartment (474 On-nut Soi 8,
  Sukhumvit 77, Bangkok; LINE OA `@goldenonnut`; goldenonnut@gmail.com). The client
  behind #141's LINE lead-conversion bot.
- **Karant account:** `anakwannaphaschaiyong+goldenonnut-ple@gmail.com`
  (uid `e8a65f31-de37-4a5d-82a7-e90b3264cb38`), role **manager**, shared `PHANTOM_PASSWORD`
- **Onboarded:** 2026-09-06 at Anak's instruction. NOTE the mechanism differed from
  every earlier row: outbound 5432/6543 have been BLOCKED at the network layer since
  the 2026-09-06 machine restart, so this row was written via the Supabase
  **Management API `/database/query` over 443** (the `db:types` door) — same additive
  transaction shape, asserts inside a DO block (profiles trigger fired; org_members
  row_count = 1), verified by re-query in the same call.
- **Seat:** `racing-Ple` RESERVED, not yet claimed — registered when a session renames
  itself and its driver self-declares, per seat protocol. Driver speaks Thai.

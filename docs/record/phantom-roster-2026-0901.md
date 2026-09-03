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

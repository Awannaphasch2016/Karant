⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

# Survey / form tooling for the 6-seat harness debrief

**Record**, dated **2026-09-04**. Written by an agent from vendor pricing and
developer documentation fetched this day, plus one *live capability probe* that
was actually run (§5.1 — the only thing in this document that was executed).
Access date for every citation is **2026-09-04** unless the source itself
carries a different date. No form was created, no link was sent, no respondent
was contacted.

**Question:** what tool should Anak email to ~6–7 people who each drove a Karant
harness seat today, so that answering is cheap on a phone, Thai renders, and
**each answer lands as a separate machine-readable record** the agent can log
per-user into `docs/record/`?

---

## 0. Two corrections to the brief, made out loud

Both change the recommendation, so they go first.

### 0.1 Anak is on a **consumer Google account**, not Google Workspace

The brief says "deep in Google Workspace already". The evidence says otherwise.
A Drive listing run today (§5.1) returns files whose owner is
`anakwannaphaschaiyong@gmail.com` — a `@gmail.com` identity, not a Workspace
domain. Two consequences, pulling in opposite directions:

- **Good for this survey.** A Google Form created by a `@gmail.com` account
  defaults to *not* collecting email addresses and *not* requiring sign-in,
  whereas a Workspace-created form defaults to restricting responses to the
  organisation and collecting the verified email of every responder
  ([Qualtir](https://qualtir.com/blog/are-google-forms-anonymous),
  [Doc2Form](https://doc2form.dev/blog/can-google-forms-be-anonymous/), both
  accessed 2026-09-04 — secondary sources; **verify the setting on the form
  itself before sending**, do not trust the default). The anonymous default is
  the one this survey wants.
- **Bad for server-to-server automation.** Google's server-to-server path for
  user data is a service account with **domain-wide delegation**, and DWD is
  configured in the Workspace *admin console*
  ([Google Workspace Admin Help](https://support.google.com/a/answer/162106?hl=en),
  accessed 2026-09-04). A consumer Gmail account has no admin console, so
  **there is no service-account route to Anak's Forms or Sheets.** Any Forms API
  or Sheets API access would have to be an interactive OAuth user consent flow
  with a refresh token Anak grants and Doppler holds.

That second point looks like a blocker for "the agent must read the responses".
It is not, because of §5.1.

### 0.2 "Anonymous" is a promise that cannot be kept at n=6

This is the load-bearing finding of the document and it is discussed properly in
§6. Short version: with 6–7 respondents, one of whom is Anak's father and two of
whom write in English, a free-text answer plus a "which seat did you drive"
question identifies almost everyone. Offering *anonymity* here is offering
something the mechanism does not deliver. **Offer confidentiality instead** — a
promise that is deliverable, and that the respondent can check.

---

## 1. The hard requirements, restated as a filter

| # | Requirement | Kills a tool if |
|---|---|---|
| R1 | Free at n≈7 today, with headroom to re-run monthly | monthly response cap < ~50, or the cap resets in a way that loses data |
| R2 | Thai text renders correctly; Thai UI chrome (buttons, "Submit") available | form chrome is English-only, or Thai breaks |
| R3 | Good on a phone, opened from a LINE or email link | multi-column desktop layout, heavy JS, login wall |
| R4 | Can be answered **without an account and without signing in** | sign-in required |
| R5 | **The agent can read responses programmatically**, today, without a week of credential work | no API, no export, or export gated behind a threshold/paid tier |
| R6 | Setup measured in minutes, by one person, from a phone or laptop | requires provisioning, review queues, or a public HTTPS endpoint |

R6 matters more than it looks. The agent runs in a GitHub Codespace whose
forwarded HTTPS port dies on sleep (recorded in
`docs/record/recon-messaging-line-source-2026-0904.md`), so **anything requiring
a webhook receiver is out** — polling or export only.

---

## 2. Tool-by-tool

### 2.1 Google Forms — **RECOMMENDED (#1)**

| Axis | Finding |
|---|---|
| Cost / cap | Free. No published response cap. |
| Thai | Full Thai interface locale; Thai content renders natively (Google's own product localisation). |
| Mobile | Responsive, no app, no login. Plain-looking — all questions on one page unless you add sections. |
| Anonymous | **Yes on a consumer account** — "Collect email addresses" has three modes (Off / Responder input / Verified); Off is the consumer default ([Qualtir](https://qualtir.com/blog/are-google-forms-anonymous), [Doc2Form](https://doc2form.dev/blog/turn-off-email-collection-google-forms/), accessed 2026-09-04). |
| Agent read | **Three routes, in order of setup cost — see §5.** The cheapest requires *zero* new credentials and was PROVED today. |
| Export | Linked Google Sheet (live, one row per response), plus CSV download. |
| Setup | ~15 min for a 8-question bilingual form. |

The Forms REST API exists —
`GET https://forms.googleapis.com/v1/forms/{formId}/responses`, scoped
`forms.responses.readonly` / `drive.file` / `drive`
([Google Forms API reference](https://developers.google.com/workspace/forms/api/reference/rest/v1/forms.responses/list),
accessed 2026-09-04) — but see §0.1: it needs an OAuth user grant, not a service
account, on this account. **It is the third-best route, not the first.**

### 2.2 Tally — **RECOMMENDED (#2), best mobile UX**

| Axis | Finding |
|---|---|
| Cost / cap | Free plan: unlimited forms **and unlimited submissions** under fair-use — "99% of Tally's features are available to all users for free and without limits" ([Tally plans](https://tally.so/help/plans-and-pricing), accessed 2026-09-04). Pro $29/mo removes branding; Business $89/mo. |
| Thai | Unicode content renders; form chrome is English by default (Tally's own UI is not a Thai-localised product). Question text you write in Thai is fine; the "Submit" button and validation messages are the gap. |
| Mobile | **The best of the set.** Notion-like, one clean column, large tap targets, no login. |
| Anonymous | Yes — no sign-in, no email captured unless you add an email field. |
| Agent read | **REST API, free on all plans.** `GET https://api.tally.so/forms/{formId}/submissions`, `Authorization: Bearer tly-…`, 100 req/min ([Tally API help](https://tally.so/help/api) + [Tally developer docs](https://developers.tally.so/documentation/fetching-form-submissions), accessed 2026-09-04). Webhooks also exist but need a public endpoint — not usable here (§1, R6). |
| Export | JSON via API; CSV; Google Sheets integration. |
| Setup | ~10 min. Anak must create an API key and put it in Doppler for the agent to poll. |

**Why it is #2 and not #1:** it is strictly better on mobile polish and strictly
worse on two things that matter more — Thai chrome, and the fact that reading it
needs a new secret that does not exist yet. See §5.1.

### 2.3 Fillout

Free plan: **1,000 responses/month**, unlimited forms and seats
([Fillout pricing](https://www.fillout.com/pricing), accessed 2026-09-04);
paid from $15/mo. REST API at `https://api.fillout.com/v1/api`, Bearer key
`sk_prod_…`, `GET /forms/{formId}/submissions`, **available on all plans
including free** ([Fillout REST API help](https://www.fillout.com/help/fillout-rest-api),
accessed 2026-09-04 — reached via search summary; the direct help URL
`/help/api` 404s). Good mobile, anonymous by default. English chrome.
**Functionally a tie with Tally**; no reason to prefer it, and one fewer public
data point on Thai rendering. Keep as the fallback if Tally's fair-use policy
ever bites.

### 2.4 Typeform — **rejected**

Free plan is capped at **100 responses/month**; Basic $28/mo also 100/mo; Plus
$56/mo for 1,000 ([Typeform pricing](https://www.typeform.com/pricing/),
accessed 2026-09-04). The cap is survivable at n=7. The problem is that Typeform
buys you conversational one-question-at-a-time UX **which Tally gives away
free**, and everything else (logic, integrations) climbs the price ladder fast.
No Thai UI advantage. There is no scenario in this brief where Typeform wins.

### 2.5 Jotform — **rejected**

Starter (free): 5 forms, **100 monthly submissions, 500 total submission
storage**, 100 MB uploads, Jotform branding not removable
([Jotform pricing](https://www.jotform.com/pricing/), accessed 2026-09-04).
Paid from $39/mo — the steepest first step of the set. Full REST API with an
API key. It would work at n=7. It offers nothing the top two don't, and its
forms are the least pleasant of the set on a phone.

### 2.6 Airtable Forms — **rejected, and the reason is specific**

Free plan: **1,000 records per base, 1 GB attachments per base, 5
editor/creator seats, 2 weeks revision history — and 1,000 API calls per
workspace per month**; form branding cannot be removed below Team ($20/user/mo)
([Airtable plans](https://support.airtable.com/docs/airtable-plans), accessed
2026-09-04).

The **1,000 API calls per workspace per month** is the disqualifier, and it is
easy to miss. A poll-every-few-minutes agent loop burns that budget in days, on
a *workspace-wide* counter shared with anything else Anak puts in Airtable. A
tool whose free tier meters the exact thing the agent must do is the wrong
substrate for an agent-read workflow.

### 2.7 Plain email with numbered questions — **the baseline, and it wins in one case**

Zero setup, zero accounts, works for the least technical respondent, and — in
*this* harness specifically — it is **not** unreadable by the agent: a Gmail
connector is available in this session, so replies can be searched and read
programmatically. That is a real point in its favour and the brief was right to
demand it be taken seriously.

It still loses here, on three counts:

1. **It is not structured.** Six people will answer six different subsets in six
   different shapes; the multiple-choice question comes back as prose. Every
   answer then needs an LLM extraction pass before it can be logged, and that
   pass is where a "why did you stop" gets softened or mis-bucketed. The brief's
   own framing — "not prose buried in reply emails" — is exactly this failure.
2. **It destroys the anonymity option entirely.** Every reply is signed by the
   From: header. Given §6, this is the single largest cost.
3. **Reply rate.** A reply-to-email ask is a *writing* task; a form link is a
   *tapping* task. At n=7 with mobile-first Thai respondents, the tapping task
   wins.

**Where it wins:** as the **fallback for the one or two people who don't click
the link within 48 hours**. Send those people the same questions inline, numbered,
in Thai, and accept the loss of structure for those responses. Do not make it the
primary instrument.

### 2.8 LINE-native survey (LINE Official Account) — **rejected, twice over**

LINE OA does have a first-party Surveys feature — "Surveys let you gather the
opinions of LINE users for valuable feedback… can be attached to broadcasts,
LINE VOOM posts, automated messages"; satisfaction/NPS surveys are creatable
only in the web LINE Official Account Manager, not the app
([LINE TH Official Account Help Center — Surveys](https://help2.line.me/official_account_th/web/categoryId/200000079/3/pc?lang=en),
accessed 2026-09-04).

Two independent disqualifiers:

1. **Export is threshold-gated.** Per search summary of LINE's own help
   material, survey results can be downloaded as an Excel file **only if the
   number of responses exceeds 25**. At n=7 the agent would have *no* export
   path at all — the responses would be visible in a console and nowhere else.
   *(Secondary-sourced: this came from a search summary, not a page WebFetch
   could read directly. Re-verify before relying on it — but note that at n=7
   even a 10-response threshold would disqualify it.)*
2. **Provisioning latency.** Creating a LINE Official Account requires an
   application review, stated at roughly **10 business days** for Thailand
   (recorded, with the same secondary-source caveat, in
   `docs/record/recon-messaging-line-source-2026-0904.md`). The survey needs to
   go out today.

**But the distribution insight survives the rejection.** The right move is a
**Google Form link *sent through LINE***. Thai respondents get the channel they
actually read; the agent gets a structured, exportable store. Do not confuse
"where the message arrives" with "where the answer is stored".

### 2.9 ZWIZ.AI — Thai-market alternative, noted and not recommended

Bangkok-built (Robolingo Co., Ltd.), Thai-first interface and support, LINE OA /
Facebook / TikTok chatbot platform with an explicit **Bot Survey** product
([ZWIZ.AI](https://zwiz.ai/en), [ZWIZ Bot Survey](https://zwiz.ai/en/businessType/Bot%20Survey),
accessed 2026-09-04); pricing reported from **THB 500/month**
([software-listing.com](https://software-listing.com/tools/zwiz-ai), accessed
2026-09-04 — secondary source).

This is the honest answer to "is there a Thai-market tool that would out-convert
a Western form": **yes, one exists, and it is the wrong size for this job.** It
is a paid chatbot platform sitting on top of a LINE OA Anak does not have (§2.8,
disqualifier 2). It is worth remembering the day Karant needs to survey 500 Thai
SME users through LINE. It is not worth it for seven people this week.

### 2.10 Summary table

| Tool | Free cap | Thai chrome | Mobile | Anon | Agent read (API + auth) | Setup |
|---|---|---|---|---|---|---|
| **Google Forms** | none published | **native TH locale** | good | **yes (consumer default)** | **Drive connector — no new creds (§5.1)**; Sheets API; Forms API (OAuth user, no SA) | 15 min |
| **Tally** | unlimited (fair use) | EN chrome, TH content fine | **best** | yes | `api.tally.so` · Bearer `tly-…` · free tier | 10 min + key |
| Fillout | 1,000/mo | EN chrome | very good | yes | `api.fillout.com/v1/api` · Bearer `sk_prod_…` · free tier | 10 min + key |
| Typeform | 100/mo | EN chrome | very good | yes | REST + PAT | 15 min |
| Jotform | 100/mo, 500 total | EN chrome | fair | yes | REST + API key | 15 min |
| Airtable Forms | 1,000 rec/base; **1,000 API calls/workspace/mo** | EN chrome | fair | yes | REST + PAT — **metered** | 20 min |
| Plain email | n/a | n/a | n/a | **no** | Gmail connector, unstructured | 0 min |
| LINE OA Survey | n/a | **native TH** | native | pseudonymous | **export needs >25 responses** | **~10 business days** |
| ZWIZ.AI | THB 500/mo | **native TH** | native | pseudonymous | platform | days + LINE OA |

---

## 3. Ranked recommendation

1. **Google Forms** — because of one fact nothing else can match today (§5.1).
2. **Tally** — if mobile polish beats everything, and Anak will create an API key.
3. **Fillout** — same shape as Tally, kept as the alternate.
4. **Plain numbered email** — as the *48-hour fallback* for non-clickers only.
5. Typeform / Jotform — would work, win at nothing.
6. Airtable Forms — the free API meter is aimed at the thing the agent must do.
7. LINE OA Survey / ZWIZ.AI — right country, wrong scale, and both need a LINE
   OA that does not exist yet.

---

## 4. What Anak does vs. what the agent does (Google Forms, #1)

**Anak — HUMAN-only, ~15 minutes, laptop recommended:**

1. Open `forms.google.com` signed in as `anakwannaphaschaiyong@gmail.com`.
   Blank form. *(HUMAN — account-owned UI.)*
2. **Settings → Responses → confirm "Collect email addresses" is `Off`.** Do not
   assume the default; look at it. This is the single setting the whole
   anonymity argument rests on. *(HUMAN.)*
3. In the same tab, confirm **"Limit to 1 response" is OFF** — it forces
   sign-in. And **"Edit after submit" ON**, so someone who softens an answer can
   go back and harden it. *(HUMAN.)*
4. Paste the questions from §7. Set types: Q1 multiple choice, Q2 multiple
   choice, Q3 checkboxes, Q4 paragraph, Q5 checkboxes + "Other", Q6 paragraph,
   Q7 short answer (**not required**). *(HUMAN — or the agent can draft an Apps
   Script / Forms-API payload for Anak to run, but at 8 questions that is more
   work than typing them.)*
5. **Responses tab → "Link to Sheets" → create a new spreadsheet.** Name it
   something findable, e.g. `Karant harness debrief — responses 2026-09`.
   *(HUMAN. This step is what makes §5.1 work — without the linked sheet the
   agent has no zero-credential read path.)*
6. Send → copy link → shorten if you like → **paste it into the LINE thread and
   the email**. *(HUMAN.)*
7. Write the confidentiality sentence from §6.3 **in the message body, not only
   in the form.** *(HUMAN — it is a promise from a person, and it is worth less
   coming from a form header.)*

**The agent — can do without Anak:**

- Draft the bilingual question text (§7) and the covering message in TH and EN.
- Once the sheet exists, **find it and read it** (§5.1) — no credential.
- Diff each poll against the last, and write one `docs/record/` entry per new
  response, plus a `gaps.jsonl` line per named absence.
- Chase: draft the 48-hour follow-up, and draft the plain-email fallback for
  non-clickers (§2.7).

**The agent cannot:** create the form on Anak's account, send the LINE message,
or make the confidentiality promise. All three are his.

---

## 5. How the agent reads the responses back

### 5.1 Route A — the Google Drive connector. **Zero new credentials. PROVED TODAY.**

This is the finding that decides the ranking, and it is the one thing in this
document that was actually run rather than read.

A Google Drive MCP connector is already authorised in this harness against
`anakwannaphaschaiyong@gmail.com`. Two calls were executed on 2026-09-04:

- `search_files` with
  `mimeType = 'application/vnd.google-apps.spreadsheet' and owner = 'me'` —
  returned Anak's spreadsheets with ids, titles, `modifiedTime` and owner.
- `read_file_content` on file id
  `10FDBvbAuy9ae032NrAj9s_cA5dLEkg1Tn3kjm_rnpiU`
  ("AI Use Case Survey-Scenario Requirements") — returned the sheet's **full
  cell content as a markdown table**, including multi-line Thai-capable text
  fields and merged-cell headers.

So: **the moment Anak links the form to a Sheet, the agent can already read
every response, per row, with no OAuth flow, no service account, no API key, no
Doppler secret, and no Workspace admin console.** Given §0.1 — where the
service-account route is *unavailable* on a consumer account — this is not
merely the convenient route, it is the only one that costs nothing.

Two honest limits on it:

- The connector returns a **rendered text representation** whose format the tool
  documentation explicitly says may change; it is not a stable typed API. Parse
  defensively, and key each response on the timestamp column rather than row
  order.
- It is **poll-only** and it reads *the sheet*, not the form. A question renamed
  in the form changes a column header in the sheet. Log the header row with each
  poll so a rename is visible rather than silently re-bucketed.

The agent read path, concretely, per poll:

```
search_files: title contains 'Karant harness debrief' and mimeType = 'application/vnd.google-apps.spreadsheet'
  -> fileId
read_file_content(fileId)
  -> markdown table; row 1 = headers, rows 2..n = one response each
diff against the last logged timestamp -> write new rows to docs/record/
```

### 5.2 Route B — Google Sheets API v4 / Forms API v1

`GET https://sheets.googleapis.com/v4/spreadsheets/{id}/values/{range}`, or
`GET https://forms.googleapis.com/v1/forms/{formId}/responses` with scope
`https://www.googleapis.com/auth/forms.responses.readonly`
([Forms API reference](https://developers.google.com/workspace/forms/api/reference/rest/v1/forms.responses/list),
accessed 2026-09-04). Stable typed JSON, and the right answer *eventually*.

**Blocked-ish today:** on a consumer account this needs an interactive OAuth
consent by Anak producing a refresh token, stored in Doppler. That is maybe 30
minutes of his time — spend it when this becomes a recurring monthly pulse, not
for the first send.

### 5.3 Route C — CSV export

`File → Download → CSV` from the Sheet, or the Forms "Download responses" button;
commit the CSV under `docs/record/`. Manual, but it is the audit trail: it is a
file, and a file can say what it contains. Worth doing **once, at the end**, so
the analysis has an immutable source.

### 5.4 If Tally is chosen instead (#2)

```
curl -sS 'https://api.tally.so/forms/<formId>/submissions?page=1' \
  -H 'Authorization: Bearer tly-XXXX' -H 'Content-Type: application/json'
```
JSON with `questions[]`, `submissions[]`, and `page`/`limit`/`hasMore`
pagination; 100 requests/minute
([Tally developer docs](https://developers.tally.so/documentation/fetching-form-submissions),
accessed 2026-09-04). Anak creates the key in Tally account settings; it goes in
Doppler (`ai-pilot/dev`) as e.g. `TALLY_API_TOKEN`; **never in `.env.local`
committed, never `NEXT_PUBLIC_`**.

---

## 6. The anonymity trade-off, and the call

### 6.1 The two pressures, stated plainly

- **For anonymity.** The survey's most valuable question is "you stopped using
  it — why?". Thai participation norms make a *critical, attributed* answer to a
  *founder* expensive: *kreng jai* and high power distance produce documented
  reluctance to question or contradict an authority figure, and silence is used
  deliberately to preserve harmony and face — the asker's as much as the
  answerer's (`docs/record/recon-community-activation-2026-0904.md` §(c), citing
  [EJ1111356](https://files.eric.ed.gov/fulltext/EJ1111356.pdf),
  ["We Participate, Silently"](https://www.researchgate.net/publication/352815289),
  and ["Hierarchy, Kreng Jai and Feedback"](https://www.researchgate.net/publication/345991467)).
  Five of seven respondents are Thai, and one of them is Anak's father — the
  power-distance argument is *stronger* there, not weaker.
- **Against anonymity.** Anak wants per-user follow-up. An unattributed "the UI
  confused me" cannot be chased, and chasing is where the actual product
  learning happens.

### 6.2 Why the usual compromise does not work here

The standard move is "anonymous form, optional name field". At n=6–7 that
compromise **is a fiction**, and this is the part that must not be glossed:

- Q1 asks which seat you drove. There are seven seats and seven people.
- Two respondents (Bogdan, Nordize) will answer in English and five in Thai.
- Free-text prose at n=7 is a fingerprint.

Anak will be able to infer the author of most responses. **A promise of
anonymity that the mechanism does not deliver is a lie told to the exact people
whose trust the survey exists to measure** — and it is the same failure class
this repo names elsewhere: claiming a property you have not verified.

### 6.3 The call

**Do not offer anonymity. Offer confidentiality, and make the attribution
optional and last.** Concretely:

1. **Email collection OFF.** No sign-in. The form captures nothing the
   respondent did not type. This is real and checkable.
2. **The name field is Q7 — last, after the critical question, and explicitly
   optional.** Order is the mechanism: by the time a respondent decides whether
   to sign, the honest answer to Q5 is already typed. People rarely go back and
   soften.
3. **State the promise in the respondent's own terms, in the covering message,
   from Anak personally:**

   > *ไม่ต้องใส่ชื่อครับ ผมอ่านคำตอบเองคนเดียว และจะไม่เอาไปอ้างชื่อใครกับใครทั้งนั้น
   > ถ้าอยากให้ผมตามไปคุยต่อ ค่อยใส่ชื่อในข้อสุดท้ายก็ได้ครับ*
   >
   > "You don't have to put your name. I read these myself, and I won't quote
   > anyone by name to anyone. If you want me to follow up with you, put your
   > name in the last question."

   Note what it does **not** say: it does not say "anonymous", and it does not
   say "I won't be able to tell who you are". Both would be false.
4. **Accept the trade, and understand which way it cuts.** Anak loses guaranteed
   attribution on perhaps one or two responses. Those one or two are precisely
   the people uncomfortable enough to withhold their name — which is to say,
   **the people whose honest answer he did not previously have at all.** The
   respondents who sign were always going to give him a usable answer. So the
   trade buys the answers he is missing at the price of the answers he already
   has. Take it.
5. **Follow-up runs on a separate channel, not on the form.** For anyone who
   signs: a 1:1 LINE DM, never a group post — the same
   `recon-community-activation` finding says a public WH-question from the
   founder is a *higher*-cost ask for a Thai member, and DM over channel is the
   documented mitigation.

---

## 7. The survey — draft

Design constraints applied: **8 questions, target 4 minutes**; easiest first,
most sensitive second-from-last, optional identity last; every question
answerable by tapping except two; Thai first because Thai speakers are the
majority, English beneath in the same question block so one form serves both.

> **Header (both languages, on the form):**
>
> **แบบสอบถามสั้น ๆ เรื่อง Karant — ประมาณ 4 นาที**
> ไม่ต้องล็อกอิน ไม่ต้องใส่ชื่อ (ใส่หรือไม่ใส่ก็ได้ ข้อสุดท้าย)
>
> **A short survey about Karant — about 4 minutes.**
> No sign-in. No name required (the last question is optional).

---

**Q1 — วันนี้คุณใช้ที่นั่งไหน / Which seat did you drive today?**
*Multiple choice, one answer.*

- ` ` (seat names filled in by Anak — one option per seat)
- จำไม่ได้ / ไม่แน่ใจ — Don't remember / not sure

---

**Q2 — วันนี้ทำสิ่งที่ตั้งใจไว้สำเร็จไหม / Did you finish what you sat down to do?**
*Multiple choice, one answer.*

- เสร็จ — Yes, finished it
- เสร็จบางส่วน — Partly
- ไม่เสร็จ — No
- ไม่ได้ตั้งใจจะทำอะไรเป็นเรื่องเป็นราว แค่ลองดู — I wasn't trying to finish anything, just trying it out

---

**Q3 — งานแบบไหนที่ AI ทำให้ได้ โดยที่คุณเป็นคนอนุมัติ (เลือกได้หลายข้อ) / Which of these could an AI do for you, with you approving the result? (tick all that apply)**
*Checkboxes.*

- ร่างอีเมล / ข้อความตอบลูกค้า — Draft emails or replies to clients
- สรุปเอกสารยาว ๆ ให้สั้นลง — Summarise long documents
- หาข้อมูลในเอกสารว่าเรื่องนี้อยู่หน้าไหน ข้อไหน — Find where in a document something is stated
- ร่างเอกสารตาม TOR / ข้อกำหนด — Draft a document against a TOR or spec
- เขียนหรือแก้โค้ด — Write or fix code
- ตรวจงานที่คนอื่นทำ แล้วบอกว่าตรงไหนน่าจะผิด — Review someone's work and flag what looks wrong
- กรอกฟอร์ม / ทำรายงานประจำที่ต้องทำซ้ำ ๆ — Fill in routine forms or recurring reports
- ไม่มีข้อไหนเลย — None of these

---

**Q4 — วันทำงานปกติของคุณ ทำอะไรบ้าง เล่าสั้น ๆ ได้ไหมครับ / In a couple of sentences, what does a normal working day look like for you?**
*Paragraph. Not required.*
เขียนภาษาไทยหรืออังกฤษก็ได้ — Thai or English, whichever is easier.

---

**Q5 — ถ้าคุณเลิกใช้ไปแล้ว หรือใช้น้อยลง เพราะอะไรครับ (เลือกได้หลายข้อ) / If you stopped using it, or use it less than you expected — why? (tick all that apply)**
*Checkboxes, with "Other".*

- มันพัง / ใช้แล้วไม่ได้ผล — It broke, or didn't work
- ใช้ ChatGPT (หรือตัวอื่น) ทำเรื่องนี้อยู่แล้ว — I already use ChatGPT (or another tool) for this
- ยังไม่เห็นว่าจะเอาไปใช้กับงานตัวเองยังไง — I don't see how it fits my work
- หน้าจอสับสน ไม่รู้จะเริ่มตรงไหน — The interface confused me; I didn't know where to start
- ช้าเกินไป — Too slow
- ไม่มีเวลา ไม่ได้กลับมาลองอีก — No time; I just didn't come back to it
- ยังใช้อยู่ครับ ไม่ได้เลิก — I haven't stopped, I still use it
- อื่น ๆ (โปรดระบุ) — Other (please say)

---

**Q6 — ต้องเป็นยังไง คุณถึงจะกลับมาใช้อีกในสัปดาห์หน้า / What would have to be true for you to use it again next week?**
*Paragraph. Not required.*
พูดตรง ๆ ได้เลยครับ ยิ่งตรงยิ่งมีประโยชน์ — Please be blunt. Blunt is more useful.

---

**Q7 — อยากให้ผมตามไปคุยต่อไหม ถ้าอยาก ใส่ชื่อไว้ได้ครับ (ไม่ใส่ก็ได้) / Want me to follow up with you? Leave your name if so — optional.**
*Short answer. NOT required.*
ไม่ใส่ก็ไม่เป็นไรครับ ผมอ่านคำตอบเองคนเดียว และจะไม่อ้างชื่อใครกับใคร — Leaving this blank is completely fine. I read these myself and I won't quote anyone by name.

---

### 7.1 Notes on the draft, for whoever edits it

- **Q1 and Q2 are one tap each.** The first thing a respondent meets must not be
  a text box; the *recon-community-activation* finding is that lurkers step onto
  the ladder at the cheapest rung available.
- **Q3 is placed early on purpose.** It is the "which of these could an AI do"
  checklist the brief asked for, and it is *generative* rather than
  *evaluative* — it primes the respondent to think about their own work before
  Q5 asks them to criticise Anak's.
- **Q5 is the sensitive one and it is second-from-last**, immediately before the
  optional name. That ordering is the anonymity mechanism (§6.3, point 2).
- **Q4 and Q6 are the only two free-text questions and both are optional.** Two
  is the ceiling for a 4-minute phone form.
- **"ครับ" is used throughout** — polite male-speaker particle, consistent with
  Anak sending it. If someone else sends it, change it.
- **The Thai is a draft by an agent and has not been read by a native speaker.**
  Anak should read every Thai line before sending. This is the highest-risk part
  of the document: a slightly-off politeness register in a survey *about*
  whether people feel free to criticise you is not a cosmetic defect.

---

## 8. What is NOT established here

- **Nothing was sent, and no completion rate is predicted.** Every claim above
  about which tool "gets higher completion" is an argument from documented
  cultural findings and UX properties, **not a measurement**. n=7 will not
  produce a statistically meaningful comparison either.
- **The Thai copy is unreviewed** (§7.1).
- **Two facts are secondary-sourced and flagged inline**: LINE's >25-response
  export threshold, and ZWIZ.AI's THB 500/mo entry price.
- **Google Forms' consumer-account anonymity default is asserted from secondary
  sources.** Verify it in the form's own Settings tab (§4, step 2). Do not send
  the link until someone has looked at that toggle.
- **Route A (§5.1) was proved to read *an existing sheet*.** It has **not** been
  proved to read a *form-response* sheet, which has a machine-written header row
  and appends rows over time. The mechanism is the same; the specific case is
  untested until a response exists.

---

## Sources

All accessed **2026-09-04**.

- [Google Forms API — forms.responses.list](https://developers.google.com/workspace/forms/api/reference/rest/v1/forms.responses/list)
- [Google Forms API — guides](https://developers.google.com/workspace/forms/api/guides)
- [Google Workspace Admin Help — Control API access with domain-wide delegation](https://support.google.com/a/answer/162106?hl=en)
- [Qualtir — Are Google Forms Anonymous?](https://qualtir.com/blog/are-google-forms-anonymous) *(secondary)*
- [Doc2Form — Turn off email collection in Google Forms](https://doc2form.dev/blog/turn-off-email-collection-google-forms/) *(secondary)*
- [Tally — Plans and pricing](https://tally.so/help/plans-and-pricing)
- [Tally — API](https://tally.so/help/api)
- [Tally Developer Docs — Fetching form submissions](https://developers.tally.so/documentation/fetching-form-submissions)
- [Fillout — Pricing](https://www.fillout.com/pricing)
- [Fillout — REST API help](https://www.fillout.com/help/fillout-rest-api) *(reached via search summary)*
- [Typeform — Pricing](https://www.typeform.com/pricing/)
- [Jotform — Pricing](https://www.jotform.com/pricing/)
- [Airtable — Plans](https://support.airtable.com/docs/airtable-plans)
- [Airtable — Pricing](https://www.airtable.com/pricing)
- [LINE TH Official Account Help Center — Surveys](https://help2.line.me/official_account_th/web/categoryId/200000079/3/pc?lang=en)
- [LINE Developers — Messaging API getting started](https://developers.line.biz/en/docs/messaging-api/getting-started/)
- [ZWIZ.AI](https://zwiz.ai/en) · [ZWIZ.AI — Bot Survey](https://zwiz.ai/en/businessType/Bot%20Survey)
- [software-listing.com — ZWIZ.AI review](https://software-listing.com/tools/zwiz-ai) *(secondary)*
- Kreng-jai evidence base, quoted from `docs/record/recon-community-activation-2026-0904.md`:
  [EJ1111356](https://files.eric.ed.gov/fulltext/EJ1111356.pdf) ·
  ["We Participate, Silently"](https://www.researchgate.net/publication/352815289) ·
  ["Hierarchy, Kreng Jai and Feedback"](https://www.researchgate.net/publication/345991467)
- In-repo: `docs/record/recon-messaging-line-source-2026-0904.md`,
  `docs/record/recon-community-activation-2026-0904.md`
- Live probe, run 2026-09-04: Google Drive MCP connector `search_files` +
  `read_file_content` against `anakwannaphaschaiyong@gmail.com` (§5.1)

# Draft GitHub issues for yuanta-quant/HFT — REVIEW COPIES, not posted

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

> **NOTHING BELOW HAS BEEN POSTED TO GITHUB.** These are review drafts for
> Anak. Each issue is posted to `yuanta-quant/HFT` only after Anak approves
> that specific issue — outward-facing actions are gated on his explicit yes,
> per issue, not as a batch.
>
> Every claim is grounded in
> `docs/record/hft-project-understanding-2026-0903.md` (read-only capture of
> the repo @ main, pushed 2026-09-02). The repo itself was never cloned, built,
> or executed. Written for Pico, who is not a Java person: plain language,
> exact file paths, and a concrete next step on each.

---

## Issue 1 — SECURITY: exchange login credentials are committed in plaintext

**Thai gloss:** รหัสผ่านเชื่อมต่อตลาดหลักทรัพย์ถูกเก็บไว้ใน git แบบไม่เข้ารหัส

**Suggested labels:** `security`, `credentials`, `needs-human-decision`
**Severity:** **Critical** — highest priority in this batch.

### What / where

Two config files in the repo contain real usernames and passwords, readable by
anyone who can see the repo (and by anyone who ever gets a copy of its history):

- `set_global.properties` — the ITCH / OUCH / Glimpse logins for SET CONNECT
  (the Stock Exchange of Thailand's trading gateway). Example of what is
  visible: `OUCH_USER=19A01`, a `..._PASSWORD=...` value alongside it.
- `oms.properties` — internal host IPs plus TCP login user/pass
  (`note_feed` / `note_order`).

The endpoint they point at (`172.21.3.71`, a private-range address, with
`INSTANT_NAME=TEST-Developer`) looks like the **UAT/test** gateway, not
production — but they are still working secrets sitting in version control.

### Why it matters

Anyone with repo access can log in to the exchange gateway as this firm. Git
also keeps every past version forever: even if the passwords are deleted in a
new commit, they remain readable in the repo's history. For a trading system,
a leaked gateway credential is an order-placing credential.

### Suggested fix / next step

In priority order — the first two need someone with exchange-side access:

1. **Rotate the credentials** with SET / the exchange connectivity contact
   (new passwords for the ITCH, OUCH, and Glimpse users, and the internal
   `note_feed`/`note_order` pair). Until rotation, treat the old ones as
   exposed.
2. **Purge them from git history** (e.g. `git filter-repo`) once rotated — or,
   at minimum, **stop tracking the two files**: add `set_global.properties`
   and `oms.properties` to `.gitignore`, commit sanitized
   `*.properties.example` templates with the secret fields blanked, and load
   the real values from an untracked local copy on the host.
3. Going forward: secrets never in git — local file or env variables on the
   machine that runs the engine.

No Java knowledge is needed for step 2–3; step 1 is a phone call / support
ticket, not code.

---

## Issue 2 — Build blocker: the Nasdaq/Genium exchange SDK is missing from the repo and from `pom.xml`

**Thai gloss:** ไลบรารี SDK ของตลาด (Genium/Nasdaq) ไม่อยู่ในโปรเจกต์ — โค้ดคอมไพล์ไม่ได้จาก checkout เปล่า

**Suggested labels:** `build`, `blocker`, `question`
**Severity:** **High** — first-order blocker for any new maintainer.

### What / where

The code depends on the Nasdaq/Genium ITCH-OUCH SDK (Java packages
`com.nasdaq.ouchitch.*` and `genium.trading.*`) — this is the library that
actually talks to SET CONNECT. But:

- the SDK jar is **not in the repo tree** (README's libs section confirms it
  is provided externally, not vendored), and
- it is **not declared in `pom.xml`** either, so Maven does not know how to
  fetch it.

Result: a clean checkout of this repo **cannot be compiled** by anyone. The
previous maintainer must have had the jar installed locally (possibly via the
Eclipse `.classpath` or a local Maven install), and that setup left with them.

### Why it matters

Every future task — fixing a bug, reproducing an incident, even just
confirming the code compiles — is blocked until the jar's origin is known.
This is the single biggest gap for a non-Java maintainer, because it is
invisible until the first build attempt fails.

### Suggested fix / next step

1. **Ask the previous maintainer / vendor contact:** where does the Genium
   ITCH-OUCH SDK jar come from (vendor download, SET-provided package,
   version number)? This is the one question only a person can answer.
2. Once obtained, **vendor it properly** so the repo is self-contained: commit
   the jar under a `lib/` folder (or a private Maven repository) and reference
   it from `pom.xml` (e.g. a `system`-scope dependency or
   `mvn install:install-file` documented in the README), so `mvn package`
   works from a clean checkout.
3. Record the SDK version and source in `docs/README.md` so this knowledge
   cannot walk out the door again.

Note: obtaining the jar does **not** mean running anything — this engine must
never be run casually; it can send real orders. Vendoring is a
files-and-config task only.

---

## Issue 3 — Bug: `StartBroadcastClient.bat` starts a broadcast SERVER, not a client

**Thai gloss:** สคริปต์ start ฝั่ง client เปิดโหมด server ผิดตัว

**Suggested labels:** `bug`, `ops`, `good-first-fix`
**Severity:** **Medium** — one-line fix, but misleads anyone following the launchers.

### What / where

The program `MainOMS.jar` picks its run mode from its first command-line
argument: `OMS`, `BS` (Broadcast Server), or `BC` (Broadcast Client) — the
dispatch is in `src/main/ss/system/MainOMS.java` (`main()`, ~line 256).

- `StartBroadcastServer.bat` passes `"BS"` — correct.
- `StartBroadcastClient.bat` **also passes `"BS"`** — wrong. It should pass
  `"BC"`.

So double-clicking the "client" launcher actually starts a second broadcast
**server** (which opens TCP listener ports) instead of a client (which
connects out to an existing server).

### Why it matters

A maintainer following the scripts — the natural thing for a non-Java person
to do — would start the wrong process and get confusing behaviour (ports in
use, no data flowing to consumers). It also hints the two `.bat` files were
copy-pasted and never reconciled, so their JVM flags deserve a side-by-side
check while fixing.

### Suggested fix / next step

Edit `StartBroadcastClient.bat`: change the argument `"BS"` to `"BC"`. While
there, diff it against `StartBroadcastServer.bat` to confirm the remaining
flags are intentional. **Do not run either script to test** — this engine
talks to a live exchange gateway; verification stops at reading the changed
line against the mode table in `MainOMS.java`.

---

## Issue 4 — Docs: links point at `src/docs/set_document/` but the vendor PDFs actually live under `bin/set document/`

**Thai gloss:** ลิงก์ในเอกสารชี้ผิดโฟลเดอร์ — สเปกของตลาดอยู่ที่ `bin/set document/`

**Suggested labels:** `documentation`, `good-first-fix`
**Severity:** **Low** — but the specs are the reference for every wire-format question.

### What / where

`docs/README.md` and `docs/EXTERNAL_INTERFACES.md` both reference the SET
CONNECT vendor specifications (ITCH v2.0.0, OUCH v1.6.3, guideline,
error-codes, position-limit files) at `src/docs/set_document/...`.

In the actual tree they live at **`bin/set document/...`** — note the space in
the folder name, and note it sits under `bin/`, a folder normally used for
compiled output. Meanwhile `.gitignore` ignores `/src/docs/*`, so the path the
docs name can never even hold tracked files.

### Why it matters

These PDFs/CSVs are the authoritative definition of every message the engine
sends and receives. A maintainer following the docs' links hits a dead path
and may conclude the specs are missing — when they are in the repo, three
folders away.

### Suggested fix / next step

Pick one and do it consistently:

- **(a)** Fix the links in `docs/README.md` and `docs/EXTERNAL_INTERFACES.md`
  to point at `bin/set document/`; or
- **(b)** (nicer) move the specs to a sane tracked location such as
  `docs/set_document/` (no space, not under `bin/`), and update the two doc
  files to match.

Either way, grep the two docs for `set_document` to catch every occurrence.
Pure file-move + text edit; no Java involved.

---

## Issue 5 — Build config contradiction: `pom.xml` says Java 11 in one place and Java 24 in another

**Thai gloss:** `pom.xml` ระบุเวอร์ชัน Java ขัดกันเอง (11 กับ 24) — ตัวที่ชนะคือ 24

**Suggested labels:** `build`, `documentation`
**Severity:** **Medium** — will bite the first person who installs "the Java version the pom says".

### What / where

In `pom.xml`:

- `maven.compiler.source` / `maven.compiler.target` are set to **11**, but
- the `maven-compiler-plugin` sets **`<release>24</release>`**.

These contradict each other, and in Maven the `<release>` setting **wins** —
so the project effectively requires **JDK 24**. `docs/README.md` repeats the
confusion ("Java 11 source, compiled `--release 24`"). The launchers'
`--add-opens` / `--add-exports` / `--enable-native-access` flags are
consistent with a modern JDK, supporting the 24 reading.

### Why it matters

A new maintainer reading `source = 11` will install JDK 11 and get a build
that fails (or behaves differently) for no visible reason. For a team that
does not do Java, an inconsistent version signal turns a 5-minute environment
setup into a debugging session.

### Suggested fix / next step

1. Decide the truth — almost certainly **Java 24**, given `<release>24</release>`
   and the launcher flags.
2. Make `pom.xml` say one thing: delete the `source`/`target` = 11 properties
   (or set them to 24) so `<release>24</release>` stands alone.
3. Update `docs/README.md` to state plainly: "requires JDK 24".

Caveat: this repo currently cannot be built at all (Issue 2), so the cleanup
can only be *verified* after the Genium SDK question is resolved. Until then
it is a documented decision, not a tested one.

---

## Issue 6 — Missing doc: runtime/deployment reality (hosts, prod-vs-UAT topology, failover, where logs and queues live)

**Thai gloss:** ไม่มีเอกสารบอกว่าระบบรันอยู่ที่ไหน อะไรคือ prod/UAT, failover ทำงานยังไง และ log/queue อยู่ที่ไหน

**Suggested labels:** `documentation`, `ops`, `incident-readiness`
**Severity:** **High** — this is exactly the data the missing-logs incident needs.

### What / where

The `docs/` folder explains the code well, but nothing in the repo describes
how the system actually runs in the world:

- **Which hosts** run OMS / Broadcast Server / Broadcast Client, and which is
  prod vs UAT. `oms.properties` names `MAIN_IP 10.251.1.31` and
  `BACKUP_IP 172.26.107.66` with no explanation of their roles;
  `set_global.properties` points at `172.21.3.71` (apparently the SET UAT
  gateway).
- **How failover** between MAIN and BACKUP works operationally (who fails
  over, how, what a person does).
- **Where logs and queues live on the host, and how to pull them.** Logs
  (categories in `src/main/resources/log4j2.xml`) and the Chronicle Queue
  recovery data (`./queue/`) are written to the local filesystem and are all
  gitignored (`*.log`, `/export/*`, `/queue/*`, `/map/*`) — so the repo holds
  zero historical evidence. Nothing documents log paths, retention, or how to
  snapshot a queue for a post-mortem.
- **How `MainOMS.jar` is produced and shipped** — `pom.xml` has no
  assembly/shade plugin, so the fat-jar build step itself is undocumented.

### Why it matters

The engagement's standing incident is "logs are missing". The repo cannot
answer it *by design* — the evidence lives on machines the repo does not
describe. Until a runtime doc exists, every incident question ("what happened
on date X?") dead-ends at "we don't know which box to look at". This document
is also the prerequisite for ever touching the system safely: without knowing
which host is production, no start/stop action is safe.

### Suggested fix / next step

Create `docs/RUNTIME.md` (or `DEPLOYMENT.md`) answering, at minimum:

1. Host inventory: machine names/IPs, which mode each runs (OMS/BS/BC), and
   which environment (prod / UAT) each belongs to — including the roles of
   `10.251.1.31` and `172.26.107.66`.
2. Failover procedure between MAIN and BACKUP, as actually practiced.
3. On-host paths for logs and `./queue/` data, retention policy, and the
   step-by-step for copying them off for a post-mortem.
4. How the deployed `MainOMS.jar` is built and delivered to the host.

Most of this is interview material, not code reading: the fastest route is a
structured session with whoever operates the boxes today (and the previous
maintainer, if reachable). Pico can run that interview from this checklist
without touching Java.

---

*Drafted 2026-09-03 from `docs/record/hft-project-understanding-2026-0903.md`.
Post to `yuanta-quant/HFT` only per-issue, on Anak's explicit approval.*

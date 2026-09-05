# HFT project — durable understanding (yuanta-quant/HFT)

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

> **SAFETY — READ-ONLY. NEVER RUN THIS ENGINE.** `yuanta-quant/HFT` is Pico's
> high-frequency **trading** engine (an order-management system wired to a live
> stock exchange). Running it — build, jar, `.bat`, any `main()`, or a Genium
> SDK call — can emit real orders to SET CONNECT. This document was produced by
> **`gh api .../contents` and `.../git/trees` reads only**. Nothing was cloned,
> built, or executed, and nothing in the repo was modified. Any future agent
> using this file must keep that boundary: inspect, never invoke.

This is a per-project memory capture (Karant's derived-KB layer is not built
yet, so it lives as a repo record). Every claim below is tagged with the
file/path it came from; inferences are marked **[inference]**. It was written
against the repo at `pushed_at 2026-09-02`, default branch `main`, size ~8.5 MB,
GitHub-reported language **Java** (repo is **private**).

---

## 0. File-path index (grep straight to the right place)

The repo's own docs are unusually good — start there, not in the source.

| Path | What it is |
|---|---|
| `docs/README.md` | Canonical entry point; document index + project-at-a-glance |
| `docs/ARCHITECTURE.md` | Runtime modes, static-global layout, **Mermaid data-flow diagram**, thread table, object-pool note |
| `docs/EXTERNAL_INTERFACES.md` | Every wire interface: SET CONNECT ITCH/Glimpse/OUCH + internal `NetMessage` framing, ports, `NetCodeDefine` catalogue |
| `docs/CHANGE_HISTORY.md` | Manual changelog — only **two** entries (baseline + one update) |
| `docs/CLEANUP_CANDIDATES.md` | Curated dead/duplicate-file list with deletion order |
| `pom.xml` | Maven build; deps + the compiler-level anomaly (§3) |
| `oms.properties` | Runtime config: ports, risk limits, pool sizes, account defaults |
| `set_global.properties` | SET CONNECT endpoints + **plaintext credentials** (§6) |
| `holidays.txt` | Holiday calendar — currently a single date `2025-12-05` |
| `StartOMS.bat` / `StartBroadcastServer.bat` / `StartBroadcastClient.bat` | JVM launchers (see the BC-launcher bug, §6) |
| `src/main/ss/system/MainOMS.java` | **Primary entry point** — `main()` dispatches the run mode |
| `src/main/ss/system/ThinOMS.java` | OMS boot, recovery, `SETConnectionMonitoring` heartbeat watchdog |
| `src/main/ss/system/BroadcastServer.java` / `BroadcastClient.java` | Broadcast pipeline endpoints |
| `src/main/ss/global/*` | All static global state (config, market, order, account, pools, threads) |
| `src/main/ss/set/listener/DefaultItchGlimpseMessageListener.java` | Inbound market-data handler (84 KB sibling `DefaultOuchMessageListener.java` = order events) |
| `src/main/ss/set/helper/ConnectionHelper.java` | Opens the ITCH/OUCH sessions |
| `src/main/ss/lmax/*` | LMAX Disruptor pipelines (market, order, async OUCH send, chronicle writer) |
| `src/main/ss/queue/ChronicleQueueUtil.java` | Chronicle Queue read API |
| `src/main/ss/tcp/*` + `tcp/model/NetCodeDefine.java`, `tcp/model/NetMessage.java` | Internal TCP framing + servers/clients |
| `src/main/ss/tracking/OrderTimingTracker.java` | Latency instrumentation (`perf`/`dperf` console cmds) |
| `src/main/resources/log4j2.xml` | Log categories (LOG_SYSTEM/OUCH/ITCH/BROADCAST/MESSAGE) |
| `bin/set document/*.pdf,.csv,.xlsx` | Vendor SET CONNECT specs (ITCH v2.0.0, OUCH v1.6.3, guideline, error-codes, position-limit) |

Package root is **`main.ss`** (non-standard: `pom.xml` sets `<sourceDirectory>src</sourceDirectory>`, so code is at `src/main/ss/...`). To find a class: `grep -rn "class <Name>" src/main`.

---

## 1. What the system does + major components

**[grounded: `docs/README.md`, `docs/ARCHITECTURE.md`]** HFT (internal name
**"HFT-Revise"**) is a low-latency **Order Management System (OMS)** that
connects to **SET CONNECT** — the Stock Exchange of Thailand's trading gateway —
consumes market data, applies pre-trade risk checks, sends orders, and
re-broadcasts the exchange feeds to downstream consumers. It is a single fat jar
(`MainOMS.jar`) run in one of several modes.

**Runtime modes** (dispatched in `MainOMS.main()`, ~line 256, by the first CLI arg):

| Mode | Launcher | Boots |
|---|---|---|
| `OMS` | `StartOMS.bat` | `ThinOMS.start()` + `PutMessageTcpServer` (port 9900) + debug console |
| `BS` | `StartBroadcastServer.bat` | `BroadcastServer` — 3 TCP listeners (market/order/command) |
| `BC` | `StartBroadcastClient.bat` | `BroadcastClient` — 3 reconnecting TCP consumers |
| `ALL` | manual | OMS + Broadcast Server co-located in one JVM |
| `-1` | debug only | `ThinOMS.startDebug()` — no live SET connection, replay only |

**Major components (by package):**
- `main.ss.system` — process entry points + lifecycle (`MainOMS`, `ThinOMS`, `BroadcastServer`, `BroadcastClient`, `ExportBOA` end-of-day exporter).
- `main.ss.set` — SET CONNECT integration: `helper/ConnectionHelper` opens sessions; `listener/*` decode Genium ITCH/OUCH messages.
- `main.ss.lmax` — LMAX Disruptor ring-buffer pipelines: `MarketDisruptor`, `OrderMessageDisruptor`, `AsyncExchangeSender`, `ChronicleQueueDisruptorWriter`, `TradeTickerUpdateDisruptor`, `MarketByPriceUpdateDisruptor`.
- `main.ss.queue` — Chronicle Queue persistence/recovery.
- `main.ss.tcp` — internal TCP servers/clients + `NetMessage`/`NetCodeDefine` framing.
- `main.ss.global` — all long-lived state as **static fields** (config, market book, orders, accounts, pools, threads, locks, state flags).
- `main.ss.pool` — object pools (pre-allocated, low-GC hot path).
- `main.ss.model.oms` — order/deal/position/credit record types + control messages (KillSwitch, AdjustPosition, etc.).
- `main.ss.tracking` — `OrderTimingTracker` latency capture.

---

## 2. Architecture / data flow

**[grounded: `docs/ARCHITECTURE.md` §2–§3, with its Mermaid diagram]**

**Inbound market data:** SET CONNECT → `ItchClient` SDK → `DefaultItchGlimpseMessageListener` → `MarketDisruptor` → updates `GlobalMarket` (order book/BBO), fans out to `TradeTickerUpdateDisruptor` + `MarketByPriceUpdateDisruptor`, and hands raw frames to `ChronicleQueueDisruptorWriter` (persist to market queue).

**Inbound order events:** SET CONNECT OUCH → `DefaultOuchMessageListener` → mutates `GlobalOrder` (live orders) + `GlobalAccount` (positions/credit/buy-limit), publishes to `OrderMessageDisruptor`, persists raw `Structure` to the order queue.

**Outbound order flow:** operator/strategy sends a framed `NetMessage` over TCP `9900` → `PutMessageTcpServer` deframes/batches (up to 10 000/loop) → `OrderMessageDisruptor` runs **pre-trade risk** (price deviation, max size, position limit, credit, kill-switch state) against `GlobalAccount`/`GlobalMarket` → on pass, publishes an Ouch enter/replace/cancel to `AsyncExchangeSender` (affinity-pinned, ring size 8192) → `SETGlobal.ouchClient.send(...)`. Acks/fills return via the OUCH listener. `OrderTimingTracker` records end-to-end timing.

**Persistence & recovery:** live writes go off-thread through the Chronicle Queue writer so the hot path never blocks on disk. On startup, `ThinOMS.recoveryMarketFromChronicleQueue()` + `processLastTradingDayNightOrder()` replay the queues **through the same listener pipeline as live messages**, rebuilding the book and accounts before sockets open. "Last business day" queues carry night-session orders into the next session.

**Broadcast pipeline:** `BroadcastServer` opens 3 `BroadcastTcpServer` listeners (market 9000, order 9001, command 9002) that tail the same Chronicle Queues the OMS writes; downstream `BroadcastClient`s consume `BroadcastMarketMessage`/`BroadcastOrderMessage` frames. Queues store **raw Genium binary**, so a downstream consumer is bit-for-bit equivalent to a direct SET CONNECT consumer.

**Concurrency model [grounded: ARCHITECTURE §4]:** named daemon threads tracked in `GlobalThread` — per-channel broadcast server/client threads, `OrderTcpServerThread`, Disruptor worker threads, the async OUCH sender, the chronicle writer, and `SETConnectionMonitoring` (heartbeat watchdog that tears down & reconnects ITCH/OUCH after **120 s** of silence).

---

## 3. Stack / tech

**[grounded: `pom.xml`, `docs/README.md`, `*.bat`]**
- **Language/build:** Java, Maven (`groupId/artifactId HFT-Revise`, `0.0.1-SNAPSHOT`). Non-standard source dir `src` (package root `main.ss`).
- **⚠ Compiler-level anomaly:** `pom.xml` sets `maven.compiler.source/target = 11` **but** the `maven-compiler-plugin` `<release>24</release>`. README says "Java 11 source, compiled `--release 24`". These are contradictory — `release` overrides source/target, so effectively Java 24. **[inference]** Building needs a **JDK 24**; the launchers' many `--add-opens`/`--add-exports`/`--enable-native-access` flags confirm a modern JDK with strong-encapsulation workarounds (for Chronicle's off-heap `sun.nio` access).
- **Key libs:** `com.lmax:disruptor 4.0.0` (ring buffers), `net.openhft:chronicle-queue 5.27ea5` + `chronicle-map 3.27ea1` (off-heap persistence), `org.agrona:agrona 1.18.0` + `it.unimi.dsi:fastutil 8.5.12` (primitive collections), `log4j2 2.20.0`.
- **⚠ External SDK not in the tree:** the Nasdaq/Genium ITCH-OUCH SDK (`com.nasdaq.ouchitch.*` / `genium.trading.*`) is a binary provided externally and **not vendored** (README §libs). It is **not in `pom.xml` either** — **[inference]** so the project as committed **cannot be built from a clean checkout**; the Genium jar must be supplied out-of-band (likely a local/system Maven install or a lib dir the `.classpath` references). This is a first-order blocker for any new maintainer.
- **Runtime:** `-Xms8g`, Windows `.bat` launchers.

---

## 4. Known ToR problems → where they bite in the structure

The ToR context (from the engagement, not stated in the repo) names four
problems. Mapping each to the code/structure:

1. **Logs are missing.** `.gitignore` ignores `*.log` and `/export/*`, `/queue/*`,
   `/external_source/*`, `/map/*`. Logs are written to the local filesystem
   (categories `LOG_SYSTEM/OUCH/ITCH/BROADCAST/MESSAGE` in
   `src/main/resources/log4j2.xml`) and **never committed** — so no historical
   log sample exists in the repo to diagnose from. Recovery state lives in the
   (also gitignored) `./queue/` Chronicle Queues. **[inference]** Diagnosing a
   past incident requires logs/queues pulled from the actual host, not the repo;
   the repo alone cannot answer "what happened".
2. **Previous maintainer left.** `docs/CHANGE_HISTORY.md` has only **two**
   entries: baseline `d8f58d9` (2026-02-13) and one update `f22062c`
   (2026-02-23, credit-limit/P&L accounting), author "repository owner"; all
   earlier history is declared out-of-tree. The `docs/` folder itself is
   explicitly written "for AI coding agents" — **[inference]** a knowledge-capture
   effort made *because* the owner was handing off. Institutional memory beyond
   these five docs is gone; treat the docs as the ceiling of what's written down.
3. **Pico doesn't do Java.** The **entire** stack is Java (§3): Maven, LMAX
   Disruptor, Chronicle Queue, Genium SDK, JDK-24 module flags. Nothing is in a
   language Pico works in, and the build depends on an external Java SDK not in
   the tree. This is the central skills-gap: every entry point (`MainOMS`,
   `ThinOMS`, the listeners, the Disruptor handlers) is Java the maintainer must
   read but cannot (yet) build or run.
4. **UAT access.** `set_global.properties` points at `172.21.3.71` (ITCH 31503 /
   Glimpse 31803 / OUCH 8300) with `INSTANT_NAME=TEST-Developer`, and
   `oms.properties` has `IS_CONFORMANCE_TEST=false`. **[inference]** `172.21.x`
   is a private-range SET **UAT/test** gateway; exercising anything end-to-end
   requires network reachability to that host plus valid UAT ITCH/OUCH/Glimpse
   credentials — an access dependency outside the repo. Without UAT access the
   engine cannot be observed running safely (and it must **never** be pointed at
   production).

---

## 5. Entry points a maintainer/agent starts from

1. `docs/README.md` → `docs/ARCHITECTURE.md` (mental model + the Mermaid diagram) → `docs/EXTERNAL_INTERFACES.md` (wire formats).
2. Code entry: **`src/main/ss/system/MainOMS.java` `main()`** — the mode dispatch. From there: `ThinOMS.start()` (OMS boot + recovery + heartbeat watchdog), `BroadcastServer.startBroadcastServer()`, `BroadcastClient.startBroadcastClient()`.
3. The two listeners are where market/order semantics live: `DefaultItchGlimpseMessageListener` (market data) and the 84 KB `DefaultOuchMessageListener` (order events, credit/P&L — the file the one substantive change touched).
4. Pre-trade risk + dispatch: `lmax/OrderMessageDisruptor.java` and `lmax/AsyncExchangeSender.java`.
5. Config surfaces: `oms.properties` (loaded via `util/OMSProperties` → `global/GlobalConfiguration`) and `set_global.properties` (→ `global/SETGlobal`).
6. `docs/CLEANUP_CANDIDATES.md` before touching `src/main/ss/set/wrapper/*`, the `tcp/Test*`/`*2` classes, `system/TestCommandOverTCP.java`, `lmax/TestDisruptor.java`, or `util/_OuchOrderUtil.java` — all flagged dead/duplicate (do not mistake them for live code).

---

## 6. Discrepancies & risks found while reading (grounded)

- **BC launcher bug.** `StartBroadcastClient.bat` runs `MainOMS.jar "BS"` — it
  passes **`BS` (server), not `BC` (client)**. `StartBroadcastServer.bat` also
  passes `BS`. So the "client" launcher starts a **broadcast server**.
  **[inference]** either a copy-paste error or the two `.bat`s were never
  reconciled; a maintainer following the launchers would start the wrong mode.
- **Plaintext credentials in git.** `set_global.properties` commits ITCH/OUCH/
  Glimpse **usernames and passwords** (e.g. `OUCH_USER=19A01`,
  `..._PASSWORD=bbbb!x19`) and `oms.properties` commits host IPs and TCP
  login user/pass (`note_feed`/`note_order`). These are UAT-looking but are
  secrets in a private repo — flag for rotation/secret-management.
- **Docs path vs. real path.** Both `docs/README.md` and
  `docs/EXTERNAL_INTERFACES.md` reference the SET vendor specs at
  `src/docs/set_document/...`, but they actually live at **`bin/set document/...`**
  (with a space, under `bin/` — normally compiled output), and `.gitignore`
  ignores `/src/docs/*`. So the doc links are broken relative to the real tree.
- **Stray `git` file.** There is a **0-byte file named `git`** at the repo root
  (not a `.git` dir). `CLEANUP_CANDIDATES.md §F` describes it as a "stray
  directory `git/`" — but it is an empty file, so that doc entry is slightly
  wrong. Harmless but confusing.
- **Stale holiday calendar.** `holidays.txt` contains a **single** date
  (`2025-12-05`). **[inference]** either incomplete or hand-maintained per run;
  business-day logic in `GlobalConfiguration` reads it, so an empty/short
  calendar changes trading-day behaviour silently.
- **`CHANGE_HISTORY.md` "Unreleased" is empty** and the file only spans
  2026-02-13 → 2026-02-23; the repo was pushed 2026-09-02, so **[inference]**
  either no meaningful change since Feb or the changelog wasn't kept up.
- **`bin/` is committed.** Compiled Eclipse output (`bin/main/resources/log4j2.xml`)
  and the vendor PDFs sit under `bin/` in the tree even though `.gitignore` has
  `*.class`. The large binaries (4.6 MB + 3.8 MB + 2.3 MB PDFs) are the bulk of
  the 8.5 MB repo — **do not fetch/read them** (they were deliberately skipped here).

---

## 7. Open unknowns — what the docs do NOT say

1. **How to build without the Genium SDK.** Neither `pom.xml` nor any doc says
   where the Nasdaq/Genium ITCH-OUCH jar comes from or how it's put on the
   classpath. `.classpath` (Eclipse) may name a lib path, but the artifact
   itself is absent. Until resolved, a clean checkout is not buildable — the
   single biggest gap for a non-Java maintainer.
2. **Runtime/deployment reality.** Nothing describes where OMS/BS/BC actually run
   (which hosts, prod vs UAT topology, `MAIN_IP 10.251.1.31` / `BACKUP_IP
   172.26.107.66` roles), how failover between them works operationally, or how
   the fat jar `MainOMS.jar` is produced and shipped (no assembly/shade plugin in
   `pom.xml`).
3. **Where the real logs/queues live and how to obtain them.** Given the
   "logs missing" problem, nothing documents log-file locations on the host,
   retention, or how a maintainer pulls a Chronicle Queue snapshot for
   post-mortem — the exact data needed to diagnose any past incident.

Secondary unknowns: no test suite of any kind (the `Test*` files are manual
harnesses, flagged for deletion); risk-limit values in `oms.properties`
(e.g. `MAX_ORDER_DEVIATION_PERCENT=5`, `MAX_POSITION_PER_ACCOUNT=1000`) have no
documented rationale; `ACCOUNT.FILTER=78945361,55599958` and the account
defaults (`TRADER_ID=K544`, `CLEARING_MEMBER=C019`) are undocumented.

---

*Captured 2026-09-03 by read-only inspection of `yuanta-quant/HFT` @ main
(pushed 2026-09-02). Refresh this file if the repo advances past that commit.*

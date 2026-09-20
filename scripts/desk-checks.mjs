#!/usr/bin/env node
/*
  desk-checks — the oracle the desk never had.

  Anak, 2026-09-21 02:22: "each time you change it, it changes other things
  that weren't meant to change. It's incoherent. Do you have a test for this?
  If you don't, why not? I thought we were clear that behaviour needs
  evidence, we need to check if it's right, and for that we need tests — and
  tests change with the thing they're checking."

  The honest answer was no. Every other surface in this repo has a *-checks
  suite; the bot was exempted because it felt like a script rather than
  product code. That exemption is exactly why a night of edits produced an
  incoherent desk: there was no oracle, so the only test harness was a person
  taking screenshots on a phone at 2am.

  THE CLASS OF BUG THIS EXISTS TO CATCH is not "does a function return the
  right string". It is SURFACE COHERENCE — the couplings that break silently
  when one end moves:

    · a button whose callback_data no handler reads (a dead control)
    · a handler for a callback nothing emits (a control that vanished)
    · a room rendered with no walkthrough and no admission that it has none
    · a slash command advertised in the menu that the bot does not implement
    · a room that reports CLEAN when its source was UNREADABLE

  PURE. No Telegram, no network, no database. It reads the bot's source as
  text to extract what it EMITS and what it HANDLES, and compares the two
  sets — because that coupling has no type and nothing else would catch it.
*/
import { readFileSync } from "node:fs";
import { summary } from "./lib/summary.mjs";
import { renderRoom, TOURED, health, prioritiesRoom, digPage, parseUnits } from "./lib/rooms.mjs";
import { parseQueue, tocOrder, queueDelta } from "./lib/queue.mjs";
import { STATIONS, TYPES, gateCard, ribbon } from "./lib/factory-cards.mjs";

const R = [];
const ok = (name, cond, detail = "") => R.push({ name, pass: !!cond, detail });
const BOT = readFileSync("scripts/telegram-card-bot.mjs", "utf8");

/* ── 1 · surface coherence: emitted vs handled ─────────────────────────── */
{
  /*
    THE FIRST MATCHER CRIED WOLF, so it was tightened before being believed.
    Its first run reported four dead controls and three were its own
    imprecision: `ex:` is handled via a differently-named variable, `tour:`
    via a THREE-segment prefix (`tour:ok:`), and `fac:` is emitted from
    another module entirely. Only `reg:` was real. A check whose failures are
    mostly its own sloppiness gets ignored, which is how an interlock dies —
    so it reads every module that emits, accepts any receiver variable, and
    compares only the FIRST segment.
  */
  // claim-done.mjs emits clm: from OUTSIDE the bot — a worker claiming it
  // finished. The scan set has to include every module that can emit, or a
  // live control reads as an orphan handler.
  const SRC = ["scripts/telegram-card-bot.mjs", "scripts/lib/rooms.mjs",
               "scripts/lib/factory-cards.mjs", "scripts/claim-done.mjs"]
    .map((f) => readFileSync(f, "utf8")).join("\n");
  const emitted = new Set([...SRC.matchAll(/callback_data: *[`"']([a-z]+):/g)].map((m) => m[1]));
  // TWO NAMESPACES, and conflating them was the second wolf-cry. A top-level
  // prefix is read off the raw callback string (`data`/`d`/`cb`); a room
  // option is emitted as `room:<key>:<id>` and its <id> is read one level in,
  // off `opt`. Checking them in one set reported seven live controls dead.
  const handled = new Set([...BOT.matchAll(/\b(?:data|d|cb|qcb)\.startsWith\("([a-z]+):/g)].map((m) => m[1]));
  const optHandled = new Set([...BOT.matchAll(/\bopt(?:\.startsWith\("([a-z]+):|\s*===\s*"([a-z]+)")/g)]
    .map((m) => m[1] ?? m[2]));
  // every option id the ROOM RENDERER can produce must be readable by the handler
  const ROOMS = readFileSync("scripts/lib/rooms.mjs", "utf8");
  const optIds = new Set([...ROOMS.matchAll(/\{ *id: *[`"']([a-z]+)[:`"']/g)].map((m) => m[1]));
  /*
    A BUTTON IS ACTED-ON OR RECORDED-ONLY, AND THE CARD MUST NOT BLUR THEM.
    The room handler ends in a catch-all that records the press, so NO button
    is literally dead — which means the honest question is not "is it
    handled" but "does it DO anything". A control that records and returns
    while looking identical to one that acts is the rubber-stamp failure
    this desk keeps reproducing. So: each option is classified, and any
    recorded-only one must SAY SO in its own label. The count is reported
    rather than failed, because recorded-only is a legitimate state — it is
    debt, not a bug, and hiding it is the bug.
  */
  const fallback = /else \{\s*\n\s*const r = recordAnswer\(`room:/.test(BOT);
  ok("the room handler has a record-only fallback (so no button is silently dead)", fallback);
  const recordedOnly = [...optIds].filter((o) => !optHandled.has(o));
  for (const o of recordedOnly) {
    // the label may be a template or a plain string, and may follow the id
    // across a line break; the first matcher read neither and reported an
    // honest label as missing.
    const label = (ROOMS.match(new RegExp("id: *[`\"']" + o + "[:`\"'][\\s\\S]{0,120}?label: *[`\"']([^`\"']+)")) ?? [])[1] ?? "";
    ok(`recorded-only option "${o}" admits it does not act`,
       /records only|no act|dispatch|start it|stop —|says done|send it back/i.test(label) || o === "bet",
       `label: ${label.trim().slice(0, 60)}`);
  }
  ok(`recorded-only button count is declared`, true, `${recordedOnly.length} of ${optIds.size} act only by recording`);
  for (const p of emitted)
    ok(`emitted prefix "${p}:" has a handler`, handled.has(p), handled.has(p) ? "" : "DEAD CONTROL — pressing it does nothing");
  for (const p of handled)
    ok(`handled prefix "${p}:" is still emitted`, emitted.has(p), emitted.has(p) ? "" : "orphan handler — nothing produces this any more");
}

/* ── 2 · every rendered room is taught, or says it is not ───────────────── */
{
  const rendered = [...BOT.matchAll(/^ *([a-z]+): *(?:prioritiesRoom|fleetRoom|receiptsRoom|semanticsRoom|opsLogRoom|slackRoom)\(/gm)].map((m) => m[1]);
  ok("at least one room renders", rendered.length > 0, `rendered: ${rendered.join(",") || "none"}`);
  for (const key of rendered) {
    const card = renderRoom(key, { icon: "x", title: key, mode: "m", state: ["s"], options: [], idle: "i" }, TOURED);
    const taught = TOURED.has(key);
    ok(`room "${key}" is taught or admits it is not`,
       taught || /no walkthrough yet/.test(card.text),
       taught ? "in TOURED" : "declares itself untaught");
  }
  // A tour key that names no rendered room is a tour for a surface that is gone.
  const tourKeys = [...BOT.matchAll(/^ *"([a-z0-9-]+)": *\{\n *title:/gm)].map((m) => m[1]);
  ok("tours exist", tourKeys.length > 0, tourKeys.join(","));
}

/* ── 3 · UNKNOWN is never drawn as clean ───────────────────────────────── */
{
  const blank = renderRoom("queue", { icon: "x", title: "t", mode: "m", state: [], options: [], idle: "i" }, TOURED);
  ok("a room with no readable state says UNKNOWN, not empty", /UNKNOWN, not empty/.test(blank.text), blank.text.split("\n").pop());

  const now = Date.now();
  const decl = [{ id: "b1", state: "standing", limit_min: 20 }];
  const beat = { b1: new Date(now - 60e3).toISOString() };
  ok("health: clean is clean", health([], decl, beat, now, true).level === "ok");
  ok("health: unreadable spend is UNKNOWN, never ok",
     health([], decl, beat, now, false).level === "unknown",
     health([], decl, beat, now, false).line);
  ok("health: an orphan is bad", health([{ id: "u", status: "orphan" }], decl, beat, now, true).level === "bad");
  ok("health: a late body is bad",
     health([], decl, { b1: new Date(now - 60 * 60e3).toISOString() }, now, true).level === "bad");
  ok("health: a body that never beat is bad, not ok",
     health([], decl, {}, now, true).level === "bad", "absence of a beat is not health");
}

/* ── 4 · the work room: one thing, two lanes, drive present ────────────── */
{
  const rows = [
    { seq: 1, at: "2026-09-20T10:00:00Z", body: "QUEUED L1 · blocks=L2 · line one" },
    { seq: 2, at: "2026-09-20T10:01:00Z", body: "QUEUED L2 · line two" },
    { seq: 3, at: "2026-09-20T10:02:00Z", body: "QUEUED B1 · class=bet · a bet" },
  ];
  const q = tocOrder(parseQueue(rows));
  const line = prioritiesRoom(q, {}, "line");
  const bet  = prioritiesRoom(q, {}, "bet");
  /*
    UPDATED WITH THE MODEL, 2026-09-21. The item title now carries its STATE
    MARK, and a state line sits under it — because a card that rendered
    `queued` and `doing` identically made the `do` button invisible. These
    assertions described the two-state shape and would have certified the old
    surface forever.
  */
  ok("work room names ONE item, not a list", line.state.filter((s) => /\*[A-Za-z0-9-]+\*/.test(s)).length === 1);
  ok("line lane shows the constraint first", line.state[0].includes("*L1*"), line.state[0]);
  ok("bet lane shows the bet", bet.state[0].includes("*B1*"), bet.state[0]);
  ok("the item's STATE is rendered, not just its name", /not started|IN FLIGHT|CLAIMED/.test(line.state[1]), line.state[1]);
  ok("a bet never appears in the line lane", !line.state.some((s) => s.includes("B1")));
  ok("a line item never appears in the bet lane", !bet.state.some((s) => /L1|L2/.test(s)));
  const ids = line.options.map((o) => o.id);
  ok("drive controls present", ids.some((i) => i.startsWith("start:")) && ids.some((i) => i.startsWith("skip:")), ids.join(","));
  ok("lane swap present", ids.some((i) => i.startsWith("lane:")), ids.join(","));
  ok("skip removes it from the lane", prioritiesRoom(q, { L1: true }, "line").state[0].includes("*L2*"));
  /*
    EVERY DECLARED STATE RENDERS DISTINCTLY. This is the check that was
    missing when `do` was added: a model state with no rendering makes the
    control that produces it invisible, which is exactly what Anak met at
    05:10. It compares the rendered title+state line across states and fails
    if any two collide.
  */
  {
    const mk = (extra) => prioritiesRoom(tocOrder(parseQueue([
      { seq: 1, at: "2026-09-21T05:00:00Z", body: "QUEUED z · a thing" }, ...extra])), {}, "line");
    const seen = {
      queued:  mk([]).state.slice(0, 2).join("|"),
      doing:   mk([{ seq: 2, at: "2026-09-21T05:05:00Z", body: "DOING z · by=w" }]).state.slice(0, 2).join("|"),
      claimed: mk([{ seq: 2, at: "2026-09-21T05:05:00Z", body: "DOING z · by=w" },
                   { seq: 3, at: "2026-09-21T05:20:00Z", body: "CLAIM z done by w" }]).state.slice(0, 2).join("|"),
    };
    const vals = Object.values(seen);
    ok("every item state renders distinctly", new Set(vals).size === vals.length,
       new Set(vals).size === vals.length ? Object.keys(seen).join(", ") : "two states draw the same — the control that causes one is invisible");
    const claimedIds = mk([{ seq: 2, at: "2026-09-21T05:05:00Z", body: "DOING z · by=w" },
                           { seq: 3, at: "2026-09-21T05:20:00Z", body: "CLAIM z done by w" }]).options.map((o) => o.id);
    ok("a CLAIMED item offers confirm, never 'do' again",
       claimedIds.some((i) => i.startsWith("confirm:")) && !claimedIds.some((i) => i.startsWith("start:")),
       claimedIds.join(","));
  }
}

/* ── 5 · the queue model: edges, classes, re-statement ─────────────────── */
{
  const base = [
    { seq: 1, at: "2026-09-20T10:00:00Z", body: "QUEUED a · the original text" },
    { seq: 2, at: "2026-09-20T10:01:00Z", body: "QUEUED b · needs=a · dependant" },
  ];
  let q = tocOrder(parseQueue(base));
  ok("a live blocker blocks", !q.find((i) => i.id === "b").ready);
  ok("weight reads the reverse edge", q.find((i) => i.id === "a").weight === 1, String(q.find((i) => i.id === "a").weight));
  q = tocOrder(parseQueue([...base, { seq: 3, at: "2026-09-20T11:00:00Z", body: "RESOLVED a · done" }]));
  ok("resolving a blocker releases the dependant", q.find((i) => i.id === "b").ready);
  q = tocOrder(parseQueue([...base, { seq: 3, at: "2026-09-20T11:00:00Z", body: "QUEUED c · needs=ghost · phantom" }]));
  ok("a phantom need does not block", q.find((i) => i.id === "c").ready);
  ok("a phantom need is SURFACED, not swallowed", q.find((i) => i.id === "c").phantomNeeds[0] === "ghost");
  const rest = tocOrder(parseQueue([...base, { seq: 9, at: "2026-09-20T20:00:00Z", body: "QUEUED a · class=bet · " }]));
  const a = rest.find((i) => i.id === "a");
  ok("a re-statement does not reset the age", a.at === "2026-09-20T10:00:00Z", a.at);
  ok("a re-statement does not blank the text", a.what === "the original text", a.what);
  ok("a re-statement can set the class", a.klass === "bet", a.klass);
  ok("unclassified defaults to line", tocOrder(parseQueue(base))[0].klass === "line");
}

/* ── 6 · flow speaks only on a transition ──────────────────────────────── */
{
  const s = tocOrder(parseQueue([{ seq: 1, at: "2026-09-20T10:00:00Z", body: "QUEUED x · thing" }]));
  ok("no change produces no flow line", queueDelta(s, s).length === 0);
  const s2 = tocOrder(parseQueue([
    { seq: 1, at: "2026-09-20T10:00:00Z", body: "QUEUED x · thing" },
    { seq: 2, at: "2026-09-20T11:00:00Z", body: "QUEUED y · another" }]));
  ok("a new item produces exactly one flow line about it",
     queueDelta(s, s2).filter((l) => l.includes("*y*")).length === 1);
}

/* ── 7 · the factory walk stops once per DECISION ──────────────────────── */
{
  const src = readFileSync("src/lib/factory/v2-model.ts", "utf8");
  const seg = src.slice(src.indexOf("WORKFLOW_TYPES"));
  const re = /id: *"([a-z_]+)",\s*uses: *\[([0-9, ]+)\],\s*decisions: *\[([\s\S]*?)\]/g;
  const L = []; let m;
  while ((m = re.exec(seg))) L.push({ id: m[1], uses: m[2].split(",").map((x) => +x.trim()),
    decisions: [...m[3].matchAll(/id: *"([^"]+)", *at: *"([^"]+)"/g)].map((d) => ({ id: d[1], at: d[2] })) });
  ok("the model parses", L.length > 0, `${L.length} lines`);
  let swallowed = 0, offLine = 0;
  for (const line of L) {
    const answered = {}, stops = []; let idx = 0;
    while (idx < line.uses.length) {
      const st = STATIONS[line.uses[idx] - 1];
      const owed = line.decisions.filter((d) => d.at === st && !answered[d.id]);
      if (owed.length) { stops.push(owed[0].id); answered[owed[0].id] = 1; continue; }
      idx++;
    }
    const want = line.decisions.filter((d) => line.uses.includes(STATIONS.indexOf(d.at) + 1)).map((d) => d.id);
    if (stops.length !== want.length) swallowed++;
    if (line.decisions.some((d) => !line.uses.includes(STATIONS.indexOf(d.at) + 1))) offLine++;
  }
  ok("no line swallows a second decision at one station", swallowed === 0, `${swallowed} line(s) would`);
  ok("no line gates a station it skips", offLine === 0, `${offLine} line(s) do`);
  const l0 = { id: "t", uses: [1, 6], decisions: [{ id: "d1", at: "decide" }, { id: "d2", at: "decide" }] };
  ok("ribbon keeps a two-decision station marked until BOTH are answered",
     ribbon(l0, "decide", new Set(["d1"])).split(" ")[5] === "⏸",
     ribbon(l0, "decide", new Set(["d1"])));
  ok("a gate card asks the TYPE's question, not the container name",
     gateCard(l0, "decide", "d1", "r").text.includes(TYPES.decide.ask));
}

/* ── 8 · dig pages exist for everything the dig menu offers ────────────── */
{
  const offered = [...BOT.matchAll(/callback_data: *"room:priorities:dig:([a-z]+)"/g)].map((m) => m[1]);
  ok("the dig menu offers something", offered.length > 0, offered.join(","));
  const ctx = { units: [], rows: [], queue: [], declared: [], lastBeat: {}, now: Date.now(), spend: [] };
  /*
    A DIG TARGET IS SERVED BY EITHER PATH. Most come from digPage(); the pit
    wall is rendered by the bot's own pitPayload(). The first version of this
    check only knew about digPage() and reported a live page dead — the same
    one-sided-matcher mistake the coherence check made twice.
  */
  for (const w of offered) {
    const fromPage = !digPage(w, ctx)[0].startsWith("no page");
    const fromBot = new RegExp(`which === "${w}"`).test(BOT);
    ok(`dig target "${w}" is served`, fromPage || fromBot,
       fromPage ? "digPage()" : fromBot ? "the bot renders it" : "NOTHING renders this page");
  }
}

/* ── 9 · the wheel ──────────────────────────────────────────────────────
   A TEST THAT DOES NOT MOVE WITH THE SURFACE CERTIFIES THE OLD SURFACE.
   Anak, 2026-09-21: "tests change with the thing they're checking." The
   wheel is a reply keyboard, so its presses arrive as TEXT, not callbacks —
   a class of control the emitted/handled check above cannot see at all. */
{
  const wheelDef = BOT.match(/const WHEEL = \{[\s\S]*?\n\};/)?.[0] ?? "";
  ok("the wheel exists", !!wheelDef);
  ok("the wheel is persistent", /is_persistent: *true/.test(wheelDef));
  ok("the wheel resizes", /resize_keyboard: *true/.test(wheelDef));
  const labels = [...wheelDef.matchAll(/text: *"([^"]+)"/g)].map((m) => m[1]);
  ok("the wheel has buttons", labels.length >= 3, labels.join(" · "));
  for (const l of labels)
    ok(`wheel button "${l}" is handled as text`, BOT.includes(`t === "${l}"`),
       BOT.includes(`t === "${l}"`) ? "" : "DEAD WHEEL BUTTON — a reply-keyboard press arrives as text and nothing reads it");
  ok("the card carries the wheel", /reply_markup: WHEEL/.test(BOT));
  // A WHEEL ONLY IN THE SOURCE IS NOT A WHEEL. editMessageText cannot carry a
  // reply keyboard, so a bot that only ever edits would define one and never
  // show it — and the source would read as if it had shipped.
  ok("the wheel is attached on boot by a sendMessage, not only by an edit",
     /wheel attached/.test(BOT) && /sendMessage[\s\S]{0,200}reply_markup: WHEEL/.test(BOT),
     "a reply keyboard can only be established by a fresh message");
  /*
    A HANDLER IS NOT A COMMAND. The previous check asserted that `t === "/hello"`
    existed somewhere in the source and called that done — while the menu was
    EMPTY, so typing `/` listed nothing and no person could issue it. A check
    that proves the code can RECEIVE an instruction but not that anyone can
    GIVE it reports a surface as working while it is unusable. Discoverability
    is the property; the handler is only half of it.
  */
  const menu = BOT.match(/const COMMANDS = \[[\s\S]*?\n\];/)?.[0] ?? "";
  ok("a command menu exists", !!menu, "setMyCommands([]) makes every command undiscoverable");
  ok("the menu is registered with Telegram", /setMyCommands", *\{ *commands: *COMMANDS/.test(BOT));
  const registered = [...menu.matchAll(/command: *"([a-z]+)"/g)].map((m) => m[1]);
  ok("the menu is not empty", registered.length > 0, registered.join(", "));
  for (const c of registered)
    ok(`registered command "/${c}" is handled`,
       BOT.includes(`t === "/${c}"`) || BOT.includes(`t.startsWith("/${c} ")`) || BOT.includes(`t === "/${c} on"`),
       "the menu offers it and nothing reads it");
  ok("every command the walkthrough teaches is IN the menu",
     [...(BOT.match(/const HELLO = \[[\s\S]*?\n\];/)?.[0] ?? "").matchAll(/`\/([a-z_]+)/g)]
       .map((m) => m[1]).every((c) => registered.includes(c)),
     `menu: ${registered.join(",")}`);
}

/* ── 10 · one room ──────────────────────────────────────────────────────
   Anak asked for ONE place to work and got six, then five quiet ones. Quiet
   is not gone: a closed topic still badges and a sidebar is still a choice
   before you can start. This asserts the surface stays collapsed. */
{
  const roomsRendered = [...BOT.matchAll(/^ *([a-z]+): *(?:prioritiesRoom)\(/gm)].map((m) => m[1]);
  ok("exactly one room renders", roomsRendered.length === 1, roomsRendered.join(",") || "none");
  // ONE ROOM means no thread id at all: General is the room, renamed. A
  // card addressed to a named topic implies a second one exists.
  ok("the card posts to the one room, not to a topic beside it",
     /const thread = undefined;/.test(BOT),
     "a thread id means a topic beside General, which is one room too many");
  ok("no standing second card (the queue card is retired)",
     !/const \{ text, kb \} = queueCard\(open\)/.test(BOT),
     "dig -> everything open already shows that list on demand");
  const digTargets = [...BOT.matchAll(/callback_data: *"room:priorities:dig:([a-z]+)"/g)].map((m) => m[1]);
  ok("everything a retired room showed is reachable by dig",
     ["fleet", "receipts", "ops", "all", "pit"].every((w) => digTargets.includes(w)),
     digTargets.join(","));
  // A retired surface must be UNREACHABLE by push and REACHABLE by pull —
  // half-retiring it leaves a standing card nobody asked for.
  ok("the pit wall no longer pushes itself",
     /return; *\/\/ retired as a standing card/.test(BOT),
     "it was pinned and edited forever; it is a dig page now");
}

/* ── 11 · the walkthrough ────────────────────────────────────────────────
   A tutorial that describes controls that no longer exist is worse than
   none — it teaches a surface the person will then fail to find. So every
   control it names is checked against the code, and it must clear itself. */
{
  const hello = BOT.match(/const HELLO = \[[\s\S]*?\n\];/)?.[0] ?? "";
  ok("the walkthrough exists", !!hello);
  const steps = (hello.match(/\{ t: "/g) ?? []).length;
  ok("it is staged, not a wall", steps >= 5, `${steps} steps`);
  ok("it is reachable", /t === "\/hello"/.test(BOT));
  ok("it deletes itself at the end", /deleteMessage[\s\S]{0,120}helloMsgs|helloMsgs[\s\S]{0,200}deleteMessage/.test(BOT));
  // every wheel label it teaches must be a real wheel button
  const wheelDef2 = BOT.match(/const WHEEL = \{[\s\S]*?\n\};/)?.[0] ?? "";
  const realLabels = [...wheelDef2.matchAll(/text: *"([^"]+)"/g)].map((m) => m[1]);
  for (const l of realLabels)
    ok(`the walkthrough teaches the real "${l}" button`, hello.includes(l), "it names a control that does not exist");
  // every command it tells him to type must exist
  const taught = [...hello.matchAll(/`(\/[a-z_]+)/g)].map((m) => m[1]);
  for (const c of new Set(taught))
    ok(`the walkthrough teaches a real command "${c}"`, BOT.includes(`t === "${c}"`) || BOT.includes(`t.startsWith("${c} ")`),
       "a tutorial naming a dead command teaches a surface that will fail");
  ok("it does not promise dispatch", /records intent and \*nothing else\*|dispatches a unit yet/.test(hello),
     "nothing on this desk dispatches, and the walkthrough must not imply it does");
}

/* ── 12 · the banner is never softened ──────────────────────────────────── */
{
  const cards = readFileSync("scripts/lib/factory-cards.mjs", "utf8");
  ok("the dry walk says nothing is built", /nothing is built/.test(cards));
  ok("the dry walk distinguishes the STOPS from the WORK", /STOPS are real/.test(cards));
}

for (const r of R.filter((x) => !x.pass)) console.error(`FAIL  ${r.name}${r.detail ? " — " + r.detail : ""}`);
summary({ name: "desk-checks", passed: R.filter((r) => r.pass).length, failed: R.filter((r) => !r.pass).length });

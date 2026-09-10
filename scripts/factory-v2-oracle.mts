#!/usr/bin/env node
/**
 * THE ORACLE FOR `src/app/(app)/factory-v2/FactoryV2.tsx`.
 *
 *   node --no-warnings scripts/factory-v2-oracle.mts            # compare
 *   node --no-warnings scripts/factory-v2-oracle.mts --capture  # (re)take the baseline
 *   node --no-warnings scripts/factory-v2-oracle.mts --only walk # a subset, while debugging
 *
 * -----------------------------------------------------------------------------
 * WHAT AN ORACLE IS FOR, AND WHY THIS ONE EXISTS BEFORE A LINE MOVES
 * -----------------------------------------------------------------------------
 *
 * `.claude/skills/refactor` station 2: a structural move needs a command whose
 * output was captured from an UNTOUCHED tree and can be compared after every
 * move. For `scripts/guards.mjs` that was "the report is byte-identical". A
 * React component prints no report, so the question is what the equivalent
 * artefact is.
 *
 * It is two artefacts, and neither alone is enough:
 *
 *   1. THE RENDERED DOM, per state, byte for byte. This is the direct analogue
 *      of the guards baseline — the thing a person sees.
 *
 *   2. THE ORDERED LOG OF SERVER-ACTION CALLS, with arguments. This is the
 *      analogue of the founding run's `results` array: an ordering the output
 *      does not print. A move that swaps two `useEffect`s, fires `advance`
 *      twice, or sends `station - 1` can leave every pixel identical. The
 *      founding run's near-miss was exactly this shape — three `SKIP`s hoisted
 *      to import time, same counts, wrong order — and it was invisible to
 *      everything except a full-output diff.
 *
 * Both are captured for a fixed catalogue of states (`scenarios.mts`) and for
 * fixed points inside each state's interaction script. The baseline is one
 * file, and the oracle is `diff BASELINE.txt <run>`, empty or the move is
 * wrong.
 *
 * -----------------------------------------------------------------------------
 * WHAT ESCAPES IT. READ THIS BEFORE TRUSTING A GREEN RUN
 * -----------------------------------------------------------------------------
 *
 * A partial oracle stated honestly is worth more than a complete-sounding one,
 * so:
 *
 * · IT IS A SET, NOT A PROOF. Only the states in `scenarios.mts` are covered.
 *   A branch nobody listed is a branch nobody checks. The catalogue is a
 *   reading of the file and it can be wrong about what is reachable.
 *
 * · NO BROWSER. happy-dom is not Chrome. No layout, no CSS cascade, no
 *   `prefers-reduced-motion`, no real focus or scroll. `style` attributes are
 *   compared as strings, so a class that stops resolving to a colour passes
 *   here and looks broken on screen.
 *
 * · NO SERVER. The three action modules are replaced at the module seam. This
 *   oracle proves what the component ASKS for; it proves nothing about what the
 *   server does with it. `runStation` really calling a model, RLS refusing a
 *   write, `packageRun` reading R2 — all outside.
 *
 * · NO NEXT.JS. No router, no `"use server"` boundary, no RSC payload, no
 *   hydration. A move that breaks the client/server boundary — a hook in a file
 *   that loses `"use client"`, a non-async export from an action module —
 *   passes here and fails `next build`. That is why the build stays part of the
 *   procedure and not an afterthought.
 *
 * · THE CLOCK IS VIRTUAL. Timer ORDER and cleanup are covered; wall-clock
 *   races are not. Two effects that settle in a different order under real
 *   latency would not be caught.
 *
 * · REACT'S OWN SCHEDULING IS NOT PINNED. Batching and effect flushing are
 *   observed through `act()`. A move that changes when a state update commits
 *   in a way `act()` flattens is invisible.
 *
 * · IT CANNOT SAY "THIS IS CORRECT". Every snapshot is a record of what the
 *   file does today, including its defects. An empty diff means "unchanged",
 *   never "right" — the same sentence `buildability.ts` carries.
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { installDom, buildBundle, clock, snapshotHtml, REPO } from "./oracle/factory-v2/harness.mts";
import { SCENARIOS } from "./oracle/factory-v2/scenarios.mts";
import type { Scenario, Step } from "./oracle/factory-v2/types.mts";
import { summary } from "./lib/summary.mjs";

const BASELINE = path.join(REPO, "scripts/oracle/factory-v2/BASELINE.txt");

const argv = process.argv.slice(2);
const CAPTURE = argv.includes("--capture");
const onlyAt = argv.indexOf("--only");
const ONLY = onlyAt >= 0 ? argv[onlyAt + 1] : null;

installDom();

const bundlePath = await buildBundle();
const mod = await import(bundlePath);
const React = await import("react");
const { createRoot } = await import("react-dom/client");
const en = JSON.parse(readFileSync(path.join(REPO, "src/messages/en.json"), "utf8"));

/** `t(key)` as the component sees it, so scenarios can address a control by key. */
function t(key: string): string {
  const hit = key.split(".").reduce<unknown>(
    (n, p) => (n && typeof n === "object" ? (n as Record<string, unknown>)[p] : undefined),
    en,
  );
  return typeof hit === "string" ? hit : key;
}

/* ---- driving the DOM ------------------------------------------------------ */

const act = (React as unknown as { act: (f: () => Promise<void> | void) => Promise<void> }).act;

function fire(el: Element, type: string) {
  el.dispatchEvent(new (globalThis as unknown as { Event: typeof Event }).Event(type, { bubbles: true }));
}

/**
 * React installs its own value tracker on controlled inputs; assigning `.value`
 * directly leaves the tracker holding the old string and the change event is
 * swallowed. The prototype setter is the documented way round it.
 */
function setValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = Object.getPrototypeOf(el);
  const desc = Object.getOwnPropertyDescriptor(proto, "value");
  if (desc?.set) desc.set.call(el, value);
  else el.value = value;
  fire(el, "input");
  fire(el, "change");
}

function byText(root: Element, text: string): Element {
  const wanted = text.trim();
  const all = [...root.querySelectorAll("button, a, span, label")];
  const hit = all.find((e) => e.textContent?.trim() === wanted);
  if (!hit) throw new Error(`no control reading ${JSON.stringify(wanted)}`);
  /* The label may be a <span> inside the button — climb to the clickable. */
  let el: Element | null = hit;
  while (el && !["BUTTON", "A", "INPUT", "LABEL"].includes(el.tagName)) el = el.parentElement;
  return el ?? hit;
}

async function applyStep(host: Element, step: Step, snaps: string[]) {
  if ("tick" in step) {
    await act(async () => { clock.advance(step.tick); });
    return;
  }
  if ("snap" in step) {
    snaps.push(`--- snapshot: ${step.snap}\n${snapshotHtml(host)}`);
    return;
  }
  if ("click" in step) {
    const el = byText(host, t(step.click));
    await act(async () => { (el as HTMLElement).click(); });
    return;
  }
  if ("clickSelector" in step) {
    const el = host.querySelector(step.clickSelector);
    if (!el) throw new Error(`no element matching ${step.clickSelector}`);
    await act(async () => { (el as HTMLElement).click(); });
    return;
  }
  if ("clickCard" in step) {
    /* Workflow cards are addressed by their id's label key, which is how the
       component labels them — never by position in the grid. */
    const el = byText(host, t(`factoryV2.workflow.${step.clickCard}.name`));
    await act(async () => { (el as HTMLElement).click(); });
    return;
  }
  if ("select" in step) {
    const label = [...host.querySelectorAll("label")].find(
      (l) => l.querySelector("span")?.textContent?.trim() === t(step.select),
    );
    const el = label?.querySelector("select");
    if (!el) throw new Error(`no select under ${step.select}`);
    await act(async () => { setValue(el as HTMLSelectElement, step.value); });
    return;
  }
  if ("type" in step) {
    const el = step.type === null
      ? host.querySelector("textarea")
      : host.querySelector(`[placeholder=${JSON.stringify(t(step.type))}]`);
    if (!el) throw new Error(`no field for ${step.type ?? "(the only textarea)"}`);
    await act(async () => { setValue(el as HTMLTextAreaElement, step.value); });
    return;
  }
  if ("attach" in step) {
    const input = host.querySelector('input[type="file"]') as HTMLInputElement | null;
    if (!input) throw new Error("no file input");
    const F = (globalThis as unknown as { File: typeof File }).File;
    const files = step.attach.map(([name, bytes]) => new F(["x".repeat(bytes)], name));
    /* happy-dom exposes `files` as a settable FileList-alike; assigning an
       array is how a picker result is simulated without a real dialog. */
    (input as unknown as { files: unknown }).files = files;
    await act(async () => { fire(input, "change"); });
    return;
  }
  throw new Error(`unknown step ${JSON.stringify(step)}`);
}

/* ---- one scenario --------------------------------------------------------- */

function formatCalls(calls: { fn: string; args: unknown[] }[]): string {
  if (calls.length === 0) return "  (none)";
  return calls
    .map((c, i) => `  ${String(i + 1).padStart(2, " ")}. ${c.fn}(${c.args.map((a) => JSON.stringify(a)).join(", ")})`)
    .join("\n");
}

async function runScenario(s: Scenario): Promise<string> {
  clock.reset();
  mod.resetCalls();
  mod.setScript(s.script ?? {});

  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);

  const snaps: string[] = [];
  await act(async () => {
    root.render(
      React.createElement(
        mod.I18nProvider,
        { locale: "en", messages: en, fallback: en },
        React.createElement(mod.FactoryV2, s.props as Record<string, unknown>),
      ),
    );
  });

  for (const step of s.steps) await applyStep(host, step, snaps);

  const calls = mod.getCalls();
  const pending = clock.pendingCount();
  const html = snapshotHtml(host);

  await act(async () => { root.unmount(); });
  host.remove();
  /*
    UNMOUNT MUST LEAVE NOTHING BEHIND. Every timer in this component is created
    in a `useEffect` with a cleanup, and a dropped cleanup is the classic
    casualty of moving an effect into a hook module — it presents as a run that
    skips a station, not as an error. So the count after unmount is part of the
    baseline.
  */
  const leaked = clock.pendingCount();

  return [
    `=== ${s.id}`,
    `pins: ${s.pins}`,
    `--- calls (in order)`,
    formatCalls(calls),
    `--- timers pending at end of script: ${pending}`,
    `--- timers still pending after unmount: ${leaked}`,
    ...snaps,
    `--- final dom`,
    html,
    "",
  ].join("\n");
}

/* ---- the run -------------------------------------------------------------- */

const chosen = SCENARIOS.filter((s) => !ONLY || s.id.includes(ONLY));
if (chosen.length === 0) {
  console.error(`factory-v2-oracle: --only ${ONLY} matched no scenario`);
  process.exit(2);
}

const parts: string[] = [
  "# FactoryV2 oracle baseline",
  "#",
  "# Generated by scripts/factory-v2-oracle.mts. Do not edit by hand: it is a",
  "# record of what the component does, and a hand-edit is a claim nobody ran.",
  `# scenarios: ${chosen.length}`,
  "",
];
let failed = 0;
for (const s of chosen) {
  try {
    parts.push(await runScenario(s));
  } catch (err) {
    failed++;
    parts.push(`=== ${s.id}\n!!! SCENARIO THREW: ${(err as Error).message}\n`);
  }
}
const report = parts.join("\n");

if (CAPTURE) {
  mkdirSync(path.dirname(BASELINE), { recursive: true });
  writeFileSync(BASELINE, report);
  console.log(`captured ${chosen.length} scenarios -> ${path.relative(REPO, BASELINE)} (${report.length} bytes)`);
  if (failed > 0) console.log(`WARNING: ${failed} scenario(s) threw and the baseline records the throw`);
  summary({ name: "factory-v2-oracle", passed: chosen.length - failed, failed });
} else {
  if (!existsSync(BASELINE)) {
    console.error("factory-v2-oracle: no baseline. Run with --capture on an untouched tree first.");
    process.exit(2);
  }
  if (ONLY) {
    console.error("factory-v2-oracle: --only cannot be compared against the full baseline. Use it with --capture off only for eyeballing, and diff the whole file to judge a move.");
    process.exit(2);
  }
  const base = readFileSync(BASELINE, "utf8");
  if (base === report) {
    console.log(`${chosen.length} scenarios · diff empty`);
    summary({ name: "factory-v2-oracle", passed: chosen.length, failed: 0 });
  } else {
    /* Per-scenario, so a red run names the state rather than a line number. */
    const split = (text: string) => {
      const out = new Map<string, string>();
      for (const chunk of text.split(/^=== /m).slice(1)) {
        out.set(chunk.split("\n")[0], chunk);
      }
      return out;
    };
    const a = split(base);
    const b = split(report);
    let bad = 0;
    for (const s of chosen) {
      if (a.get(s.id) !== b.get(s.id)) {
        bad++;
        console.log(`DIFF  ${s.id}`);
      }
    }
    if (bad === 0) {
      console.log("DIFF  (header or scenario set changed, no individual scenario differs)");
      bad = 1;
    }
    const out = path.join(REPO, "node_modules/.cache/factory-v2-oracle/current.txt");
    writeFileSync(out, report);
    console.log(`full output written to ${path.relative(REPO, out)} — diff it against ${path.relative(REPO, BASELINE)}`);
    summary({ name: "factory-v2-oracle", passed: chosen.length - bad, failed: bad });
  }
}

#!/usr/bin/env node
/*
  queue — the standing queue, as rows on the shared record.

    queue add <id> --what "..." [--needs a,b] [--blocks c,d]
    queue resolve <id> --how "..."
    queue list [--aged <hours>]

  Not a directory of files and not my memory. Anak, 2026-09-20: a queued item
  should age itself and reorder by what is blocked behind it, so the pressure
  lives in the queue rather than in repeated asks in the main thread.
*/
import { execFileSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseQueue, tocOrder, aged } from "./lib/queue.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const cmd = argv[0], id = argv[1];
const flag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const rec = (args) => execFileSync("node", [resolve(REPO, "scripts/record.mjs"), ...args],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const append = (body, ref) => rec(["append", "--kind", "signal", "--channel", "app",
  "--actor", "queue", "--trust", "system", "--ref", ref, "--body", body]);

if (cmd === "add") {
  if (!id || !flag("what")) { console.error("queue add <id> --what \"...\" [--needs a,b] [--blocks c,d]"); process.exit(2); }
  const needs = flag("needs") ? ` · needs=${flag("needs")}` : "";
  const blocks = flag("blocks") ? ` · blocks=${flag("blocks")}` : "";
  process.stdout.write(append(`QUEUED ${id}${needs}${blocks} · ${flag("what")}`, `queue:${id}`));
} else if (cmd === "resolve") {
  if (!id || !flag("how")) { console.error("queue resolve <id> --how \"...\"\n\n  How it resolved is the point — an item that vanishes teaches nothing, and\n  the reason is often that the blocker was never real."); process.exit(2); }
  process.stdout.write(append(`RESOLVED ${id} · ${flag("how")}`, `queue:${id}`));
} else if (cmd === "list") {
  const rows = JSON.parse(rec(["read", "--json"])).rows ?? JSON.parse(rec(["read", "--json"]));
  const items = parseQueue(rows);
  const hrs = flag("aged");
  const list = hrs ? aged(items, Number(hrs)) : tocOrder(items);
  if (!list.length) { console.log("queue: empty" + (hrs ? ` (nothing older than ${hrs}h)` : "")); process.exit(0); }
  console.log(`weight  age    id                       what`);
  for (const i of list) {
    const ageH = ((Date.now() - Date.parse(i.at)) / 3600e3).toFixed(1);
    console.log(`${String(i.weight).padStart(5)}  ${ageH.padStart(5)}h  ${i.id.padEnd(24)} ${i.what.slice(0, 60)}`);
    if (i.needs.length) console.log(`                       needs: ${i.needs.join(", ")}`);
  }
  console.log(`\nSUMMARY queue ${list.length} open${hrs ? ` · aged past ${hrs}h` : ""}`);
} else { console.error("usage: queue add|resolve|list"); process.exit(2); }

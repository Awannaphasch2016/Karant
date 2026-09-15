#!/usr/bin/env node
// tg-close — mark a CSW card resolved out-of-band, so its buttons stop being
// a write path. The bot's stale-card guard renders the closure on next tap.
//   node scripts/tg-close.mjs <qid> "resolution text"
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const [qid, ...rest] = process.argv.slice(2);
const why = rest.join(" ");
if (!qid || !why) { console.error('tg-close <qid> "resolution"'); process.exit(2); }
const p = "/tmp/claude-1000/-workspaces-karant/tgbot-state.json";
const d = existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {};
(d.closed ??= {})[qid] = why;
writeFileSync(p, JSON.stringify(d));
console.log(`closed ${qid}: ${why}`);

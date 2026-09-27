#!/usr/bin/env node
/*
  YouTube transcripts behind ONE door, with a declared [[Failover order]].

  THE DOOR IS SINGULAR AND THE PROVIDER IS NOT. `docs/agents/routes.md` requires
  one task-class → one entry, because a caller who picks among paths is a caller
  somebody has to debug. That rule is kept: this script is still the only door.
  What changed 2026-09-19 is that the PROVIDER behind it is an ordered bench,
  and the switching happens below the line where judgment operates.

  THE TRIGGER IS ECONOMIC, NOT ONLY HEALTH. Ordinary failover advances when a
  provider is DOWN. Ours also advances when a provider is SPENT — a perfectly
  healthy Supadata returning `limit-exceeded` is skipped for the rest of the
  month, not retried. Measured 2026-09-19: the previous single-provider version
  had no quota handling, so one `limit-exceeded` failed an entire 15-video batch
  and burned a call per video doing it.

  Hence the BREAKER: a provider that reports exhaustion is taken off the bench
  for the remainder of the run. Retrying a monthly quota fifteen times is not
  resilience, it is fifteen identical refusals.

  Order is SUPADATA FIRST because the 2026-09-15 screen qualified it as the
  champion (real free tier, keyed, revocable). TranscriptAPI is the qualified
  alternative behind the same seam — cheaper paid tier if volume grows.

    node scripts/experiments/fetch-transcripts.mjs <outdir> <videoId...>
*/
import { writeFileSync, mkdirSync } from "node:fs";

/* Exhaustion is not failure. It is the same provider, next window. */
const isExhausted = (s) => /limit[- ]?exceeded|quota|insufficient credit|payment required/i.test(s);

const PROVIDERS = [
  {
    name: "supadata",
    /* Three spellings accepted: the key was filed as SUPERDATA_API before the
       rename, and a rename must not break a run mid-flight. */
    key: () => process.env.SUPADATA_API_KEY ?? process.env.SUPADATA_API ?? process.env.SUPERDATA_API,
    async fetchText(id, key) {
      const r = await fetch(
        `https://api.supadata.ai/v1/youtube/transcript?url=https://youtu.be/${id}&text=true`,
        { headers: { "x-api-key": key } },
      );
      const d = await r.json().catch(() => ({}));
      if (!d.content) throw new Error(d.error ?? d.message ?? `no content (HTTP ${r.status})`);
      return d.content;
    },
  },
  {
    name: "transcriptapi",
    key: () => process.env.TRANSCRIPT_API_KEY ?? process.env.TRANSCRIPT_API,
    async fetchText(id, key) {
      const r = await fetch(
        `https://transcriptapi.com/api/v1/youtube/transcript?video_id=${id}`,
        { headers: { Authorization: `Bearer ${key}` } },
      );
      const d = await r.json().catch(() => ({}));
      /* Returns SEGMENTS, not prose — joined here so both providers hand the
         caller the same shape. A caller that could tell them apart would be a
         caller coupled to the provider, which is the thing the seam prevents. */
      if (!Array.isArray(d.transcript)) throw new Error(d.error ?? d.message ?? `no transcript (HTTP ${r.status})`);
      return d.transcript.map((s) => s.text).join(" ").replace(/\s+/g, " ").trim();
    },
  },
];

const [outdir, ...ids] = process.argv.slice(2);
if (!outdir || !ids.length) { console.error("usage: fetch-transcripts.mjs <outdir> <videoId...>"); process.exit(2); }

/* Refuse by NAME. "No key" sends someone to check all of them. */
const bench = PROVIDERS.filter((p) => p.key());
if (!bench.length) {
  console.error(`REFUSED: no provider key. Need one of ${PROVIDERS.map((p) => p.name).join(" · ")} — ` +
    `SUPADATA_API / TRANSCRIPT_API in env.`);
  process.exit(3);
}
console.error(`bench: ${bench.map((p) => p.name).join(" → ")}` +
  (bench.length < PROVIDERS.length ? `  (unkeyed, off the bench: ${PROVIDERS.filter((p) => !p.key()).map((p) => p.name).join(", ")})` : ""));

mkdirSync(outdir, { recursive: true });
const open = new Set(bench.map((p) => p.name));   // breaker: closed = usable
const served = {};
let ok = 0, fail = 0;

for (const id of ids) {
  let done = false;
  const tried = [];
  for (const p of bench) {
    if (!open.has(p.name)) continue;
    try {
      const text = await p.fetchText(id, p.key());
      writeFileSync(`${outdir}/${id}.txt`, text);
      console.log(`${id}: ${text.length} chars  [${p.name}]`);
      served[p.name] = (served[p.name] ?? 0) + 1; ok++; done = true; break;
    } catch (e) {
      const msg = String(e.message);
      tried.push(`${p.name}: ${msg}`);
      if (isExhausted(msg)) {
        open.delete(p.name);
        console.error(`  ${p.name} EXHAUSTED — off the bench for this run (${msg})`);
      }
    }
  }
  if (!done) { console.error(`${id}: FAILED — ${tried.join(" | ") || "no provider left on the bench"}`); fail++; }
}

const by = Object.entries(served).map(([n, c]) => `${n} ${c}`).join(" · ");
console.log(`SUMMARY fetch-transcripts ${ok}/${ids.length}${fail ? ` · ${fail} failed` : ""}${by ? ` · served by ${by}` : ""}`);
process.exit(fail ? 1 : 0);

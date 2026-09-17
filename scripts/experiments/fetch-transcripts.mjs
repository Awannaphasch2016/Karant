#!/usr/bin/env node
// YouTube transcripts via Supadata (the 09-15 screen's chosen adapter).
// Key: SUPADATA_API_KEY | SUPADATA_API | SUPERDATA_API (the early misspelling
// Anak is renaming — both accepted so the rename can't break a run).
//   node scripts/experiments/fetch-transcripts.mjs <outdir> <videoId...>
import { writeFileSync, mkdirSync } from "node:fs";
const KEY = process.env.SUPADATA_API_KEY ?? process.env.SUPADATA_API ?? process.env.SUPERDATA_API;
if (!KEY) { console.error("REFUSED: no SUPADATA_API_KEY / SUPADATA_API / SUPERDATA_API in env"); process.exit(3); }
const [outdir, ...ids] = process.argv.slice(2);
if (!outdir || !ids.length) { console.error("usage: fetch-transcripts.mjs <outdir> <videoId...>"); process.exit(2); }
mkdirSync(outdir, { recursive: true });
let ok = 0, fail = 0;
for (const id of ids) {
  try {
    const r = await fetch(`https://api.supadata.ai/v1/youtube/transcript?url=https://youtu.be/${id}&text=true`, { headers: { "x-api-key": KEY } });
    const d = await r.json();
    if (!d.content) throw new Error(d.error ?? `no content (HTTP ${r.status})`);
    writeFileSync(`${outdir}/${id}.txt`, d.content);
    console.log(`${id}: ${d.content.length} chars`); ok++;
  } catch (e) { console.error(`${id}: FAILED — ${e.message}`); fail++; }
}
console.log(`SUMMARY fetch-transcripts ${ok}/${ids.length}${fail ? ` · ${fail} failed` : ""}`);
process.exit(fail ? 1 : 0);

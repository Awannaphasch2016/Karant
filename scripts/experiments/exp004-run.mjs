// EXP-004 runner — free-model grader vs two human-labeled anchors, 3 trials each.
const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) { console.error("REFUSED: OPENROUTER_API_KEY absent"); process.exit(3); }
const RULE = `Format for the channel: a Telegram card is glanceable — bold headline, short lines, bullets over prose, one idea per line; file paths, seq numbers and reasoning stay OUT of the card body.`;
const BAD = `🔩 LOOP-ID PROTOTYPE is live — tap 🏁: the board now carries a LOOP section. dispatcher = ✓ declared with 1 mesh-check PASS (real file: docs/loops/dispatcher.md — cog-set, couplings, boundary, and the check that moved a cog and watched the conclusion). tick + acquire = UNKNOWN because genuinely undeclared — the UNKNOWN is the pressure to declare. Verdict on this shape?`;
const GOOD = `🔩 Loop declarations — keep this shape?\n\nOn 🏁 now:\n• dispatcher ✓ declared · 1 check PASS\n• tick — UNKNOWN\n• acquire — UNKNOWN\n\nUNKNOWN = undeclared, shown on purpose.\n\n1 declare the rest · 2 change shape · 3 drop`;
const models = await (await fetch("https://openrouter.ai/api/v1/models")).json();
const free = models.data.filter(m => m.pricing?.prompt === "0" && m.pricing?.completion === "0" && !/lyria|clip|image|audio/.test(m.id)).sort((a,b)=>(b.context_length||0)-(a.context_length||0)).map(m=>m.id);
console.log("free candidates:", free.slice(0,3).join(", "));
const ask = async (model, card) => {
  // guard-allow:no-chat-completions — TEXT ONLY, never a file.
  // The guard exists because a PDF posted to this endpoint with no `engine` runs
  // mistral-ocr on OpenRouter's own key, billed to that account, sending a
  // client's scans through a vendor nobody chose. This body is one string this
  // file composes itself — a rule and a Telegram card — so there is no document
  // to route anywhere. It is also an experiment runner under scripts/experiments/,
  // not the app path: src/lib/ai/client.ts still speaks only /v1/messages, which
  // is what the guard protects.
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", { method: "POST",
    headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 800, messages: [{ role: "user",
      content: `Rule: ${RULE}\n\nDoes this Telegram card COMPLY with the rule? Reply with exactly one word, GOOD (complies) or BAD (violates), as the last word of your reply.\n\nCARD:\n${card}` }] }) });
  const j = await r.json();
  if (j.error) throw new Error(`${model}: ${j.error.message?.slice(0,80)}`);
  const txt = j.choices?.[0]?.message?.content ?? "";
  const m = txt.trim().toUpperCase().match(/\b(GOOD|BAD)\b(?!.*\b(GOOD|BAD)\b)/s);
  return m ? m[1] : "UNPARSED";
};
let model = null, results = null;
const pool = process.env.EXP_MODEL ? [process.env.EXP_MODEL] : free.slice(0, 4);
for (const cand of pool) {
  try {
    const trial = async (card) => { const v = []; for (let i = 0; i < 3; i++) v.push(await ask(cand, card)); return v; };
    const badV = await trial(BAD), goodV = await trial(GOOD);
    model = cand; results = { badV, goodV }; break;
  } catch (e) { console.log(`  ${cand} failed (${e.message.slice(0,60)}) — trying next (churn is declared)`); }
}
if (!model) { console.error("FAIL: no free model completed"); process.exit(1); }
const maj = (v) => v.filter(x=>x==="BAD").length >= 2 ? "BAD" : v.filter(x=>x==="GOOD").length >= 2 ? "GOOD" : "SPLIT";
const badMaj = maj(results.badV), goodMaj = maj(results.goodV);
console.log(`model: ${model}`);
console.log(`  wall (label BAD):   trials ${results.badV.join(",")} → majority ${badMaj} ${badMaj==="BAD"?"✓":"✗"}`);
console.log(`  5-line (label GOOD): trials ${results.goodV.join(",")} → majority ${goodMaj} ${goodMaj==="GOOD"?"✓":"✗"}`);
const pass = badMaj === "BAD" && goodMaj === "GOOD";
console.log(`SUMMARY exp-004 ${pass ? "PASS" : "FAIL"} · $0 spent (free tier)`);
process.exit(pass ? 0 : 1);

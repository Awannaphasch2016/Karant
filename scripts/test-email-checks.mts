/**
 * test-email-checks — "Send test" in the /admin template editor (0085).
 *
 * NO NETWORK, NO DATABASE, NO .env: the Supabase client is a stub (the claim
 * RPC answers what each section sets), `fetch` is a tripwire outside the
 * sections that expect a send, and the Resend settings are fake values.
 *
 *   THE GATES   one plain address; the DRAFT passes the template rules (the
 *               link rule included); sending is configured — all BEFORE the
 *               claim, so none of them spends the allowance; then the claim:
 *               not_allowed and limit_reached never reach Resend.
 *   THE EMAIL   [Test] in the subject, the banner naming sender and
 *               organisation, the organisation's real (defanged) details, a
 *               real sign-in link, Reply-To the sender, the typed address only.
 *   THE LIMIT   TEST_SENDS_PER_DAY equals 0085's v_limit.
 *   THE RULE    only the editor's action sends a test; no API route does.
 *
 * Who may claim, and the count itself, are asked of the database in
 * email-template-checks' live half.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  TEST_SENDS_PER_DAY, isSingleAddress, sendTestEmail, testBanner, withBanner,
} from "../src/lib/email/test-email.ts";
import { DEFAULT_TEMPLATES } from "../src/lib/email/templates.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0, failed = 0;
const check = (name: string, ok: boolean, detail?: string) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (ok) passed++; else failed++;
};

/* ---------------------------------------------------------------- the rig */

const TO = "tester@client.test";
const SENDER = "owner@acme.test";

let calls: { body: Record<string, unknown> }[] = [];
let answer: { status: number; body: unknown } = { status: 200, body: { id: "em_test_9" } };
const recordingFetch = async (_url: string, init: RequestInit) => {
  calls.push({ body: JSON.parse(String(init.body)) });
  return new Response(JSON.stringify(answer.body), { status: answer.status });
};
let tripped = 0;
globalThis.fetch = (async () => { tripped++; return new Response("{}", { status: 500 }); }) as typeof fetch;

const configure = (on: boolean) => {
  for (const k of ["RESEND_API_KEY", "RESEND_FROM_EMAIL", "NEXT_PUBLIC_APP_URL"]) delete process.env[k];
  if (on) {
    process.env.RESEND_API_KEY = "re_test_not_a_real_key";
    process.env.RESEND_FROM_EMAIL = "Karant <invite@karant.test>";
    process.env.NEXT_PUBLIC_APP_URL = "https://app.karant.test";
  }
};

type Claim = { status: string; used: number; day_limit: number };
function stubCtx(claim: Claim | null, org: unknown = { name: "Acme <b>Co</b>", slug: "acme" }) {
  let claims = 0;
  const supabase = {
    from: () => {
      const b = { select: () => b, eq: () => b, maybeSingle: async () => ({ data: org, error: null }) };
      return b;
    },
    auth: { getUser: async () => ({ data: { user: { email: SENDER } }, error: null }) },
    rpc: async (name: string) => {
      if (name !== "karant_claim_email_test") throw new Error(`unexpected rpc ${name}`);
      claims++;
      return { data: claim ? [claim] : [], error: null };
    },
  };
  const ctx = {
    supabase,
    t: (key: string, vars?: Record<string, unknown>) => `[${key}${vars ? ` ${JSON.stringify(vars)}` : ""}]`,
  } as unknown as Parameters<typeof sendTestEmail>[0];
  return { ctx, claims: () => claims };
}

const d = DEFAULT_TEMPLATES.member_added;
const draft = { orgId: "org-1", key: "member_added", subject: d.subject, html: d.html, to: TO };
const ALLOWED: Claim = { status: "allowed", used: 3, day_limit: 10 };

/* ------------------------------------------------------------- the gates */

console.log("\none plain address\n");
check("a plain address is one address", isSingleAddress("tester@client.test") && isSingleAddress("  a.b+c@sub.example.co.th "));
for (const bad of ["", "tester", "a@b", "a@b.co, c@d.co", "a@b.co;c@d.co", "Name <a@b.co>", "a b@c.co", "a@b.co\nBcc: x@y.co"]) {
  check(`refused: ${JSON.stringify(bad)}`, !isSingleAddress(bad));
}

console.log("\nnothing is claimed until the draft and the settings are right\n");
{
  configure(true);
  const { ctx, claims } = stubCtx(ALLOWED);
  const r = await sendTestEmail(ctx, { ...draft, to: "a@b.co, c@d.co" }, { log: () => {} });
  check("a list of addresses: refused, no claim, nothing sent", !r.ok && claims() === 0 && tripped === 0, r.message);
}
{
  configure(true);
  const { ctx, claims } = stubCtx(ALLOWED);
  const r = await sendTestEmail(ctx, { ...draft, html: `${d.html}<a href="https://karant-verify.example/login">x</a>` }, { log: () => {} });
  check("a draft with a foreign link: refused like Save, with the problem, no claim",
    !r.ok && !!r.problems?.some((p) => p.code === "foreignLink") && claims() === 0 && tripped === 0, r.message);
}
{
  configure(true);
  const { ctx, claims } = stubCtx(ALLOWED);
  const r = await sendTestEmail(ctx, { ...draft, html: "<p>no link</p>" }, { log: () => {} });
  check("a draft missing its sign-in link: refused, no claim", !r.ok && claims() === 0 && tripped === 0);
}
{
  configure(false);
  const { ctx, claims } = stubCtx(ALLOWED);
  const r = await sendTestEmail(ctx, draft, { log: () => {} });
  check("sending not configured: refused BEFORE the claim — nobody's allowance is spent",
    !r.ok && r.message.includes("notConfigured") && claims() === 0 && tripped === 0, r.message);
}

{
  configure(true);
  process.env.RESEND_FROM_EMAIL = "Karant <someone@gmail.com>";
  const { ctx, claims } = stubCtx(ALLOWED);
  const lines: string[] = [];
  const r = await sendTestEmail(ctx, draft, { log: (l) => lines.push(l) });
  check("a free-mail From (Resend would refuse it): refused BEFORE the claim, reason in the log only",
    !r.ok && r.message.includes("notConfigured") && claims() === 0 && tripped === 0 &&
    lines[0]?.includes("free-mail") && !r.message.includes("RESEND"), `${r.message} · ${lines[0]}`);
}

console.log("\nthe claim decides\n");
{
  configure(true);
  calls = [];
  const { ctx, claims } = stubCtx({ status: "not_allowed", used: 0, day_limit: 10 });
  const r = await sendTestEmail(ctx, draft, { fetchImpl: recordingFetch, log: () => {} });
  check("not_allowed (not Owner/Admin, or an agent): nothing sent", !r.ok && claims() === 1 && calls.length === 0, r.message);
}
{
  configure(true);
  calls = [];
  const { ctx } = stubCtx({ status: "limit_reached", used: 10, day_limit: 10 });
  const r = await sendTestEmail(ctx, draft, { fetchImpl: recordingFetch, log: () => {} });
  check("limit_reached: nothing sent, and none left", !r.ok && calls.length === 0 && r.left === 0 && r.message.includes("limit"), r.message);
}

/* -------------------------------------------------------------- the email */

console.log("\nwhat a test looks like\n");
{
  configure(true);
  calls = [];
  answer = { status: 200, body: { id: "em_test_9" } };
  const { ctx } = stubCtx(ALLOWED, { name: "Acme <b>Co</b> acme.io", slug: "acme" });
  const lines: string[] = [];
  const r = await sendTestEmail(ctx, { ...draft, to: `  ${TO} ` }, { fetchImpl: recordingFetch, log: (l) => lines.push(l) });
  const b = calls[0]?.body ?? {};
  const html = String(b.html ?? "");
  check("allowed: sent once, to the typed address and nobody else", r.ok && calls.length === 1 && JSON.stringify(b.to) === JSON.stringify([TO]));
  check("the subject starts [Test]", String(b.subject).startsWith("[Test] "), String(b.subject));
  check("the banner sits right after <body> and names the sender and the organisation",
    /<body[^>]*><div[^>]*><strong>Test email\.<\/strong> Sent by owner@acme\.test/.test(html));
  check("the organisation's real name is in it — escaped, and its address defanged",
    html.includes("Acme &lt;b&gt;Co&lt;/b&gt;") && !html.includes("<b>Co</b>") && !html.includes("acme.io"));
  check("the sign-in link is Karant's real one", html.includes(`href="https://app.karant.test/login"`));
  check("Reply-To is the sender", b.reply_to === SENDER);
  check("what is left comes from the claim (10 − 3 used)", r.ok && r.left === 7, JSON.stringify(r));
  check("the log line has the id and NOT the recipient", lines.length === 1 && lines[0].includes("em_test_9") && !lines[0].includes(TO), lines[0]);
}
{
  configure(true);
  calls = [];
  const inv = DEFAULT_TEMPLATES.invitation;
  const { ctx } = stubCtx(ALLOWED);
  await sendTestEmail(ctx, { ...draft, key: "invitation", subject: inv.subject, html: inv.html }, { fetchImpl: recordingFetch, log: () => {} });
  const html = String(calls[0]?.body.html ?? "");
  check("an invitation test says its link is an example, and fills every placeholder",
    html.includes("is an example and does not work") && !/\{\{/.test(html) && html.includes("https://app.karant.test/invite/example"));
}
{
  configure(true);
  calls = [];
  answer = { status: 403, body: { name: "validation_error", message: "The karant.test domain is not verified." } };
  const { ctx, claims } = stubCtx(ALLOWED);
  const lines: string[] = [];
  let threw = false;
  let r;
  try { r = await sendTestEmail(ctx, draft, { fetchImpl: recordingFetch, log: (l) => lines.push(l) }); } catch { threw = true; }
  check("Resend refusing: an outcome with Resend's reason, not a throw — and the claim still counted",
    !threw && !!r && !r.ok && r.message.includes("not verified") && claims() === 1, r?.message);
  check("…logged without the recipient", lines.length === 1 && !lines[0].includes(TO));
  answer = { status: 200, body: { id: "em_test_9" } };
}
check("a banner with no <body> goes first", withBanner("<p>x</p>", "<div>B</div>") === "<div>B</div><p>x</p>");
check("the banner escapes what it is given", !testBanner("member_added", "<i>x</i>", "a@b.co").includes("<i>x</i>"));

/* -------------------------------------------------------------- the limit */

console.log("\nthe limit\n");
const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const sql = readFileSync(join(ROOT, "supabase/migrations/0085_email_test_sends.sql"), "utf8");
const sqlLimit = Number(sql.match(/v_limit\s+constant\s+int\s*:=\s*(\d+)/)?.[1]);
check("TEST_SENDS_PER_DAY is the number 0085 enforces", TEST_SENDS_PER_DAY === sqlLimit && sqlLimit === 10, `code ${TEST_SENDS_PER_DAY}, sql ${sqlLimit}`);

/* --------------------------------------------------------------- the rule */

console.log("\nthe rule: only the editor sends a test\n");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const SRC = walk(join(ROOT, "src")).map((p) => ({ path: relative(ROOT, p).replaceAll("\\", "/"), text: code(readFileSync(p, "utf8")) }));
const routes = SRC.filter((f) => f.path.startsWith("src/app/api/") && /sendTestEmail|sendTest\b|["']test["']/.test(f.text));
check("no API route sends a test, or offers a \"test\" op", routes.length === 0, routes.map((f) => f.path).join(", "));
const callers = SRC.filter((f) => f.path.startsWith("src/app/") && /\bsendTestEmail\(/.test(f.text)).map((f) => f.path).sort();
check("the callers are the editor's action and the editor itself",
  JSON.stringify(callers) === JSON.stringify(["src/app/(app)/admin/EmailTemplatesPanel.tsx", "src/app/(app)/admin/email-template-actions.ts"]),
  callers.join(", "));

check("no request left this process outside the sections that expected one", tripped === 0, `${tripped}`);

summary({ name: "test-email-checks", passed, failed, skipped: 0 });

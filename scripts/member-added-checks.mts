/**
 * member-added-checks — the "added to an organisation" email (2026-09-18).
 *
 * NO NETWORK, NO DATABASE. The Supabase client is a stub that answers from a
 * table map, and `fetch` is replaced before anything runs by one that records
 * the request and answers like Resend — and by a tripwire outside the sections
 * that expect a send. The Resend settings are fake values set here; this
 * script loads no .env file, so a real key cannot be reached.
 *
 *   PURE        the link origin, which template is chosen, role names.
 *   THE SEND    what reaches Resend: address, Reply-To, escaped values, the
 *               saved template or the default; every way it does NOT send, and
 *               that it never throws and never logs the address.
 *   THE ADD     `addMemberByEmail` sends only when asked, only on `added`, and
 *               a failed email leaves the person added.
 *   THE RULE    only the /admin/members form asks. Pinned in the source: the
 *               form's action passes `sendWelcome`, no route does, and nothing
 *               else in src/ calls a send.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { appOrigin, chooseTemplate, defangLinks, humaniseRole, sendMemberAddedEmail } from "../src/lib/email/member-added.ts";
import { DEFAULT_TEMPLATES } from "../src/lib/email/templates.ts";
import { addMemberByEmail } from "../src/lib/admin/members.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0, failed = 0;
const check = (name: string, ok: boolean, detail?: string) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (ok) passed++; else failed++;
};

/* ---------------------------------------------------------------- the rig */

const ADDRESS = "new.person@client.test";
const ADMIN = "admin@acme.test";

type Call = { url: string; body: Record<string, unknown>; headers: Record<string, string> };
let calls: Call[] = [];
let answer: { status: number; body: unknown } = { status: 200, body: { id: "em_test_1" } };
const recordingFetch = async (url: string, init: RequestInit) => {
  calls.push({ url, body: JSON.parse(String(init.body)), headers: init.headers as Record<string, string> });
  return new Response(JSON.stringify(answer.body), { status: answer.status });
};
/* Every section below that does not expect a send runs with this: a request
   that gets out is a failure, not a silent pass. */
let tripped = 0, trippedEver = 0;
const tripwire = async () => { tripped++; trippedEver++; return new Response("{}", { status: 500 }); };
globalThis.fetch = tripwire as typeof fetch;

const configure = (on: boolean) => {
  for (const k of ["RESEND_API_KEY", "RESEND_FROM_EMAIL", "NEXT_PUBLIC_APP_URL"]) delete process.env[k];
  if (on) {
    process.env.RESEND_API_KEY = "re_test_not_a_real_key";
    process.env.RESEND_FROM_EMAIL = "Karant <invite@karant.test>";
    process.env.NEXT_PUBLIC_APP_URL = "https://app.karant.test/";
  }
};
configure(false);

type Answer = { data?: unknown; error?: { message: string } | null };
function stubCtx(tables: Record<string, Answer>, opts: { user?: { email?: string } | null; rpc?: string } = {}) {
  const reads: string[] = [];
  const builder = (table: string) => {
    const b = {
      select: () => b,
      eq: () => b,
      maybeSingle: async () => {
        reads.push(table);
        const a = tables[table] ?? {};
        return { data: a.data ?? null, error: a.error ?? null };
      },
    };
    return b;
  };
  const supabase = {
    from: (t: string) => builder(t),
    rpc: async () => ({ data: [{ status: opts.rpc ?? "added" }], error: null }),
    auth: {
      getUser: async () => {
        reads.push("auth.getUser");
        return { data: { user: opts.user === undefined ? { email: ADMIN } : opts.user }, error: null };
      },
    },
  };
  const ctx = {
    supabase,
    t: (key: string) => `[${key}]`,
    revalidate: () => {},
    getOrgId: async () => "org-1",
  } as unknown as Parameters<typeof addMemberByEmail>[0];
  return { ctx, reads };
}

const ORG = { data: { name: `Acme <b>Bold</b> & "Co"`, slug: "acme" } };
const baseTables = (): Record<string, Answer> => ({
  orgs: ORG,
  org_roles: { data: { label: "Site Reliability" } },
  email_templates: {},
});
const input = { orgId: "org-1", email: ADDRESS, role: "site_reliability" };

/* ------------------------------------------------------------------- pure */

console.log("\nthe link origin\n");
check("a configured origin loses its trailing slash", appOrigin("https://karant-ai.vercel.app/") === "https://karant-ai.vercel.app");
check("localhost is an origin (development)", appOrigin("http://localhost:3000") === "http://localhost:3000");
for (const bad of ["", "karant-ai.vercel.app", "/login", "https://x.test/app", "javascript:alert(1)", "https://a b.test"]) {
  check(`not an origin, so nothing is sent: ${JSON.stringify(bad)}`, appOrigin(bad) === null);
}

console.log("\nwhich template\n");
const def = DEFAULT_TEMPLATES.member_added;
check("nothing saved → the default", chooseTemplate(null).source === "default");
const good = { subject: "Welcome to {{ .OrgName }}", html: `<a href="{{ .SignInURL }}">in</a>` };
check("a saved template that passes the rules is used", chooseTemplate(good).source === "saved" && chooseTemplate(good).template === good);
const noLink = { subject: "Hi", html: "<p>no link</p>" };
const c1 = chooseTemplate(noLink);
check("a saved template that lost its sign-in link → the default, and why",
  c1.source === "default_because_saved_invalid" && c1.template === def && c1.problems.some((p) => p.code === "requiredMissing"));
check("a saved template naming a retired placeholder → the default",
  chooseTemplate({ subject: "x", html: `${good.html}{{ .Gone }}` }).source === "default_because_saved_invalid");
check("a custom role key with no row reads as words", humaniseRole("site_reliability") === "Site Reliability");

console.log("\nwhat an organisation typed cannot become a link\n");
/* The test for "is this a link" is the shape a mail client autolinks: a scheme,
   or a dot between two letters. ZWSP breaks both and is invisible. */
const LINKY = /:\/\/|[A-Za-z0-9]\.[A-Za-z0-9]/;
check("a plain name is untouched", defangLinks("Acme Software Co") === "Acme Software Co");
for (const v of ["https://karant-verify.example/login", "karant-verify.example", "Visit acme.io today", "ftp://1.2.3.4"]) {
  const d = defangLinks(v);
  check(`defanged, and reads the same once the invisible spaces are removed: ${JSON.stringify(v)}`,
    !LINKY.test(d) && d.replaceAll("\u200B", "") === v, JSON.stringify(d));
}

/* --------------------------------------------------------------- the send */

console.log("\nwhen it does not send\n");
{
  configure(false);
  const { ctx, reads } = stubCtx(baseTables());
  const lines: string[] = [];
  const r = await sendMemberAddedEmail(ctx, input, { log: (l) => lines.push(l) });
  check("no Resend settings → not_configured, naming the variables",
    r.status === "not_configured" && r.missing.includes("RESEND_API_KEY") && r.missing.includes("RESEND_FROM_EMAIL"), JSON.stringify(r));
  check("…and nothing was read or sent before saying so", reads.length === 0 && tripped === 0, `reads=${reads.join(",")} requests=${tripped}`);
  check("…and the log line carries no address", lines.length === 1 && !lines[0].includes(ADDRESS) && !lines[0].includes(ADMIN), lines[0]);
}
{
  configure(true);
  const { ctx } = stubCtx(baseTables());
  const r = await sendMemberAddedEmail(ctx, input, { origin: null, log: () => {} });
  check("Resend set but no NEXT_PUBLIC_APP_URL → not_configured, never a relative link",
    r.status === "not_configured" && r.missing.join() === "NEXT_PUBLIC_APP_URL" && tripped === 0, JSON.stringify(r));
}
{
  configure(true);
  const t = baseTables();
  t.email_templates = { error: { message: "connection reset" } };
  const { ctx } = stubCtx(t);
  const r = await sendMemberAddedEmail(ctx, input, { log: () => {} });
  check("a failed template READ is not sent — the default must not override a saved edit on a blip",
    r.status === "failed" && /template/.test(r.error) && tripped === 0, JSON.stringify(r));
}
{
  configure(true);
  const { ctx } = stubCtx(baseTables(), { user: null });
  const r = await sendMemberAddedEmail(ctx, input, { log: () => {} });
  check("no adder to reply to → not sent", r.status === "failed" && tripped === 0, JSON.stringify(r));
}
{
  configure(true);
  const t = baseTables();
  t.orgs = {};
  const { ctx } = stubCtx(t);
  const r = await sendMemberAddedEmail(ctx, input, { log: () => {} });
  check("the organisation cannot be read → not sent", r.status === "failed" && tripped === 0, JSON.stringify(r));
}

console.log("\nwhat reaches Resend\n");
{
  configure(true);
  calls = []; answer = { status: 200, body: { id: "em_test_1" } };
  const { ctx } = stubCtx(baseTables());
  const lines: string[] = [];
  const r = await sendMemberAddedEmail(ctx, input, { fetchImpl: recordingFetch, log: (l) => lines.push(l) });
  const b = calls[0]?.body ?? {};
  const html = String(b.html ?? "");
  check("sent, with Resend's id", r.status === "sent" && r.id === "em_test_1" && calls.length === 1, JSON.stringify(r));
  check("to the address that was added, and only that one", JSON.stringify(b.to) === JSON.stringify([ADDRESS]));
  check("Reply-To is the admin who added them", b.reply_to === ADMIN);
  check("From is Karant's configured address", b.from === "Karant <invite@karant.test>");
  check("the sign-in link is absolute, from NEXT_PUBLIC_APP_URL", html.includes(`href="https://app.karant.test/login"`));
  check("the organisation's name is escaped, not markup",
    !html.includes("<b>Bold</b>") && html.includes("Acme &lt;b&gt;Bold&lt;/b&gt; &amp; &quot;Co&quot;"));
  check("the role is the organisation's own label", html.includes("Site Reliability"));
  check("no placeholder is left behind", !/\{\{/.test(html + String(b.subject)));
  check("the default template was used and the log says so", lines[0]?.includes(`"source":"default"`), lines[0]);
  check("the log line has the id and no address", lines[0]?.includes("em_test_1") && !lines[0].includes(ADDRESS) && !lines[0].includes(ADMIN));
}
{
  configure(true);
  calls = [];
  const t = baseTables();
  t.email_templates = { data: good };
  const { ctx } = stubCtx(t);
  await sendMemberAddedEmail(ctx, input, { fetchImpl: recordingFetch, log: () => {} });
  check("a valid saved template is what gets sent", String(calls[0]?.body.subject).startsWith("Welcome to Acme"), String(calls[0]?.body.subject));
}
{
  configure(true);
  calls = [];
  const t = baseTables();
  t.email_templates = { data: noLink };
  const { ctx } = stubCtx(t);
  const lines: string[] = [];
  await sendMemberAddedEmail(ctx, input, { fetchImpl: recordingFetch, log: (l) => lines.push(l) });
  check("a saved template that lost its link is NOT sent; the default goes instead",
    String(calls[0]?.body.html).includes("https://app.karant.test/login") && lines[0]?.includes("default_because_saved_invalid"), lines[0]);
}
{
  configure(true);
  calls = [];
  const t = baseTables();
  t.org_roles = {};
  const { ctx } = stubCtx(t);
  await sendMemberAddedEmail(ctx, input, { fetchImpl: recordingFetch, log: () => {} });
  check("a role with no row is named in words, not as a key", String(calls[0]?.body.html).includes("Site Reliability"));
}
{
  /* THE REVIEW'S ATTACK (2026-09-18): an organisation named after a phishing
     page, and a role label pointing at it. Karant's own link must survive; the
     organisation's must not be clickable anywhere — subject or body. */
  configure(true);
  calls = [];
  const t = baseTables();
  t.orgs = { data: { name: "Security alert: confirm at https://karant-verify.example/login", slug: "verify.example" } };
  t.org_roles = { data: { label: "See evil.example" } };
  const { ctx } = stubCtx(t);
  await sendMemberAddedEmail(ctx, input, { fetchImpl: recordingFetch, log: () => {} });
  const html = String(calls[0]?.body.html ?? "");
  const subject = String(calls[0]?.body.subject ?? "");
  check("an organisation name carrying an address is sent, but not as a link",
    calls.length === 1 && !subject.includes("://") && !subject.includes("karant-verify.example") &&
    !html.includes("karant-verify.example") && !html.includes("evil.example") && !html.includes("verify.example"),
    subject);
  check("…while Karant's own sign-in link is intact", html.includes(`href="https://app.karant.test/login"`));
  check("…and the email says Karant does not verify organisation names", html.includes("Karant does not verify organisation names"));
}
{
  /* A template written straight through PostgREST skips the editor's check —
     the policies let an Owner do that. The send runs the same rule, so the
     phishing link never leaves: the default goes instead. */
  configure(true);
  calls = [];
  const t = baseTables();
  t.email_templates = { data: { subject: "Action needed", html: `<a href="{{ .SignInURL }}">in</a><a href="https://karant-verify.example/login">verify</a>` } };
  const { ctx } = stubCtx(t);
  const lines: string[] = [];
  await sendMemberAddedEmail(ctx, input, { fetchImpl: recordingFetch, log: (l) => lines.push(l) });
  const html = String(calls[0]?.body.html ?? "");
  check("a saved template with a foreign link is NEVER sent — the default goes instead",
    calls.length === 1 && !html.includes("karant-verify.example") && lines[0]?.includes("default_because_saved_invalid"), lines[0]);
}
{
  /* EVERY placeholder the /admin preview offers must be FILLED in what is
     sent. The old check — "no {{ left" — could not fail: renderTemplate turns
     an unknown name into "" too. Each slot is marked, so an empty one shows. */
  configure(true);
  calls = [];
  const t = baseTables();
  const every = def.placeholders.map((p) => `[${p.name}={{ .${p.name} }}]`).join("");
  t.email_templates = { data: { subject: "s", html: `<a href="{{ .SignInURL }}">in</a>${every}` } };
  const { ctx } = stubCtx(t);
  await sendMemberAddedEmail(ctx, input, { fetchImpl: recordingFetch, log: () => {} });
  const sent = String(calls[0]?.body.html ?? "");
  const empty = def.placeholders.filter((p) => sent.includes(`[${p.name}=]`) || !sent.includes(`[${p.name}=`)).map((p) => p.name);
  check("every placeholder the editor offers is filled in the email that is sent", calls.length === 1 && empty.length === 0,
    empty.length ? `empty: ${empty.join(", ")}` : `${def.placeholders.length} filled`);
}
{
  configure(true);
  calls = []; answer = { status: 403, body: { name: "validation_error", message: "The karant.test domain is not verified." } };
  const { ctx } = stubCtx(baseTables());
  const lines: string[] = [];
  let threw = false;
  let r;
  try { r = await sendMemberAddedEmail(ctx, input, { fetchImpl: recordingFetch, log: (l) => lines.push(l) }); } catch { threw = true; }
  check("Resend refusing is an outcome, not a throw", !threw && r?.status === "failed" && /403/.test(r.status === "failed" ? r.error : ""), JSON.stringify(r));
  check("…logged with Resend's reason and without the address", lines[0]?.includes("not verified") && !lines[0].includes(ADDRESS), lines[0]);
  answer = { status: 200, body: { id: "em_test_1" } };
}

/* ---------------------------------------------------------------- the add */

console.log("\nthe add\n");
const quietly = async <T,>(fn: () => Promise<T>): Promise<{ value: T; logged: string[] }> => {
  const logged: string[] = [];
  const orig = console.log;
  console.log = (...a: unknown[]) => { logged.push(a.join(" ")); };
  try { return { value: await fn(), logged }; } finally { console.log = orig; }
};
{
  configure(true);
  calls = [];
  globalThis.fetch = recordingFetch as typeof fetch;
  const { ctx } = stubCtx(baseTables());
  const { value: r, logged } = await quietly(() => addMemberByEmail(ctx, "org-1", ` ${ADDRESS} `, "site_reliability", { sendWelcome: true }));
  check("asked to, on `added`: one email, to the trimmed address", calls.length === 1 && JSON.stringify(calls[0].body.to) === JSON.stringify([ADDRESS]));
  check("…and the result says it was sent, in a second sentence",
    r.ok && r.welcome === "sent" && r.message.includes("[members.add.added]") && r.message.includes("[members.add.welcome.sent]"), r.message);
  check("…and the server log line has no address", logged.length === 1 && !logged[0].includes(ADDRESS), logged[0]);
  globalThis.fetch = tripwire as typeof fetch;
}
{
  configure(true);
  tripped = 0;
  const { ctx, reads } = stubCtx(baseTables());
  const r = await addMemberByEmail(ctx, "org-1", ADDRESS, "developer");
  check("NOT asked (the bearer routes): no email, no extra reads, no `welcome`",
    r.ok && tripped === 0 && reads.length === 0 && r.welcome === undefined, `requests=${tripped} reads=${reads.length}`);
}
{
  configure(true);
  tripped = 0;
  const { ctx } = stubCtx(baseTables(), { rpc: "already_member" });
  const r = await addMemberByEmail(ctx, "org-1", ADDRESS, "developer", { sendWelcome: true });
  check("asked to, but already a member (a second press of Add): no email", !r.ok && tripped === 0 && r.welcome === undefined);
}
{
  configure(true);
  tripped = 0;
  const { ctx } = stubCtx(baseTables(), { rpc: "not_available" });
  const r = await addMemberByEmail(ctx, "org-1", ADDRESS, "developer", { sendWelcome: true });
  check("asked to, but not_available: no email — nothing may confirm the address exists", !r.ok && tripped === 0);
}
{
  configure(false);
  const { ctx } = stubCtx(baseTables());
  const { value: r } = await quietly(() => addMemberByEmail(ctx, "org-1", ADDRESS, "developer", { sendWelcome: true }));
  check("email not set up: the person is STILL added, and the admin is told to tell them",
    r.ok && r.status === "added" && r.welcome === "not_configured" && r.message.includes("[members.add.welcome.not_configured]"), r.message);
}

/* --------------------------------------------------------------- the rule */

console.log("\nthe rule: only the /admin/members form sends\n");
const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
const SRC = walk(join(ROOT, "src")).map((p) => ({ path: relative(ROOT, p).replaceAll("\\", "/"), text: readFileSync(p, "utf8") }));
/* Code only: comments here explain the rule and name the flag. */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

const passing = SRC.filter((f) => /sendWelcome\s*:\s*true/.test(code(f.text))).map((f) => f.path);
check("exactly one file asks for the email, and it is the form's action",
  JSON.stringify(passing) === JSON.stringify(["src/app/(app)/admin/actions.ts"]), passing.join(", ") || "none");
const routes = SRC.filter((f) => f.path.startsWith("src/app/api/") && /sendWelcome|sendMemberAddedEmail|sendEmail\(/.test(code(f.text)));
check("no API route passes the flag or calls a send", routes.length === 0, routes.map((f) => f.path).join(", "));
const onboard = SRC.find((f) => f.path === "src/lib/admin/onboard.ts");
check("onboarding builds the email and never sends it",
  !!onboard && /buildMemberAddedEmail\(/.test(code(onboard.text)) && !/sendMemberAddedEmail|sendEmail\(|sendWelcome/.test(code(onboard.text)));
const senders = SRC.filter((f) => /\bsendEmail\(/.test(code(f.text)) && f.path !== "src/lib/email/resend.ts").map((f) => f.path);
/* The whole list of what may call Resend. A new sender is a decision (0085
   added the test email); it has to be added here, knowingly. */
check("the only callers of sendEmail are the member-added email and the test email",
  JSON.stringify(senders.sort()) === JSON.stringify(["src/lib/email/member-added.ts", "src/lib/email/test-email.ts"]), senders.join(", "));

check("no request left this process outside the sections that expected one", trippedEver === 0, `${trippedEver}`);

summary({ name: "member-added-checks", passed, failed, skipped: 0 });

/**
 * email-template-checks — 0083, the email templates platform admins edit on /admin.
 *
 * TWO HALVES, and the second one says so when it cannot run.
 *
 *   PURE    rendering and the guard rails: every inserted value is escaped, the
 *           subject cannot carry a line break, a template that loses its link is
 *           refused, a mistyped or dotless placeholder is refused by name, scripts
 *           are refused, both defaults pass their own rules — and the keys in code
 *           are the keys the migration's CHECK allows.
 *
 *   LIVE    who may write, asked of the DATABASE, rolled back. Needs DIRECT_URL and
 *           0084 applied. Per organisation: its Owner, and an Admin even by an
 *           additional role, may write; a Developer or Project Manager of the
 *           same organisation may read and not write; another organisation's
 *           Owner may neither. The trigger writes the history with the
 *           organisation and the writer's own id; nobody writes it directly;
 *           the history cannot block an organisation's deletion. 0085: who may
 *           claim a test email (Owner, Admin by extra role; not a PM, another
 *           org, an agent token), the 11th in 24 hours refused, the count
 *           written only by the claim and holding no address. Positive control first — a
 *           suite of refusals proves nothing until a YES proves the fixture can
 *           say yes.
 *
 * On DIRECT_URL a test connects as `postgres`, which carries BYPASSRLS, so every
 * policy question sets the role AND the claims (CLAUDE.md).
 */
import { readFileSync } from "node:fs";
import {
  TEMPLATE_KEYS, DEFAULT_TEMPLATES, renderTemplate, renderSample, validateTemplate, placeholdersIn,
} from "../src/lib/email/templates.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0, failed = 0, skipped = 0;
const check = (name: string, ok: boolean, detail?: string) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (ok) passed++; else failed++;
};
const skip = (name: string, why: string) => { console.log(`  SKIP  ${name} — ${why}`); skipped++; };
const codes = (p: { code: string; detail?: string }[]) => p.map((x) => x.detail ? `${x.code}:${x.detail}` : x.code);

console.log("\nthe defaults\n");
for (const key of TEMPLATE_KEYS) {
  const d = DEFAULT_TEMPLATES[key];
  check(`${key}: the default passes its own rules`, validateTemplate(key, d.subject, d.html).length === 0,
    codes(validateTemplate(key, d.subject, d.html)).join(", ") || "clean");
  const r = renderSample(key, d);
  check(`${key}: rendering leaves no placeholder behind`, !/\{\{/.test(r.subject + r.html));
}

const migration = readFileSync(new URL("../supabase/migrations/0083_email_templates.sql", import.meta.url), "utf8");
const allowed = (migration.match(/check \(key in \(([^)]*)\)\)/) ?? [])[1]?.match(/'([a-z_]+)'/g)?.map((s) => s.slice(1, -1)) ?? [];
check("the keys in code are exactly the keys 0083's CHECK allows",
  JSON.stringify([...allowed].sort()) === JSON.stringify([...TEMPLATE_KEYS].sort()), `sql: ${allowed.join(", ")}`);

console.log("\nevery value is escaped\n");
const hostile = `<img src=x onerror=alert(1)> & "quoted" 'too'`;
const out = renderTemplate(
  { subject: "Join {{ .OrgName }}", html: `<p>{{ .OrgName }}</p><a href="{{ .InviteURL }}">go</a>` },
  { OrgName: hostile, InviteURL: `https://x/" onmouseover="alert(1)` },
);
/* CANARY-shaped: if escaping were skipped, the raw tag would survive intact. */
check("an organisation name cannot put a tag into the email", !out.html.includes("<img") && out.html.includes("&lt;img src=x onerror=alert(1)&gt;"));
check("nor break out of an attribute", !out.html.includes(`" onmouseover=`) && out.html.includes("&quot; onmouseover=&quot;"));
check("ampersands and quotes are entities", out.html.includes("&amp;") && out.html.includes("&#39;too&#39;"));
const sub = renderTemplate({ subject: "Hi {{ .OrgName }}", html: "x" }, { OrgName: "Acme\r\nBcc: victim@example.com" });
check("a line break in a value cannot reach the subject (header injection)", !/[\r\n]/.test(sub.subject), JSON.stringify(sub.subject));
check("placeholders tolerate spacing, as Supabase's do",
  JSON.stringify(placeholdersIn("{{.A}} {{ .B }} {{  .C  }}")) === JSON.stringify(["A", "B", "C"]));

console.log("\nthe guard rails\n");
const inv = DEFAULT_TEMPLATES.invitation;
const noLink = inv.html.replaceAll("{{ .InviteURL }}", "#");
check("an invitation that lost its link is refused, and the missing name is given",
  codes(validateTemplate("invitation", inv.subject, noLink)).includes("requiredMissing:InviteURL"));
check("the link in the SUBJECT does not count — a subject line is not a link",
  codes(validateTemplate("invitation", `${inv.subject} {{ .InviteURL }}`, noLink)).includes("requiredMissing:InviteURL"));
check("a mistyped placeholder is refused by name, not sent as text",
  codes(validateTemplate("invitation", inv.subject, inv.html + "{{ .InviteUrl }}")).includes("unknownPlaceholder:InviteUrl"));
check("a placeholder from the OTHER email is refused here",
  codes(validateTemplate("invitation", inv.subject, inv.html + "{{ .SignInURL }}")).includes("unknownPlaceholder:SignInURL"));
check("a dotless placeholder is named",
  codes(validateTemplate("invitation", inv.subject, inv.html + "{{InviteURL}}")).includes("dotless:InviteURL"));
for (const bad of ["<script>alert(1)</script>", `<a href="#" onclick="x()">`, `<a href="javascript:alert(1)">`]) {
  check(`refused: ${bad}`, codes(validateTemplate("invitation", inv.subject, inv.html + bad)).includes("script"));
}
check("a subject with a line break is refused",
  codes(validateTemplate("invitation", "a\nb", inv.html)).includes("subjectLineBreak"));
check("an empty body is refused", codes(validateTemplate("member_added", "s", "  ")).includes("htmlEmpty"));
check("the welcome email needs its sign-in link",
  codes(validateTemplate("member_added", "s", "<p>hi</p>")).includes("requiredMissing:SignInURL"));

console.log("\nonly Karant's own links (2026-09-18)\n");
/* Any organisation's Owner writes these (0084) and the email leaves from
   Karant's domain, so every way of carrying a foreign address is tried. */
const ma = DEFAULT_TEMPLATES.member_added;
const withBody = (extra: string) => validateTemplate("member_added", ma.subject, ma.html + extra);
const has = (extra: string, code: string) => codes(withBody(extra)).some((c) => c.startsWith(`${code}:`));
const clean = (extra: string) => withBody(extra).length === 0;

for (const ok of [
  `<a href="{{ .SignInURL }}">in</a>`,
  `<a href="{{ .AppURL }}/projects?tab=mine#top">projects</a>`,
  `<a href="mailto:support@acme.co.th">write to us</a>`,
  `<a href="#details">details</a>`,
  `<img src="data:image/png;base64,iVBORw0KGgo=" alt="">`,
  `<img src="cid:logo">`,
  `<p>Questions? support@acme.co.th</p>`,
  `<p>Version 1.55, e.g. this.</p>`,
]) check(`allowed: ${ok}`, clean(ok), codes(withBody(ok)).join(", "));
check("allowed: the XHTML doctype and namespace (w3.org is an identifier, never followed)",
  validateTemplate("member_added", ma.subject,
    `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd"><html xmlns="http://www.w3.org/1999/xhtml">${ma.html}</html>`).length === 0);

for (const [bad, code] of [
  [`<a href="https://karant-verify.example/login">verify</a>`, "foreignLink"],
  [`<a href="//karant-verify.example/login">verify</a>`, "foreignLink"],
  [`<a href='http://evil.example'>x</a>`, "foreignLink"],
  [`<a href=https://evil.example>x</a>`, "foreignLink"],
  [`<a href="{{ .AppURL }}.evil.example">x</a>`, "foreignLink"],
  [`<a href="{{ .OrgName }}">x</a>`, "foreignLink"],
  [`<a href="{{ .InviteURL }}">x</a>`, "foreignLink"],
  [`<img src="https://tracker.example/pixel.gif">`, "foreignLink"],
  [`<td background="https://evil.example/bg.png">`, "foreignLink"],
  [`<div style="background:url(//evil.example/x.png)">`, "foreignLink"],
  [`<div style="background:url('https://evil.example/x.png')">`, "webAddress"],
  [`<p>Confirm at https://karant-verify.example/login</p>`, "webAddress"],
  [`<p>Confirm at www.karant-verify.example</p>`, "webAddress"],
  [`<p>Confirm at karant-verify.example/login</p>`, "webAddress"],
  [`<p>Confirm at KARANT-VERIFY.COM</p>`, "webAddress"],
] as const) check(`refused (${code}): ${bad}`, has(bad, code), codes(withBody(bad)).join(", ") || "nothing refused");

check("a link placeholder from the OTHER email is not a link this one may use",
  has(`<a href="{{ .InviteURL }}">x</a>`, "foreignLink"));
check("an address in the SUBJECT is refused too",
  codes(validateTemplate("member_added", "Verify at karant-verify.example", ma.html)).some((c) => c.startsWith("webAddress:")));
const twice = withBody(`<p>evil.example</p><p>evil.example</p>`).filter((p) => p.code === "webAddress");
check("the same address twice is ONE problem, not two", twice.length === 1, JSON.stringify(twice));
const once = withBody(`<a href="https://evil.example/x">x</a>`);
check("a foreign href is reported once — as a link, not again as an address",
  once.length === 1 && once[0].code === "foreignLink", JSON.stringify(once));

/* Every problem the editor can show has words in both languages — a missing
   one would put `admin.email.error.foreignLink` on the admin's screen. The
   codes are read from the type's own source, so a new code cannot slip by. */
const tplSrc = readFileSync(new URL("../src/lib/email/templates.ts", import.meta.url), "utf8");
const union = tplSrc.match(/code:\s*((?:\s*\|?\s*"[A-Za-z]+")+)\s*;/)?.[1] ?? "";
const problemCodes = [...union.matchAll(/"([A-Za-z]+)"/g)].map((m) => m[1]);
for (const lang of ["en", "th"]) {
  const dict = JSON.parse(readFileSync(new URL(`../src/messages/${lang}.json`, import.meta.url), "utf8"));
  const missing = problemCodes.filter((c) => typeof dict?.admin?.email?.error?.[c] !== "string");
  check(`every template problem has a ${lang} message`, problemCodes.length >= 11 && missing.length === 0,
    missing.length ? `missing: ${missing.join(", ")}` : `${problemCodes.length} codes`);
}

console.log("\nwho may write — asked of the database\n");

if (!process.env.DIRECT_URL) {
  skip("the live half", "DIRECT_URL is not set, so the policies cannot be asked. Nothing below ran.");
} else {
  const { default: pg } = await import("pg");
  const c = new pg.Client({ connectionString: process.env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();
  try {
    const perOrg = await c.query(
      "select exists (select 1 from information_schema.columns where table_name = 'email_templates' and column_name = 'org_id') as ok",
    );
    if (!perOrg.rows[0].ok) {
      skip("the live half", "0084 is not applied to this database yet (npm run db:push). Nothing below ran.");
    } else {
      await c.query("begin");
      const users = await c.query("select id from auth.users order by created_at limit 4");
      if (users.rows.length < 4) {
        skip("the live half", "the database holds fewer than four users to act as.");
      } else {
        /* Fixtures, as postgres, inside the transaction, rolled back: two new
           organisations (0082's trigger seeds their roles), and four people —
           A's Owner, an Admin of A by an ADDITIONAL role only, a Developer of
           A, and the Owner of B. */
        const [owner, extraAdmin, dev, otherOwner] = users.rows.map((r) => r.id as string);
        const tag = `etc-${process.pid}`;
        const orgA = (await c.query("insert into orgs (name, slug) values ($1, $2) returning id", [`${tag} A`, `${tag}-a`])).rows[0].id as string;
        const orgB = (await c.query("insert into orgs (name, slug) values ($1, $2) returning id", [`${tag} B`, `${tag}-b`])).rows[0].id as string;
        await c.query(
          "insert into org_members (org_id, user_id, role) values ($1, $2, 'owner'), ($1, $3, 'developer'), ($1, $4, 'developer'), ($5, $6, 'owner')",
          [orgA, owner, extraAdmin, dev, orgB, otherOwner],
        );
        await c.query("insert into member_roles (org_id, user_id, role_key) values ($1, $2, 'admin')", [orgA, extraAdmin]);

        const be = async (u: string) => {
          await c.query("reset role");
          await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: u, role: "authenticated" })]);
          await c.query("set local role authenticated");
        };
        const attempt = async (sql: string, args: unknown[] = []) => {
          await c.query("savepoint a");
          try { const r = await c.query(sql, args); await c.query("release savepoint a"); return { ok: true, rows: r.rowCount ?? 0, error: "" }; }
          catch (e) { await c.query("rollback to savepoint a"); return { ok: false, rows: 0, error: (e as Error).message }; }
        };
        const upsert = (org: string, subject: string) => attempt(
          "insert into email_templates (org_id, key, subject, html) values ($1, 'invitation', $2, '<p>{{ .InviteURL }}</p>') " +
          "on conflict (org_id, key) do update set subject = excluded.subject, html = excluded.html", [org, subject]);
        const subjectOf = async (org: string) => {
          await c.query("reset role");
          return (await c.query("select subject from email_templates where org_id = $1 and key = 'invitation'", [org])).rows[0]?.subject as string | undefined;
        };

        await be(owner);
        const yes = await upsert(orgA, "S");
        check("POSITIVE CONTROL the organisation's Owner can save its template", yes.ok && yes.rows === 1, yes.ok ? `${yes.rows} row` : yes.error);

        await c.query("reset role");
        const hist = await c.query("select org_id, action, changed_by, subject from email_template_history where key = 'invitation' order by id desc limit 1");
        check("the trigger wrote the history with the organisation and the writer's OWN id",
          hist.rows[0]?.org_id === orgA && hist.rows[0]?.action === "saved" && hist.rows[0]?.changed_by === owner && hist.rows[0]?.subject === "S");

        await be(extraAdmin);
        const byAdmin = await attempt("update email_templates set subject = 'By admin' where org_id = $1 and key = 'invitation'", [orgA]);
        check("an Admin — even by an ADDITIONAL role (0082) — can edit it",
          byAdmin.ok && byAdmin.rows === 1 && (await subjectOf(orgA)) === "By admin", byAdmin.ok ? `${byAdmin.rows} row` : byAdmin.error);

        await be(dev);
        const devUpd = await attempt("update email_templates set subject = 'hijacked' where org_id = $1 and key = 'invitation'", [orgA]);
        check("a Developer in the same organisation changes nothing (zero rows)",
          devUpd.rows === 0 && (await subjectOf(orgA)) === "By admin", devUpd.ok ? `${devUpd.rows} rows` : devUpd.error);
        await be(dev);
        const devIns = await attempt("insert into email_templates (org_id, key, subject, html) values ($1, 'member_added', 'x', '<p>{{ .SignInURL }}</p>')", [orgA]);
        check("…and their INSERT is refused outright", !devIns.ok);
        const devRead = await attempt("select 1 from email_templates where org_id = $1", [orgA]);
        check("…but they can READ it — whoever adds a person must render the email", devRead.ok && devRead.rows === 1);
        const devHist = await attempt("select 1 from email_template_history where org_id = $1", [orgA]);
        check("…and the history is hidden from them", devHist.ok && devHist.rows === 0);

        await c.query("reset role");
        await c.query("update org_members set role = 'project_manager' where org_id = $1 and user_id = $2", [orgA, dev]);
        await be(dev);
        const pm = await attempt("update email_templates set subject = 'pm' where org_id = $1 and key = 'invitation'", [orgA]);
        check("a Project Manager is refused too — the rule names ROLES, not the admin rank they share",
          pm.rows === 0 && (await subjectOf(orgA)) === "By admin", pm.ok ? `${pm.rows} rows` : pm.error);

        await be(otherOwner);
        const seeA = await attempt("select 1 from email_templates where org_id = $1", [orgA]);
        check("ANOTHER organisation's Owner cannot even see A's templates", seeA.ok && seeA.rows === 0);
        await be(otherOwner);
        const touchA = await attempt("update email_templates set subject = 'cross-tenant' where org_id = $1 and key = 'invitation'", [orgA]);
        check("…nor change them", touchA.rows === 0 && (await subjectOf(orgA)) === "By admin", touchA.ok ? `${touchA.rows} rows` : touchA.error);
        await be(otherOwner);
        const plantA = await attempt("insert into email_templates (org_id, key, subject, html) values ($1, 'member_added', 'x', '<p>{{ .SignInURL }}</p>')", [orgA]);
        check("…nor plant one in A", !plantA.ok);
        await be(otherOwner);
        const ownB = await upsert(orgB, "B's own");
        check("…while their OWN organisation's template saves", ownB.ok && ownB.rows === 1, ownB.ok ? "" : ownB.error);

        await be(owner);
        const histWrite = await attempt("insert into email_template_history (org_id, key, action) values ($1, 'invitation', 'saved')", [orgA]);
        check("nobody can write the history directly — not even the Owner", !histWrite.ok);
        await be(owner);
        const reset = await attempt("delete from email_templates where org_id = $1 and key = 'invitation'", [orgA]);
        await c.query("reset role");
        const resetHist = await c.query(
          "select action from email_template_history where key = 'invitation' and org_id = $1 order by id desc limit 1", [orgA]);
        check("a reset deletes the override and is recorded as one, against the organisation",
          reset.ok && reset.rows === 1 && resetHist.rows[0]?.action === "reset");

        await be(owner);
        const badKey = await attempt("insert into email_templates (org_id, key, subject, html) values ($1, 'newsletter', 's', 'h')", [orgA]);
        check("a key nobody declared is refused by the CHECK, even for the Owner", !badKey.ok);
        const crlf = await attempt(`insert into email_templates (org_id, key, subject, html) values ($1, 'invitation', E'a\\nb', 'h')`, [orgA]);
        check("a subject with a line break is refused by the database too", !crlf.ok);

        /* WHY history.org_id HAS NO FOREIGN KEY (0084): deleting an
           organisation cascades to its templates, whose delete trigger writes
           history naming that organisation; with a key, that insert would fail
           the deletion. Asked of the catalogue, not by deleting an
           organisation — since 0076 an org delete is refused anyway, when the
           cascade reaches its built-in roles, so a delete here would test that. */
        await c.query("reset role");
        const fk = await c.query(`
          select count(*)::int as n from pg_constraint k
            join pg_attribute a on a.attrelid = k.conrelid and a.attnum = any (k.conkey)
           where k.conrelid = 'public.email_template_history'::regclass and k.contype = 'f' and a.attname = 'org_id'`);
        const cascade = await c.query(`
          select confdeltype from pg_constraint k
            join pg_attribute a on a.attrelid = k.conrelid and a.attnum = any (k.conkey)
           where k.conrelid = 'public.email_templates'::regclass and k.contype = 'f' and a.attname = 'org_id'`);
        check("an organisation's templates go with it (cascade), and its history cannot block that (no foreign key)",
          fk.rows[0].n === 0 && cascade.rows[0]?.confdeltype === "c",
          `history FKs on org_id: ${fk.rows[0].n}; templates on delete: ${cascade.rows[0]?.confdeltype ?? "none"}`);

        /* ------------------------------------------------ 0085: the test claim */
        console.log("\n  0085 — who may claim a test email, and the limit\n");
        await c.query("reset role");
        /* Start from zero for these people — rolled back with everything else. */
        await c.query("delete from email_test_sends where user_id = any($1)", [[owner, extraAdmin, dev, otherOwner]]);
        const claimAs = async (u: string, org: string, key = "member_added", extra: Record<string, unknown> = {}) => {
          await c.query("reset role");
          await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: u, role: "authenticated", ...extra })]);
          await c.query("set local role authenticated");
          await c.query("savepoint q");
          try {
            const r = await c.query("select status, used, day_limit from karant_claim_email_test($1, $2)", [org, key]);
            await c.query("release savepoint q");
            return r.rows[0] as { status: string; used: number; day_limit: number };
          } catch (e) {
            await c.query("rollback to savepoint q");
            return { status: `error: ${(e as Error).message}`, used: -1, day_limit: -1 };
          }
        };
        const rowsFor = async (u: string) => {
          await c.query("reset role");
          return (await c.query("select count(*)::int as n from email_test_sends where user_id = $1", [u])).rows[0].n as number;
        };

        const first = await claimAs(owner, orgA);
        check("POSITIVE CONTROL the Owner's first test is allowed, and counted", first.status === "allowed" && first.used === 1 && (await rowsFor(owner)) === 1,
          JSON.stringify(first));
        const byExtra = await claimAs(extraAdmin, orgA);
        check("an Admin by extra role may send a test", byExtra.status === "allowed", JSON.stringify(byExtra));
        const byPm = await claimAs(dev, orgA);
        check("a Project Manager may not — and nothing is recorded for them", byPm.status === "not_allowed" && (await rowsFor(dev)) === 0,
          JSON.stringify(byPm));
        const crossOrg = await claimAs(otherOwner, orgA);
        check("another organisation's Owner may not send A's test", crossOrg.status === "not_allowed" && (await rowsFor(otherOwner)) === 0,
          JSON.stringify(crossOrg));
        const ownOrg = await claimAs(otherOwner, orgB);
        check("…but may send their own organisation's", ownOrg.status === "allowed", JSON.stringify(ownOrg));
        const badKey2 = await claimAs(owner, orgA, "newsletter");
        check("a template nobody declared is not_allowed", badKey2.status === "not_allowed");
        /* An agent token carries its run under `karant` (0010: karant_claims() reads claims -> 'karant'). */
        const agent = await claimAs(owner, orgA, "member_added", { karant: { run_id: "etc-agent" } });
        check("an AGENT token is refused, even carrying the Owner's id", agent.status === "not_allowed" && (await rowsFor(owner)) === 1,
          JSON.stringify(agent));

        let last = first;
        for (let i = 0; i < 9; i++) last = await claimAs(owner, orgA);
        check("the tenth test in 24 hours is still allowed", last.status === "allowed" && last.used === 10, JSON.stringify(last));
        const eleventh = await claimAs(owner, orgA);
        check("the ELEVENTH is refused — limit_reached — and not recorded",
          eleventh.status === "limit_reached" && eleventh.used === 10 && eleventh.day_limit === 10 && (await rowsFor(owner)) === 10,
          JSON.stringify(eleventh));
        const otherOrgSamePerson = await claimAs(owner, orgA, "invitation");
        check("the limit is per PERSON: another template does not reset it", otherOrgSamePerson.status === "limit_reached");

        await be(owner);
        const directIns = await attempt("insert into email_test_sends (org_id, user_id, template_key) values ($1, $2, 'member_added')", [orgA, owner]);
        check("nobody can write the count directly — only the claim function", !directIns.ok);
        await be(owner);
        const mine = await attempt("select 1 from email_test_sends where user_id = $1", [owner]);
        check("a person can read their own count (the editor shows what is left)", mine.ok && mine.rows === 10);
        await be(extraAdmin);
        const theirs = await attempt("select 1 from email_test_sends where user_id = $1", [owner]);
        check("…and nobody else's", theirs.ok && theirs.rows === 0);
        await c.query("reset role");
        const cols = await c.query("select column_name from information_schema.columns where table_name = 'email_test_sends'");
        const names = cols.rows.map((r) => r.column_name as string);
        check("the count keeps no recipient address", !names.some((n) => /to|recipient|email|address/i.test(n)), names.join(", "));
      }
      await c.query("rollback");
    }
  } finally {
    await c.end();
  }
}

summary({ name: "email-template-checks", passed, failed, skipped });

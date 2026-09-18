/**
 * "Send test" in the /admin template editor — 0085.
 *
 * An organisation's Owner or Admin sends the version ON SCREEN, saved or not,
 * to any address (product owner, 2026-09-18), filled with the organisation's
 * real details so it shows what its people will receive.
 *
 * -----------------------------------------------------------------------------
 * WHY EACH GATE IS WHERE IT IS
 * -----------------------------------------------------------------------------
 *
 * Sign-up is public and the email leaves from Karant's verified domain, so
 * this button is the one place a stranger could make Karant mail an address of
 * their choosing. In order:
 *
 *   1. ONE plain address. No name part, no list — one test, one recipient.
 *   2. The DRAFT passes `validateTemplate` — the link rule included. A test is
 *      refused exactly where Save would be; nothing a template may not contain
 *      can leave through the test door either.
 *   3. Sending is configured — every setting present and a From Resend can
 *      send from. Checked BEFORE the claim, so a misconfigured deployment does
 *      not use anybody's allowance. The reason goes to the server log, not the
 *      screen: it names settings, which are the operator's business.
 *   4. The CLAIM, in the database (`karant_claim_email_test`, 0085): this
 *      organisation's Owner or Admin, not an agent token, fewer than 10 tests
 *      in 24 hours. Counted before Resend is called, so a send Resend then
 *      refuses still counts.
 *
 * WHO CAN CALL IT: the editor's server action only. The bearer route does not
 * offer it — the same reasoning as the "added" email (member-added.ts): a
 * token alone must not make Karant email an address. `test-email-checks`
 * pins that.
 *
 * EVERY TEST SAYS SO: `[Test]` in the subject and a banner above the content
 * naming the sender and the organisation. Reply-To is the sender. The
 * recipient's address is in no log line and no table.
 */
import type { Ctx } from "../api/ctx.ts";
import {
  DEFAULT_TEMPLATES,
  TEMPLATE_KEYS,
  escapeHtml,
  renderTemplate,
  validateTemplate,
  type TemplateKey,
  type TemplateProblem,
} from "./templates.ts";
import { appOrigin, defangLinks } from "./member-added.ts";
import { resendNotReady, sendEmail, type FetchLike } from "./resend.ts";

/** Must equal `v_limit` in 0085 — `test-email-checks` compares them. */
export const TEST_SENDS_PER_DAY = 10;

export type TestInput = { orgId: string; key: string; subject: string; html: string; to: string };

export type TestResult =
  | { ok: true; message: string; id: string; left: number }
  | { ok: false; message: string; problems?: TemplateProblem[]; left?: number };

const isKey = (k: string): k is TemplateKey => (TEMPLATE_KEYS as readonly string[]).includes(k);

/** One plain address: no display name, no list, no spaces. */
export function isSingleAddress(value: string): boolean {
  const a = value.trim();
  return a.length <= 254 && /^[^\s@<>",;:()[\]\\]+@[^\s@<>",;:()[\]\\]+\.[A-Za-z]{2,}$/.test(a);
}

/** The banner above every test. Karant's words, in English like the emails. */
export function testBanner(key: TemplateKey, orgName: string, sender: string): string {
  const example = key === "invitation" ? " The invitation link in it is an example and does not work." : "";
  return (
    `<div style="margin:0;padding:12px 16px;background:#fff4d6;border-bottom:1px solid #e8d49a;` +
    `font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.5;color:#4a3b0b;">` +
    `<strong>Test email.</strong> Sent by ${escapeHtml(sender)} from the email template editor of ` +
    `${escapeHtml(defangLinks(orgName))} on Karant, to show how this email will look. ` +
    `Nobody was added or invited.${example}</div>`
  );
}

/** Put the banner straight after `<body …>`, or first when there is none. */
export function withBanner(html: string, banner: string): string {
  const m = html.match(/<body\b[^>]*>/i);
  if (!m || m.index === undefined) return banner + html;
  const at = m.index + m[0].length;
  return html.slice(0, at) + banner + html.slice(at);
}

/**
 * The organisation's real details, over the preview's samples. What only an
 * invitation has — its link and expiry — stays an example: invitations are
 * not built (#125).
 */
export function testValues(
  key: TemplateKey,
  origin: string,
  org: { name: string; slug: string },
  sender: string,
  now: Date = new Date(),
): Record<string, string> {
  const samples = Object.fromEntries(DEFAULT_TEMPLATES[key].placeholders.map((p) => [p.name, p.sample]));
  const inAWeek = new Date(now.getTime() + 7 * 24 * 3600 * 1000).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok",
  });
  return {
    ...samples,
    OrgName: defangLinks(org.name),
    OrgSlug: defangLinks(org.slug),
    AddedByEmail: sender,
    InviterEmail: sender,
    SignInURL: `${origin}/login`,
    AppURL: origin,
    InviteURL: `${origin}/invite/example`,
    ExpiresAt: inAWeek,
  };
}

export async function sendTestEmail(
  ctx: Pick<Ctx, "supabase" | "t">,
  input: TestInput,
  deps: { fetchImpl?: FetchLike; origin?: string | null; log?: (line: string) => void } = {},
): Promise<TestResult> {
  const { t } = ctx;
  const log = deps.log ?? ((line: string) => console.log(line));
  const key = input.key;
  if (!isKey(key)) return { ok: false, message: t("admin.email.unknownTemplate", { key }) };

  /* 1–3: nothing is read, claimed or sent until these pass. */
  const to = input.to.trim();
  if (!isSingleAddress(to)) return { ok: false, message: t("admin.email.test.badAddress") };
  const problems = validateTemplate(key, input.subject, input.html);
  if (problems.length > 0) return { ok: false, message: t("admin.email.test.notSent"), problems };
  const origin = deps.origin !== undefined ? deps.origin : appOrigin();
  const notReady = resendNotReady() ?? (origin ? null : "NEXT_PUBLIC_APP_URL is not an origin");
  if (notReady || !origin) {
    log(`TEST_EMAIL ${JSON.stringify({ outcome: "not_configured", org: input.orgId, key, reason: notReady })}`);
    return { ok: false, message: t("admin.email.test.notConfigured") };
  }

  const sb = ctx.supabase;
  const [org, me] = await Promise.all([
    sb.from("orgs").select("name, slug").eq("id", input.orgId).maybeSingle(),
    sb.auth.getUser(),
  ]);
  const sender = me.data?.user?.email;
  if (org.error || !org.data || !sender) return { ok: false, message: t("admin.email.test.readFailed") };

  /* 4: the claim. Only an allowed claim reaches Resend. */
  const claim = await sb.rpc("karant_claim_email_test", { p_org: input.orgId, p_key: key });
  if (claim.error) return { ok: false, message: t("admin.email.test.failed", { reason: claim.error.message }) };
  const row = claim.data?.[0];
  if (!row || row.status === "not_allowed") return { ok: false, message: t("admin.email.notAllowed") };
  if (row.status === "limit_reached") {
    return { ok: false, message: t("admin.email.test.limit", { limit: row.day_limit }), left: 0 };
  }
  const left = Math.max(0, row.day_limit - row.used);

  const rendered = renderTemplate({ subject: input.subject, html: input.html }, testValues(key, origin, org.data, sender));
  const r = await sendEmail(
    {
      to,
      subject: `[Test] ${rendered.subject}`.slice(0, 200),
      html: withBanner(rendered.html, testBanner(key, org.data.name, sender)),
      replyTo: sender,
    },
    deps.fetchImpl,
  );
  if (!r.ok) {
    log(`TEST_EMAIL ${JSON.stringify({ outcome: "failed", org: input.orgId, key, error: r.error })}`);
    return { ok: false, message: t("admin.email.test.failed", { reason: r.error }), left };
  }
  log(`TEST_EMAIL ${JSON.stringify({ outcome: "sent", org: input.orgId, key, id: r.id })}`);
  return { ok: true, id: r.id, left, message: t("admin.email.test.sent", { to, left, limit: row.day_limit }) };
}

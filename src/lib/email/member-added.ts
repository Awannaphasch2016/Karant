/**
 * The "added to an organisation" email — rendered from THAT organisation's
 * template, which its Owner or Admin edits on /admin (0084), else Karant's
 * default; sent through Resend (#175).
 *
 * -----------------------------------------------------------------------------
 * WHO SENDS IT: THE /admin/members FORM, AND NOTHING ELSE (decided 2026-09-18)
 * -----------------------------------------------------------------------------
 *
 * A person pressed Add on that form, so a person chose to email the address
 * they typed. The bearer routes — `/api/v1/admin/members` and
 * `/api/v1/admin/onboard` — do NOT send: a token alone must not make Karant
 * email someone, which is #138's reason for drafting instead of sending. The
 * onboard route returns `buildMemberAddedEmail`'s output as a draft instead.
 * The difference is one explicit option on `addMemberByEmail`, which only the
 * form's action passes, and `scripts/member-added-checks.mts` pins it.
 *
 * -----------------------------------------------------------------------------
 * WHAT GOES INTO IT
 * -----------------------------------------------------------------------------
 *
 * - The template: the organisation's saved one if it has one AND it still
 *   passes `validateTemplate`, else the default. A saved template can fail
 *   later rules — a placeholder retired in code — and then it would send a
 *   blank where `{{ .Gone }}` was; the default is sent instead and the log
 *   says so.
 * - The role: `org_roles.label`. The built-ins are seeded with English names
 *   (0076) and a custom role is the organisation's own word, so the email —
 *   English-only by decision — needs no dictionary, and this module stays
 *   importable by a plain Node check.
 * - The links: `NEXT_PUBLIC_APP_URL`, never the request's Host. A link that
 *   goes to someone outside is one fixed, configured address (#125, decision
 *   5); a missing value means NOT SENT, never a relative or guessed link.
 * - Reply-To: the admin who added them. The From address is Karant's.
 *
 * Every read runs as the caller (RLS), exactly like the add itself.
 *
 * -----------------------------------------------------------------------------
 * NO IDEMPOTENCY KEY, DELIBERATELY
 * -----------------------------------------------------------------------------
 *
 * Nothing retries this send, and a second press of Add gets 0040's
 * `already_member`, so it never reaches here twice. A key built from the
 * membership would instead swallow the email for a person removed and re-added
 * within Resend's 24 hours, and turn a changed role into a 409.
 *
 * -----------------------------------------------------------------------------
 * WHAT IS LOGGED
 * -----------------------------------------------------------------------------
 *
 * One `MEMBER_ADDED_EMAIL` line per attempt: the outcome, the org id, the
 * template source and Resend's message id or error. Never the address — the
 * same rule as the webhook's `RESEND_EVENT` line.
 */
import type { Ctx } from "../api/ctx.ts";
import { DEFAULT_TEMPLATES, renderTemplate, validateTemplate, type TemplateProblem } from "./templates.ts";
import { missingResendSettings, sendEmail, type FetchLike } from "./resend.ts";

export type MemberAddedInput = { orgId: string; email: string; role: string };

export type TemplateSource = "saved" | "default" | "default_because_saved_invalid";

export type MemberAddedEmail = {
  to: string;
  subject: string;
  html: string;
  replyTo: string;
  source: TemplateSource;
};

export type WelcomeOutcome =
  | { status: "sent"; id: string }
  | { status: "not_configured"; missing: string[] }
  | { status: "failed"; error: string };

/** `NEXT_PUBLIC_APP_URL` as an origin with no trailing slash, or null if it is not one. */
export function appOrigin(value: string | undefined = process.env.NEXT_PUBLIC_APP_URL): string | null {
  const v = (value ?? "").trim().replace(/\/+$/, "");
  return /^https?:\/\/[^/\s?#]+$/.test(v) ? v : null;
}

/** The saved template if it still passes the rules, else the default — and which one it was. */
export function chooseTemplate(saved: { subject: string; html: string } | null): {
  template: { subject: string; html: string };
  source: TemplateSource;
  problems: TemplateProblem[];
} {
  const fallback = DEFAULT_TEMPLATES.member_added;
  if (!saved) return { template: fallback, source: "default", problems: [] };
  const problems = validateTemplate("member_added", saved.subject, saved.html);
  return problems.length
    ? { template: fallback, source: "default_because_saved_invalid", problems }
    : { template: saved, source: "saved", problems };
}

/*
  A ZERO-WIDTH SPACE after each dot between letters and inside `://`. Invisible
  in the reader's mail client, and enough that Gmail, Outlook and Apple Mail
  no longer see a web address to turn into a link. Escaping cannot do this:
  `evil.example/login` has no markup in it to escape.
*/
const ZWSP = "\u200B";

/**
 * Stop a value an organisation TYPED — its name, slug, a role's label — from
 * becoming a clickable link in an email that leaves from Karant's domain. A name
 * with no address in it comes back unchanged.
 */
export function defangLinks(value: string): string {
  return value
    .replace(/:\/\//g, `:${ZWSP}//`)
    .replace(/([A-Za-z0-9])\.(?=[A-Za-z0-9])/g, `$1.${ZWSP}`);
}

/** `site_reliability` → `Site Reliability`, for a role with no row to name it. */
export function humaniseRole(key: string): string {
  return key
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Build the email the form would send — no network call to a mail service.
 * Throws with a sentence when something it needs cannot be read; the caller
 * turns that into "not sent".
 */
export async function buildMemberAddedEmail(
  ctx: Pick<Ctx, "supabase">,
  input: MemberAddedInput,
  origin: string,
): Promise<MemberAddedEmail> {
  const sb = ctx.supabase;
  const [saved, org, roleRow, me] = await Promise.all([
    sb.from("email_templates").select("subject, html").eq("org_id", input.orgId).eq("key", "member_added").maybeSingle(),
    sb.from("orgs").select("name, slug").eq("id", input.orgId).maybeSingle(),
    sb.from("org_roles").select("label").eq("org_id", input.orgId).eq("key", input.role).maybeSingle(),
    sb.auth.getUser(),
  ]);

  /* A failed READ is not "nothing saved": sending the default then would
     override the organisation's own edit on a transient error. Not sent instead. */
  if (saved.error) throw new Error(`could not read the member_added template: ${saved.error.message}`);
  if (org.error || !org.data) throw new Error(`could not read organisation ${input.orgId}${org.error ? `: ${org.error.message}` : ""}`);
  const adder = me.data?.user?.email;
  if (!adder) throw new Error("could not tell who added them, so there is no one for a reply to reach");

  const chosen = chooseTemplate(saved.data);
  /* Karant's own values go in as they are; what the organisation typed is
     defanged, so it cannot become a link (templates.ts, "every inserted value
     is escaped"). The adder's address is their signed-in account's, not typed. */
  const rendered = renderTemplate(chosen.template, {
    SignInURL: `${origin}/login`,
    AppURL: origin,
    OrgName: defangLinks(org.data.name),
    OrgSlug: defangLinks(org.data.slug),
    AddedByEmail: adder,
    RoleName: defangLinks(roleRow.data?.label ?? humaniseRole(input.role)),
  });
  return { to: input.email, subject: rendered.subject, html: rendered.html, replyTo: adder, source: chosen.source };
}

/**
 * Send the email to someone who was just added. Never throws: the person IS
 * added whatever happens here, so every failure comes back as an outcome the
 * form can say out loud.
 */
export async function sendMemberAddedEmail(
  ctx: Pick<Ctx, "supabase">,
  input: MemberAddedInput,
  deps: { fetchImpl?: FetchLike; origin?: string | null; log?: (line: string) => void } = {},
): Promise<WelcomeOutcome> {
  const log = deps.log ?? ((line: string) => console.log(line));
  const origin = deps.origin !== undefined ? deps.origin : appOrigin();
  const missing: string[] = [...missingResendSettings(), ...(origin ? [] : ["NEXT_PUBLIC_APP_URL"])];
  if (missing.length || !origin) {
    log(`MEMBER_ADDED_EMAIL ${JSON.stringify({ outcome: "not_configured", org: input.orgId, missing })}`);
    return { status: "not_configured", missing };
  }

  let email: MemberAddedEmail;
  try {
    email = await buildMemberAddedEmail(ctx, input, origin);
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    log(`MEMBER_ADDED_EMAIL ${JSON.stringify({ outcome: "failed", org: input.orgId, error })}`);
    return { status: "failed", error };
  }

  const r = await sendEmail(
    { to: email.to, subject: email.subject, html: email.html, replyTo: email.replyTo },
    deps.fetchImpl,
  );
  if (!r.ok) {
    log(`MEMBER_ADDED_EMAIL ${JSON.stringify({ outcome: "failed", org: input.orgId, source: email.source, error: r.error })}`);
    return { status: "failed", error: r.error };
  }
  log(`MEMBER_ADDED_EMAIL ${JSON.stringify({ outcome: "sent", org: input.orgId, source: email.source, id: r.id })}`);
  return { status: "sent", id: r.id };
}

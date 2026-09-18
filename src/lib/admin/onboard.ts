import type { Ctx } from "@/lib/api/ctx";
import { addMemberByEmail, type AddMemberStatus } from "./members";
import { translateWith } from "@/lib/i18n/dictionary";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { appOrigin, buildMemberAddedEmail, type MemberAddedEmail } from "@/lib/email/member-added";

/**
 * Member onboarding — issue #138 (ref #131), phase 1B.
 *
 * One operation over the machinery that already exists: 0040's
 * `org_add_member_by_email()` (reached through `addMemberByEmail` in
 * `./members.ts`, which is the only place the RPC name appears) plus a DRAFT of
 * the welcome email in both interface languages.
 *
 * ---------------------------------------------------------------------------
 * THE EMAIL IS DRAFTED, NEVER SENT
 * ---------------------------------------------------------------------------
 *
 * Nothing in this module — and nothing this module calls — opens a network
 * connection to a mail service. Sending stays behind the human gate: the
 * operation returns `{subject, body}` per locale and a `manual` list whose
 * first line tells the caller that sending is theirs to do. That is a decision,
 * not a gap; an agent that could email a stranger because an admin typo'd an
 * address is the failure this shape exists against.
 *
 * Two drafts come back. `email` is the original plain-text pair from the
 * dictionaries, kept so an existing caller does not break. `welcome` is the
 * HTML email the /admin/members FORM sends (2026-09-18: a person pressed Add
 * there), built from the organisation's own template, edited on /admin (0084) —
 * built here, not sent: this module is also a bearer token's door.
 *
 * ---------------------------------------------------------------------------
 * WHAT REMAINS MANUAL, AND WHY IT IS SAID OUT LOUD
 * ---------------------------------------------------------------------------
 *
 * `not_available` (0040's deliberate three-in-one answer) means a human must
 * act BEFORE this can succeed — invite the person from the Supabase dashboard
 * and have them confirm. `added` still leaves two human steps: send the email,
 * and assign projects (membership alone shows no project). The remainder is
 * returned as sentences through the caller's dictionary rather than implied,
 * because a result that looks finished stops the reader looking.
 */

export type EmailDraft = { subject: string; body: string };

export type OnboardResult = {
  ok: boolean;
  /** 0040's status word, or "failed" for a transport error. */
  status: AddMemberStatus;
  /** One sentence in the caller's language, from `addMemberByEmail`. */
  message: string;
  /** The welcome email, drafted in every interface language. NEVER sent here. */
  email: Record<Locale, EmailDraft> | null;
  /**
   * The email the /admin/members form would send, from the saved template —
   * English, HTML. NEVER sent here. Null when `NEXT_PUBLIC_APP_URL` is not an
   * origin or something it needs could not be read.
   */
  welcome: MemberAddedEmail | null;
  /** What a person must still do, in the caller's language. Never empty on ok. */
  manual: string[];
};

/**
 * Draft the welcome email in both languages. Pure: dictionaries in, strings
 * out — no Ctx, no network, no send. The role is localised per draft; the
 * address and org name are data and appear verbatim in both.
 */
export function draftOnboardingEmail(input: {
  email: string;
  orgName: string;
  role: string;
}): Record<Locale, EmailDraft> {
  const drafts = {} as Record<Locale, EmailDraft>;
  for (const locale of LOCALES) {
    const vars = {
      email: input.email,
      org: input.orgName,
      role: translateWith(locale, `roles.${input.role}`),
    };
    drafts[locale] = {
      subject: translateWith(locale, "members.onboard.email.subject", vars),
      body: translateWith(locale, "members.onboard.email.body", vars),
    };
  }
  return drafts;
}

/**
 * Add-or-refuse through 0040, then draft the welcome email and name what a
 * person must still do. Runs with the caller's session, so 0004's rules decide
 * the outcome — there is no clearance check here for the same reason there is
 * none in `./members.ts`.
 */
export async function onboardMember(
  ctx: Ctx,
  input: { orgId?: string; email: string; role: string },
): Promise<OnboardResult> {
  const { t } = ctx;
  const orgId = input.orgId ?? (await ctx.getOrgId()) ?? "";
  const address = input.email.trim();

  const added = await addMemberByEmail(ctx, orgId, address, input.role);

  if (added.status !== "added") {
    return {
      ok: false,
      status: added.status,
      message: added.message,
      email: null,
      welcome: null,
      manual:
        added.status === "not_available" ? [t("members.onboard.manual.inviteFirst")] : [],
    };
  }

  /*
    The org's display name, for the drafts. RLS scopes the read to the caller's
    own orgs; if it answers nothing (it should not — the INSERT just succeeded
    in that org), the drafts fall back to a generic name rather than failing an
    onboarding that already happened.
  */
  const { data: org } = await ctx.supabase.from("orgs").select("name").eq("id", orgId).maybeSingle();
  const orgName = org?.name ?? t("members.onboard.orgFallback");

  /* Built, never sent — and a failure to build is a missing draft, not a
     failed onboarding: the person was added above. */
  const origin = appOrigin();
  const welcome = origin
    ? await buildMemberAddedEmail(ctx, { orgId, email: address, role: input.role }, origin).catch(() => null)
    : null;

  return {
    ok: true,
    status: added.status,
    message: added.message,
    email: draftOnboardingEmail({ email: address, orgName, role: input.role }),
    welcome,
    manual: [t("members.onboard.manual.sendEmail"), t("members.onboard.manual.assignProjects")],
  };
}

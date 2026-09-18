import type { Ctx } from "@/lib/api/ctx";
import {
  TEMPLATE_KEYS,
  DEFAULT_TEMPLATES,
  validateTemplate,
  type TemplateKey,
  type TemplateProblem,
} from "@/lib/email/templates";
import { sendTestEmail as sendTest, TEST_SENDS_PER_DAY, type TestResult } from "@/lib/email/test-email";

/**
 * Email templates, read and written — the ONE DOOR module for 0083/0084.
 *
 * PER ORGANISATION (0084). Every call is about one organisation: the one given,
 * else the caller's current one. What is listed is THAT organisation's version
 * of each email, or Karant's default where it has saved none.
 *
 * NO permission check here on purpose, the same ruling as `permissions.ts`:
 * 0084's policies decide who may write (`karant_is_org_owner_or_admin`), and a
 * second copy of that rule in TypeScript would drift from the one that also
 * guards PostgREST, the CLI and MCP. The same function is ASKED, for `canEdit`
 * and before a reset, so the page and the database cannot disagree. What IS
 * here is the template's own validity — a rule about the text, which the
 * database cannot read as HTML.
 *
 * A refused UPDATE or DELETE arrives from PostgREST as SUCCESS affecting zero
 * rows, and a refused INSERT as 42501, so every write asks for the row back,
 * counts it, and names 42501.
 */

export type EmailTemplateView = {
  key: TemplateKey;
  subject: string;
  html: string;
  /** True when this organisation stores no override and the text is the default in code. */
  isDefault: boolean;
  updatedAt: string | null;
  /** Whether the override was saved by the person reading. Nobody else's address is read. */
  updatedByMe: boolean;
};

export type ListResult =
  | {
      ok: true;
      orgId: string;
      canEdit: boolean;
      templates: EmailTemplateView[];
      /** The reader's own address — where a test goes unless they type another. */
      myEmail: string | null;
      /** Tests the reader may still send in this 24 hours (0085), and the limit. */
      testsLeft: number;
      testLimit: number;
    }
  | { ok: false; message: string };

export type SaveResult =
  | { ok: true; message: string }
  | { ok: false; message: string; problems?: TemplateProblem[] };

const isKey = (k: string): k is TemplateKey => (TEMPLATE_KEYS as readonly string[]).includes(k);

async function orgOf(ctx: Ctx, orgId?: string): Promise<string | null> {
  return orgId || (await ctx.getOrgId());
}

/** Ask the database the same question its write policies ask. */
async function mayEdit(ctx: Ctx, orgId: string): Promise<{ ok: true; yes: boolean } | { ok: false; message: string }> {
  const { data, error } = await ctx.supabase.rpc("karant_is_org_owner_or_admin", { check_org: orgId });
  return error ? { ok: false, message: error.message } : { ok: true, yes: data === true };
}

export async function listEmailTemplates(ctx: Ctx, orgId?: string): Promise<ListResult> {
  const org = await orgOf(ctx, orgId);
  if (!org) return { ok: false, message: ctx.t("admin.email.noOrg") };

  /* RLS shows a person only their own test rows (0085), so this counts theirs. */
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const [{ data: rows, error }, allowed, { data: auth }, { count: testsUsed }] = await Promise.all([
    ctx.supabase.from("email_templates").select("key, subject, html, updated_at, updated_by").eq("org_id", org),
    mayEdit(ctx, org),
    ctx.supabase.auth.getUser(),
    ctx.supabase.from("email_test_sends").select("id", { count: "exact", head: true }).gte("sent_at", since),
  ]);
  if (error) return { ok: false, message: error.message };
  if (!allowed.ok) return { ok: false, message: allowed.message };

  const me = auth?.user?.id ?? null;
  const stored = new Map((rows ?? []).map((r) => [r.key, r]));
  const templates: EmailTemplateView[] = TEMPLATE_KEYS.map((key) => {
    const row = stored.get(key);
    return row
      ? { key, subject: row.subject, html: row.html, isDefault: false, updatedAt: row.updated_at, updatedByMe: me !== null && row.updated_by === me }
      : { key, subject: DEFAULT_TEMPLATES[key].subject, html: DEFAULT_TEMPLATES[key].html, isDefault: true, updatedAt: null, updatedByMe: false };
  });
  return {
    ok: true,
    orgId: org,
    canEdit: allowed.yes,
    templates,
    myEmail: auth?.user?.email ?? null,
    testsLeft: Math.max(0, TEST_SENDS_PER_DAY - (testsUsed ?? 0)),
    testLimit: TEST_SENDS_PER_DAY,
  };
}

/**
 * Send the draft on screen as a test (0085) — see src/lib/email/test-email.ts
 * for the gates. Called by the editor's server action ONLY: the bearer route
 * does not offer it, so a token alone cannot make Karant email an address.
 */
export async function sendTestEmail(
  ctx: Ctx,
  key: string,
  subject: string,
  html: string,
  to: string,
  orgId?: string,
): Promise<TestResult> {
  const org = await orgOf(ctx, orgId);
  if (!org) return { ok: false, message: ctx.t("admin.email.noOrg") };
  return sendTest(ctx, { orgId: org, key, subject, html, to });
}

export async function saveEmailTemplate(
  ctx: Ctx,
  key: string,
  subject: string,
  html: string,
  orgId?: string,
): Promise<SaveResult> {
  if (!isKey(key)) return { ok: false, message: ctx.t("admin.email.unknownTemplate", { key }) };
  const org = await orgOf(ctx, orgId);
  if (!org) return { ok: false, message: ctx.t("admin.email.noOrg") };

  const problems = validateTemplate(key, subject, html);
  if (problems.length > 0) {
    return { ok: false, message: ctx.t("admin.email.notSaved"), problems };
  }

  const { data, error } = await ctx.supabase
    .from("email_templates")
    .upsert({ org_id: org, key, subject, html }, { onConflict: "org_id,key" })
    .select("key");
  /* A refused INSERT is 42501; a refused UPDATE is zero rows. Both are "not yours to change". */
  if (error) return { ok: false, message: error.code === "42501" ? ctx.t("admin.email.notAllowed") : error.message };
  if ((data ?? []).length !== 1) return { ok: false, message: ctx.t("admin.email.notAllowed") };
  ctx.revalidate("/admin");
  return { ok: true, message: ctx.t("admin.email.saved") };
}

export async function resetEmailTemplate(ctx: Ctx, key: string, orgId?: string): Promise<SaveResult> {
  if (!isKey(key)) return { ok: false, message: ctx.t("admin.email.unknownTemplate", { key }) };
  const org = await orgOf(ctx, orgId);
  if (!org) return { ok: false, message: ctx.t("admin.email.noOrg") };

  /* Asked first, because a refused DELETE and "nothing to delete" both come
     back as zero rows — and only one of them is a success. */
  const allowed = await mayEdit(ctx, org);
  if (!allowed.ok) return { ok: false, message: allowed.message };
  if (!allowed.yes) return { ok: false, message: ctx.t("admin.email.notAllowed") };

  const { error } = await ctx.supabase.from("email_templates").delete().eq("org_id", org).eq("key", key).select("key");
  if (error) return { ok: false, message: error.message };
  ctx.revalidate("/admin");
  return { ok: true, message: ctx.t("admin.email.reset") };
}

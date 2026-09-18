"use server";

/**
 * Cookie-context bindings for the email-template editor on /admin (0083/0084).
 * The organisation is passed from the page, so a save lands on the organisation
 * the editor was showing even if the current-org cookie changed in another tab.
 *
 * Thin by the rule and thin in fact: build the ctx, call the module, return.
 * `app/api/v1/admin/email-templates` binds the same module to a bearer token.
 */
import { buildCtx } from "@/lib/api/ctx";
// one-door: src/lib/admin/email-templates.ts
import * as templates from "@/lib/admin/email-templates";

export async function saveEmailTemplate(orgId: string, key: string, subject: string, html: string): Promise<templates.SaveResult> {
  return templates.saveEmailTemplate(await buildCtx({ kind: "cookie" }), key, subject, html, orgId);
}

export async function resetEmailTemplate(orgId: string, key: string): Promise<templates.SaveResult> {
  return templates.resetEmailTemplate(await buildCtx({ kind: "cookie" }), key, orgId);
}

// The ONLY caller of sendTestEmail: a person pressed "Send test" (0085). The
// bearer route does not offer it — see src/lib/email/test-email.ts.
export async function sendTestEmail(
  orgId: string, key: string, subject: string, html: string, to: string,
): Promise<Awaited<ReturnType<typeof templates.sendTestEmail>>> {
  return templates.sendTestEmail(await buildCtx({ kind: "cookie" }), key, subject, html, to, orgId);
}

import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { listEmailTemplates, saveEmailTemplate, resetEmailTemplate } from "@/lib/admin/email-templates";

/**
 * /api/v1/admin/email-templates — an organisation's emails, 0083/0084.
 *
 * GET `?orgId=` lists that organisation's version of each email (Karant's
 * default where it has saved none) and whether the caller may edit.
 * POST `{ op: "save", key, subject, html, orgId? }` or `{ op: "reset", key, orgId? }`.
 * orgId defaults to the first organisation the token belongs to.
 *
 * Only that organisation's OWNER or ADMIN can write, and that is decided by the
 * database, not here — see src/lib/admin/email-templates.ts.
 *
 * NO "test" op, deliberately (0085): sending a test emails any address, and
 * only a person pressing "Send test" in the editor may do that — a token alone
 * must not make Karant email an address. test-email-checks pins it.
 */
async function ctxFor(request: Request): Promise<Ctx | Response> {
  try {
    return await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
}

export async function GET(request: Request) {
  const ctx = await ctxFor(request);
  if (ctx instanceof Response) return ctx;
  const orgId = new URL(request.url).searchParams.get("orgId") ?? undefined;
  return asResponse(await listEmailTemplates(ctx, orgId));
}

export async function POST(request: Request) {
  const ctx = await ctxFor(request);
  if (ctx instanceof Response) return ctx;
  const parsed = await readJson<{ op?: string; key?: string; subject?: string; html?: string; orgId?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const b = parsed.body;

  switch (b.op) {
    case "save":
      return asResponse(await saveEmailTemplate(ctx, b.key ?? "", b.subject ?? "", b.html ?? "", b.orgId));
    case "reset":
      return asResponse(await resetEmailTemplate(ctx, b.key ?? "", b.orgId));
    default:
      return asResponse({ ok: false, message: "unknown op: " + String(b.op) } as { ok: boolean; message: string });
  }
}

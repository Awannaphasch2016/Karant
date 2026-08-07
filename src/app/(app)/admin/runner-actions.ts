"use server";

import { createClient as createBrowserlessClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { getCurrentOrg } from "@/lib/org/current";
import { SUPABASE_URL, SUPABASE_PUBLIC_KEY } from "@/lib/supabase/public-env";
import { SANDBOX_NOTICE_VERSION, SANDBOX_COMPONENT_ID } from "@/lib/factory/sandbox-notice";

export type RegisterResult =
  | { ok: true; runner: { id: string; label: string }; token: string }
  | { ok: false; message: string };

/**
 * Register a machine that will execute generated code.
 *
 * ---------------------------------------------------------------------------
 * THE CEILING IS VERIFIED HERE, NOT ASSUMED
 * ---------------------------------------------------------------------------
 *
 * `prompt/RUNNER.md` §4 rests on the runner's identity being so narrow that the
 * corpus is unreachable EVEN IF THE CAGE IS NEVER ENGAGED: role `junior`, and
 * no project assignments, so `visible_project_ids()` returns `{}`.
 *
 * That is a property of a row somebody else created, so this refuses unless it
 * actually holds — with the reason, naming what to change. A runner registered
 * against a manager's account would read the whole corpus and every policy in
 * 0049 would still pass, because the cage only ever subtracts from what the
 * underlying user could already reach.
 *
 * ---------------------------------------------------------------------------
 * WHY KARANT DOES NOT CREATE THE ACCOUNT
 * ---------------------------------------------------------------------------
 *
 * Creating an auth user needs the service-role key, which carries BYPASSRLS and
 * is banned from `src/`. So the account is made through the ordinary signup
 * anyone else uses, added to the org through `/admin/members`, and named here.
 * Three steps instead of one, and the alternative is importing the key this
 * entire schema exists to avoid needing.
 *
 * The password is read, passed straight to Supabase on a THROWAWAY client, and
 * never stored, logged or returned. `persistSession: false` keeps the session
 * in memory — the cookie client would overwrite the admin's own session, which
 * is the collision `/mcp` documented before this existed.
 */
export async function registerRunner(input: {
  label: string;
  email: string;
  password: string;
  /** Required: this project has captcha on sign-in, not only on signup. */
  captchaToken?: string;
  /** `sandbox` requires a current acknowledgement; `self_hosted` needs none. */
  transport?: "self_hosted" | "sandbox";
}): Promise<RegisterResult> {
  const t = await getT();
  const supabase = await createClient();

  const label = input.label.trim();
  if (label.length < 1 || label.length > 80) {
    return { ok: false, message: t("runner.error.labelRequired") };
  }
  const email = input.email.trim().toLowerCase();
  if (!email) return { ok: false, message: t("runner.error.emailRequired") };

  const { current: me } = await getCurrentOrg();
  if (!me?.can_manage_people) return { ok: false, message: t("runner.error.notAdmin") };

  const transport = input.transport === "sandbox" ? "sandbox" : "self_hosted";

  /*
    A SANDBOX RUNNER CANNOT BE REGISTERED WITHOUT A CURRENT ACKNOWLEDGEMENT.

    Refused here rather than at first claim so nobody registers one, walks away,
    and discovers weeks later that it has never taken a job. `runner_claim_job`
    refuses it too (0053) — that check is the unbypassable one, this is the one
    that says so while somebody is still looking at the screen.
  */
  if (transport === "sandbox") {
    const { data: acked } = await supabase.rpc("runner_sandbox_acknowledged", {
      check_org: me.org_id,
      p_version: SANDBOX_NOTICE_VERSION,
    });
    if (!acked) return { ok: false, message: t("runner.error.sandboxNotAcknowledged") };
  }

  /*
    THE CEILING, checked against the database rather than trusted.

    `org_member_list()` is the existing definer that admins already use; it
    reports role and assignment count for the org, which is exactly the two
    facts this needs and nothing more.
  */
  const { data: members } = await supabase.rpc("org_member_list");
  const member = (members ?? []).find(
    (m) => String((m as { email?: string }).email ?? "").toLowerCase() === email,
  ) as { user_id?: string; role?: string; project_count?: number } | undefined;

  if (!member?.user_id) return { ok: false, message: t("runner.error.notAMember", { email }) };
  if (member.role !== "junior") {
    return { ok: false, message: t("runner.error.mustBeJunior", { role: String(member.role) }) };
  }
  if (Number(member.project_count ?? 0) > 0) {
    return {
      ok: false,
      message: t("runner.error.mustHaveNoProjects", { count: String(member.project_count) }),
    };
  }

  /* A separate session, so the admin's own is untouched and the two never
     rotate against each other. `/mcp` learned that the hard way. */
  const fresh = createBrowserlessClient(SUPABASE_URL(), SUPABASE_PUBLIC_KEY(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  /* See `mcp/actions.ts`: captcha applies to signInWithPassword on this
     project, and a missing token is refused before the password is read. */
  const { data: signIn, error: signInError } = await fresh.auth.signInWithPassword({
    email,
    password: input.password,
    ...(input.captchaToken ? { options: { captchaToken: input.captchaToken } } : {}),
  });

  /* One message for every rejection. Distinguishing "wrong password" here would
     turn an admin form into a password oracle for the runner account. */
  /* A captcha refusal says nothing about the credentials — the credentials were
     never checked. Reporting it as "not accepted" sends an admin to retype a
     correct password indefinitely. */
  if (signInError && /captcha/i.test(signInError.message)) {
    return { ok: false, message: t("mcp.error.captcha") };
  }
  if (signInError || !signIn.session?.refresh_token) {
    return { ok: false, message: t("runner.error.badCredentials") };
  }
  if (signIn.user?.id !== member.user_id) {
    return { ok: false, message: t("runner.error.badCredentials") };
  }

  const { data: { user } } = await supabase.auth.getUser();
  const { data: row, error } = await supabase
    .from("runners")
    .insert({
      org_id: me.org_id,
      label,
      user_id: member.user_id,
      refresh_token: signIn.session.refresh_token,
      transport,
      registered_by: user?.id ?? null,
    })
    .select("id, label")
    .single();

  if (error || !row) {
    return { ok: false, message: t("runner.error.registerFailed", { error: error?.message ?? "" }) };
  }

  revalidatePath("/admin");
  return {
    ok: true,
    runner: { id: row.id as string, label: row.label as string },
    token: packToken(signIn.session.refresh_token, row.id as string),
  };
}

/**
 * `krnr_v1.` then base64url of `{r, c}` — the refresh token and the runner id.
 *
 * A container, not an encryption: everything inside is a secret the holder is
 * entitled to, and a reversible cipher would only make it look safer to leave
 * lying around. Deliberately the same shape as `krnt_v1` for MCP, and
 * deliberately a different prefix — three variables one letter apart already
 * cost this project a working MCP server for weeks.
 */
function packToken(refreshToken: string, runnerId: string): string {
  return `krnr_v1.${Buffer.from(
    JSON.stringify({ r: refreshToken, c: runnerId }), "utf8",
  ).toString("base64url")}`;
}

/**
 * Revoke a runner.
 *
 * Marking the row is what stops it: the daemon refreshes on a two-minute margin
 * and calls `runner_claim_job`, which requires `revoked_at is null`. So a
 * revoked runner stops claiming within the hour and stops fetching sources
 * immediately — `runner_job_source` checks the same thing.
 *
 * It does NOT end the Supabase session, unlike `/mcp`'s revoke. A runner's
 * account has no project assignments and reaches nothing on its own, so the
 * session is worth less than the round trip; what matters is that Karant stops
 * handing it work.
 */
export async function revokeRunner(runnerId: string): Promise<{ ok: boolean; message?: string }> {
  const t = await getT();
  const supabase = await createClient();
  const { error } = await supabase
    .from("runners")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", runnerId);
  if (error) return { ok: false, message: t("runner.error.registerFailed", { error: error.message }) };
  revalidatePath("/admin");
  return { ok: true };
}

/**
 * Record that this organisation agreed to a managed sandbox.
 *
 * ---------------------------------------------------------------------------
 * THE TEXT IS RECORDED, NOT A BOOLEAN
 * ---------------------------------------------------------------------------
 *
 * `provider_acknowledgements` stores WHICH VERSION was on screen (0023), so a
 * rewritten notice cannot retroactively change what somebody is recorded as
 * having agreed to. Dispatch requires this version specifically — which is what
 * makes changing the wording re-gate the feature rather than ride on consent
 * given to different words.
 *
 * There is no withdraw. An acknowledgement is a fact about a moment: somebody
 * read this and agreed. To stop a sandbox, revoke the runner.
 */
export async function acknowledgeSandbox(): Promise<{ ok: boolean; message?: string }> {
  const t = await getT();
  const supabase = await createClient();

  const { current: me } = await getCurrentOrg();
  if (!me?.can_manage_people) return { ok: false, message: t("runner.error.notAdmin") };

  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from("provider_acknowledgements").insert({
    org_id: me.org_id,
    provider: "sandbox",
    notice_version: SANDBOX_NOTICE_VERSION,
    component_id: SANDBOX_COMPONENT_ID,
    model_id: "managed-sandbox",
    acknowledged_by: user?.id ?? null,
  });
  if (error) {
    return { ok: false, message: t("runner.error.registerFailed", { error: error.message }) };
  }

  revalidatePath("/admin");
  return { ok: true };
}

/**
 * Recognise a Server Action that the running deployment does not have.
 *
 * Server Action ids are content hashes baked into the HTML at build time. A tab
 * that was open across a deploy keeps posting the old id, and the new
 * deployment answers:
 *
 *   Failed to find Server Action "40f94f…". This request might be from an
 *   older or newer deployment.
 *
 * Nothing is wrong with the input, the session or the database — the page is
 * simply older than the server. Untrapped it surfaces as a raw framework error,
 * which reads like the product is broken.
 *
 * `next.config.ts` sets `deploymentId` so Vercel can route back to the original
 * deployment, but that needs Skew Protection switched on and only covers the
 * retention window. This is the floor: whatever else happens, say the one thing
 * that fixes it.
 */

/**
 * The key, not the sentence.
 *
 * This module is imported by CLIENT components, so it cannot reach `getT()` —
 * that one is `server-only`. It hands back keys and the caller resolves them
 * with the `useT()` it already holds, which is also what lets the same error
 * read in whichever language the reader chose.
 */
export const STALE_DEPLOYMENT_KEY = "act.stale";

export function isStaleDeploymentError(err: unknown): boolean {
  const message =
    typeof err === "object" && err !== null && "message" in err
      ? String((err as { message: unknown }).message)
      : String(err);

  return (
    /failed to find server action/i.test(message) ||
    /older or newer deployment/i.test(message)
  );
}

/**
 * Message for any error escaping a Server Action call.
 *
 * Returns the stale-deployment sentence when that is what happened, and
 * otherwise passes the real message through — a generic "something went wrong"
 * tells the user nothing and tells whoever reads the report less.
 */
export function actionErrorMessage(t: (key: string) => string, err: unknown): string {
  if (isStaleDeploymentError(err)) return t(STALE_DEPLOYMENT_KEY);

  const message =
    typeof err === "object" && err !== null && "message" in err
      ? String((err as { message: unknown }).message)
      : String(err);

  if (/fetch failed|network|load failed/i.test(message)) {
    return t("act.network");
  }
  /*
    A message from the server passes through untranslated on purpose: it is the
    only thing that says what actually went wrong, and a generic sentence in the
    reader's language tells them — and whoever reads the report — nothing.
  */
  return message || t("act.failed");
}

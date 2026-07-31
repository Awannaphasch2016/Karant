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

export const STALE_DEPLOYMENT_MESSAGE =
  "This page was loaded before the app was updated. Reload the page and try again — nothing was saved.";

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
export function actionErrorMessage(err: unknown): string {
  if (isStaleDeploymentError(err)) return STALE_DEPLOYMENT_MESSAGE;

  const message =
    typeof err === "object" && err !== null && "message" in err
      ? String((err as { message: unknown }).message)
      : String(err);

  if (/fetch failed|network|load failed/i.test(message)) {
    return "Could not reach the server. Check your connection and try again.";
  }
  return message || "The request failed.";
}

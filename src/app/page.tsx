import { redirect } from "next/navigation";

/**
 * `/` has no content of its own. Without this file Next.js returns 404 for the
 * root, which is what a signed-in user sees after the middleware lets them
 * through.
 */
export default function RootPage() {
  redirect("/projects");
}

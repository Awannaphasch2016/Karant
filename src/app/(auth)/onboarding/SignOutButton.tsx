"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "../actions";

/**
 * Sign out from /onboarding.
 *
 * Uses the SERVER action, not the browser client. The session cookie is
 * httpOnly and written by `@supabase/ssr` through `next/headers`; a browser-side
 * `signOut()` clears what it can reach and leaves the server cookie in place,
 * so the next request is still authenticated and the user bounces straight back
 * here — signed out in the tab, signed in to the app.
 */
export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <button
      className="k-btn-ghost text-xs px-3 py-1.5"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await signOut();
        } finally {
          // Even if the action throws, get them off this page — a failed sign-out
          // that leaves you staring at the same screen is indistinguishable from
          // a broken button.
          router.push("/login");
          router.refresh();
        }
      }}
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}

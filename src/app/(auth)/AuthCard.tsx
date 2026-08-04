import type { ReactNode } from "react";

/**
 * The card every unauthenticated page sits in.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS A COMPONENT AND NOT FOUR COPIES OF SIX CLASSES
 * ---------------------------------------------------------------------------
 *
 * `AuthForm` centred itself with a `<main>` wrapper and the two password-reset
 * pages, written later, did not — so they rendered jammed into the top-left
 * corner while sign-in looked fine. The classes are trivial, which is exactly
 * why the omission was invisible until someone looked at the page.
 *
 * There are now six of these surfaces once the intermediate states are counted:
 * sign in, sign up, ask for a link, link sent, choose a password, password
 * changed — plus the expired-link explanation. Every one of them is a small card
 * on an empty page, and every one should be the same small card.
 *
 * ---------------------------------------------------------------------------
 * RESPONSIVE, AND THE TWO PARTS THAT ARE NOT OBVIOUS
 * ---------------------------------------------------------------------------
 *
 * `100dvh`, not `100vh`. On a mobile browser `vh` is the viewport at its
 * TALLEST — with the address bar hidden — so a `vh`-centred card is pushed
 * below the fold until the user scrolls. `dvh` tracks the visible height.
 *
 * `py-10` with `min-h` rather than a fixed height, so a tall card (the reset
 * form has two fields, a strength meter and a hint list) scrolls instead of
 * being clipped. Centring wins when there is room; the content wins when there
 * is not.
 *
 * Padding tightens below `sm`. It is only 16px, and at a 320px viewport 16px is
 * the difference between the Turnstile widget nearly fitting and obviously not:
 * Cloudflare renders it at a FIXED 300px, so the content box has to be measured
 * against that rather than assumed to flex.
 */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-[100dvh] flex items-center justify-center px-4 py-10">
      <div className="k-card w-full max-w-sm p-5 sm:p-7">{children}</div>
    </main>
  );
}

/** The wordmark every card opens with. */
export function AuthCardMark() {
  return (
    <div className="k-mono text-xs mb-4" style={{ color: "var(--verify)" }}>
      Karant
    </div>
  );
}

"use client";

import { useEffect } from "react";
import { useT } from "@/lib/i18n/provider";

/**
 * The render-error boundary — everything below the root layout.
 *
 * -----------------------------------------------------------------------------
 * WHAT THIS PAGE MAY AND MAY NOT SAY
 * -----------------------------------------------------------------------------
 *
 * CLAUDE.md: "A throw inside a server action is a crash page, not a message."
 * The actions in this product return their failures for exactly that reason —
 * but a page can still throw while rendering, and until 2026-09-12 that landed
 * on Next's built-in error screen: English only, and worded as though nothing
 * had happened yet.
 *
 * It cannot: a station may have been billed, a run advanced, a row written, and
 * then the render failed on the way back. So the copy states the one thing that
 * is actually known — the page is incomplete — and tells the reader to CHECK
 * rather than retry blind. "Nothing was saved" would be the comfortable
 * sentence and it would be false in the expensive direction.
 *
 * `reset()` re-renders the segment; it does not undo anything, and the button is
 * labelled "try again" rather than anything suggesting repair.
 *
 * A client component, which the boundary must be — so `useT()`, not `getT()`.
 * `I18nProvider` is mounted in the root layout, above this boundary, so the
 * dictionary is still there when this renders.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useT();

  /*
    The digest is what correlates this screen with the server log line; the
    message itself may carry row ids or a query, so it is NOT rendered. Logged
    to the browser console rather than shown, because a person reading this page
    needs the reference, not the stack.
  */
  useEffect(() => {
    console.error("[karant] render error", error.digest ?? "", error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center gap-4 px-6 py-12">
      <h1 className="text-2xl font-bold">{t("appError.title")}</h1>
      <p className="k-muted text-sm leading-relaxed">{t("appError.body")}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={reset} className="k-btn px-4 py-2 text-sm">
          {t("appError.retry")}
        </button>
        {error.digest && (
          <span className="k-mono text-[11px] k-muted">
            {t("appError.digest")}: {error.digest}
          </span>
        )}
      </div>
    </main>
  );
}

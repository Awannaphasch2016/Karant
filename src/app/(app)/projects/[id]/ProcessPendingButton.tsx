"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT, type Translate } from "@/lib/i18n/provider";

/**
 * Run the ingest drain for this project, from the browser.
 *
 * ---------------------------------------------------------------------------
 * WHY THE BROWSER AND NOT A SCRIPT
 * ---------------------------------------------------------------------------
 *
 * `/api/ingest/drain` authenticates from the SESSION — it calls
 * `karant_whoami()` as the signed-in user, and everything it then does is
 * governed by that user's RLS. A script cannot produce that session, and the
 * alternative was to re-implement the embedding path outside Next, which means
 * a second copy of `packByTokens` and its measured 60k-token budget. Two copies
 * of a number nobody re-measures is how the first one stops being true.
 *
 * So the trigger lives where the session already is. `fetch` sends the cookie
 * without being asked.
 *
 * ---------------------------------------------------------------------------
 * IT OUTLIVES THE THING IT ACTS ON
 * ---------------------------------------------------------------------------
 *
 * This used to live inside `{blocking.length > 0 && ...}`. Pressing it worked,
 * `router.refresh()` re-rendered, `blocking.length` became 0 — and the whole
 * section unmounted, taking the button AND its result message with it. The user
 * saw the work vanish and no confirmation that it had happened, which is
 * indistinguishable from the button having done nothing.
 *
 * So it renders unconditionally and returns null only when there is nothing
 * pending AND nothing to report. React keeps the state of a component that
 * stays mounted, so the result survives the refresh that removed the backlog.
 *
 * ---------------------------------------------------------------------------
 * BOUNDED, AND THE BOUND IS MEMORY
 * ---------------------------------------------------------------------------
 *
 * `limit` is sent on every call. The route's own comment records why: pdf.js
 * holds a whole rendered page tree per document, and a 56-file corpus with a
 * 141-page manual in it exhausts a dev server's heap long before the time
 * budget expires. The queue is claim/skip-locked, so pressing this repeatedly
 * is safe and is the intended way to work through a backlog.
 */
type Outcome = {
  filename?: string;
  status?: string;
  chunks?: number;
  embedded?: number;
  error?: string;
  embedError?: string;
};

/** One sentence per document, naming what actually happened to it. */
function describe(t: Translate, o: Outcome): string {
  const name = (o.filename ?? t("drain.aDocument")).slice(0, 44);
  const embedded = o.embedded ? t("drain.embedded", { count: o.embedded }) : "";
  switch (o.status) {
    case "resumed":
      return t("drain.resumed", { name, embedded });
    case "chunked":
      return t("drain.chunked", { name, chunks: o.chunks ?? 0, embedded });
    case "skipped":
      return t("drain.skipped", { name, reason: o.error ?? t("drain.noText") });
    case "failed":
      return t("drain.failed", { name, reason: o.error ?? o.embedError ?? t("drain.noReason") });
    default:
      return t("drain.other", { name, status: o.status ?? "done", embedded });
  }
}

export function ProcessPendingButton({
  projectId,
  pending,
}: {
  projectId: string;
  pending: number;
}) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/ingest/drain", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId, limit: 3 }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setNote(body?.error ?? t("drain.returned", { status: res.status }));
      } else {
        /*
          REPORT THE OUTCOME PER DOCUMENT, NOT A COUNT.

          "Processed 1 document" was true and useless: it hid whether the
          document was extracted, resumed at embedding, or skipped for producing
          no text — and those are three completely different things to have
          happened. `resumed` in particular is the one worth seeing, because it
          is the path that exists so a scan-only document is NOT re-extracted.
        */
        const outcomes: Outcome[] = Array.isArray(body?.outcomes) ? body.outcomes : [];
        if (!outcomes.length) {
          setNote(t("drain.nothingPending"));
        } else {
          setNote(outcomes.map((o) => describe(t, o)).join(" "));
        }
        router.refresh();
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  /*
    Nothing pending and nothing to say — render nothing rather than an empty
    control. But once there IS something to say, keep saying it, even after the
    backlog it refers to has gone.
  */
  if (pending === 0 && !note && !busy) return null;

  return (
    <div className="mt-3">
      {pending > 0 && <button
        type="button"
        onClick={run}
        disabled={busy}
        className="k-btn text-xs px-3 py-1.5"
      >
        {busy ? t("drain.busy") : t("drain.button", { count: pending })}
      </button>}
      {note && <p className="k-muted text-xs mt-2 leading-relaxed">{note}</p>}
    </div>
  );
}

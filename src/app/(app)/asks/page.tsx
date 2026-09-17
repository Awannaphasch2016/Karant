import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getT, labelOrRaw } from "@/lib/i18n/dictionary";
import { StopButton } from "@/app/(app)/agents/StopButton";

export const dynamic = "force-dynamic";

/**
 * Escalations waiting for a person.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS BEFORE ANYTHING RAISES AN ASK
 * ---------------------------------------------------------------------------
 *
 * S6, under "cut first if late": *"`/asks/[id]`. Nothing raises an ask until
 * Phase 2 — but build the READ-ONLY view so the escalation path is not a
 * surprise later."*
 *
 * The table has zero rows today and the page renders that honestly rather than
 * pretending to be busy. What it must not do is arrive later as a surprise: an
 * agent that stops and asks a human is a behaviour people need to have seen
 * before it happens on a live client's corpus.
 *
 * ---------------------------------------------------------------------------
 * READ-ONLY, DELIBERATELY
 * ---------------------------------------------------------------------------
 *
 * `asks` has an `answer` write policy already. This page does not use it. An
 * answer to an escalation carries options, trade-offs and a recommendation, and
 * a half-built form that records a decision without them is worse than no form
 * — the decision is the artefact, and it would be recorded without its reasons.
 */

/* `asks.state` values, each with the chip it wears and the key it reads as. */
const STATE: Record<string, { labelKey: string; chip: string }> = {
  open: { labelKey: "asks.state.open", chip: "k-chip-stale" },
  answered: { labelKey: "asks.state.answered", chip: "k-chip-verify" },
  expired: { labelKey: "asks.state.expired", chip: "k-chip-crit" },
  withdrawn: { labelKey: "asks.state.withdrawn", chip: "k-chip-quiet" },
};

export default async function AsksPage() {
  const supabase = await createClient();
  const t = await getT();

  /*
    RLS decides what comes back. A junior sees the asks their clearance allows;
    this page adds no filter of its own, so there is no second copy of the rule
    to drift from `ask_required_rank()`.
  */
  const { data: rows } = await supabase
    .from("asks")
    .select("id, headline, reason, state, deadline, created_at, project_id, decision_point, run_id")
    .order("created_at", { ascending: false })
    .limit(100);

  const asks = rows ?? [];
  const open = asks.filter((a) => a.state === "open");

  /*
    The escalation is read-only (see the file header), but the run behind it
    is not — an ask does not stop paying for the next station on its own,
    and `/agents` already carries the button that does. Same component, same
    clearance bar, reused rather than rebuilt: it self-hides on any run that
    is not live, so an answered or expired ask's Stop button never renders.
  */
  const runIds = [...new Set(asks.map((a) => a.run_id as string | null).filter(Boolean))] as string[];
  const runStatusById = new Map<string, string>();
  if (runIds.length) {
    const { data: runRows } = await supabase.from("runs").select("id, status").in("id", runIds);
    for (const r of runRows ?? []) runStatusById.set(r.id as string, r.status as string);
  }

  return (
    <main className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">
      <h1 className="text-xl sm:text-2xl font-bold">{t("asks.title")}</h1>
      <p className="text-sm k-muted mt-1 mb-6 max-w-2xl">{t("asks.lede")}</p>

      {asks.length === 0 ? (
        <section className="k-card p-4">
          <p className="text-sm">{t("asks.nothing")}</p>
          <p className="text-sm k-muted mt-2">{t("asks.emptyP1")}</p>
          <p className="text-sm k-muted mt-2">{t("asks.emptyP2")}</p>
        </section>
      ) : (
        <>
          <p className="text-sm k-muted mb-3">
            {t("asks.summary", { open: open.length, settled: asks.length - open.length })}
          </p>
          <ul className="space-y-3">
            {asks.map((a) => {
              const s = STATE[a.state as string];
              return (
                <li key={a.id as string} className="k-card p-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`k-chip ${s?.chip ?? "k-chip-quiet"}`}>
                      {s ? t(s.labelKey) : (a.state as string)}
                    </span>
                    {a.deadline && (
                      <span className="text-xs k-muted">
                        {t("asks.by", {
                          when: new Date(a.deadline as string).toLocaleString("en-GB"),
                        })}
                      </span>
                    )}
                    <Link href={`/asks/${a.id}`} className="ml-auto underline text-sm">
                      {t("asks.open")}
                    </Link>
                    {a.run_id && (
                      <StopButton
                        runId={a.run_id as string}
                        status={runStatusById.get(a.run_id as string) ?? ""}
                      />
                    )}
                  </div>
                  <p className="mt-1.5 font-semibold" lang="th">
                    {(a.headline as string) ?? t("asks.untitled")}
                  </p>
                  {/*
                    NOT `lang="th"`. A decision point is a machine value —
                    `feature_development.design_tradeoffs` — and marking ASCII
                    as Thai tells a screen reader to pronounce it as Thai. The
                    headline above may genuinely be Thai; this never is.

                    Labelled through the SAME 29 strings the V2 chooser uses,
                    and printing the raw value when a build has not heard of it:
                    an unlisted value is a schema change, and inventing wording
                    for it would hide that. CLAUDE.md.
                  */}
                  {a.decision_point && (
                    <p className="text-sm k-muted mt-0.5">
                      {labelOrRaw(
                        t,
                        `factoryV2.decision.${(a.decision_point as string).split(".").pop()}`,
                        a.decision_point as string,
                      )}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </main>
  );
}

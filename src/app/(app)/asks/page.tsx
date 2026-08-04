import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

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

const STATE: Record<string, { label: string; chip: string }> = {
  open: { label: "Waiting", chip: "k-chip-stale" },
  answered: { label: "Answered", chip: "k-chip-verify" },
  expired: { label: "Expired", chip: "k-chip-crit" },
  withdrawn: { label: "Withdrawn", chip: "k-chip-quiet" },
};

export default async function AsksPage() {
  const supabase = await createClient();

  /*
    RLS decides what comes back. A junior sees the asks their clearance allows;
    this page adds no filter of its own, so there is no second copy of the rule
    to drift from `ask_required_rank()`.
  */
  const { data: rows } = await supabase
    .from("asks")
    .select("id, headline, reason, state, deadline, created_at, project_id, decision_point")
    .order("created_at", { ascending: false })
    .limit(100);

  const asks = rows ?? [];
  const open = asks.filter((a) => a.state === "open");

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="text-xl sm:text-2xl font-bold">Waiting on you</h1>
      <p className="text-sm k-muted mt-1 mb-6">
        Where an agent stopped because the decision was not its to make.
      </p>

      {asks.length === 0 ? (
        <section className="k-card p-4">
          <p className="text-sm">Nothing is waiting.</p>
          <p className="text-sm k-muted mt-2">
            An agent raises one of these when a question it was given cannot be settled from the
            documents — a contradiction between two files, a clause that could be read two ways, or
            a decision with a cost attached. It stops and asks rather than choosing for you.
          </p>
          <p className="text-sm k-muted mt-2">
            Nothing raises one yet. This page exists now so the behaviour is familiar before it
            first happens on a client&apos;s corpus.
          </p>
        </section>
      ) : (
        <>
          <p className="text-sm k-muted mb-3">
            {open.length} waiting · {asks.length - open.length} settled
          </p>
          <ul className="space-y-3">
            {asks.map((a) => {
              const s = STATE[a.state as string] ?? { label: a.state as string, chip: "k-chip-quiet" };
              return (
                <li key={a.id as string} className="k-card p-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`k-chip ${s.chip}`}>{s.label}</span>
                    {a.deadline && (
                      <span className="text-xs k-muted">
                        by {new Date(a.deadline as string).toLocaleString("en-GB")}
                      </span>
                    )}
                    <Link href={`/asks/${a.id}`} className="ml-auto underline text-sm">
                      Open
                    </Link>
                  </div>
                  <p className="mt-1.5 font-semibold" lang="th">
                    {(a.headline as string) ?? "Untitled escalation"}
                  </p>
                  {a.decision_point && (
                    <p className="text-sm k-muted mt-0.5" lang="th">{a.decision_point as string}</p>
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

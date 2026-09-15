/**
 * Did we do what was asked?
 *
 * prompt/CHAINS.md §4.2: the obligations extracted at station 0 *"become the
 * closing report: which of the four the chain actually delivered. Without them,
 * 'did we do what was asked?' is answered at the end from what the model
 * INTENDED — and buildability.ts exists because that is exactly the question a
 * model cannot answer about itself."*
 *
 * This renders the answer to a deliberately narrower question than that
 * sentence asks, and the narrowing is the design rather than a shortfall.
 *
 * -----------------------------------------------------------------------------
 * THE WORD "DELIVERED" APPEARS NOWHERE, IN ANY STATE
 * -----------------------------------------------------------------------------
 *
 * `closingReport()`'s strongest state is `lines_completed`, which names the
 * MACHINE: every workflow that claimed this obligation finished walking.
 * Whether what they produced actually meets the obligation is a reading of the
 * output, and nobody has done it.
 *
 * CLAUDE.md's runner table is the identical discipline one level down —
 * *"TC-007, derived from clause 4.2.1, passed. Whether it tests the clause
 * faithfully is a human judgement."* A closing report is where that rule is
 * hardest to keep and most expensive to break, because this is the screen
 * somebody screenshots for a client.
 *
 * So the completed state gets a NEUTRAL chip, not a green tick. A green tick
 * beside an obligation is read as "delivered" no matter what the words next to
 * it say, and the words next to it are the only thing that is true.
 *
 * -----------------------------------------------------------------------------
 * THE LOUDEST ROW IS THE ONE NOBODY PLANNED FOR
 * -----------------------------------------------------------------------------
 *
 * `unaddressed` is the one verdict this report states without hedging: the
 * request asks for something and no line in the plan claims it. That is a fact
 * about the PLAN, knowable before anything ran, and it is the single most
 * useful thing on the page — so it is rendered `--crit` while every other state
 * is quiet.
 *
 * -----------------------------------------------------------------------------
 * AND AN EMPTY REPORT IS TWO OPPOSITE FACTS
 * -----------------------------------------------------------------------------
 *
 * `obligations` defaults to `[]`. That means either the request was read and
 * states nothing quotable — a finding — or nobody has read it, which is an
 * absence of knowledge. Rendering both as "no obligations" reports the absence
 * of a READING as the absence of an OBLIGATION, which is CLAUDE.md's worst
 * output one level up. `0068`'s `proposed_at` is what tells them apart, and it
 * exists for no other reason.
 */
import { labelOrRaw, type Translate } from "@/lib/i18n/dictionary";
import { workflowLabelKey } from "@/lib/factory/v2-model";
import {
  closingReport, completedLines,
  type Obligation, type ObligationState, type Question,
} from "@/lib/factory/chain-obligations";

/**
 * How loudly each state is drawn.
 *
 * Note what is NOT here: no green. `k-chip-ink` is the product's neutral, and
 * `lines_completed` gets it deliberately — see the file header.
 */
const STATE_CHIP: Record<ObligationState, string> = {
  unaddressed:     "k-chip-crit",
  not_started:     "k-chip-quiet",
  in_progress:     "k-chip-verify",
  lines_completed: "k-chip-ink",
};

const STATE_KEY: Record<ObligationState, string> = {
  unaddressed:     "chains.report.state.unaddressed",
  not_started:     "chains.report.state.notStarted",
  in_progress:     "chains.report.state.inProgress",
  lines_completed: "chains.report.state.linesCompleted",
};

export function ClosingReport({
  obligations, questions, planLines, position, proposedAt, finished, t,
}: {
  obligations: Obligation[];
  questions: Question[];
  planLines: string[];
  position: number;
  /** 0068. NULL means station 0's paid half never ran against this request. */
  proposedAt: string | null;
  /** Whether the chain reached `done`. Changes the heading, nothing else. */
  finished: boolean;
  t: Translate;
}) {
  /*
    NEVER READ. There is no report to give, and saying so is the report.

    This is the branch the whole of 0068 exists for. Without it a chain somebody
    started without pressing "Read the request" would render an empty table that
    reads as "nothing was asked for" — about a request that may oblige four
    things nobody has looked for.
  */
  if (!proposedAt) {
    return (
      <section className="k-card p-4 mt-6" style={{ borderLeftWidth: "4px", borderLeftColor: "var(--stale)" }}>
        <h2 className="text-sm font-semibold mb-1">{t("chains.report.heading")}</h2>
        <p className="text-sm max-w-2xl">{t("chains.report.neverRead")}</p>
        <p className="k-muted text-xs mt-2">{t("chains.report.neverReadWhy")}</p>
      </section>
    );
  }

  const done = completedLines(planLines, position);
  const outcomes = closingReport(obligations, planLines, done);
  const unaddressed = outcomes.filter((o) => o.state === "unaddressed").length;
  const readOn = new Date(proposedAt).toLocaleDateString("en-GB", {
    year: "numeric", month: "short", day: "numeric",
  });

  return (
    <section className="k-card p-4 mt-6">
      <div className="flex items-baseline justify-between gap-3 flex-wrap mb-1">
        <h2 className="text-sm font-semibold">
          {finished ? t("chains.report.headingDone") : t("chains.report.heading")}
        </h2>
        {/* WHEN it was read. A report about a request read three edits ago is a
            report about a different request, and the date is the only thing on
            this page that would let somebody notice. */}
        <span className="k-muted text-xs">{t("chains.report.readOn", { date: readOn })}</span>
      </div>

      {/*
        READ, AND NOTHING QUOTABLE FOUND. A finding, not an absence — and worth
        acting on, because a request that obliges nothing quotable is one to
        question before spending eleven human stops on it.
      */}
      {outcomes.length === 0 ? (
        <p className="text-sm mt-2">{t("chains.report.readNothingFound")}</p>
      ) : (
        <>
          {/* The count that matters, above the table rather than under it. */}
          {unaddressed > 0 && (
            <p className="text-sm mb-3" style={{ color: "var(--crit)" }}>
              {t("chains.report.unaddressedCount", { n: unaddressed })}
            </p>
          )}

          <div className="k-scroll-x">
            <table className="w-full text-xs">
              <thead>
                <tr className="k-muted text-left">
                  <th className="font-normal pb-1.5">{t("chains.report.col.obligation")}</th>
                  <th className="font-normal pb-1.5">{t("chains.report.col.lines")}</th>
                  <th className="font-normal pb-1.5">{t("chains.report.col.state")}</th>
                </tr>
              </thead>
              <tbody>
                {outcomes.map((o) => (
                  <tr key={o.ref} className="border-t align-top" style={{ borderColor: "var(--line, #e8e4dd)" }}>
                    <td className="py-2 pr-3">
                      <span className="k-mono k-muted">{o.ref}</span>{" "}
                      <span className="font-medium">{o.title}</span>
                      {/*
                        REPRODUCED EXACTLY, AND CARRYING ITS OWN `lang`.

                        CLAUDE.md: a quotation is never translated, and a rendered
                        Thai passage keeps `lang="th"` in both interface languages
                        so it gets Sarabun rather than a fallback that mangles tone
                        marks. This is the string that makes the row checkable
                        against what the person actually typed.
                      */}
                      <span className="block k-muted mt-0.5" lang="th">&ldquo;{o.quote}&rdquo;</span>
                    </td>
                    <td className="py-2 pr-3">
                      {o.lines.length === 0 ? (
                        /* Not a dash. A dash means "not recorded"; this is
                           recorded, and what it records is that nothing covers
                           it. Different facts, different rendering. */
                        <span style={{ color: "var(--crit)" }}>{t("chains.report.noLine")}</span>
                      ) : (
                        <span className="k-muted">
                          {/* labelOrRaw: `l` comes out of the stored plan, so it is a DATA
                              value. An unlabelled one prints its raw id, never the key. */}
                          {o.lines.map((l) => labelOrRaw(t, workflowLabelKey(l), l)).join(" · ")}
                          {o.completed.length > 0 && o.completed.length < o.lines.length && (
                            <span className="block">
                              {t("chains.report.someFinished", {
                                done: o.completed.length, total: o.lines.length,
                              })}
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="py-2">
                      <span className={`k-chip ${STATE_CHIP[o.state]}`}>{t(STATE_KEY[o.state])}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/*
            THE CLAIM CEILING, under the table it applies to.

            This is the sentence that stops the table being read as a delivery
            receipt. It sits here rather than in a footer because a caveat fifty
            rows below the number it warns about is a caveat nobody reads —
            the same reason the "includes waiting" hint sits on its column
            header rather than under the page.
          */}
          <p className="k-muted text-xs mt-3">{t("chains.report.ceiling")}</p>
        </>
      )}

      {/* ------------------------------------------------------------ §4.4 */}
      {/*
        THE QUESTIONS, AND WHAT IS NOT KNOWN ABOUT THEM.

        0067 stores them rather than showing them once, precisely so this can be
        said: a chain may legitimately be started with questions outstanding.
        Nothing anywhere records whether anybody answered them — there is no
        column for it and no control that would write one — so the report says
        that instead of implying either answer.
      */}
      <div className="mt-4 pt-3 border-t" style={{ borderColor: "var(--line, #e8e4dd)" }}>
        <h3 className="text-xs font-semibold mb-1.5">
          {t("chains.report.questionsHeading", { n: questions.length })}
        </h3>
        {questions.length === 0 ? (
          <p className="k-muted text-xs">{t("chains.report.questionsNone")}</p>
        ) : (
          <>
            <ul className="space-y-1.5">
              {questions.map((q) => (
                <li key={q.ref} className="text-xs">
                  <span className="k-mono k-muted">{q.ref}</span> {q.question}
                  {q.about
                    ? <span className="block k-muted" lang="th">&ldquo;{q.about}&rdquo;</span>
                    : <span className="k-chip k-chip-quiet ml-2">{t("chains.report.unanchored")}</span>}
                </li>
              ))}
            </ul>
            <p className="k-muted text-xs mt-2">{t("chains.report.answersUnknown")}</p>
          </>
        )}
      </div>
    </section>
  );
}

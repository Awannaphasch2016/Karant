import { getT } from "@/lib/i18n/dictionary";
import { createClient } from "@/lib/supabase/server";

/**
 * Request → obligation → test → verdict, for one V2 run.
 *
 * -----------------------------------------------------------------------------
 * THE SAME CHAIN AS THE FACTORY, WITH A DIFFERENT THING AT THE TOP
 * -----------------------------------------------------------------------------
 *
 * The Factory's matrix begins at a clause in a client's document and every quote
 * carries a filename and a page. V2 has no document: the obligation comes from a
 * sentence somebody typed, and the quote is verbatim from THAT.
 *
 * So the heading says "request", not "clause", and no filename is rendered —
 * because there is no file, and an empty citation slot beside requirements that
 * usually have one reads as a rendering fault rather than as the truth about
 * where this came from.
 *
 * -----------------------------------------------------------------------------
 * NO `lang` ATTRIBUTE ON THE QUOTE, AND THAT IS DELIBERATE
 * -----------------------------------------------------------------------------
 *
 * The Factory's matrix hard-codes `lang="th"` on its blockquote, which is right
 * there: every quote is from a Thai government document. A V2 brief is whatever
 * the person typed — English, Thai, or both — and asserting a language Karant
 * does not know would tell a screen reader to pronounce English as Thai. An
 * absent `lang` inherits the page's, which is at least an honest guess.
 *
 * -----------------------------------------------------------------------------
 * THE GAPS ARE COUNTED BEFORE THE LIST
 * -----------------------------------------------------------------------------
 *
 * An obligation with no test is the most important row here — it is something
 * the request asks for that nobody has proposed a way to demonstrate. Leaving a
 * reader to notice it by scanning is how a matrix looks complete because the
 * gaps are quiet.
 */
export async function TestMatrix({ runId }: { runId: string }) {
  const t = await getT();
  const supabase = await createClient();

  /* RLS scopes both: `run_requirements` and `run_tests` are visible when the
     run's project is, and there is no second copy of that rule here. */
  const [{ data: reqRows }, { data: testRows }] = await Promise.all([
    supabase
      .from("run_requirements")
      .select("id, ref, title, quote, area")
      .eq("run_id", runId)
      .order("ref"),
    supabase
      .from("run_tests")
      .select("requirement_id, ref, title, expected, result, ran_by, ran_at")
      .eq("run_id", runId)
      .order("ref"),
  ]);

  const requirements = reqRows ?? [];
  if (requirements.length === 0) return null;

  const tests = testRows ?? [];
  const testsFor = new Map<number, typeof tests>();
  for (const tc of tests) {
    const key = tc.requirement_id as number;
    testsFor.set(key, [...(testsFor.get(key) ?? []), tc]);
  }

  const uncovered = requirements.filter((r) => !testsFor.has(r.id as number)).length;
  const untestable = tests.filter((tc) => /^\s*UNTESTABLE\s*:/i.test((tc.expected as string) ?? "")).length;
  const notRun = tests.filter((tc) => tc.result === "not_run").length;

  return (
    <section className="k-card p-4">
      <h3 className="text-sm font-bold mb-1">{t("factoryV2.matrix.title")}</h3>
      <p className="k-muted text-xs leading-relaxed mb-3">
        {t("factoryV2.matrix.lede", {
          requirements: String(requirements.length),
          tests: String(tests.length),
        })}
      </p>

      <div className="flex gap-2 flex-wrap mb-4">
        {uncovered > 0 && (
          <span className="k-chip k-chip-crit">
            {t("factory.matrix.uncovered", { count: String(uncovered) })}
          </span>
        )}
        {untestable > 0 && (
          <span className="k-chip k-chip-stale">
            {t("factory.matrix.untestable", { count: String(untestable) })}
          </span>
        )}
        {notRun > 0 && (
          <span className="k-chip k-chip-quiet">
            {t("factory.matrix.notRun", { count: String(notRun) })}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-3">
        {requirements.map((r) => {
          const mine = testsFor.get(r.id as number) ?? [];
          return (
            <div key={r.id as number} style={{ borderLeft: "2px solid var(--line)", paddingLeft: "12px" }}>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="k-mono text-[11px] k-muted">{r.ref as string}</span>
                <span className="text-[13px] font-semibold">{r.title as string}</span>
                {r.area ? <span className="k-chip k-chip-quiet">{r.area as string}</span> : null}
              </div>

              {/* Verbatim from the request. Not translated, not tidied — it is
                  what makes the obligation checkable against what was asked. */}
              <blockquote
                className="text-[13px] leading-relaxed mt-1 mb-1.5 k-muted"
                style={{ fontStyle: "normal" }}
              >
                {r.quote as string}
              </blockquote>

              {mine.length === 0 ? (
                <p className="text-[12px]" style={{ color: "var(--crit)" }}>
                  {t("factory.matrix.noTest")}
                </p>
              ) : (
                mine.map((tc) => (
                  <div key={tc.ref as string} className="flex items-baseline gap-2 flex-wrap text-[12px]">
                    <span className="k-mono k-muted">{tc.ref as string}</span>
                    <span>{tc.title as string}</span>
                    <span
                      className={`k-chip ${
                        tc.result === "pass" ? "k-chip-verify"
                        : tc.result === "fail" ? "k-chip-crit"
                        : "k-chip-quiet"
                      }`}
                    >
                      {t(`factory.result.${tc.result as string}`)}
                    </span>
                    {/*
                      WHO RAN IT, never "it passed". RUNNER.md section 7: Karant
                      executed nothing, so a verdict without a machine's name
                      beside it is a claim Karant has no standing to make.
                    */}
                    {tc.ran_by ? (
                      <span className="k-muted text-[11px]">
                        {t("factoryV2.matrix.ranOn", {
                          label: tc.ran_by as string,
                          when: tc.ran_at
                            ? new Date(tc.ran_at as string).toLocaleString("en-GB", {
                                dateStyle: "short", timeStyle: "short",
                              })
                            : "—",
                        })}
                      </span>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          );
        })}
      </div>

      <p className="k-muted text-[11px] mt-3 leading-relaxed">
        {t("factory.matrix.notRunNote")}
      </p>
    </section>
  );
}

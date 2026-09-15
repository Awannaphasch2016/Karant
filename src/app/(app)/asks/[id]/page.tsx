import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { bannerForRun, runBuilt } from "@/lib/factory/built-runs";
import { getT, labelOrRaw } from "@/lib/i18n/dictionary";

export const dynamic = "force-dynamic";

/**
 * One escalation, read-only.
 *
 * S6 asks for "an escalation, with options, trade-offs, provenance and a
 * default", and lists the ANSWERING half as the first thing to cut. So this
 * shows all four and records nothing.
 *
 * That split is deliberate rather than lazy. `asks.answer` has a write policy
 * already, and a form that stored a decision without the options it was chosen
 * between would leave a record nobody can audit later — the reasons are the
 * artefact, not the verdict.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Option = { id?: string; title?: string; detail?: string; cost?: string; risk?: string };

export default async function AskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const t = await getT();
  const { data: ask } = await supabase
    .from("asks")
    /*
      One string literal, not a concatenation. The typed client parses this
      select at compile time to infer the row shape; `"a, b" + "c, d"` is opaque
      to it, so every column came back as `GenericStringError` and each access
      was a type error. Legible in one line is worth more than legible in two.
    */
    .select("id, headline, reason, decision_point, risk_keys, options, recommended_option_id, precedent, lookup_audit, state, deadline, answer, answered_at, created_at, project_id, run_id")
    .eq("id", id)
    .maybeSingle();

  /* Zero rows is both "no such ask" and "not yours". One answer, deliberately. */
  if (!ask) notFound();

  /*
    WHICH BANNER, DECIDED BY THE RUN THIS ASK BELONGS TO.

    `asks.run_id` is NOT NULL in 0001, so there is always exactly one run to ask
    about — this page was hard-coding the banner that says "It cannot execute
    code", which is false whenever `local-build.ts` executed on that run.
  */
  const ranABuild = await runBuilt(supabase, ask.run_id as string);

  const options = (Array.isArray(ask.options) ? ask.options : []) as Option[];
  const recommended = ask.recommended_option_id as string | null;

  return (
    <main className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">
      <p className="text-sm k-muted mb-2">
        <Link href="/asks" className="underline">
          {t("askDetail.back")}
        </Link>
      </p>

      <h1 className="text-xl sm:text-2xl font-bold" lang="th">
        {(ask.headline as string) ?? t("asks.untitled")}
      </h1>
      {/* A machine value, never Thai — see the note on /asks. Labelled from
          the same vocabulary the V2 chooser uses, raw when unrecognised. */}
      {ask.decision_point && (
        <p className="text-sm k-muted mt-1">
          {labelOrRaw(
            t,
            `factoryV2.decision.${(ask.decision_point as string).split(".").pop()}`,
            ask.decision_point as string,
          )}
        </p>
      )}

      <section className="k-card p-4 mt-5">
        <h2 className="font-semibold text-sm">{t("askDetail.whyStopped")}</h2>
        {/* `reason` is one of seven machine values from 0001, never Thai. */}
        <p className="text-sm mt-1">
          {ask.reason
            ? labelOrRaw(t, `asks.reason.${ask.reason as string}`, ask.reason as string)
            : "—"}
        </p>
        {Array.isArray(ask.risk_keys) && (ask.risk_keys as string[]).length > 0 && (
          <div className="flex gap-1.5 flex-wrap mt-2">
            {(ask.risk_keys as string[]).map((r) => (
              <span key={r} className="k-chip k-chip-stale">{r}</span>
            ))}
          </div>
        )}
      </section>

      <h2 className="font-semibold mt-6 mb-2">{t("askDetail.options")}</h2>
      {options.length === 0 ? (
        <p className="text-sm k-muted max-w-2xl">{t("askDetail.noOptions")}</p>
      ) : (
        <ul className="space-y-3">
          {options.map((o, i) => (
            <li
              key={o.id ?? i}
              className="k-card p-3"
              style={o.id && o.id === recommended ? { borderLeft: "3px solid var(--verify)" } : undefined}
            >
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold" lang="th">
                  {o.title ?? t("askDetail.option", { n: i + 1 })}
                </span>
                {o.id && o.id === recommended && (
                  <span className="k-chip k-chip-verify">{t("askDetail.recommended")}</span>
                )}
              </div>
              {o.detail && <p className="text-sm mt-1" lang="th">{o.detail}</p>}
              {(o.cost || o.risk) && (
                <p className="text-xs k-muted mt-1">
                  {o.cost && <>{t("askDetail.cost", { cost: o.cost })} </>}
                  {o.risk && <>{t("askDetail.risk", { risk: o.risk })}</>}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {ask.precedent != null && (
        <>
          <h2 className="font-semibold mt-6 mb-2">{t("askDetail.precedent")}</h2>
          <pre className="k-card p-3 text-xs overflow-x-auto whitespace-pre-wrap" lang="th">
            {JSON.stringify(ask.precedent, null, 2)}
          </pre>
        </>
      )}

      {ask.lookup_audit != null && (
        <>
          <h2 className="font-semibold mt-6 mb-2">{t("askDetail.lookedAt")}</h2>
          <pre className="k-card p-3 text-xs overflow-x-auto whitespace-pre-wrap">
            {JSON.stringify(ask.lookup_audit, null, 2)}
          </pre>
        </>
      )}

      {ask.state === "answered" ? (
        <section className="k-card p-4 mt-6">
          <h2 className="font-semibold text-sm">{t("askDetail.answered")}</h2>
          <p className="text-sm mt-1" lang="th">{(ask.answer as string) ?? "—"}</p>
          {ask.answered_at && (
            <p className="text-xs k-muted mt-1">
              {new Date(ask.answered_at as string).toLocaleString("en-GB")}
            </p>
          )}
        </section>
      ) : (
        <p className="text-sm k-muted mt-6">{t("askDetail.notBuilt")}</p>
      )}

      <p
        className="k-muted text-xs mt-8 whitespace-pre-line"
        style={{ borderTop: "1px solid var(--line)", paddingTop: "0.6rem" }}
      >
        {bannerForRun(ranABuild)}
      </p>
    </main>
  );
}

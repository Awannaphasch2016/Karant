import Link from "next/link";
import { getT, labelOrRaw } from "@/lib/i18n/dictionary";
import {
  FUNCTION_IDS,
  functionLabelKey,
  functionDescKey,
  workflowLabelKey,
  workflowDescKey,
  decisionLabelKey,
  type WorkflowType,
} from "@/lib/factory/v2-model";
import { Ribbon } from "@/app/(app)/factory-v2/Ribbon";
import { BuildPanel } from "@/components/BuildPanel";
import { TestMatrix } from "@/app/(app)/factory-v2/TestMatrix";

/**
 * A finished run, read back rather than re-run.
 *
 * -----------------------------------------------------------------------------
 * WHY A SEPARATE VIEW AND NOT THE LIVE COMPONENT
 * -----------------------------------------------------------------------------
 *
 * `/factory-v2/[runId]` mounted `FactoryV2` for ANY status. On a run that had
 * already finished that is not merely useless, it is dangerous: the Resume
 * button is right there, and pressing it re-enters the state machine on a row
 * whose stations are paid for. Execute would call a model again, `putArtifact`
 * would overwrite the stored files, and the archive would be repacked — all on
 * a run somebody opened to LOOK at.
 *
 * So a terminal status gets a different page. There is nothing to press here on
 * purpose, which is also the honest thing to render: the work is over, and the
 * only remaining question is what happened.
 *
 * -----------------------------------------------------------------------------
 * IT IS ORDERED BY THE LINE, NOT BY WHAT WAS STORED
 * -----------------------------------------------------------------------------
 *
 * The stations come from `workflow.uses`, so a station that produced NOTHING
 * still appears, saying so. Iterating over the stored notes instead would draw
 * a complete-looking walk out of an incomplete run — a run that died at station
 * 6 would render as a tidy five-station workflow, and nothing on the page would
 * indicate the six that never happened.
 */
export type TranscriptStation = {
  n: number;
  /** What the station wrote, read back from R2. Null when it never wrote one. */
  note: string | null;
  decisions: { id: string; recorded: boolean }[];
};

export type TranscriptFile = { filename: string; bytes: number; url: string | null };

export async function RunTranscript({
  runId,
  workflow,
  prompt,
  status,
  spend,
  createdAt,
  endedAt,
  openItems,
  stations,
  files,
  archive,
}: {
  runId: string;
  workflow: WorkflowType;
  prompt: string;
  status: string;
  spend: number;
  createdAt: string;
  endedAt: string | null;
  openItems: string[];
  stations: TranscriptStation[];
  files: TranscriptFile[];
  archive: { filename: string; bytes: number; url: string } | null;
}) {
  const t = await getT();

  /*
    HOW FAR THE WALK GOT, as an index into `uses`.

    A run that reached the end gets every dot filled, because it did reach the
    end — several of the eleven stations never call a model, so measuring by
    "produced a note" would leave Continue hollow on a run that completed and
    draw the last dot as though it were still in progress.

    A run that did NOT complete is measured by the last station that produced
    something, and not by `current_function`: that column points at the station
    a failed run DIED on, which is one further than the last one that worked.
  */
  const lastProduced = stations.reduce(
    (acc, s, i) => (s.note !== null ? i : acc),
    -1,
  );
  const reached = status === "done" ? stations.length : lastProduced + 1;

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });

  return (
    <div className="space-y-5">
      {/*
        The reason there are no controls, stated rather than left to be
        inferred from their absence. Somebody arriving from Earlier runs is
        looking for the Resume button they saw on a live run.
      */}
      <p
        className="text-xs px-3 py-2.5 rounded leading-relaxed"
        style={{ background: "var(--stale-bg)", color: "var(--stale)", borderLeft: "2px solid var(--stale)" }}
      >
        {t("factoryV2.transcript.readOnly")}
      </p>

      <div className="flex items-center gap-2 flex-wrap">
        <Link href="/factory-v2" className="k-btn-ghost text-xs px-3 py-1.5">
          {t("factoryV2.backToStart")}
        </Link>
        <span className="k-chip k-chip-quiet">{status}</span>
        {spend > 0 && <span className="k-chip">{t("factoryV2.spend", { usd: spend.toFixed(4) })}</span>}
        <Link href={`/agents/${runId}`} className="k-btn-ghost text-xs px-3 py-1.5">
          {t("factoryV2.viewAgents")}
        </Link>
      </div>

      <section className="k-card p-4">
        {/* labelOrRaw, not t(). A workflow with no dictionary entry would
            otherwise put the literal `factoryV2.workflow.<id>.name` on screen
            as this page's headline; the raw id is the fact worth showing.
            dictionary.ts says why key-as-fallback is wrong for a data value. */}
        <h2 className="text-lg font-bold">
          {labelOrRaw(t, workflowLabelKey(workflow.id), workflow.id)}
        </h2>
        <p className="k-muted text-sm mt-1 leading-relaxed max-w-2xl">{t(workflowDescKey(workflow.id))}</p>

        <div className="mt-3 p-3 rounded" style={{ background: "var(--paper)", border: "1px solid var(--line)" }}>
          <div className="k-mono text-[10px] tracking-wider uppercase k-muted mb-1">
            {t("factoryV2.briefHeading")}
          </div>
          <p className="text-sm leading-relaxed whitespace-pre-line">{prompt}</p>
        </div>

        <div className="mt-3">
          <Ribbon uses={workflow.uses} at={reached} large current={false} />
        </div>

        <p className="k-muted text-[11px] mt-2.5 k-tabular">
          {endedAt
            ? t("factoryV2.transcript.ranBetween", { from: fmt(createdAt), to: fmt(endedAt) })
            : t("factoryV2.transcript.startedAt", { at: fmt(createdAt) })}
        </p>
      </section>

      {/*
        WHAT WAS STILL OPEN WHEN IT STOPPED.

        On a run that ended at the ceiling or on a stall this is the whole
        story, and it is the first thing worth reading. An empty list is not
        rendered — absence of the panel says "nothing was left".
      */}
      {openItems.length > 0 && (
        <section className="k-card p-4" style={{ borderLeft: "3px solid var(--stale)" }}>
          <h3 className="text-sm font-bold" style={{ color: "var(--stale)" }}>
            {t("factoryV2.openItems")}
          </h3>
          <ul className="text-xs mt-1.5 space-y-1" style={{ color: "var(--stale)" }}>
            {openItems.map((o, i) => <li key={i}>· {o}</li>)}
          </ul>
        </section>
      )}

      {/* What the request obliges, what was written to demonstrate it, and
          whether any machine has run it. Renders nothing when Plan wrote none. */}
      <TestMatrix runId={runId} />

      {/* What `npm run lint` and `npm run build` printed, if they ran. Not
          polled here: a finished run's log cannot change. */}
      <BuildPanel runId={runId} />

      <section>
        <h3 className="text-sm font-bold mb-2">{t("factoryV2.transcript.stationsHeading")}</h3>
        <ol className="space-y-3">
          {stations.map((s) => {
            const fn = FUNCTION_IDS[s.n - 1];
            return (
              <li
                key={s.n}
                className="k-card p-4"
                style={{ borderLeft: `3px solid var(--${s.note !== null ? "verify" : "line"})` }}
              >
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="k-mono text-sm" style={{ color: "var(--muted)" }}>{s.n}</span>
                  <span className="font-bold text-sm">{t(functionLabelKey(fn))}</span>
                  {s.decisions.map((d) => (
                    <span
                      key={d.id}
                      className={`k-chip ${d.recorded ? "k-chip-verify" : "k-chip-crit"}`}
                    >
                      {t(d.recorded ? "factoryV2.transcript.decided" : "factoryV2.transcript.notDecided", {
                        what: t(decisionLabelKey(d.id)),
                      })}
                    </span>
                  ))}
                </div>
                <p className="k-muted text-xs mt-1 leading-relaxed">{t(functionDescKey(fn))}</p>

                {s.note !== null ? (
                  <pre
                    className="text-[12.5px] leading-relaxed whitespace-pre-wrap p-3 rounded overflow-x-auto mt-2.5"
                    style={{ background: "var(--paper)", border: "1px solid var(--line)", maxHeight: "26rem" }}
                  >{s.note}</pre>
                ) : (
                  /* A station with no note either never ran or does not call a
                     model. Saying which would need a second source of truth;
                     saying nothing was stored is what is actually known. */
                  <p className="k-muted text-xs mt-2">{t("factoryV2.transcript.noNote")}</p>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {files.length > 0 && (
        <section>
          <h3 className="text-sm font-bold mb-2">
            {t("factoryV2.transcript.filesHeading", { n: files.length })}
          </h3>
          <ul className="k-card divide-y" style={{ borderColor: "var(--line)" }}>
            {files.map((f) => (
              <li key={f.filename} className="px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
                <span className="k-mono text-xs break-all">{f.filename}</span>
                <span className="flex items-center gap-3 shrink-0">
                  <span className="k-muted text-[11px] k-tabular">
                    {t("factoryV2.transcript.bytes", { n: f.bytes.toLocaleString("en-GB") })}
                  </span>
                  {/* `downloadUrl` signs `attachment` into the disposition, so
                      this saves the file rather than showing it. The label says
                      the thing that actually happens. */}
                  {f.url && (
                    <a href={f.url} className="k-btn-ghost text-[11px] px-2.5 py-1">
                      {t("factoryV2.transcript.download")}
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {archive && (
        <section className="k-card p-4" style={{ borderLeft: "3px solid var(--verify)" }}>
          <div className="text-sm font-bold" style={{ color: "var(--verify)" }}>
            {t("factoryV2.repoReady", { kb: (archive.bytes / 1024).toFixed(1) })}
          </div>
          <p className="k-muted text-[11px] mt-1 leading-relaxed">{t("factoryV2.repoNote")}</p>
          <a href={archive.url} className="k-btn px-3.5 py-2 text-sm mt-2.5 inline-block">
            {t("factoryV2.downloadRepo")}
          </a>
        </section>
      )}
    </div>
  );
}

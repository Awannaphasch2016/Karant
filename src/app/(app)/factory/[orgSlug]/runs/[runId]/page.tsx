import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { getT } from "@/lib/i18n/dictionary";
import { bannerForRun } from "@/lib/factory/built-runs";
import { downloadUrl } from "@/lib/factory/engine";
import { GATES, GATE_COUNT, gateLabelKey, rowLabelKey, isKnownRow } from "@/lib/factory/config";
import { isFactoryArchive } from "@/lib/factory/formats";
import type { Assertion } from "@/lib/factory/assert";
import { canOpenGate } from "@/lib/auth/clearance";
import { GateCard } from "./GateCard";
import { BriefEditor } from "./BriefEditor";

import { BuildPanel } from "@/components/BuildPanel";

export const dynamic = "force-dynamic";

/**
 * One run, at one gate.
 *
 * ---------------------------------------------------------------------------
 * THE PAGE IS THE TUTORIAL
 * ---------------------------------------------------------------------------
 *
 * Built for a junior, which in this product is also a ROLE — clearance 10, the
 * lowest, and the one RLS filters hardest. Every gate states its own purpose,
 * what the machine just did, and what the person is being asked to decide,
 * because inferring "Prebuild" from context is not a reasonable thing to ask of
 * someone on their first week.
 *
 * `user_preferences.guidance` turns that prose down for people who no longer
 * need it — and juniors get the dial too. Forcing a permanent tutorial on
 * someone experienced is patronising, and people learn a system faster when
 * they control how much of it talks to them (0047, FACTORY.md §13).
 *
 * ---------------------------------------------------------------------------
 * FOUR GREEN TICKS PROVE THE FILE CONTAINS SOMETHING, NOT THAT IT IS RIGHT
 * ---------------------------------------------------------------------------
 *
 * The draft banner under the assertions is the one element here that must not
 * shrink. A senior reads "validated" with suspicion by default; a junior reads
 * it as "done", and the gap between those two readings is where a wrong
 * document reaches a client.
 */

type ArtifactRow = {
  stage: number;
  filename: string;
  media_type: string;
  byte_size: number;
  r2_key: string;
  validation: Assertion[];
  validated_ok: boolean | null;
};

/** Mapped explicitly. A cast is a promise; this is a check. */
function toArtifact(raw: unknown): ArtifactRow {
  const r = raw as Record<string, unknown>;
  const rows = Array.isArray(r.validation) ? r.validation : [];
  return {
    stage: Number(r.stage),
    filename: String(r.filename),
    media_type: String(r.media_type),
    byte_size: Number(r.byte_size ?? 0),
    r2_key: String(r.r2_key),
    validated_ok: typeof r.validated_ok === "boolean" ? r.validated_ok : null,
    validation: rows.map((v) => {
      const a = v as Record<string, unknown>;
      return {
        key: String(a.key ?? ""),
        ok: Boolean(a.ok),
        expected: String(a.expected ?? ""),
        actual: String(a.actual ?? ""),
      };
    }),
  };
}

export default async function RunPage({
  params,
}: {
  params: Promise<{ orgSlug: string; runId: string }>;
}) {
  const { orgSlug, runId } = await params;
  const supabase = await createClient();
  const t = await getT();
  const { memberships } = await getCurrentOrg();

  const { data: org } = await supabase
    .from("orgs").select("id, slug, name").eq("slug", orgSlug).maybeSingle();
  if (!org) notFound();
  const me = memberships.find((m) => m.org_id === org.id);
  if (!me) notFound();

  const { data: run } = await supabase
    .from("runs")
    .select("id, engine, prompt, status, workflow_row, project_id, spend_usd, budget_usd, projects(name)")
    .eq("id", runId)
    .eq("org_id", org.id)
    .maybeSingle();
  if (!run) notFound();

  /*
    THE EIGHT-GATE VIEW, FOR AN EIGHT-GATE RUN.

    0069's column is what makes this checkable. Before it, the two machines were
    told apart by whether `run_gates` rows existed — true of a Factory run that
    had passed gate 1 and of no V2 run, and AMBIGUOUS for a Factory run sitting
    at the beginning, which is exactly when somebody is watching. Rendering the
    gate view over a V2 run would show eight gates none of which that run has.
  */
  if (run.engine !== "factory") notFound();

  const [
    { data: gateRows }, { data: artifactRows }, { data: sw }, { data: prefs },
    { data: reqRows }, { data: testRows }, { data: attachRows },
  ] = await Promise.all([
      supabase.from("run_gates").select("stage, opened_at, detail")
        .eq("run_id", runId).order("id", { ascending: false }),
      supabase.from("workflow_artifacts")
        .select("stage, filename, media_type, byte_size, r2_key, validation, validated_ok")
        .eq("run_id", runId).order("created_at", { ascending: false }),
      supabase.from("factory_switch").select("is_open, note").eq("org_id", org.id).maybeSingle(),
      supabase.from("user_preferences").select("guidance").maybeSingle(),
      supabase.from("run_requirements")
        .select("id, ref, title, quote, area, citations")
        .eq("run_id", runId).order("id"),
      supabase.from("run_tests")
        .select("id, requirement_id, ref, title, expected, result, ran_at, ran_by")
        .eq("run_id", runId).order("id"),
      supabase.from("run_attachments")
        .select("id, filename, byte_size, extract_note, extracted_text")
        .eq("run_id", runId).order("created_at"),
    ]);

  /*
    DID KARANT BUILD THIS RUN? — decided from the artifact rows ALREADY fetched
    above rather than by asking again. `built-runs.ts` exists for the pages that
    have no such list to hand; here the answer is sitting in `artifactRows`, and
    a second round-trip for a fact already on the page would be waste.

    The ARTIFACT is the source, per CLAUDE.md: the choice must be "read out of
    build.log, not from an event, so a run packed before any of this still
    describes itself correctly". Its CONTENTS are not read, because
    AI_DRAFT_BANNER_BUILT deliberately claims no outcome — it says a build ran
    and points at the log, which is true whether that build passed or failed.
  */
  /* NOT named `built`. That word is already taken further down for the built
     ARTIFACT — the index.html a run produced — and the two facts are unrelated:
     one is a file this run made, the other is whether Karant executed anything. */
  const ranABuild = (artifactRows ?? []).some((a) => a.filename === "build.log");

  const gates = gateRows ?? [];
  const stage = gates.length ? Number(gates[0].stage) : 1;
  const artifacts = (artifactRows ?? []).map(toArtifact);
  /*
    IS THERE ANYTHING TO BUILD?

    `BUNDLE_SYSTEM` forbids a build step — "no bundler, no package manager …
    plain HTML, CSS and JavaScript only" — because the Factory's deliverable is
    opened from `file://`, possibly with no internet. So a Factory artifact
    normally has NO package.json, and `npm run build` has nothing to do.

    Measured on run 484ffffd: gate 5 offered "Build it", and pressing it
    returned "there is no package.json" as a red banner whose own text said
    "that is not a defect". An action that cannot apply should not be offered
    at all, and the reason belongs on the gate rather than after the click.
  */
  const canBuild = artifacts.some((a) => a.stage === 4 && a.filename === "package.json");
  const verbose = (prefs?.guidance ?? "full") === "full";

  /*
    The coverage matrix: clause -> requirement -> test -> verdict.

    Grouped by REQUIREMENT rather than by test, so a requirement with no test
    still occupies a row. Listing tests and letting the uncovered fall off the
    bottom would render a matrix that looks complete because the gaps were
    removed from it — the same shape of error as reporting absence of a clause
    as absence of an obligation.
  */
  const requirements = (reqRows ?? []).map((r) => ({
    id: Number(r.id),
    ref: String(r.ref),
    title: String(r.title),
    quote: String(r.quote),
    citations: Array.isArray(r.citations) ? (r.citations as Record<string, unknown>[]) : [],
  }));
  const tests = (testRows ?? []).map((t) => ({
    requirementId: Number(t.requirement_id),
    ref: String(t.ref),
    title: String(t.title),
    expected: String(t.expected ?? ""),
    result: String(t.result),
  }));
  const testsFor = new Map<number, typeof tests>();
  for (const tc of tests) {
    testsFor.set(tc.requirementId, [...(testsFor.get(tc.requirementId) ?? []), tc]);
  }
  const uncovered = requirements.filter((r) => !testsFor.has(r.id)).length;
  const untestable = tests.filter((t) => /^UNTESTABLE:/i.test(t.expected)).length;
  const isOpen = sw?.is_open !== false;

  /* The brief as it stands: the MOST RECENT gate-1 detail, which is what every
     later gate reads and therefore what an edit must start from. */
  const briefDetail = (gates.find((g) => Number(g.stage) === 1)?.detail ?? {}) as {
    filename?: string;
    values?: Record<string, string>;
  };
  const briefFilename = typeof briefDetail.filename === "string" ? briefDetail.filename : "";
  const briefInputs = Object.entries(briefDetail.values ?? {})
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  /* Gate 4's artifact is THE artifact. A later stage writes README.md, and
     showing that as the output would quietly replace the deliverable with its
     own description. */
  /*
    An application is many stage-4 rows. `.find()` would show one file and hide
    the rest — a calculator rendering as `js/calc.js` with no mention of the
    HTML that opens it.
  */
  const appFiles = artifacts.filter((a) => a.stage === 4);
  const built =
    appFiles.find((a) => a.filename === "index.html") ?? appFiles[0] ?? null;
  const isApplication = appFiles.length > 1;
  const validation = built?.validation ?? [];
  const failed = validation.filter((v) => !v.ok);

  /* Released, not merely produced. The link appears once a human opened gate 6
     — a file downloadable before anyone agreed it was right is the thing gates
     exist to prevent. */
  const released =
    stage >= 6 && built ? downloadUrl(built.r2_key, built.filename, built.media_type) : null;

  /*
    Gate 7's archive: the git-ready folder. Offered alongside the single file,
    not instead of it — someone who wants one page of HTML should not have to
    unzip a repo skeleton to get it.

    MATCHED ON THE MEDIA TYPE, NOT THE STAGE. This read `a.stage === 7` until
    2026-08-06 and a run finished before the archive existed has a stage-7
    `README.md` — so the button offered a folder and delivered markdown. A
    label that describes the button rather than the file is a label that will
    eventually lie.
  */
  const pkg = artifacts.find((a) => a.stage === 7 && isFactoryArchive(a.media_type)) ?? null;
  const packageUrl = pkg ? downloadUrl(pkg.r2_key, pkg.filename, pkg.media_type) : null;

  /* Released, but from before the archive existed. The folder can still be
     built: gate 7 is re-openable, `run_gates` has no unique key on
     (run_id, stage), and the artifacts it packs are all still in R2. */
  const canBuildPackage = stage >= 7 && !pkg && built !== null;

  const projectName =
    (run.projects as { name?: string } | null)?.name ?? t("factory.unnamedProject");

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-3xl mx-auto w-full">
      <nav className="mb-4 text-xs k-muted flex items-center gap-1.5 flex-wrap">
        <Link href="/factory" className="hover:underline">{t("factory.title")}</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/factory/${org.slug}`} className="hover:underline">{org.name}</Link>
        <span aria-hidden="true">/</span>
        <span>{projectName}</span>
      </nav>

      {!isOpen && (
        <div className="rounded px-3.5 py-2.5 mb-4" style={{ background: "var(--crit-bg)" }} role="status">
          <span className="text-[13px]" style={{ color: "var(--crit)" }}>
            {t("factory.band.closed")}
            {sw?.note ? ` — ${sw.note}` : ""}
          </span>
        </div>
      )}

      <header className="mb-4">
        <div className="flex items-center gap-2 flex-wrap mb-1.5">
          {run.workflow_row && (
            <span className="k-chip k-chip-quiet">
              {isKnownRow(run.workflow_row as string)
                ? t(rowLabelKey(run.workflow_row as string))
                : (run.workflow_row as string)}
            </span>
          )}
          <span className="k-mono text-xs k-tabular k-muted ml-auto">
            ${Number(run.spend_usd ?? 0).toFixed(4)} / ${Number(run.budget_usd ?? 0).toFixed(2)}
          </span>
        </div>
        <p className="text-sm leading-relaxed">{run.prompt}</p>
      </header>

      {/* The eight gates, as a progress strip. Filled = opened by a person. */}
      <div className="flex gap-1 mb-1.5" aria-hidden="true">
        {GATES.map((g) => (
          <div
            key={g.stage}
            className="flex-1 h-[3px] rounded-full"
            style={{
              background:
                g.stage < stage ? "var(--verify)"
                : g.stage === stage ? "var(--ink2)"
                : "var(--line)",
            }}
          />
        ))}
      </div>
      <div className="flex justify-between k-muted text-[10px] mb-6">
        {GATES.map((g) => (
          <span key={g.stage} style={{ color: g.stage === stage ? "var(--text)" : undefined }}>
            {t(gateLabelKey(g.stage))}
          </span>
        ))}
      </div>

      <GateCard
        runId={runId}
        stage={stage}
        gateCount={GATE_COUNT}
        verbose={verbose}
        canAdvance={canOpenGate(me.clearance) && isOpen}
        factoryOpen={isOpen}
        clearanceTooLow={!canOpenGate(me.clearance)}
        hasFailures={failed.length > 0}
        atEnd={stage >= GATE_COUNT}
        canBuildPackage={canBuildPackage}
        canBuild={canBuild}
        openedGates={[...new Set(gates.map((g) => Number(g.stage)))].sort((a, b) => a - b)}
      />


      {/* What `npm run lint` and `npm run build` printed, once gate 5 has run
          them. The same panel Factory V2 uses — two would drift, and drifting
          is two answers to "did it build". */}
      <div className="mt-6">
        <BuildPanel runId={runId} />
      </div>

      {/* At Draft, and only at Draft. Going back to gate 1 without this was a
          dead end: the card offered Continue and nothing else. */}
      {stage === 1 && (
        <BriefEditor
          runId={runId}
          prompt={String(run.prompt ?? "")}
          filename={briefFilename}
          inputs={briefInputs}
          canEdit={canOpenGate(me.clearance) && isOpen}
          attachments={(attachRows ?? []).map((a) => ({
            id: String(a.id),
            filename: String(a.filename),
            hasText: Boolean(a.extracted_text),
          }))}
        />
      )}

      {stage !== 1 && (attachRows?.length ?? 0) > 0 && (
        <section className="mt-6">
          <h2 className="k-mono text-[11px] tracking-wider uppercase k-muted mb-2">
            {t("factory.attachments")}
          </h2>
          <div className="k-card overflow-hidden">
            {(attachRows ?? []).map((a, i) => (
              <div
                key={String(a.id)}
                className="flex items-center gap-3 px-3.5 py-2 text-[13px] flex-wrap"
                style={{ borderTop: i ? "1px solid var(--line)" : undefined }}
              >
                <span className="k-mono text-xs">{String(a.filename)}</span>
                {/* A file that yielded no text is SAID to have yielded none.
                    A filename that looks attached while contributing nothing is
                    the quietest way a brief loses a detail. */}
                {!a.extracted_text && (
                  <span className="k-chip k-chip-stale">{t("factory.noText")}</span>
                )}
                <span className="k-muted text-[11px] k-tabular ml-auto">
                  {t("factory.bytes", { count: String(a.byte_size) })}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {requirements.length > 0 && (
        <section className="mt-6">
          <h2 className="k-mono text-[11px] tracking-wider uppercase k-muted mb-2">
            {t("factory.matrix.title")}
          </h2>

          <div className="k-card p-4">
            <p className="k-muted text-[13px] leading-relaxed mb-3">
              {t("factory.matrix.lede", {
                requirements: String(requirements.length),
                tests: String(tests.length),
              })}
            </p>

            {/* The counts that matter are the GAPS, so they are stated before
                the list rather than left to be counted off it. */}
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
              <span className="k-chip k-chip-quiet">
                {t("factory.matrix.notRun", { count: String(tests.length) })}
              </span>
            </div>

            <div className="flex flex-col gap-3">
              {requirements.map((r) => {
                const mine = testsFor.get(r.id) ?? [];
                const source = r.citations[0] as { filename?: string; page?: number | null } | undefined;
                return (
                  <div key={r.id} style={{ borderLeft: "2px solid var(--line)", paddingLeft: "12px" }}>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="k-mono text-[11px] k-muted">{r.ref}</span>
                      <span className="text-[13px] font-semibold">{r.title}</span>
                      {source?.filename && (
                        <span className="k-muted text-[11px] truncate">
                          {source.filename}
                          {typeof source.page === "number" ? ` · p${source.page + 1}` : ""}
                        </span>
                      )}
                    </div>

                    {/* VERBATIM, in its own language. A quotation is never
                        translated — cite.ts would drop a translated one, and it
                        could not be matched against the file on disk. */}
                    <blockquote
                      lang="th"
                      className="text-[13px] leading-relaxed mt-1 mb-1.5 k-muted"
                      style={{ fontStyle: "normal" }}
                    >
                      {r.quote}
                    </blockquote>

                    {mine.length === 0 ? (
                      <p className="text-[12px]" style={{ color: "var(--crit)" }}>
                        {t("factory.matrix.noTest")}
                      </p>
                    ) : (
                      mine.map((tc) => (
                        <div key={tc.ref} className="flex items-baseline gap-2 flex-wrap text-[12px]">
                          <span className="k-mono k-muted">{tc.ref}</span>
                          <span>{tc.title}</span>
                          <span className="k-chip k-chip-quiet">
                            {t(`factory.result.${tc.result}`)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                );
              })}
            </div>

            {/* The note changes only when a machine has actually reported. Until
                then it says nothing has run, because nothing has. §7. */}
            {tests.some((tc) => tc.result !== "not_run") ? (
              <p
                className="text-[12px] leading-relaxed mt-4 px-3 py-2.5 rounded"
                style={{ background: "var(--verify-bg)", color: "var(--verify)" }}
              >
                {t("factory.runnerNever")}
              </p>
            ) : (
              <p
                className="text-[12px] leading-relaxed mt-4 px-3 py-2.5 rounded"
                style={{ background: "var(--stale-bg)", color: "var(--stale)" }}
              >
                {t("factory.matrix.notRunNote")}
              </p>
            )}
          </div>
        </section>
      )}

      {built && (
        <section className="mt-6">
          <h2 className="k-mono text-[11px] tracking-wider uppercase k-muted mb-2">
            {t("factory.artifact")}
          </h2>
          <div className="k-card p-4">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className="k-mono text-xs">{built.filename}</span>
              <span className="k-muted text-[11px] k-tabular">
                {t("factory.bytes", { count: String(built.byte_size) })}
              </span>
              <span className="ml-auto flex items-center gap-2">
                {released && (
                  <a href={released} className="k-btn-ghost text-xs px-3 py-1.5">
                    {t("factory.download")}
                  </a>
                )}
                {packageUrl && (
                  <a href={packageUrl} className="k-btn text-xs px-3 py-1.5">
                    {t("factory.downloadPackage")}
                  </a>
                )}
              </span>
            </div>

            {isApplication && (
              <div className="mb-3">
                <div className="k-muted text-xs mb-1.5">
                  {t("factory.appFiles", { count: String(appFiles.length) })}
                </div>
                <div className="flex flex-col gap-1">
                  {appFiles.map((f) => (
                    <div key={f.r2_key} className="flex items-baseline gap-2 text-[12px]">
                      <span className="k-mono">{f.filename}</span>
                      {f.filename === built?.filename && (
                        <span className="k-chip k-chip-verify">{t("factory.entryFile")}</span>
                      )}
                      <span className="k-muted k-tabular ml-auto">
                        {t("factory.bytes", { count: String(f.byte_size) })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {validation.length > 0 && (
              <>
                <div className="k-muted text-xs mb-2">
                  {t("factory.checksRan", { count: String(validation.length) })}
                </div>
                <ul className="flex flex-col gap-1.5">
                  {validation.map((v, i) => (
                    <li key={i} className="flex gap-2 items-start text-[13px]">
                      <span
                        aria-hidden="true"
                        style={{ color: v.ok ? "var(--verify)" : "var(--crit)" }}
                      >
                        {v.ok ? "✓" : "✕"}
                      </span>
                      <span>
                        {t(`factory.assert.${v.key}`)}
                        {!v.ok && (
                          <span className="k-muted">
                            {" — "}
                            {t("factory.expectedActual", { expected: v.expected, actual: v.actual })}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>
      )}

      {artifacts.length > 1 && (
        <section className="mt-6">
          <h2 className="k-mono text-[11px] tracking-wider uppercase k-muted mb-2">
            {t("factory.alsoProduced")}
          </h2>
          <div className="k-card overflow-hidden">
            {artifacts.filter((a) => a.stage !== 4).map((a, i) => (
              <div
                key={a.r2_key}
                className="flex items-center gap-3 px-3.5 py-2 text-[13px]"
                style={{ borderTop: i ? "1px solid var(--line)" : undefined }}
              >
                <span className="k-mono text-xs">{a.filename}</span>
                <span className="k-muted text-[11px]">{t(gateLabelKey(a.stage))}</span>
                <span className="k-muted text-[11px] k-tabular ml-auto">
                  {t("factory.bytes", { count: String(a.byte_size) })}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6">
        <h2 className="k-mono text-[11px] tracking-wider uppercase k-muted mb-2">
          {t("factory.gateLog")}
        </h2>
        <div className="k-card overflow-hidden">
          {gates.map((g, i) => (
            <div
              key={`${g.stage}-${g.opened_at}`}
              className="flex items-center gap-3 px-3.5 py-2 text-[13px]"
              style={{ borderTop: i ? "1px solid var(--line)" : undefined }}
            >
              <span className="k-tabular k-muted text-[11px]">{Number(g.stage)}</span>
              <span>{t(gateLabelKey(Number(g.stage)))}</span>
              <span className="k-muted text-[11px] k-tabular ml-auto">
                {new Date(g.opened_at as string).toLocaleString("en-GB", {
                  dateStyle: "short", timeStyle: "short",
                })}
              </span>
            </div>
          ))}
        </div>
        <p className="k-muted text-[11px] mt-2 leading-relaxed">{t("factory.gateLogNote")}</p>
      </section>

      {/*
        WHICH BANNER IS A QUESTION ABOUT THIS RUN.

        It was hard-coded to the one asserting "It cannot execute code", which is
        false on any run where `local-build.ts` executed — and this is the page
        showing that run's gates and artifacts, `build.log` among them. The
        archive has chosen correctly since 2026-08-09; the screen had not.
      */}
      <pre className="k-mono text-[10px] k-muted mt-6 whitespace-pre-wrap leading-relaxed">
        {bannerForRun(ranABuild)}
      </pre>
    </div>
  );
}

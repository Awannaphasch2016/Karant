/**
 * One chain — its lines, and every station inside them.
 *
 * prompt/CHAINS.md §13. The hierarchy is the reference panel's, which §13.1
 * says transfers cleanly: run → phase → agent becomes CHAIN → LINE → STATION.
 * What did not transfer shapes the rest, and is commented where it bites.
 *
 * -----------------------------------------------------------------------------
 * WHAT THIS PAGE CAN AND CANNOT SAY ABOUT TIME
 * -----------------------------------------------------------------------------
 *
 * `run_events` declares `segment.started` AND `segment.done`. Counted across
 * src/ on 2026-08-19: the application writes FOUR of its twelve types, and
 * `segment.started` is NOT one of them. So there are no start/finish pairs to
 * subtract and NO STATION DURATION EXISTS.
 *
 * What does exist is when each station FINISHED. The gap between two finishes
 * is shown, and it is labelled "since the one before" rather than "took",
 * because at a decision that gap contains a person's lunch. Calling it a
 * duration would be inventing a measurement out of an absence — which is the
 * shape of error this whole document keeps finding.
 *
 * -----------------------------------------------------------------------------
 * ABSENT IS NOT ZERO
 * -----------------------------------------------------------------------------
 *
 * §13.2: runs from before `0051` have no `run_events` at all, and usage rows
 * from before `0066` have a NULL `function_id`. Both render as NO DATA, never
 * as `0` — a station that cost nothing and a station whose cost was never
 * recorded are different facts, and the same distinction §6.3 demands of a
 * station that checked nothing.
 */
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { orgFromSlug, assertSameOrg } from "@/lib/org/slug-scope";
import { getT, type Translate } from "@/lib/i18n/dictionary";
import {
  workflowLabelKey, FUNCTION_IDS, WORKFLOW_TYPES,
  modelStations, functionNumber, STATION_NOTE_PREFIX, stationOfNote,
} from "@/lib/factory/v2-model";
import { downloadUrl } from "@/lib/factory/engine";
import { stopsFor } from "@/lib/factory/chain-walk";
import { AdvanceChain } from "./AdvanceChain";
import { StopChain } from "./StopChain";
import { RestartChain } from "./RestartChain";
import { Ribbon } from "@/app/(app)/factory-v2/Ribbon";
import { StationRows, type StationView } from "./StationRows";
import { ChainRequest } from "./ChainRequest";
import type { Obligation, Question } from "@/lib/factory/chain-obligations";
import { ClosingReport } from "./ClosingReport";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { StageBar } from "./StageBar";

export const dynamic = "force-dynamic";

const STATUS: Record<string, { labelKey: string; chip: string }> = {
  planning:  { labelKey: "chains.status.planning",  chip: "k-chip-quiet" },
  running:   { labelKey: "chains.status.running",   chip: "k-chip-verify" },
  blocked:   { labelKey: "chains.status.blocked",   chip: "k-chip-stale" },
  done:      { labelKey: "chains.status.done",      chip: "k-chip-ink" },
  failed:    { labelKey: "chains.status.failed",    chip: "k-chip-crit" },
  abandoned: { labelKey: "chains.status.abandoned", chip: "k-chip-crit" },
};

/**
 * `runs.open_items` as a list, or empty.
 *
 * `jsonb`, so it arrives as `unknown` and is NOT cast — CLAUDE.md: "a cast is a
 * promise, not a check". A row holding something unexpected renders nothing
 * rather than throwing on a page whose other twenty sections are fine.
 */
function openItemsOf(run: { open_items?: unknown } | undefined): { id: string; text: string }[] {
  if (!run || !Array.isArray(run.open_items)) return [];
  return run.open_items.flatMap((o) =>
    o && typeof o === "object" && typeof (o as { text?: unknown }).text === "string"
      ? [{ id: String((o as { id?: unknown }).id ?? ""), text: (o as { text: string }).text }]
      : [],
  );
}

type Params = { params: Promise<{ orgSlug: string; chainId: string }> };

export default async function ChainDetail({ params }: Params) {
  const { orgSlug, chainId } = await params;
  const t = await getT();
  const supabase = await createClient();

  /* RLS scopes this. A chain the caller cannot read is indistinguishable from
     one that does not exist, and 404 is the right answer to both. */
  /* The slug is part of the address now, so it has to be the chain's own org —
     a person in two orgs would otherwise open Acme's chain under Globex's name.
     slug-scope.ts says why this is a 404 and not a redirect. */
  const org = await orgFromSlug(supabase, orgSlug);

  const { data: chain } = await supabase
    .from("run_chains")
    /*
      ONE STRING LITERAL, NOT A CONCATENATION.

      This was split across `+` to fit a comment inside it, and every property
      access on the result then failed with `does not exist on type
      GenericStringError`. PostgREST's generated types resolve the row shape
      from the select string as a LITERAL TYPE; concatenating it widens the
      argument to `string`, the overload that returns the parsed shape stops
      matching, and the row degrades to an error type. Comments go above.

      The last three columns are station 0's output. `proposed_at` is 0068, and
      it is what tells an empty `obligations` array apart from one nobody ever
      filled — see ClosingReport's header.
    */
    .select("id, org_id, project_id, output_name, prompt, plan_lines, position, status, budget_usd, spend_usd, created_at, obligations, questions, proposed_at")
    .eq("id", chainId)
    .maybeSingle();
  if (!chain) notFound();
  assertSameOrg(chain.org_id as string, org.id);

  const lines = (chain.plan_lines ?? []) as string[];

  /*
    THE PROJECT THIS CHAIN BELONGS TO, for the trail back to it.

    A chain is always started from a project — the workspace links here — and
    the only way back out of this page was `/chains`, an engine-room index the
    shell deliberately stopped advertising. So the reader arrived from a project
    and was offered a route to a list they had never seen and could not reach
    again from the nav. `StopChain` already takes `chain.project_id`, so the id
    was here the whole time; only the name needed reading.

    Not fatal if it cannot be read: RLS could have narrowed since the chain was
    made, and a crumb is not the place to 404 a page that otherwise renders.
  */
  const { data: chainProject } = await supabase
    .from("projects")
    .select("id, name")
    .eq("id", chain.project_id as string)
    .maybeSingle();

  const { data: runRows } = await supabase
    .from("runs")
    /* `open_items` is what "Send it back" WRITES — see the block that renders it
       below. Without it the control reported success and this page showed
       nothing, which is worse than not offering the control at all. */
    .select("id, workflow_row, current_function, status, open_items, spend_usd, created_at")
    .eq("chain_id", chainId)
    .order("created_at", { ascending: true });
  const runs = runRows ?? [];
  const runIds = runs.map((r) => r.id as string);

  const events = runIds.length
    ? (await supabase.from("run_events")
        /* `payload` too, for `decision_point`: which gates a person has opened
           is the fact the controls below turn on, and it lives nowhere else —
           0062 records that V2 refuses to write `run_gates` at all. */
        .select("run_id, type, function_id, ts, payload")
        .in("run_id", runIds).order("ts", { ascending: true })).data ?? []
    : [];

  /*
    THE STATION NOTES, so a row can be opened and read.

    Presigned on the SERVER. `downloadUrl` signs `response-content-type` and
    `response-content-disposition` as query parameters — an R2 object carries no
    Content-Type of its own, and a browser handed an untyped `.md` gets a parse
    error page rather than a file.
  */
  const noteRows = runIds.length
    ? (await supabase.from("workflow_artifacts")
        .select("run_id, filename, r2_key")
        .in("run_id", runIds)
        .like("filename", `${STATION_NOTE_PREFIX}%`)).data ?? []
    : [];

  /* 0066 is what makes this per STATION rather than per run. */
  const usage = runIds.length
    ? (await supabase.from("usage_ledger")
        .select("run_id, function_id, model, units, usd")
        .in("run_id", runIds)).data ?? []
    : [];

  const status = STATUS[chain.status as string];
  /*
    THE LEDGER OR THE RUN ROWS — NOT `run_chains.spend_usd` (#87 F1/F11). The
    stored column is what a walk believed it spent and was measured at 54% of
    truth. MAX of the two sources for the reason in src/lib/chains/spend.ts:
    `usage_ledger` needs clearance >= 30 and RLS FILTERS rather than erroring,
    so a reader below it must not be shown $0.00 and told that is the cost.
  */
  const spend = Math.max(
    usage.reduce((n, u) => n + Number(u.usd ?? 0), 0),
    runs.reduce((n, r) => n + Number(r.spend_usd ?? 0), 0),
  );
  const budget = Number(chain.budget_usd ?? 0);

  /* How many stops this plan carries in total, from v2-model — the same exact
     number the plan calculator gives, so the two cannot disagree. */
  const plannedStops = lines.reduce((n, id) => {
    const w = WORKFLOW_TYPES.find((x) => x.id === id);
    if (!w) return n;
    return n + stopsFor({
      stations: modelStations(w),
      decisions: w.decisions.map((d) => ({ station: functionNumber(d.at), id: d.id })),
    }).length;
  }, 0);

  /* Is there a dash anywhere? A station that RAN and has no usage row against
     it — which is what the note below explains, and nothing else. */
  const hasUnrecorded = runs.some((r) => {
    const w = WORKFLOW_TYPES.find((x) => x.id === r.workflow_row);
    if (!w) return false;
    return modelStations(w)
      .filter((s2) => s2 <= Number(r.current_function ?? 0))
      .some((s2) => !usage.some((u) => u.run_id === r.id && Number(u.function_id) === s2));
  });

  return (
    /*
      FULL WIDTH, asked for on 2026-09-14. The page was `max-w-5xl mx-auto` —
      a 64rem column with the rest of a wide monitor empty on both sides, while
      the station table inside it scrolled its own content. The stage bar is the
      element that most needs the room: four chevrons in 64rem are legible,
      eight are not.

      The one thing NOT widened is the request itself, which is prose and caps
      its own measure in `ChainRequest` — a paragraph set 200 characters to the
      line is unreadable at any window size.
    */
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">
      <header className="mb-6">
        {/*
          THE CONTROL GETS ITS OWN ROW, beside the back link rather than beside
          the title. Sharing a flex row with the h1 was fine while a request was
          one sentence; the request became EDITABLE and up to twenty-five lines
          on the same day, and the button ended up adrift somewhere inside a wall
          of prose. A control whose position depends on the length of somebody
          else`s text has no position.
        */}
        {/*
          The control used to sit here, beside the back link. Moved to the foot
          of the page on 2026-08-24: a person reads what a run said — the
          stations, the obligations, the closing report — BEFORE deciding
          whether to spend more running the next one, and the control belongs
          after the reading, not before it.
        */}
        {/*
          THE TRAIL, not a back link to a list nobody arrived from.

          `Breadcrumbs`' own header states the rule this page was breaking: ONE
          component, so every level of the hierarchy draws its ancestry the same
          way. The workspace and the conversation page already do; this one
          offered `/chains` instead — an index removed from the shell in the
          redesign, so "back" led somewhere the reader had not been and could
          not return from.

          The chain names itself as the current level, which `Breadcrumbs`
          renders as text rather than a link to the page you are on.
        */}
        <Breadcrumbs
          ariaLabel={t("workspace.breadcrumbAria")}
          className="mb-2"
          items={[
            { href: "/projects", label: t("nav.projects") },
            ...(chainProject
              ? [{ href: `/projects/${chainProject.id as string}`, label: chainProject.name as string }]
              : []),
            /*
              THE CHAIN'S OWN NAME, not `chains.engine`.

              This said "Factory V2" for a few hours on 2026-09-13, which named
              the MACHINE and not the thing you are looking at — and duplicated
              the engine chip sitting three lines below it. A trail whose last
              step is identical on every chain tells the reader nothing about
              where they are, which is the one job a trail has.

              `output_name` is 0073: the folder a PERSON typed. Null until they
              type one, so it falls back to the same word the conversation page
              uses rather than inventing a second vocabulary for "no name yet".
            */
            { label: (chain.output_name as string | null) ?? t("thread.header.untitled") },
          ]}
        />

        {/*
          THE STAGE BAR, above everything else on the page.

          A chain's first question is "where is this", and the answer used to be
          a `workflow 2 of 4` chip that named neither the four nor which one was
          waiting. The bar names them in order, says what each one's run has
          said about itself, and links to that workflow's section below.

          `runs.find(workflow_row)` is the SAME lookup the sections below use,
          deliberately — two different derivations of "which run is this
          workflow's" is how a bar and the card it points at end up disagreeing.
        */}
        <StageBar
          stages={lines.map((line) => ({
            line,
            runStatus: (runs.find((r) => r.workflow_row === line)?.status as string | null) ?? null,
          }))}
          position={Number(chain.position ?? 0)}
          chainStatus={chain.status as string}
          t={t}
        />

        <ChainRequest text={chain.prompt as string} />

        {/* The roll-up. Money leads; §13.1 — every ceiling here is in USD. */}
        <div className="flex items-center gap-2 flex-wrap mt-3">
          {/*
            WHICH MACHINE THIS IS. A chain is Factory V2 lines chained together
            and has no V1 involvement at any point — but §14 put it under
            `/factory/[orgSlug]`, which reads as "Factory V1" to a person. The
            address is right; it just never said what it was.
          */}
          <span className="k-chip k-chip-ink">{t("chains.engine")}</span>
          <span className={`k-chip ${status?.chip ?? "k-chip-quiet"}`}>
            {status ? t(status.labelKey) : (chain.status as string)}
          </span>
          <span className="k-chip k-chip-quiet k-mono k-tabular">
            ${spend.toFixed(2)} / ${budget.toFixed(2)}
          </span>
          <span className="k-chip k-chip-quiet k-mono">
            {t("chains.lineProgress", { n: Number(chain.position) + 1, total: lines.length })}
          </span>
          <span className="k-chip k-chip-crit k-mono">
            {t("chains.plannedStops", { n: plannedStops })}
          </span>
          {/*
            START THE CURRENT WORKFLOW — offered only where it has NO RUN.

            On a brand-new chain that is the only thing a person can do, and
            until 2026-09-14 the only control for it sat at the foot of the page
            under four empty workflow cards, saying "Run to the next stop" on a
            chain that had not taken a first one.

            Once the workflow has a run, this disappears and the control lives
            in the station the walk parked at — see `StationRows`' gate block.
            The two are never on screen together: this condition and the one
            that renders `StationRows` are complements, not overlapping tests.
          */}
          {!runs.some((r) => r.workflow_row === lines[Number(chain.position ?? 0)]) && (
            <AdvanceChain chainId={chain.id as string} status={chain.status as string} compact />
          )}
          {/*
            AND THE ONE THING YOU CAN DO TO THE WHOLE CHAIN, at the end of the
            sentence describing it. Moved here 2026-09-14 from the foot of the
            page: engine · status · spend · position · stops · stop. Everything
            in this row is about the chain as a whole, and stopping it was the
            only such fact kept three sections away from the others.

            It renders nothing on a chain that is not live, so the row simply
            ends at "stops planned" on a finished one.
          */}
          <StopChain
            chainId={chain.id as string}
            status={chain.status as string}
            projectId={chain.project_id as string}
          />
          {/* Beside Stop, because both are acts on the WHOLE chain — and amber
              rather than red, because they are not the same kind of act. */}
          <RestartChain chainId={chain.id as string} status={chain.status as string} />
        </div>

        {/*
          THE WHOLE-CHAIN SUMMARY, derived when asked rather than stored.

          Two formats because they are read in two places: the `.md` goes into a
          repository or a pull request, the `.html` is what somebody opens and
          forwards. Both are generated from the same `ChainLog`, so they cannot
          say different things.

          Plain links, not `<a download>`: that attribute is IGNORED
          cross-origin, and the route sets `content-disposition` itself — which
          is the half that actually works.
        */}
        <div className="flex items-center gap-3 flex-wrap mt-3">
          <a
            className="k-btn-ghost text-xs px-3 py-1.5"
            href={`/api/chains/summary?chainId=${chain.id}`}
          >
            {t("chains.summaryMd")}
          </a>
          <a
            className="k-btn-ghost text-xs px-3 py-1.5"
            href={`/api/chains/summary?chainId=${chain.id}&format=html`}
          >
            {t("chains.summaryHtml")}
          </a>
          {/* The whole thing. One folder per line — more than one line can
              produce a package.json, and merging would overwrite silently. */}
          <a
            className="k-btn px-3 py-1.5 text-xs"
            href={`/api/chains/package?chainId=${chain.id}`}
          >
            {t("chains.packageZip")}
          </a>
          {/* Said where it is offered: this is a reading, not a verdict. */}
          <span className="k-muted text-xs">{t("chains.summaryNote")}</span>
        </div>
      </header>

      <div className="space-y-6">
        {lines.map((line, i) => {
          const run = runs.find((r) => r.workflow_row === line);
          const w = WORKFLOW_TYPES.find((x) => x.id === line);
          const stations = w ? modelStations(w) : [];
          /*
            EVERY STATION IS DRAWN, AND EACH ONE SAYS WHICH OF THREE IT IS.

            This table used to render `modelStations(w)` only — three rows for
            Project Coordination, which actually walks eight of the eleven. A
            reader had no way to see that Documentation skips Evaluate and
            Decide, or that the lines are different lengths for a reason.

            Drawing all eleven against the same ruler makes the shape of a line
            visible. But a greyed row must SAY it is not part of this line: a
            row that is merely dim reads as skipped, failed, or pending, and
            manufactures the impression of a gap where there is none.

              not in this line — the line does not use this station at all
              no model call    — part of the line, spends nothing, records nothing
              (neither)        — a real station that calls a model
          */
          const usesStation = new Set(w?.uses ?? []);
          const modelStation = new Set(stations);
          const runEvents = events.filter((e) => e.run_id === run?.id);
          /*
            WHICH DECISIONS THIS RUN HAS RECORDED. The `gate.opened` payload is
            the only place it lives, and `api/chains/walk` reads exactly the
            same rows before it will pass a stop — so the screen and the walk
            cannot disagree about whether a person has decided.
          */
          const openedHere = new Set(
            runEvents
              .filter((e) => e.type === "gate.opened")
              .map((e) => (e.payload as { decision_point?: string } | null)?.decision_point)
              .filter((x): x is string => Boolean(x)),
          );
          const runUsage = usage.filter((u) => u.run_id === run?.id);
          const done = Number(run?.current_function ?? 0);
          /*
            THE RIBBON, SHARED WITH /factory-v2 RATHER THAN A SECOND ONE.

            `RunTranscript.tsx`'s exact pattern for a run that may or may not be
            finished: `current_function` never reaches the line's own last
            entry for a DONE run — a chained line's final segment is empty by
            design (0069's whole finding), so `done` sits one short of
            `w.uses.length` even on a completed line. Reading it literally would
            draw a finished line as one dot short of full, forever.
          */
          const ribbonAt = run?.status === "done"
            ? (w?.uses ?? []).length
            : (w?.uses ?? []).filter((s) => s <= done).length;

          return (
            /*
              THE ANCHOR THE STAGE BAR POINTS AT. `scroll-mt-4` so the card's
              own top edge is not flush against the viewport on arrival — a
              heading touching the very top reads as a page that failed to
              scroll rather than one that arrived where it was asked to.
            */
            <section key={`${line}-${i}`} id={`line-${i}`} className="k-card p-4 scroll-mt-4">
              <div className="flex items-center gap-2 flex-wrap mb-3">
                <span className="k-mono text-xs k-muted">{i + 1}</span>
                <h2 className="text-sm font-semibold">{t(workflowLabelKey(line))}</h2>
                {i === Number(chain.position) && (
                  <span className="k-chip k-chip-verify">{t("chains.currentLine")}</span>
                )}
                {!run && <span className="k-chip k-chip-quiet">{t("chains.notStarted")}</span>}
              </div>

              {run && (
                <div className="mb-3">
                  <Ribbon
                    uses={w?.uses ?? []}
                    at={ribbonAt}
                    current={run.status !== "done" && i === Number(chain.position)}
                  />
                </div>
              )}

              {/*
                WHAT A PERSON SENT BACK, AND WHAT EXECUTE STILL OWES.

                `sendBack` appends to `runs.open_items` and writes a
                `gate.reopened` event; it does NOT move the station. This page
                rendered neither, so pressing "Send it back" wrote the reason,
                closed the panel, reported success and changed nothing on
                screen — the reader's only evidence that their words landed was
                that no error appeared.

                An item whose id starts with `h` is a PERSON'S, per
                `v2-run.ts`: "a human item is marked as one … so a reader of the
                list can tell an obligation a person added from one a model
                reported about its own work". Marked here for the same reason.
              */}
              {openItemsOf(run).length > 0 && (
                <div className="mb-3">
                  <div className="k-mono text-[10px] tracking-wider uppercase k-muted mb-1">
                    {t("factoryV2.openItems")}
                  </div>
                  <ul className="space-y-1">
                    {openItemsOf(run).map((o) => (
                      <li key={o.id} className="k-card px-2.5 py-1.5 text-xs flex items-start gap-2">
                        {o.id.startsWith("h") && (
                          <span className="k-chip k-chip-verify shrink-0">{t("chains.fromYou")}</span>
                        )}
                        <span className="min-w-0">{o.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!run ? (
                /*
                  THE LINE YOU ARE ON WAITS FOR NOBODY.

                  One sentence served every unstarted line and said "it begins
                  when the line before it reaches its last stop" — false for line
                  one, which has no line before it. It told a person to wait for
                  something that does not exist, on the exact screen where they
                  were waiting for a button nobody had built.

                  `i === position` and NOT `i === 0`, corrected 2026-09-14 when
                  the start control moved into the roll-up. The CURRENT line can
                  be started right now whatever its index — workflow 2 of 4 is
                  started by the same press as workflow 1 — so keying on "is it
                  the first" told everyone past line one to wait for a line that
                  had already finished.

                  And it names the button by the words ON the button. It said
                  "press run" while the control said "Start a workflow"; one act
                  under two names is how a person concludes they are looking for
                  something that is not there.
                */
                <p className="k-muted text-xs">
                  {t(i === Number(chain.position ?? 0)
                    ? "chains.firstLineNotStartedNote"
                    : "chains.lineNotStartedNote")}
                </p>
              ) : (
                <StationRows
                  runId={(run.id as string) ?? null}
                  actionable={i === Number(chain.position)}
                  /* The walk is a CHAIN action, rendered inside the LINE that
                     stopped it — see StationRows' gate block for why. */
                  chainId={chain.id as string}
                  chainStatus={chain.status as string}
                  /* WHERE THIS LINE'S EXECUTE IS, so the rows can tell which of
                     them "Send it back" would actually help. Null for a line
                     that has none — `project_coordination` and
                     `requirement_discovery` are real lines with no Execute, and
                     "send it back to Execute" is meaningless there. */
                  executeStation={(w?.uses ?? []).includes(functionNumber("execute"))
                    ? functionNumber("execute")
                    : null}
                  stations={FUNCTION_IDS.map((fnId, zero) => {
                    const st = zero + 1;
                    /* EVERY ledger row for this station, not the first (#87
                       F1/F11): Execute bills once per model call and makes
                       several per pass, so `.find()` showed a looping
                       station's FIRST call as its whole cost. */
                    const uRows = runUsage.filter((x) => Number(x.function_id) === st);
                    const u = uRows[0];
                    const here = (w?.decisions ?? [])
                      .filter((d) => functionNumber(d.at) === st)
                      .map((d) => d.id);
                    const finishedAt = runEvents
                      .filter((e) => Number(e.function_id) === st && e.type === "segment.done")
                      .at(-1);
                    const mIdx = stations.indexOf(st);
                    const prev = mIdx > 0
                      ? runEvents.filter((e) =>
                          Number(e.function_id) === stations[mIdx - 1] && e.type === "segment.done").at(-1)
                      : undefined;
                    const note = noteRows.find(
                      (n) => n.run_id === run.id && stationOfNote(n.filename as string) === st,
                    );
                    /*
                      WAS THIS STATION EDITED BY A PERSON?

                      `correctStation` stores the new text over the station's
                      note and writes `gate.reopened` with `corrected: true` —
                      and until 2026-09-13 this page showed NEITHER, so saving
                      an edit changed nothing a reader could see. The events are
                      already fetched for the decision chips; only this reading
                      of them was missing.

                      `corrected: true` distinguishes an edit from a send-back,
                      which writes the same event type without it. The two are
                      the same act at different grains and must not read the
                      same on screen.
                    */
                    const corrected = runEvents.some((e) =>
                      Number(e.function_id) === st
                      && e.type === "gate.reopened"
                      && (e.payload as { corrected?: boolean } | null)?.corrected === true,
                    );
                    const view: StationView = {
                      station: st,
                      id: fnId,
                      corrected,
                      inLine: usesStation.has(st),
                      callsModel: modelStation.has(st),
                      ran: usesStation.has(st) && modelStation.has(st) && st <= done,
                      decisions: here,
                      recorded: here.filter((d) => openedHere.has(d)),
                      model: (u?.model as string | null) ?? null,
                      usd: uRows.length ? uRows.reduce((n, x) => n + Number(x.usd ?? 0), 0) : null,
                      units: uRows.length ? uRows.reduce((n, x) => n + Number(x.units ?? 0), 0) : null,
                      gap: finishedAt && prev
                        ? gapLabel(String(prev.ts), String(finishedAt.ts), t)
                        : null,
                      noteUrl: note
                        ? downloadUrl(note.r2_key as string, note.filename as string, "text/plain")
                        : null,
                    };
                    return view;
                  })}
                />
              )}
            </section>
          );
        })}
      </div>

      {/*
        ONE SENTENCE, AND ONLY WHEN THERE IS SOMETHING TO EXPLAIN.

        This was a four-idea paragraph naming two migration numbers — engineer
        detail in product copy, under a table it did not always apply to. It now
        says the one thing a reader must not get wrong (a dash is not zero) and
        appears only when a dash is actually on screen. Explaining an absence
        that is not there is how a caveat becomes furniture nobody reads.
      */}
      {hasUnrecorded && <p className="k-muted text-xs mt-4">{t("chains.absentNote")}</p>}

      {/*
        THE CLOSING REPORT — §4.2.

        Rendered on every chain rather than only a finished one. Its states are
        honest at any point (`not_started`, `in_progress`), and the row that
        matters most is `unaddressed`, which is knowable BEFORE anything runs.
        Hiding it until the end would withhold the one finding that is still
        cheap to act on.
      */}
      <ClosingReport
        /*
          Cast at the boundary, and this is a promise being made rather than
          checked — CLAUDE.md's `retrieve.ts` lesson. These two columns are
          `jsonb`, so PostgREST types them `Json` and there is nothing to narrow
          them against here. What makes the promise safe is that the ONLY
          producer is api/chains/propose, which writes exactly what
          `validateObligations` and `validateQuestions` returned; a row written
          any other way would be a row written by something that does not exist.
          The renderer reads only `ref`, `title`, `quote`, `lines`, `question`
          and `about`, and every one of them tolerates being absent.
        */
        obligations={(chain.obligations ?? []) as unknown as Obligation[]}
        questions={(chain.questions ?? []) as unknown as Question[]}
        planLines={lines}
        position={Number(chain.position ?? 0)}
        proposedAt={(chain.proposed_at as string | null) ?? null}
        finished={chain.status === "done"}
        t={t}
      />

      {/*
        THE ONLY THING THAT MOVES A CHAIN, AT THE FOOT OF WHAT IT MOVED.

        §9 Phase 3 chose a person over a background driver; until 2026-08-23 the
        person had nothing to press and `api/chains/walk` had no caller at all.
        Placed after the stations, the obligations and the closing report —
        moved down from the header on 2026-08-24 — so pressing it is the last
        thing on the page, once everything a decision depends on has been read.
      */}
      {/*
        NOTHING IS LEFT AT THE FOOT, and that is the point.

        Every control on this page moved on 2026-09-14 to where its subject is.
        "Run to the next stop" went into the station the walk parked at —
        reported as: read the station, scroll past three workflows and a closing
        report, press a button, scroll back to see what it did. Stop, Restart
        and "Start a workflow" went up into the roll-up, which is the row that
        describes the chain as a whole.

        What used to be here was a button whose subject was three sections away
        from it. The closing report is now the last thing on the page, which is
        the right thing for it to be: it is the reading, and there is nothing
        left to press underneath it.
      */}
    </div>
  );
}

/**
 * Elapsed between two finishes. NOT a duration — see the file header.
 *
 * A GAP, not a timestamp, and the words have to be different. This first reused
 * the list page's `chains.since.*` keys and rendered "26m ago" in a column
 * headed "Since previous" — which reads as WHEN the station finished rather
 * than how long after the one before. `chains.gap.*` says "26m".
 */
function gapLabel(from: string, to: string, t: Translate): string {
  const mins = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000));
  if (mins < 60) return t("chains.gap.minutes", { n: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 48) return t("chains.gap.hours", { n: hours });
  return t("chains.gap.days", { n: Math.floor(hours / 24) });
}

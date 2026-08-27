/**
 * The three log tiers a chain leaves behind.
 *
 * prompt/CHAINS.md §13, and the naming a person asked for on 2026-08-23:
 *
 *   docs/NN-id.md                       per STATION — already written by
 *                                       `runStation`, mapped into the archive
 *                                       by `v2-repo.ts`. Not this file's job.
 *   <LINE>_FINAL_<name>.md              per LINE, at the root of that line's
 *                                       own folder
 *   FINAL_PROCESS_<name>_log.md / .html per CHAIN, a chain-level artifact
 *
 * -----------------------------------------------------------------------------
 * WHAT THESE FILES MAY CLAIM
 * -----------------------------------------------------------------------------
 *
 * The strongest state in here is `lines_completed`, and it names a MACHINE
 * rather than an outcome. `chain-obligations.ts` is explicit that a finished
 * line is not a delivered obligation: whether the output meets what was asked
 * is a human reading, and at the moment these files are written nobody has done
 * it. A summary that said "delivered" would be the most flattering lie this
 * product could tell, and unlike a screen it is a file somebody forwards.
 *
 * So: no "complete", no "delivered", no "success". What ran, what it cost, what
 * was asked for, and which of those a line reached.
 *
 * -----------------------------------------------------------------------------
 * WHICH BANNER, AND WHY IT DIFFERS BY TIER
 * -----------------------------------------------------------------------------
 *
 * A per-line log is about ONE run, so it takes `bannerForRun(built)` — the same
 * fact the archive's README uses, read from whether a build was attempted.
 *
 * A chain summary spans SEVERAL runs, and Karant may have built for some and
 * not others. That is exactly the case `AI_DRAFT_BANNER_MANY` exists for:
 * neither of the single-run banners can be true of a mixed set, and picking one
 * because some line built would be wrong about the rest.
 */

import { AI_DRAFT_BANNER_MANY, bannerForRun } from "../ai/draft-banner.ts";
import { esc, DOC_STYLE } from "../answer/doc-style.ts";

/* -------------------------------------------------------------------------- */
/* naming                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The fallback when nobody typed a name.
 *
 * 0073 stores NULL rather than a derived value, precisely so the derivation can
 * live here and change without rewriting history. `chain` is deliberately dull:
 * a guessed name that looks chosen is the confusion 0058 refused.
 */
export const DERIVED_OUTPUT_NAME = "chain";

function nameOrDerived(outputName: string | null | undefined): string {
  const n = (outputName ?? "").trim();
  return n || DERIVED_OUTPUT_NAME;
}

/** `project_coordination` -> `PROJECT_COORDINATION`. */
function lineToken(line: string): string {
  return line.toUpperCase();
}

/**
 * `PROJECT_COORDINATION_FINAL_my-app.md`, at the root of that line's folder.
 *
 * The ROOT rather than `docs/`, because `v2-repo.ts` reserves `docs/` for what
 * a station left behind and this is about the line as a whole. A reader opening
 * the folder should meet it beside the README.
 */
export function lineLogName(line: string, outputName: string | null | undefined): string {
  return `${lineToken(line)}_FINAL_${nameOrDerived(outputName)}.md`;
}

/** `FINAL_PROCESS_my-app_log` — the stem both chain summaries share. */
export function chainLogStem(outputName: string | null | undefined): string {
  return `FINAL_PROCESS_${nameOrDerived(outputName)}_log`;
}

/* -------------------------------------------------------------------------- */
/* the shapes these are composed from                                          */
/* -------------------------------------------------------------------------- */

export type StationRow = {
  station: number;
  /** `evaluate`, `execute` — from FUNCTION_IDS, not invented here. */
  id: string;
  inLine: boolean;
  /** Does this station call a model on this line? */
  callsModel: boolean;
  ran: boolean;
  isDecision: boolean;
  /** NULL where nothing was recorded. NEVER 0 — see below. */
  model: string | null;
  usd: number | null;
  units: number | null;
};

export type LineLog = {
  line: string;
  /** 1-based, as a person counts. */
  position: number;
  ofTotal: number;
  stations: StationRow[];
  /** Did Karant run a build for this line's run? Chooses the banner. */
  built: boolean;
  /** Obligations this line was planned to address, with their verbatim quotes. */
  obligations: { ref: string; title: string; quote: string }[];
  /** Why the line stopped: the walk's own vocabulary, never reworded. */
  stoppedBecause: string | null;
  /**
   * The decision ids a person recorded on this line, from `gate.opened`.
   *
   * A chain summary that showed cost and not consent would report the machine's
   * half of a gate and omit the person's.
   */
  decisions?: string[];
  /** Files this line handed over, by path. Empty is a real answer. */
  files?: string[];
  /**
   * What a build did, when one was attempted. NULL means none was — which is
   * not the same as one that failed, and the two must not render alike.
   */
  build?: { exitCode: number | null; summary: string } | null;
  /** ISO timestamps, for how long the line actually took. */
  startedAt?: string | null;
  endedAt?: string | null;
};

export type ChainLog = {
  outputName: string | null;
  /** The request, whole. Quoted, never summarised. */
  request: string;
  lines: LineLog[];
  /** Every obligation with the state `closingReport` computed. */
  obligations: {
    ref: string; title: string; quote: string;
    lines: string[]; completed: string[]; state: string;
  }[];
  questions: { ref: string; question: string; about: string; unanchored: boolean }[];
  spendUsd: number;
  budgetUsd: number;
  /** ISO, or null when nothing read the request. */
  proposedAt: string | null;
};

/* -------------------------------------------------------------------------- */
/* rendering helpers                                                           */
/* -------------------------------------------------------------------------- */

/**
 * ABSENT IS NOT ZERO, in a file as much as on a screen.
 *
 * A dash means nothing was recorded — a station that calls no model, or usage
 * older than 0066 with a NULL `function_id`. Rendering `$0.0000` would claim
 * the station was free, which is a different and much stronger statement.
 */
const dash = "—";

function usd(v: number | null): string {
  return v === null || v === undefined ? dash : `$${v.toFixed(4)}`;
}

function num(v: number | null): string {
  return v === null || v === undefined ? dash : v.toLocaleString("en-GB");
}

function bannerBlock(text: string): string {
  return text.split("\n").map((l) => `> ${l}`).join("\n");
}

/* -------------------------------------------------------------------------- */
/* tier 2 — one line                                                           */
/* -------------------------------------------------------------------------- */

export function lineLogMarkdown(input: LineLog): string {
  const out: string[] = [];

  out.push(bannerBlock(bannerForRun(input.built)));
  out.push("");
  out.push(`# ${input.line} — line ${input.position} of ${input.ofTotal}`);
  out.push("");

  /*
    THE STOP REASON IS THE WALK'S OWN WORD, unmapped.

    `line_complete`, `decision`, `station_refused`, `chain_budget_spent`. A
    friendlier phrasing here would be a second vocabulary that can drift from
    the one the route actually returns, and CLAUDE.md's rule for a data value is
    that an unknown one prints RAW rather than being guessed at.
  */
  out.push(`Stopped because: \`${input.stoppedBecause ?? dash}\``);
  out.push("");

  out.push("## Stations");
  out.push("");
  out.push("| # | Station | | Model | Cost | Tokens |");
  out.push("|---|---|---|---|---|---|");
  for (const s of input.stations) {
    const mark = s.ran ? "✓" : "";
    const note = !s.inLine
      ? "not in this line"
      : s.isDecision
        ? "stops here"
        : s.callsModel ? "" : "no model call";
    out.push(
      `| ${s.station} | ${s.id} | ${mark}${note ? ` ${note}` : ""} | ` +
      `${s.model ?? dash} | ${usd(s.usd)} | ${num(s.units)} |`,
    );
  }
  out.push("");

  out.push("## What this line was planned to address");
  out.push("");
  if (input.obligations.length === 0) {
    /*
      A finding, not an empty section. An obligation list that is empty because
      nothing was quotable is different from one nobody looked for, and the
      sentence has to be able to say which.
    */
    out.push("No obligation was mapped to this line.");
  } else {
    for (const o of input.obligations) {
      out.push(`- **${o.ref} ${o.title}**`);
      /* Verbatim, and never translated. It is the client's wording. */
      out.push(`  > ${o.quote}`);
    }
  }
  out.push("");
  out.push(
    "This line running is not the same as these being met. Whether the output " +
    "satisfies them is a reading somebody has to do.",
  );
  out.push("");

  return out.join("\n");
}

/* -------------------------------------------------------------------------- */
/* tier 3 — the whole chain                                                    */
/* -------------------------------------------------------------------------- */

/** The four states `closingReport` produces, in the order a reader scans for. */
const STATE_ORDER = ["unaddressed", "not_started", "in_progress", "lines_completed"];

function stateLabel(state: string): string {
  /* RAW for anything unlisted: a new state is a change in chain-obligations.ts,
     and inventing wording for it here would hide that. */
  switch (state) {
    case "unaddressed": return "no line covers this";
    case "not_started": return "not started";
    case "in_progress": return "some lines finished";
    case "lines_completed": return "all its lines finished";
    default: return state;
  }
}

export function chainSummaryMarkdown(input: ChainLog): string {
  const out: string[] = [];

  out.push(bannerBlock(AI_DRAFT_BANNER_MANY));
  out.push("");
  out.push(`# ${chainLogStem(input.outputName)}`);
  out.push("");

  out.push("## The request");
  out.push("");
  /* WHOLE, not summarised. Every obligation below is quoted from these words,
     and a reader checking one against a paraphrase would be checking it against
     the wrong text. */
  for (const l of input.request.split("\n")) out.push(`> ${l}`);
  out.push("");

  out.push(
    input.proposedAt
      ? `Read on ${input.proposedAt}.`
      /* 0068: an empty obligation list means either "read, nothing quotable" or
         "nobody looked", and reporting the second as the first is this
         product's worst output. */
      : "**Nobody read this request.** No obligations were extracted from it.",
  );
  out.push("");

  out.push("## Lines");
  out.push("");
  out.push("| # | Line | Stations run | Cost |");
  out.push("|---|---|---|---|");
  for (const l of input.lines) {
    const ran = l.stations.filter((s) => s.ran).length;
    const inLine = l.stations.filter((s) => s.inLine).length;
    const spend = l.stations.reduce((n, s) => n + (s.usd ?? 0), 0);
    out.push(`| ${l.position} | ${l.line} | ${ran} of ${inLine} | ${usd(spend)} |`);
  }
  out.push("");

  /*
    THE PER-STATION DETAIL, and it was missing.

    The first version of this file showed a three-row table — line, stations
    run, cost — for a chain that made twelve model calls and produced
    thirty-nine files. That is a contents page, not a log. Somebody reading it
    to answer "what actually happened, and what did each part of it cost" had to
    go back to the screen, which is the thing the file exists to replace.
  */
  for (const l of input.lines) {
    out.push(`### ${l.position}. ${l.line}`);
    out.push("");
    if (l.startedAt || l.endedAt) {
      out.push(`Ran ${l.startedAt ?? dash} to ${l.endedAt ?? dash}.`);
      out.push("");
    }
    out.push("| # | Station | | Model | Cost | Tokens |");
    out.push("|---|---|---|---|---|---|");
    for (const st of l.stations) {
      const note = !st.inLine
        ? "not in this line"
        : st.isDecision ? "stops here" : st.callsModel ? "" : "no model call";
      out.push(
        `| ${st.station} | ${st.id} | ${st.ran ? "✓" : ""}${note ? ` ${note}` : ""} | ` +
        `${st.model ?? dash} | ${usd(st.usd)} | ${num(st.units)} |`,
      );
    }
    out.push("");

    /* CONSENT, beside the cost. */
    out.push(
      l.decisions && l.decisions.length
        ? `Decisions recorded: ${l.decisions.join(", ")}`
        : "No decision was recorded on this line.",
    );
    out.push("");

    /*
      A BUILD THAT WAS NOT ATTEMPTED AND ONE THAT FAILED ARE DIFFERENT FACTS.
      `undefined` is "no build", `null` exit code is "attempted, outcome
      unreadable", and a number is what the compiler returned. None of the three
      is evidence the software is correct.
    */
    if (l.build) {
      out.push(
        `Build: exit ${l.build.exitCode ?? dash}. ${l.build.summary}`,
      );
      out.push("");
      out.push(
        "A build that exits 0 is not evidence the software is correct, or that " +
        "the request was met.",
      );
    } else {
      out.push("No build was attempted for this line.");
    }
    out.push("");

    if (l.files && l.files.length) {
      out.push(`Files handed over (${l.files.length}):`);
      for (const f of l.files) out.push(`- \`${f}\``);
    } else {
      out.push("This line handed over no files.");
    }
    out.push("");
  }

  out.push("## What was asked for");
  out.push("");
  const sorted = [...input.obligations].sort(
    (a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state),
  );
  for (const o of sorted) {
    out.push(`- **${o.ref} ${o.title}** — ${stateLabel(o.state)}`);
    out.push(`  > ${o.quote}`);
    out.push(
      `  Covered by: ${o.lines.length ? o.lines.join(", ") : "nothing in this plan"}`,
    );
  }
  out.push("");

  out.push("## Questions raised before this started");
  out.push("");
  if (input.questions.length === 0) {
    out.push("None were raised.");
  } else {
    for (const q of input.questions) {
      out.push(`- **${q.ref}** ${q.question}`);
      if (q.about) out.push(`  > ${q.about}`);
    }
    /*
      0067: a chain may legitimately be started with questions outstanding, and
      NOTHING RECORDS whether these were answered. Saying so is the whole reason
      they are stored rather than shown once.
    */
    out.push("");
    out.push(
      "Nothing records whether these were answered. A chain may be started with " +
      "questions outstanding, and this one may have been.",
    );
  }
  out.push("");

  out.push("## Spend");
  out.push("");
  out.push(`${usd(input.spendUsd)} of ${usd(input.budgetUsd)}.`);
  out.push("");
  out.push(
    "This reports which production lines finished. Whether what they produced " +
    "meets the obligations is a reading of the output, and nobody has done it. " +
    "A finished line is not a delivered obligation.",
  );
  out.push("");

  return out.join("\n");
}

/**
 * The same summary as a page.
 *
 * `DOC_STYLE` is the ONE stylesheet every generated document uses — the plans,
 * the provenance appendix, and now this. A fourth look would say this file came
 * from somewhere else.
 */
export function chainSummaryHtml(input: ChainLog): string {
  const rows = input.lines.map((l) => {
    const ran = l.stations.filter((s) => s.ran).length;
    const inLine = l.stations.filter((s) => s.inLine).length;
    const spend = l.stations.reduce((n, s) => n + (s.usd ?? 0), 0);
    return `<tr><td>${l.position}</td><td>${esc(l.line)}</td>` +
      `<td>${ran} of ${inLine}</td><td>${esc(usd(spend))}</td></tr>`;
  }).join("\n");

  const obligations = [...input.obligations]
    .sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state))
    .map((o) =>
      `<li><strong>${esc(o.ref)} ${esc(o.title)}</strong> — ${esc(stateLabel(o.state))}` +
      `<blockquote>${esc(o.quote)}</blockquote>` +
      `<p class="muted">Covered by: ${o.lines.length ? esc(o.lines.join(", ")) : "nothing in this plan"}</p></li>`,
    ).join("\n");

  const questions = input.questions.length === 0
    ? "<p>None were raised.</p>"
    : `<ul>${input.questions.map((q) =>
        `<li><strong>${esc(q.ref)}</strong> ${esc(q.question)}` +
        (q.about ? `<blockquote>${esc(q.about)}</blockquote>` : "") + `</li>`).join("")}</ul>` +
      `<p class="muted">Nothing records whether these were answered.</p>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(chainLogStem(input.outputName))}</title>
<style>${DOC_STYLE}</style>
</head>
<body>
<div class="banner"><pre>${esc(AI_DRAFT_BANNER_MANY)}</pre></div>
<h1>${esc(chainLogStem(input.outputName))}</h1>

<h2>The request</h2>
<blockquote><pre>${esc(input.request)}</pre></blockquote>
<p>${input.proposedAt
    ? `Read on ${esc(input.proposedAt)}.`
    : "<strong>Nobody read this request.</strong> No obligations were extracted from it."}</p>

<h2>Lines</h2>
<table>
<thead><tr><th>#</th><th>Line</th><th>Stations run</th><th>Cost</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>

<h2>What was asked for</h2>
<ul>
${obligations}
</ul>

<h2>Questions raised before this started</h2>
${questions}

<h2>Spend</h2>
<p>${esc(usd(input.spendUsd))} of ${esc(usd(input.budgetUsd))}.</p>

<p>This reports which production lines finished. Whether what they produced
meets the obligations is a reading of the output, and nobody has done it. A
finished line is not a delivered obligation.</p>
</body>
</html>`;
}

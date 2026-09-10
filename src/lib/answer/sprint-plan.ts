import { AI_DRAFT_BANNER } from "../ai/draft-banner.ts";
import { esc, DOC_STYLE, mermaidScripts } from "./doc-style.ts";
import type { BlueprintRequirement, OpenDecision } from "./blueprint.ts";

/**
 * "How this gets built, sprint by sprint" — the sequencing document.
 *
 * ---------------------------------------------------------------------------
 * WHAT MAKES THIS DIFFERENT FROM THE BUILD PLAN
 * ---------------------------------------------------------------------------
 *
 * The build plan answers *what do the documents require*. Every line in it is
 * quoted. This one answers *in what order, and how do we know a piece is
 * finished* — and almost none of that can be quoted, because a TOR states
 * obligations and says nothing about how a team should phase them.
 *
 * That asymmetry is the whole design problem. A sprint plan is mostly proposal,
 * and a proposal typeset like a finding is how an estimate becomes a commitment
 * somebody is held to. So:
 *
 *   - every sprint carries the requirement REFS it covers, and those refs came
 *     from the validated extraction. The model sequencing them never saw the
 *     corpus, so it cannot introduce a requirement no document states
 *   - an acceptance criterion that quotes a clause shows the quote and its file.
 *     One that does not is marked PROPOSED, in a different colour, every time
 *   - the coverage matrix lists every requirement and the sprint that covers it.
 *     One that no sprint covers is rendered in red rather than omitted, because
 *     a plan that quietly drops a requirement is worse than one that admits it
 *   - estimates are stated as estimates, once at the top and again in the footer
 *
 * `docs/diagrams/karant-sprints.html` is the standard this is measured against.
 */

export type SprintCriterion = {
  text: string;
  /** Present only when it survived validation against a real passage. */
  quote?: string;
  filename?: string;
  page?: number | null;
};

export type Sprint = {
  /** `S0`, `S1` … assigned by the caller, never by the model. */
  id: string;
  name: string;
  /** Days. Used for the gantt, which is built here rather than by the model. */
  estimateDays: number;
  /** One line: what exists at the end that did not exist at the start. */
  ships: string;
  /** Why this sprint is here at all, and why now. */
  why: string;
  do: string[];
  doneWhen: SprintCriterion[];
  /** What to drop if it runs late. Never an acceptance criterion. */
  cutFirst?: string;
  /** A reason to stop the whole project rather than continue. Rare, and loud. */
  stopIf?: string;
  /** `ref` values from the validated requirements. */
  covers: string[];
};

/**
 * An undecided question, and the sprint it stops.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS DOCUMENT CARRIES THEM AT ALL
 * ---------------------------------------------------------------------------
 *
 * The build plan already lists what the documents never settle — stack, hosting,
 * auth, retention. Left there, it is a page someone reads once. The thing that
 * actually costs a delivery is starting a sprint that cannot finish because one
 * of those questions is still open: the work looks like it is progressing right
 * up to the point where it has to be redone.
 *
 * So the same extraction feeds both documents, and here each decision is
 * attached to the earliest sprint it blocks. A sprint with an open decision
 * against it is marked BLOCKED at the top of its own card, not in a footnote.
 */
export type BlockingDecision = OpenDecision & {
  /** `S1`, `S2` … or absent when nothing in the plan depends on it. */
  blocks?: string;
};

export type SprintPlanInput = {
  projects: { id: string; name: string }[];
  sprints: Sprint[];
  requirements: BlueprintRequirement[];
  openDecisions: BlockingDecision[];
  standingRules: string[];
  /** Model-written orientation. Rendered as model-written. */
  brief?: string;
  /** Counted and shown: quotes the model attached that were not in any passage. */
  droppedQuotes: number;
  model: string;
  modelApiName: string;
  evidenceCount: number;
  generatedAt: string;
  digest: string;
  /** ISO date the gantt starts from. Supplied, never derived from a clock here. */
  startDate: string;
  mermaidJs?: string;
};

/** What the digest covers — the same discipline as `export.ts`. */
export function sprintPlanPayload(input: Omit<SprintPlanInput, "digest" | "mermaidJs">): string {
  return JSON.stringify({
    projects: input.projects.map((p) => p.name),
    sprints: input.sprints.map((s) => [s.id, s.name, s.estimateDays, s.covers.join(",")]),
    criteria: input.sprints.flatMap((s) => s.doneWhen.map((c) => [s.id, c.text, c.quote ?? ""])),
    requirements: input.requirements.map((r) => r.ref),
    openDecisions: input.openDecisions.map((d) => [d.question, d.blocks ?? ""]),
    model: input.modelApiName,
    evidenceCount: input.evidenceCount,
    generatedAt: input.generatedAt,
  });
}

/**
 * The gantt is BUILT, not asked for.
 *
 * A model emitting gantt source gets the date arithmetic wrong often enough that
 * a chart would silently disagree with the table beside it — and mermaid fails a
 * malformed gantt by drawing nothing, which reads as "no schedule" rather than
 * "broken syntax". Generated from the sprint order and estimates, so the two can
 * never disagree.
 */
function ganttSource(input: SprintPlanInput): string {
  const total = input.sprints.reduce((n, s) => n + s.estimateDays, 0);
  const lines = [
    "gantt",
    `  title ${input.projects.map((p) => p.name).join(" + ")} — ${input.sprints.length} sprints, about ${Math.round(total / 5)} weeks`,
    "  dateFormat YYYY-MM-DD",
    "  axisFormat %b %d",
    "  excludes weekends",
    "",
    "  section Sprints",
  ];
  input.sprints.forEach((s, i) => {
    /*
      Mermaid task labels are delimited by `:` — a colon inside one silently
      truncates the row. Stripped rather than escaped; there is no escape.
    */
    const label = `${s.id} ${s.name}`.replace(/[:#]/g, " ").slice(0, 46);
    const key = `s${i}`;
    const when = i === 0 ? input.startDate.slice(0, 10) : `after s${i - 1}`;
    lines.push(`  ${label} :${key}, ${when}, ${Math.max(1, s.estimateDays)}d`);
  });
  return lines.join("\n");
}

export function renderSprintPlanHtml(input: SprintPlanInput): string {
  const scope = input.projects.map((p) => p.name).join(" + ");
  const totalDays = input.sprints.reduce((n, s) => n + s.estimateDays, 0);
  const allCriteria = input.sprints.flatMap((s) => s.doneWhen);
  const tracedCriteria = allCriteria.filter((c) => c.quote).length;

  /* ------------------------------------------------------ coverage matrix --- */
  const coverBySprint = new Map<string, string[]>();
  for (const s of input.sprints) for (const ref of s.covers) {
    coverBySprint.set(ref, [...(coverBySprint.get(ref) ?? []), s.id]);
  }
  const uncovered = input.requirements.filter((r) => !coverBySprint.has(r.ref));

  const matrixHtml = input.requirements
    .map((r) => {
      const sprints = coverBySprint.get(r.ref) ?? [];
      return `<tr>
        <td><code>${esc(r.ref)}</code></td>
        <td>${esc(r.title)}</td>
        <td>${esc(r.area)}</td>
        <td>${
          sprints.length
            ? sprints.map((s) => `<span class="chip a">${esc(s)}</span>`).join(" ")
            : '<span class="chip r">no sprint covers this</span>'
        }</td>
      </tr>`;
    })
    .join("");

  /* --------------------------------------------------------- sprint cards --- */
  const byRef = new Map(input.requirements.map((r) => [r.ref, r]));
  const blockedBy = new Map<string, BlockingDecision[]>();
  for (const d of input.openDecisions) {
    if (!d.blocks) continue;
    blockedBy.set(d.blocks, [...(blockedBy.get(d.blocks) ?? []), d]);
  }

  const sprintHtml = input.sprints
    .map((s) => {
      const blocking = blockedBy.get(s.id) ?? [];
      /*
        DERIVED, NOT ASKED FOR. The files a sprint reads are exactly the files
        its covered requirements were quoted from — the model has no say in it,
        so the list cannot drift from the coverage table below.
      */
      const files = [
        ...new Set(s.covers.map((ref) => byRef.get(ref)?.filename).filter(Boolean)),
      ] as string[];

      return `
    <div class="sp${blocking.length ? " bad" : s.stopIf ? " gate" : ""}">
      <div class="sp-head">
        <span class="sp-id">${esc(s.id)}</span>
        <span class="sp-name">${esc(s.name)}</span>
        ${blocking.length ? '<span class="chip r">blocked</span>' : ""}
        <span class="sp-meta">${s.estimateDays} day(s) · estimate</span>
      </div>

      ${
        blocking.length
          ? `<div class="note bad"><b>Cannot start cleanly.</b> ${blocking.length} question(s)
             below are not settled by any document, and this sprint depends on the answer:
             <ul class="tight" style="margin-top:.4rem">${blocking
               .map((d) => `<li>${esc(d.question)}</li>`)
               .join("")}</ul>
             Decide them, or accept that this sprint may have to be redone.</div>`
          : ""
      }

      <p class="sp-ships"><strong>Ships:</strong> ${esc(s.ships)}</p>
      <p class="sd">${esc(s.why)}</p>

      ${
        files.length
          ? `<div class="lbl">Read these</div>
             <div class="chips">${files
               .map((f) => `<span class="chip" lang="th">${esc(f)}</span>`)
               .join("")}</div>`
          : ""
      }

      <div class="lbl">Do</div>
      <ul class="do">${s.do.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>

      <div class="lbl">Done when</div>
      <ul class="ac">${s.doneWhen
        .map(
          (c) => `<li>${esc(c.text)}
            ${
              c.quote
                ? `<blockquote lang="th">${esc(c.quote)}</blockquote>
                   <div class="src">${esc(c.filename ?? "")}${
                     c.page === null || c.page === undefined ? "" : ` · page ${c.page + 1}`
                   }</div>`
                : '<span class="chip w" style="margin-left:.4rem">proposed — no clause states this</span>'
            }
          </li>`,
        )
        .join("")}</ul>

      <div class="chips">${
        s.covers.length
          ? s.covers.map((c) => `<span class="chip a">${esc(c)}</span>`).join("")
          : '<span class="chip r">covers no requirement in the build plan</span>'
      }</div>

      ${
        s.cutFirst
          ? `<div class="note ai"><b>Cut first if late.</b> ${esc(s.cutFirst)} — cut stretch items,
             never an acceptance criterion.</div>`
          : ""
      }
      ${s.stopIf ? `<div class="note bad"><b>Stop criterion.</b> ${esc(s.stopIf)}</div>` : ""}
    </div>`;
    })
    .join("");

  const blockedCount = input.sprints.filter((s) => (blockedBy.get(s.id) ?? []).length).length;

  const decisionHtml = input.openDecisions
    .map(
      (d, i) => `
    <div class="stage ${d.blocks ? "bad" : "gate"}">
      <div class="sn">Q${String(i + 1).padStart(2, "0")}</div>
      <div>
        <div class="st">${esc(d.question)}</div>
        <div class="sd">${esc(d.whyItMatters)}</div>
        <div class="chips">${
          d.blocks
            ? `<span class="chip r">blocks ${esc(d.blocks)}</span>`
            : '<span class="chip">no sprint waits on this</span>'
        }</div>
        ${
          d.suggestion
            ? `<div class="note ai"><b>A possible default, not a finding.</b> ${esc(d.suggestion)}</div>`
            : ""
        }
      </div>
    </div>`,
    )
    .join("");

  const tableHtml = input.sprints
    .map(
      (s) => `<tr>
        <td><code>${esc(s.id)}</code></td>
        <td>${esc(s.name)}</td>
        <td><code>${s.estimateDays}d</code></td>
        <td>${esc(s.ships)}</td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sprint plan — ${esc(scope)}</title>
<style>${DOC_STYLE}</style>
</head>
<body>
<div class="wrap">

  <header class="mast">
    <div class="eyebrow">Karant · Sprint plan · sequencing</div>
    <h1>How this gets built</h1>
    <p class="sub">
      The build plan says what <strong lang="th">${esc(scope)}</strong> requires. This says in what
      order, and how a team knows a piece is finished. Every sprint names the requirements it
      covers, and every requirement that no sprint covers is listed rather than quietly left out.
    </p>
  </header>

  <div class="note bad" style="white-space:pre-line">${esc(AI_DRAFT_BANNER)}</div>

  <div class="chips">
    <span class="chip a">${input.sprints.length} sprint(s)</span>
    <span class="chip">${totalDays} day(s) estimated</span>
    <span class="chip g">${tracedCriteria} criterion(s) quote a clause</span>
    <span class="chip w">${allCriteria.length - tracedCriteria} proposed</span>
    <span class="chip ${uncovered.length ? "r" : "g"}">${uncovered.length} requirement(s) uncovered</span>
    <span class="chip ${blockedCount ? "r" : "g"}">${blockedCount} sprint(s) blocked</span>
    <span class="chip">${esc(input.generatedAt.slice(0, 10))}</span>
  </div>

  <div class="note warn">
    <b>These are estimates, not commitments.</b> Nothing in your documents states how long any of
    this takes — a TOR states obligations, not a team's velocity. The durations below come from the
    model reading the scope, and the only honest use for them is relative size: which sprint is
    bigger than which. <b>If a sprint runs late, cut its stretch items — never an acceptance
    criterion.</b>
  </div>

  <section>
    <h2><span class="num">00</span> How to read this</h2>
    <p class="lede">
      A sprint plan is mostly proposal, and a proposal typeset like a finding is how an estimate
      becomes a commitment somebody is held to. The three kinds of statement are kept apart.
    </p>
    <div class="astates">
      <div class="as s1">
        <div class="lbl">Traced</div>
        <p>An acceptance criterion that quotes a clause in your documents, with the file it came
           from. ${tracedCriteria} of ${allCriteria.length} criteria below are of this kind.</p>
      </div>
      <div class="as s2">
        <div class="lbl">Proposed</div>
        <p>Everything else — sequencing, estimates, and any criterion no clause states. Marked
           <span class="chip w">proposed</span> wherever it appears. Useful, but it is our
           suggestion, not your requirement.</p>
      </div>
      <div class="as s3">
        <div class="lbl">Uncovered &amp; blocked</div>
        <p>${uncovered.length} requirement(s) that no sprint claims, listed in red in the coverage
           matrix; and ${blockedCount} sprint(s) that cannot start cleanly because a question no
           document answers stands in front of them. Both are shown rather than smoothed over.</p>
      </div>
    </div>
    ${
      input.brief
        ? `<div class="note ai"><b>Orientation, written by the model.</b> ${esc(input.brief)}</div>`
        : ""
    }
  </section>

  <section>
    <h2><span class="num">01</span> The shape of it</h2>
    <p class="lede">
      Sprints run in order; each one is finishable and checkable before the next depends on it. The
      chart is generated from the table, so the two cannot disagree.
    </p>
    <div class="diagram"><pre class="mermaid">${esc(ganttSource(input))}</pre></div>
    <div class="tw"><table>
      <thead><tr><th>Sprint</th><th>Name</th><th>Estimate</th><th>What it ships</th></tr></thead>
      <tbody>${tableHtml}</tbody>
    </table></div>
  </section>

  <section>
    <h2><span class="num">02</span> The sprints</h2>
    <p class="lede">
      Each carries what to do, how you know it is done, and what to drop if it runs late. A
      criterion showing a quotation is your document's words; one marked proposed is ours.
    </p>
    ${
      input.sprints.length
        ? sprintHtml
        : '<div class="note bad"><b>No sprints were produced.</b></div>'
    }
  </section>

  <section>
    <h2><span class="num">03</span> Coverage — every requirement, and who builds it</h2>
    <p class="lede">
      The requirements come from the build plan over the same documents, each already verified
      against a real clause. This table exists so nothing can be lost between the two documents.
    </p>
    ${
      input.requirements.length
        ? `<div class="tw"><table>
      <thead><tr><th>Ref</th><th>Requirement</th><th>Area</th><th>Covered by</th></tr></thead>
      <tbody>${matrixHtml}</tbody>
    </table></div>`
        : '<div class="note bad"><b>No requirement could be traced to a clause</b>, so there is nothing to cover. Check whether the file that states them was ever uploaded.</div>'
    }
    ${
      uncovered.length
        ? `<div class="note bad"><b>${uncovered.length} requirement(s) are not covered by any
           sprint.</b> Either a sprint is missing, or those requirements are out of scope and should
           be said so out loud to the client.</div>`
        : '<div class="note ok"><b>Every traced requirement is covered by at least one sprint.</b></div>'
    }
  </section>

  <section>
    <h2><span class="num">04</span> Decisions that block a sprint</h2>
    <p class="lede">
      None of these is settled by any document in scope — they come from the same reading that
      produced the requirements. Each is attached to the earliest sprint that depends on the answer,
      because the expensive version of an open question is not noticing it until the work is half
      built.
    </p>
    ${
      input.openDecisions.length
        ? `<div class="rail">${decisionHtml}</div>`
        : '<div class="note ok"><b>Nothing was found that the documents leave open.</b> On a real delivery that is unusual — read it as "none surfaced in the passages searched" rather than "none exist".</div>'
    }
    ${
      blockedCount
        ? `<div class="note bad"><b>${blockedCount} sprint(s) cannot start cleanly.</b> Answer the
           questions above, or accept that work in those sprints may have to be redone once somebody
           does.</div>`
        : input.openDecisions.length
          ? '<div class="note ok"><b>No sprint is waiting on an open decision.</b></div>'
          : ""
    }
  </section>

  ${
    input.standingRules.length
      ? `<section>
    <h2><span class="num">05</span> Rules for every sprint</h2>
    <p class="lede">Written once here rather than repeated in each sprint above.</p>
    <ul class="tight">${input.standingRules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
  </section>`
      : ""
  }

  <footer>
    <p><strong>Provenance.</strong>
       Model ${esc(input.model)} (<code>${esc(input.modelApiName)}</code>) ·
       ${input.evidenceCount} passage(s) considered ·
       ${input.droppedQuotes} quotation(s) checked and discarded ·
       generated ${esc(input.generatedAt)}.</p>
    <p>Requirements and quoted criteria were verified word for word against the passage they came
       from. Sequencing, estimates and unquoted criteria are proposals and are marked as such
       throughout — <strong>no date in this document was found in your files</strong>.</p>
    <p><code>provenance-digest: ${esc(input.digest)}</code></p>
    <p>This digest covers the plan and its sources. If either was edited, or this footer removed,
       the file no longer verifies as a Karant document.</p>
  </footer>

</div>
${mermaidScripts(input.mermaidJs)}
</body>
</html>`;
}

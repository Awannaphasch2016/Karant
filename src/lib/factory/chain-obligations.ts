/**
 * What the request obliges, quoted verbatim — and what nobody has answered yet.
 *
 * prompt/CHAINS.md §4.2 (obligations) and §4.4 (clarifying questions), plus the
 * closing report both exist to make possible: *which of the things asked for did
 * this chain actually reach?*
 *
 * -----------------------------------------------------------------------------
 * STATION 0 REUSES v2-requirements.ts's DISCIPLINE, NOT ITS CODE
 * -----------------------------------------------------------------------------
 *
 * §9 Phase 4 left the question open — "whether station 0 reuses it or gets its
 * own brief". Reading `validateBriefRequirements` answered it: the RULE is
 * exactly right and the SCOPE is wrong. That function is about one run's
 * requirements, which become test cases; this is about the whole chain's
 * obligations, which become the closing report and carry the lines that address
 * them. Different output, same refusal:
 *
 *   "A model asked for obligations will happily produce 'the system must be
 *    secure' from a brief that says nothing of the kind."
 *
 * So the normaliser and the verbatim test are duplicated here rather than
 * imported — this module is IMPORT-FREE for the reason `chain-walk.ts` records,
 * and a check script cannot load a pure module that reaches for another one.
 * Duplication is a drift risk, so it is guarded rather than tolerated:
 * `s20-chain-obligation-checks` runs BOTH functions over the same corpus and
 * fails if they ever disagree about whether a quote is in a request.
 *
 * -----------------------------------------------------------------------------
 * AN OBLIGATION IS REFUSED. A QUESTION IS ONLY FLAGGED. THAT IS DELIBERATE
 * -----------------------------------------------------------------------------
 *
 * The verbatim rule is absolute for obligations because an invented obligation
 * ASSERTS something — it says the customer asked for this, a line gets planned
 * to satisfy it, and the closing report names it among the things the chain
 * worked on. That is the chain-scale form of the failure `CLAUDE.md` calls the
 * worst this product can produce.
 *
 * A clarifying question asserts nothing. It costs a person ten seconds of
 * attention and nothing else. And the useful ones are precisely about what the
 * request DOES NOT say — "Thai tax rules or IFRS?" is a good question about a
 * request containing neither phrase. A rule that dropped it would delete the
 * highest-value half of §4.4.
 *
 * So a question carries an ANCHOR — the words in the request it is prompted by
 * — and an unanchored question is marked `unanchored: true` and kept. The
 * interface can sort them; nothing here decides for it.
 *
 * -----------------------------------------------------------------------------
 * THE CLOSING REPORT NEVER SAYS "DELIVERED"
 * -----------------------------------------------------------------------------
 *
 * `closingReport` reports `lines_completed`, not `delivered`, and the vocabulary
 * is the whole point. Every line that addresses an obligation finishing is a
 * fact about the machine; whether the obligation was MET is a human judgement
 * about the output, and `CLAUDE.md`'s runner rule is the same sentence one level
 * up: *"TC-007, derived from clause 4.2.1, passed. Whether it tests the clause
 * faithfully is a human judgement."*
 *
 * The one verdict this file states without hedging is `unaddressed` — no line in
 * the plan claims this obligation at all. That is a fact about the PLAN, knowable
 * before anything runs, and it is the finding station 0 exists to surface.
 */

/* -------------------------------------------------------------------------- */
/* obligations                                                                 */
/* -------------------------------------------------------------------------- */

/** What a model proposes. Every field is untrusted. */
export type ProposedObligation = {
  title?: string | null;
  quote?: string | null;
  /** Which planned lines the model says address this. Filtered, never trusted. */
  lines?: string[] | null;
};

export type Obligation = {
  /** OBL-01… numbering the SURVIVORS, so a drop leaves no hole to cite. */
  ref: string;
  title: string;
  /** Verbatim from the request. Reproduced exactly — never translated. */
  quote: string;
  /** Planned lines that address it. May be empty; that is a finding, not a bug. */
  lines: string[];
};

export type Obligations = {
  obligations: Obligation[];
  /** RETURNED, never silent. The count is what says the model is inventing. */
  dropped: { quote: string; why: string }[];
};

/** More than this and the closing report is a wall of text nobody reads. */
export const MAX_OBLIGATIONS = 12;

/**
 * Compare two texts the way a reader would, and no more loosely than that.
 *
 * NFC EXACTLY ONCE and never NFKC — `CLAUDE.md`'s Thai rule, and the reason it
 * bites here is the OPPOSITE of the one that bites at ingest. There, NFKC shifts
 * every offset after a `ำ` and the highlighter drifts. Here nothing has offsets,
 * both sides are normalised the same way, and NFKC would simply make MORE things
 * match:
 *
 *   "ทำ" is ท + U+0E33. Its compatibility decomposition is ท + U+0E4D + U+0E32,
 *   and NFC does NOT recompose that back — measured, not assumed. So under NFC a
 *   quote typed in the decomposed form does not match a composed request and is
 *   refused; under NFKC it matches.
 *
 * NFKC therefore LOOSENS the verbatim claim: it would accept as "quoted word for
 * word" a string that is not, character for character, in the request. Refusing
 * is the safe direction — a false drop is reported in `dropped` where somebody
 * can see it, and a false accept certifies an obligation nobody wrote down.
 *
 * Whitespace is collapsed because a model reflows what it quotes; case is folded
 * because it retypes rather than copies. Nothing else is touched — dropping
 * punctuation would let "record the history" match "record, the history" and the
 * verbatim claim would stop being true.
 *
 * WHAT IS STORED IS THE ORIGINAL, never `needle`. The quote is rendered beside a
 * request a person reads and is matched against the file it came from, so it has
 * to be the characters that were actually there. Storing the normalised form
 * would rewrite a Thai quote silently.
 */
function comparable(text: string): string {
  return text.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Keep the obligations the request actually contains, and say what was refused.
 */
export function validateObligations(
  proposed: readonly ProposedObligation[],
  request: string,
  knownLines: readonly string[],
): Obligations {
  const haystack = comparable(request);
  const obligations: Obligation[] = [];
  const dropped: { quote: string; why: string }[] = [];
  const seen = new Set<string>();

  for (const p of proposed) {
    const quote = (p.quote ?? "").trim();
    const title = (p.title ?? "").trim();

    if (!quote || !title) {
      dropped.push({ quote: quote.slice(0, 80), why: "empty quote or title" });
      continue;
    }
    if (obligations.length >= MAX_OBLIGATIONS) {
      dropped.push({ quote: quote.slice(0, 80), why: "more than " + MAX_OBLIGATIONS });
      continue;
    }

    const needle = comparable(quote);
    if (!needle || !haystack.includes(needle)) {
      /* The one that matters. An obligation nobody wrote down, reported at the
         end as worked on, is this product's worst output one level up. */
      dropped.push({ quote: quote.slice(0, 80), why: "not in the request" });
      continue;
    }
    if (seen.has(needle)) {
      dropped.push({ quote: quote.slice(0, 80), why: "duplicate" });
      continue;
    }
    seen.add(needle);

    obligations.push({
      ref: "OBL-" + String(obligations.length + 1).padStart(2, "0"),
      title: title.slice(0, 300),
      quote: quote.slice(0, 2000),
      /* A line the product does not have is dropped from the array rather than
         failing the obligation. The obligation is real either way; what the
         model got wrong is which machine addresses it, and `coverObligations`
         then reports it as unaddressed — which is the honest reading. */
      lines: (p.lines ?? []).filter((l) => knownLines.includes(l)),
    });
  }

  return { obligations, dropped };
}

/* -------------------------------------------------------------------------- */
/* clarifying questions                                                        */
/* -------------------------------------------------------------------------- */

export type ProposedQuestion = { question?: string | null; about?: string | null };

export type Question = {
  ref: string;
  question: string;
  /** The words in the request that prompted it. Empty when unanchored. */
  about: string;
  /**
   * The anchor is not in the request.
   *
   * KEPT, not dropped — see the file header. The flag exists so an interface can
   * put the anchored ones first, not so anything can be hidden.
   */
  unanchored: boolean;
};

/** §4.4 wants ONE ask before the chain. A dozen questions is not an ask. */
export const MAX_QUESTIONS = 6;

export function validateQuestions(
  proposed: readonly ProposedQuestion[],
  request: string,
): { questions: Question[]; dropped: { question: string; why: string }[] } {
  const haystack = comparable(request);
  const questions: Question[] = [];
  const dropped: { question: string; why: string }[] = [];
  const seen = new Set<string>();

  for (const p of proposed) {
    const question = (p.question ?? "").trim();
    if (!question) {
      dropped.push({ question: "", why: "empty question" });
      continue;
    }
    if (questions.length >= MAX_QUESTIONS) {
      dropped.push({ question: question.slice(0, 80), why: "more than " + MAX_QUESTIONS });
      continue;
    }
    const key = comparable(question);
    if (seen.has(key)) {
      dropped.push({ question: question.slice(0, 80), why: "duplicate" });
      continue;
    }
    seen.add(key);

    const about = (p.about ?? "").trim();
    const anchored = Boolean(about) && haystack.includes(comparable(about));

    questions.push({
      ref: "Q-" + String(questions.length + 1).padStart(2, "0"),
      question: question.slice(0, 500),
      /* An anchor that is not in the request is BLANKED rather than shown. It
         would otherwise render inside quotation marks beside anchors that are
         real, and a reader has no way to tell which is which. */
      about: anchored ? about.slice(0, 500) : "",
      unanchored: !anchored,
    });
  }

  return { questions, dropped };
}

/* -------------------------------------------------------------------------- */
/* coverage — knowable before anything runs                                    */
/* -------------------------------------------------------------------------- */

export type ObligationCoverage = {
  /** Obligations no planned line claims. The finding station 0 exists for. */
  unaddressed: { ref: string; title: string }[];
  /** Planned lines no obligation points at. Weaker — see below. */
  unclaimed: string[];
};

/**
 * What the plan does and does not cover, before a baht is spent.
 *
 * `unaddressed` is the strong half: the request asks for a document, no line in
 * the plan says it produces one, and that is knowable now rather than at the
 * closing report. It is a fact about the plan, stated without hedging.
 *
 * `unclaimed` is the weak half and is reported separately for that reason. A
 * line no obligation points at is usually the model failing to link rather than
 * the line being wrong, and `validatePlan` already refuses a line that cannot
 * quote the request at all. It is worth a glance, not a refusal.
 */
export function coverObligations(
  obligations: readonly Obligation[],
  planLines: readonly string[],
): ObligationCoverage {
  const claimed = new Set<string>();
  for (const o of obligations) for (const l of o.lines) claimed.add(l);

  return {
    unaddressed: obligations
      .filter((o) => o.lines.filter((l) => planLines.includes(l)).length === 0)
      .map((o) => ({ ref: o.ref, title: o.title })),
    unclaimed: planLines.filter((l) => !claimed.has(l)),
  };
}

/* -------------------------------------------------------------------------- */
/* the closing report                                                          */
/* -------------------------------------------------------------------------- */

/**
 * What is KNOWN about each obligation at the end. Note what is absent from this
 * union: there is no `delivered`, and there never will be one here.
 */
export type ObligationState =
  | "unaddressed"      // no planned line claims it — knowable before anything ran
  | "not_started"      // the lines that claim it have not run
  | "in_progress"      // some have finished, some have not
  | "lines_completed"; // every line claiming it finished. NOT "it was delivered"

/**
 * Which lines of a plan have finished, from the chain's own bookkeeping.
 *
 * `run_chains.position` is the index of the line being worked, so everything
 * BEFORE it finished. A chain that is `done` has `position === plan.length` and
 * every line behind it.
 *
 * -----------------------------------------------------------------------------
 * WHY NOT `runs.status`, WHICH IS THE OBVIOUS ANSWER
 * -----------------------------------------------------------------------------
 *
 * Because for a chained run it is a lie of omission. `api/chains/walk` inserts
 * the run with `status: 'running'` and thereafter writes only
 * `current_function` — measured 2026-08-20 by reading every `from("runs")` call
 * in that file. So a chained run's status stays `running` after its line, and
 * after the whole chain, has finished.
 *
 * A closing report keyed on `status === 'done'` would therefore report that
 * NOTHING ever completed, on every chain, forever — and it would look like a
 * report working correctly on a chain that had not got far. That is the failure
 * this codebase keeps finding: a check reading the wrong column confidently.
 *
 * `position` is the right source for a second reason beyond the bug: the walk
 * increments it in the same statement that decides the line is over, so it is
 * the machine's own record of the decision rather than an inference about it.
 *
 * Clamped at both ends. A negative position is nonsense and a position past the
 * end is what `done` looks like; neither should throw in a report.
 */
export function completedLines(
  planLines: readonly string[],
  position: number,
): string[] {
  const at = Number.isFinite(position) ? Math.floor(position) : 0;
  return planLines.slice(0, Math.max(0, Math.min(at, planLines.length)));
}

export type ObligationOutcome = {
  ref: string;
  title: string;
  quote: string;
  /** The planned lines claiming this obligation, in plan order. */
  lines: string[];
  /** Those of them that finished. */
  completed: string[];
  state: ObligationState;
};

/**
 * The closing report. §4.2: *"which of the four the chain actually delivered"* —
 * and this deliberately answers a narrower question than that sentence asks.
 *
 * It reports which LINES finished. Whether the obligation was met is a reading
 * of the output that no function can do, and the vocabulary refuses to pretend
 * otherwise: `lines_completed` is the strongest state, and it names the machine
 * rather than the outcome. `CLAUDE.md`'s runner table is the same discipline —
 * "14 of 14 passed on runner hq-01" rather than "it works".
 */
export function closingReport(
  obligations: readonly Obligation[],
  planLines: readonly string[],
  completedLines: readonly string[],
): ObligationOutcome[] {
  return obligations.map((o) => {
    const lines = planLines.filter((l) => o.lines.includes(l));
    const completed = lines.filter((l) => completedLines.includes(l));

    let state: ObligationState;
    if (lines.length === 0) state = "unaddressed";
    else if (completed.length === 0) state = "not_started";
    else if (completed.length < lines.length) state = "in_progress";
    else state = "lines_completed";

    return { ref: o.ref, title: o.title, quote: o.quote, lines, completed, state };
  });
}

/* -------------------------------------------------------------------------- */
/* the brief                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Station 0's brief, and it sits in this file ON PURPOSE.
 *
 * `workflow-sdk.md` §2: brief, validator and claim ceiling are ONE swappable
 * unit, "because swapping a brief without its validator rebuilds the 2026-08-08
 * bug where a station reported itself done and verified nothing". Anybody
 * editing the rules below is looking straight at the code that enforces them.
 *
 * ONE CALL, THREE ANSWERS — and that is a cost decision, not a tidiness one.
 * §9 Phase 4 lists obligation extraction, clarifying questions and auto-pick as
 * three unbuilt items. They are three READINGS OF THE SAME PARAGRAPH, and a
 * model that has read it once can produce all three for the price of one. Three
 * calls would be three times the money to learn what one answer contains, which
 * is the same argument `validatePlan` makes for reporting every problem at once.
 */
export function chainProposalSystem(lines: readonly { id: string; what: string }[]): string {
  return [
    "You are reading a REQUEST somebody typed at a software house. Before any",
    "work starts, you produce three things about it. Nothing you write here",
    "builds anything: a person reads all of it and decides.",
    "",
    'Return ONLY a JSON object with exactly these three keys:',
    '{ "obligations": [{ "quote": string, "title": string, "lines": string[] }],',
    '  "plan": [{ "line": string, "quote": string }],',
    '  "questions": [{ "question": string, "about": string }] }',
    "",
    "The production lines you may name, and nothing else:",
    ...lines.map((l) => "  " + l.id + " — " + l.what),
    "",
    "OBLIGATIONS — what the request actually asks for.",
    "1. `quote` is copied WORD FOR WORD from the request. A quote that is not in",
    "   the request is thrown away and the obligation with it, so do not tidy,",
    "   translate or reflow what you copy.",
    "2. `title` is your short statement of what that quote obliges, in English.",
    "3. `lines` names the production lines that would address it. It may be",
    "   empty — an obligation none of these lines covers is a real finding and",
    "   the person needs to see it.",
    "4. Only what the request STATES. It does not ask for the software to be",
    "   secure, fast, accessible or tested unless it says so.",
    "5. Twelve at most, and one per distinct thing asked for.",
    "",
    "PLAN — which lines to run, in the order they should run.",
    "6. `quote` is the words in the request that justify running that line, again",
    "   WORD FOR WORD. A line you cannot quote anything for does not go in the",
    "   plan, however sensible it sounds.",
    "7. Each line at most once. Ten at most. Order matters — later lines see what",
    "   earlier ones produced.",
    "8. Fewer lines is better. Every line you add stops a person two or three",
    "   more times and spends real money.",
    "",
    "QUESTIONS — what you would have to ask before starting.",
    "9. Ask only what would CHANGE the work. A question whose answer does not",
    "   alter what gets built is noise at a moment when somebody is deciding",
    "   whether to spend.",
    "10. `about` is the words in the request that prompted the question, copied",
    "    word for word. The good questions are usually about something the",
    "    request mentions without settling — a named thing nobody defined, a",
    "    choice nobody made. Quote that mention.",
    "11. If nothing in the request prompts it, leave `about` empty rather than",
    "    inventing a quote. The question is still worth asking.",
    "12. Six at most. One round of questions before the work is the point; a",
    "    list of twelve is a form nobody fills in.",
    "13. If a line looks USEFUL but the request says nothing that would justify",
    "    running it, do NOT put it in the plan — rule 6 stands. Ask about it",
    "    instead: name the line and ask whether they want it. Leave `about`",
    "    empty, because there is nothing to quote; that is rule 11 and it is",
    "    exactly the case it exists for. A request for software rarely mentions",
    "    documentation or coordination, and somebody who wanted them will say so",
    "    when asked. This is the ONE place a line you cannot justify may be",
    "    raised at all, and it is raised as a question, never as a plan entry.",
    "",
    "If the request states no obligation, proposes no line, or raises no",
    "question, return an empty array for that key. An empty array is a real",
    "answer and is better than a filled one you cannot quote.",
  ].join("\n");
}

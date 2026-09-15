"use client";

/**
 * Station 0, as a person meets it.
 *
 * prompt/CHAINS.md §4.6 — five things happen and there is ONE human stop. So
 * this is one page with one Start button at the bottom, not a five-step wizard:
 * a wizard implies five decisions, and there is one.
 *
 * -----------------------------------------------------------------------------
 * THE COST IS ABSENT, AND THAT IS THE DOCUMENT'S INSTRUCTION
 * -----------------------------------------------------------------------------
 *
 * §13.3: *"The cost half cannot ship until §10's first row is measured. A number
 * on a button gets believed, and one invented from an unmeasured constant is
 * worse than no number at all. Ship stops first; add cost after Phase 1."* And
 * §13.5's proof row: *"cost is ABSENT, not zero, until §10 row 1 is measured."*
 *
 * `planCostBound` computes a floor and a ceiling and `api/chains/plan` returns
 * them. This page does not print either. What it prints instead is the sentence
 * saying no station has ever been measured, which is the true statement — and
 * the same absent-is-not-zero rule the chain detail page applies to a dash.
 *
 * The bound is still USED: `spend_gate` is pre-flighted against the ceiling, and
 * a refusal DOES show the number, because there the number is the reason. A
 * figure that explains a refusal is not a figure being believed.
 *
 * -----------------------------------------------------------------------------
 * TWO BUTTONS, AND ONE OF THEM SPENDS MONEY
 * -----------------------------------------------------------------------------
 *
 * §13.4: *"The stops half costs nothing to compute, so the button must not be a
 * paid call. Auto-picking the lines IS a paid call — and the two must not sit
 * behind the same control without saying so."*
 *
 *   Calculate   free · instant · callable on every edit
 *   Read it     PAID · one model call · the label says so before it is pressed
 *
 * -----------------------------------------------------------------------------
 * THE CHECKBOXES ARE ALWAYS EDITABLE, WHOEVER FILLED THEM
 * -----------------------------------------------------------------------------
 *
 * §13.4 makes template, auto-pick and checkboxes a SEQUENCE rather than
 * alternatives, and auto-pick never replaces the confirm. So a line the model
 * proposed can be unticked, and a line it did not can be ticked — with a
 * justification the person types, because §4.3 applies to them too.
 */
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { WORKFLOW_TYPES, workflowLabelKey, workflowDescKey } from "@/lib/factory/v2-model";
import { modelsFor, isClaudeModel } from "@/lib/ai/catalogue";
import {
  planNotes, orderByPhase, quoteIsInRequest, addsNothingUnread, MAX_PLAN_LINES,
} from "@/lib/factory/chain-plan";
import { appendClarifications, baseRequest } from "@/lib/factory/chain-blocks";
import { createChain, startChain, updateChainPrompt } from "./actions";

type Project = { id: string; name: string };

type PlanRow = {
  line: string; quote: string; picked: boolean; fromModel: boolean;
  /** A REQUEST. `resolveModel` is the authority -- see ModelSelect below. */
  model: string;
  /** "" | "high" | "max". Claude-only -- see EffortSelect below. */
  effort: "" | "high" | "max";
};

type PlanResponse = {
  ready?: boolean;
  coverage?: { ready: boolean; reason: string; missingFiles: string[] } | null;
  problems?: { kind: string; line?: string }[];
  notes?: { kind: string; from?: string; to?: string; line?: string }[];
  stops?: number;
  decisions?: number;
  spend?: { allowed: boolean; reason: string; headroom: number } | null;
  cost?: { floorUsd: number; ceilingUsd: number; measured: boolean } | null;
  costUnavailable?: string | null;
  error?: string;
};

type ProposeResponse = {
  /** The request AS STORED after this read — may carry a new "Found in the
   *  project" block the client had not typed. See readIt(): the textarea is
   *  synced to this, or the append would exist in the database and nowhere
   *  on screen. */
  prompt?: string;
  retrieval?: { chunkCount: number; dense: boolean };
  obligations?: { ref: string; title: string; quote: string; lines: string[] }[];
  obligationsDropped?: { quote: string; why: string }[];
  plan?: { line: string; quote: string }[];
  questions?: { ref: string; question: string; about: string; unanchored: boolean }[];
  unaddressed?: { ref: string; title: string }[];
  unclaimed?: string[];
  chargedUsd?: number;
  tokens?: number;
  error?: string;
};

/*
  THE MARKER AND ITS STRIP/APPEND FUNCTIONS NOW LIVE IN chain-blocks.ts.

  Moved there because the server route that will run retrieval has to strip and
  re-append the SAME marker a person's browser uses, or the two would drift the
  first time either side changed independently -- exactly the failure mode a
  marker check exists to prevent. Import-free, so both a client component and a
  server route can use it without a `.ts`-extension import between app code.
*/

/*
  WHICH MODELS THIS FORM MAY ASK FOR, and which it asks for unless told otherwise.

  `modelsFor` is the catalogue's own filter, so a model that cannot do text on
  this component never reaches the dropdown. The catalogue module imports
  NOTHING, which is what makes it safe to pull into a client component.

  The default is Haiku rather than `factory_v2`'s catalogue default. That is a
  deliberate divergence and worth stating: measured 2026-08-22, the component
  default is `openrouter-claude-sonnet-5` and NO `ai_settings` row exists for
  `factory_v2` at all, so every chain was quietly resolving to the most
  expensive of the three. A chain is eleven stations per line.
*/
const FACTORY_MODELS = modelsFor("factory_v2");
const DEFAULT_MODEL_ID = "openrouter-claude-haiku-4-5";

/** Extended thinking is Claude-only -- gates the Effort control next to a model id. */
function modelIsClaude(id: string): boolean {
  const m = FACTORY_MODELS.find((x) => x.id === id);
  return Boolean(m && isClaudeModel(m));
}

/**
 * The sentence a line justification puts into the request.
 *
 * THE LINE ID IS CARRIED, and the first version did not carry it. Answering the
 * two boxes produced a request reading "- yes" twice: true, attributable, and
 * useless to every station downstream. The answers block had kept its question
 * all along -- this path threw its context away and nobody noticed until a real
 * request came out hollow.
 *
 * The RAW id, not a translated name: the request is the client's document and is
 * never translated, and `documentation` is the exact token station 0's brief
 * hands the model when it lists the lines it may name.
 */
function justificationSentence(line: string, want: string): string {
  return line + ": " + want.trim();
}

/**
 * Is this too thin to be a requirement?
 *
 * A WARNING, never a refusal. "yes" is a real answer to "do you want documents?"
 * and the person meant it; it just cannot tell a station what to produce, and
 * the closing report would show it as the justification for a whole line.
 */
function tooThinToAct(want: string): boolean {
  const w = want.trim();
  if (!w) return false;
  return w.length < 12 || /^(y|n|yes|no|ok|okay|sure|yep|nope)[.!]?$/i.test(w);
}

/*
  ==============================================================================
  A ONE-CLICK DEFAULT FOR THE BACKEND QUESTION -- NOT A SILENT ONE
  ==============================================================================

  `v2-bundle.ts`, Execute's own system prompt, is explicit: "THE STACK IS THE
  REQUEST, NOT A SUGGESTION" and "SILENT SUBSTITUTION IS THE FAILURE, NOT THE
  SUBSTITUTION." A request that never mentions a backend and gets one anyway --
  because Karant's Execute prompt quietly assumed Supabase -- is exactly the
  failure that file's header spends a whole section warning about. It would also
  make "no backend needed" indistinguishable from "nobody mentioned it", which
  is the same absent-is-not-zero mistake this product spends most of its effort
  catching everywhere else, aimed at Karant's own defaults instead of a
  client's.

  So the default lives here instead: station 0 already asks the right question
  when a request is silent about persistence (measured on GIT Conf, 2026-08-24:
  Q-04 read "Is there a backend API already in place, or does the NextJS
  application need to include backend functionality?"). This offers ONE CLICK
  that fills the answer box with Karant's opinionated choice -- it does not
  submit anything. The person still presses "Add to the request" themselves, so
  the choice enters the record as something they confirmed, not something
  guessed on their behalf. `v2-bundle.ts` rule 3 ("where no stack is named,
  choose one and say which") then applies naturally, because a stack now IS
  named -- in the person's own request, not in Karant's private prompt.

  -----------------------------------------------------------------------------
  WHY A KEYWORD MATCH IS ACCEPTABLE HERE, WHEN IT IS NOT ELSEWHERE
  -----------------------------------------------------------------------------

  Every other classifier in this codebase that decides what counts as evidence
  -- `citable`, verbatim quote matching, coverage readiness -- is load-bearing:
  getting it wrong manufactures an obligation or drops real evidence. This one
  decides only whether a CONVENIENCE BUTTON is worth showing. A false negative
  costs nothing: the person still has the plain answer box and can type
  "use Supabase" themselves. A false positive is an unused button beside an
  unrelated question. Neither corrupts the request, so a short curated list is
  proportionate rather than a shortcut around a rule that matters.
*/
const BACKEND_QUESTION_HINTS = [
  "backend", "back-end", "back end", "database", "persist", "data storage",
  "store data", "server-side", "server side", "api endpoint",
  // guard-allow:no-thai-in-ui — matched against a MODEL-GENERATED question,
  // which may itself be in Thai; not a label, and never rendered on its own.
  "หลังบ้าน", "ฐานข้อมูล", "จัดเก็บข้อมูล", "เซิร์ฟเวอร์",
];

function looksLikeBackendQuestion(question: string): boolean {
  const q = question.toLowerCase();
  return BACKEND_QUESTION_HINTS.some((hint) => q.includes(hint));
}

/** English, deliberately -- CLAUDE.md: the request is never translated, and
 *  this sentence becomes part of it the moment somebody adds it. */
const SUPABASE_DEFAULT_ANSWER =
  "Use Supabase for the backend and database. This is Karant's default choice, made because the request did not name one.";

export function NewChainForm({
  projects,
  initialProjectId,
}: {
  projects: Project[];
  initialProjectId?: string;
}) {
  const t = useT();
  const router = useRouter();

  /*
    RESOLVED AGAINST THE LIST, never trusted — the same line `UploadPanel` uses
    for `/upload?project=`. An id this person cannot see is not in `projects`,
    so it selects nothing and the fallback applies; the server re-checks anyway.

    The fallback is `projects[0]`, and it is only correct when nobody named a
    project. Arriving from a project workspace WITHOUT the parameter is what
    silently pointed a chain at the alphabetically first project instead.
  */
  const [projectId, setProjectId] = useState(
    projects.find((p) => p.id === initialProjectId)?.id ?? projects[0]?.id ?? "",
  );
  const [prompt, setPrompt] = useState("");
  const [chainId, setChainId] = useState<string | null>(null);
  /* Learned when the chain is created — the form cannot work it out, because it
     lists projects across every org and the slug is only settled by the choice. */
  const [orgSlug, setOrgSlug] = useState<string | null>(null);

  const [rows, setRows] = useState<PlanRow[]>(
    WORKFLOW_TYPES.map((w) => ({
    line: w.id, quote: "", picked: false, fromModel: false, model: DEFAULT_MODEL_ID, effort: "",
  })),
  );

  /*
    ANSWERS TO STATION 0's QUESTIONS, and the two prompts that bound staleness.

    `savedPrompt` is what the ROW holds; `readPrompt` is what the last paid read
    actually extracted from. They differ the moment somebody edits, and section
    4.4 is why editing has to be possible at all -- a question a person cannot
    answer is a question that may as well not have been asked.
  */
  const [answers, setAnswers] = useState<Record<string, string>>({});
  /** Station 0's model. Separate from the lines: reading is one call, not eleven. */
  const [readModel, setReadModel] = useState(DEFAULT_MODEL_ID);
  const [readEffort, setReadEffort] = useState<"" | "high" | "max">("");
  /* What the output is called. Empty is a real answer -- 0073 stores NULL
     and the name is derived where a file is written. */
  const [outputName, setOutputName] = useState("");
  /*
    WHAT A PERSON WANTS FROM A LINE THE REQUEST DOES NOT ASK FOR.

    Ticking `documentation` against a request that never mentions documents
    used to produce `no-justification` at Calculate and nothing else -- a
    refusal naming a problem and offering no route out of it.

    Karant must not write the justification itself. A generated sentence
    would be manufactured evidence, and the closing report would later show
    it as though the request had asked. So the PERSON types what they want,
    it goes into the request in their words, and the quote is taken from
    those words -- verbatim by construction rather than by promise.
  */
  const [wants, setWants] = useState<Record<string, string>>({});
  const [savedPrompt, setSavedPrompt] = useState("");
  const [readPrompt, setReadPrompt] = useState<string | null>(null);

  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [proposal, setProposal] = useState<ProposeResponse | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  /*
    WHY THE READ'S FAILURE IS NOT `message`.

    `message` renders in a card at the very BOTTOM of the form, five sections
    below the Read button. A read that fails leaves `readPrompt` behind the
    textarea, so `stale` stays true and the banner above Start still says "read
    it again" -- which is the thing the person just did. They were told to
    retry, five sections away from the sentence saying why the retry failed.

    So the read's own failure renders under the read's own control, which is
    the same rule the Start section already follows: a refusal a person can act
    on, next to the thing it disables.
  */
  const [readError, setReadError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const [working, setWorking] = useState<"calculate" | "read" | "start" | null>(null);

  const picked = useMemo(() => rows.filter((r) => r.picked), [rows]);

  /*
    THE ORDER IS NOW A THING A PERSON SETS, so it is a thing they can get wrong.

    `rows` IS the order -- top to bottom is the sequence the chain walks -- so
    there is no second field to drift out of step with the list. `planNotes`
    reads the same phase ladder `orderByPhase` sorts by, which is why the fix
    button is guaranteed to silence the warning that offered it.

    A note is NEVER a refusal: chain-plan.ts says going backwards is "worth a
    second look", not wrong. Planning after documenting is unusual, not invalid,
    so this warns and offers -- it does not block and does not auto-correct.
  */
  const orderNotes = useMemo(
    () =>
      planNotes(picked.map((r) => r.line)).filter(
        (n): n is { kind: "goes-backwards"; from: string; to: string } =>
          n.kind === "goes-backwards",
      ),
    [picked],
  );

  /** Swap with the nearest PICKED neighbour -- stepping onto an unticked line
      would look like the button had done nothing. */
  function movePicked(line: string, dir: -1 | 1) {
    setRows((c) => {
      const idx = c.findIndex((r) => r.line === line);
      if (idx < 0) return c;
      let j = idx + dir;
      while (j >= 0 && j < c.length && !c[j].picked) j += dir;
      if (j < 0 || j >= c.length) return c;
      const next = [...c];
      next[idx] = c[j];
      next[j] = c[idx];
      return next;
    });
  }

  /** Re-order the picked lines down the phase ladder, into the slots they
      already occupy. An unticked line does not move: it is not in the plan. */
  function fixOrder() {
    setRows((c) => {
      const wanted = orderByPhase(c.filter((r) => r.picked).map((r) => r.line));
      const byLine = new Map(c.map((r) => [r.line, r]));
      let w = 0;
      return c.map((r) => (r.picked ? byLine.get(wanted[w++]) ?? r : r));
    });
  }

  /**
   * The chain row has to exist before anything can be attributed to it.
   *
   * RETURNS the slug as well as the id rather than leaving the caller to read
   * `orgSlug` from state: `setOrgSlug` does not apply within the same tick, so
   * a caller that created the chain and then read the state variable would get
   * `null` every time and navigate to the legacy URL on the one path where the
   * canonical one is certainly known.
   */
  async function ensureChain(): Promise<{ id: string; slug: string | null } | null> {
    if (chainId) return { id: chainId, slug: orgSlug };
    const result = await createChain({ projectId, prompt, outputName });
    if (!result.ok) { setMessage(result.message); return null; }
    setChainId(result.chainId);
    setOrgSlug(result.orgSlug);
    setSavedPrompt(prompt.trim());
    return { id: result.chainId, slug: result.orgSlug };
  }

  function calculate() {
    setMessage(null);
    setWorking("calculate");
    startTransition(async () => {
      try {
        const response = await fetch("/api/chains/plan", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            projectId,
            plan: picked.map((r) => ({ line: r.line, quote: r.quote })),
            /* ADVISORY on this route -- see the note in api/chains/plan. It is
               here so a bad quote surfaces at Calculate, not at Start. */
            request: prompt,
          }),
        });
        const body = (await response.json()) as PlanResponse;
        setPlan(body);
        if (body.error) setMessage(body.error);
      } catch (err) {
        setMessage(err instanceof Error ? err.message : String(err));
      } finally {
        setWorking(null);
      }
    });
  }

  function readIt() {
    setMessage(null);
    setReadError(null);
    setWorking("read");
    startTransition(async () => {
      try {
        const chain = await ensureChain();
        if (!chain) return;
        /*
          THE EDITED REQUEST IS PERSISTED BEFORE IT IS READ.

          `propose` reads the prompt from the ROW, never from this form. Without
          this, a re-read after an edit would extract obligations from the words
          the person had just replaced -- and report them as quoted verbatim.
        */
        /*
          A READ REGENERATES THE REQUEST, IT DOES NOT ADD TO IT.

          Both appended blocks are machine-managed and both are rebuilt on every
          read — the retrieved one by `propose`, the clarifications one from the
          answers this form is holding. Carrying the old copies forward let them
          accumulate and drift out of order, and a request that changes shape on
          each read can never match what was last read: the staleness warning
          then never clears, which is exactly what was reported from this form
          on 2026-09-11.

          So: strip back to the person's own words and rebuild once.

          THE GUARD MATTERS. If the form is holding NO answers — a reopened tab,
          a lost proposal — regenerating would delete a clarifications block that
          a person answered earlier and cannot retype. In that case the existing
          text is left exactly as it is. Rebuilding from nothing is not the same
          as rebuilding, and only one of the two is safe.
        */
        const lines = clarificationLines();
        const rebuilt = lines.length
          ? appendClarifications(baseRequest(prompt), lines)
          : prompt;
        if (rebuilt !== prompt) setPrompt(rebuilt);

        if (rebuilt.trim() !== savedPrompt) {
          const saved = await updateChainPrompt({ chainId: chain.id, prompt: rebuilt });
          if (!saved.ok) { setMessage(saved.message); return; }
          setSavedPrompt(rebuilt.trim());
        }
        const response = await fetch("/api/chains/propose", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            chainId: chain.id, modelId: readModel,
            ...(readEffort && modelIsClaude(readModel) ? { effort: readEffort } : {}),
          }),
        });
        const body = (await response.json()) as ProposeResponse;
        /*
          A FAILED READ MUST NOT DESTROY THE LAST GOOD ONE.

          `setProposal(body)` used to run BEFORE this check, so an error body
          replaced the successful proposal it was retrying. The panel at the
          bottom of this section is gated on `!proposal.error`, so the
          obligations, the questions and the recorded cost all VANISHED --
          taking the anchors for answers already typed with them -- because a
          re-read was refused. The refusal is about the new attempt; it says
          nothing about the read that already succeeded and was paid for.
        */
        if (body.error) { setReadError(body.error); return; }
        setReadError(null);
        setProposal(body);
        /*
          THE TEXTAREA IS SYNCED TO WHAT THE SERVER ACTUALLY READ FROM.

          `propose` may have appended a "Found in the project" block server-side
          — that is the whole point of retrieval running there rather than in
          eleven separate stations. Without this, that block exists in the row
          and never on screen, which is the literal thing that was asked for:
          seeing it appended after what was typed. And using the stale local
          `prompt` for `readPrompt` would immediately mark the read "stale" —
          comparing a value that does not match what was actually read from.
        */
        const readFrom = (body.prompt ?? prompt).trim();
        setPrompt(readFrom);
        setSavedPrompt(readFrom);
        setReadPrompt(readFrom);
        /*
          THE MODEL'S PLAN FILLS THE BOXES; IT DOES NOT REPLACE THEM.

          A line the person had already ticked keeps its own justification —
          overwriting what somebody typed with what a model produced is the
          shape of "auto-pick replaced the confirm", which §13.4 forbids.
        */
        setRows((current) =>
          current.map((r) => {
            const found = body.plan?.find((p) => p.line === r.line);
            if (!found) return r;
            if (r.picked && r.quote.trim()) return { ...r, fromModel: true };
            return { ...r, picked: true, quote: found.quote, fromModel: true };
          }),
        );
      } catch (err) {
        // Same destination as a returned error: a throw is still the read failing.
        setReadError(err instanceof Error ? err.message : String(err));
      } finally {
        setWorking(null);
      }
    });
  }

  function start() {
    setMessage(null);
    setWorking("start");
    startTransition(async () => {
      try {
        const chain = await ensureChain();
        if (!chain) return;
        /*
          A PURE TRIM CAN REACH THIS POINT WITHOUT EVER HAVING BEEN SAVED.

          `updateChainPrompt` used to run only inside `readIt()`, so the ROW
          held whatever was last (paid-)read, never whatever is on screen --
          safe while ANY edit blocked Start outright. Now a trim that adds
          nothing unread is let through without a fresh read, and without this
          the chain would run on the pre-trim row while the screen showed the
          trimmed one: an edit accepted on screen and silently dropped in
          practice, which is worse than the block it replaces.
        */
        if (prompt.trim() !== savedPrompt) {
          const saved = await updateChainPrompt({ chainId: chain.id, prompt });
          if (!saved.ok) { setMessage(saved.message); return; }
          setSavedPrompt(prompt.trim());
        }
        const result = await startChain({
          chainId: chain.id,
          /* The model travels WITH the line. `api/chains/walk` reads it back out
             of the stored plan -- it passed `modelId: null` until 2026-08-22.
             Effort rides along the same way -- ignored server-side on a row
             whose model is not Claude, so a stale choice from a model switch
             degrades rather than errors. */
          plan: picked.map((r) => ({
            line: r.line, quote: r.quote, model: r.model,
            ...(r.effort && modelIsClaude(r.model) ? { effort: r.effort } : {}),
          })),
          /* Whatever is in the box RIGHT NOW -- not what `createChain` captured
             when the row was first made. See `startChain`'s own comment for
             why that used to be the only chance a name had. */
          outputName,
        });
        if (!result.ok) { setMessage(result.message); return; }
        /*
          THE CANONICAL ADDRESS — CHAINS.md §14.

          `/chains/<id>` still resolves, by redirect, but landing somebody on a
          URL that immediately bounces means the one in their address bar, and
          the one they copy, is the legacy shape. The fallback is not dead code:
          a project whose org row could not be read returns a null slug, and
          bouncing through the redirect is better than not navigating at all.
        */
        router.push(chain.slug
          ? `/factory/${chain.slug}/chains/${result.chainId}`
          : `/chains/${result.chainId}`);
      } catch (err) {
        setMessage(err instanceof Error ? err.message : String(err));
      } finally {
        setWorking(null);
      }
    });
  }

  const canCalculate = Boolean(projectId) && picked.length > 0 && !busy;
  const canRead = Boolean(projectId) && prompt.trim().length > 0 && !busy;
  /*
    TWO DIFFERENT FACTS, AND THE FIRST VERSION REPORTED THE WRONG ONE.

    It said "the quotes below may no longer appear in it" for ANY edit. But
    "Add to the request" APPENDS -- the original words are untouched -- so every
    quote taken from the old text is still verbatim, and that sentence is simply
    false on the path a person is most likely to arrive by. It sends them to
    inspect quotes that are fine.

    What is actually wrong is that station 0 has NOT READ the new words. Nothing
    added since the last read can become an obligation, and reporting an absent
    READING as an absent OBLIGATION is the worst output this product has
    (0068 exists for that distinction). So it still blocks -- for the true
    reason, and it says which reason. That reason is about ADDITION specifically
    -- see `stale` below for the half of this that is not.
  */
  const edited = Boolean(proposal) && readPrompt !== null && readPrompt !== prompt.trim();
  /*
    A PURE TRIM IS NOT THE SAME RISK AS AN ADDITION, AND WAS BLOCKED THE SAME
    WAY -- REPORTED FROM THE FORM 2026-09-10.

    Removing noise from an already-read request tripped this exact block: any
    difference from `readPrompt` counted as "added words station 0 has not
    read", even when the person only deleted text they never wanted station 0
    to see in the first place. `addsNothingUnread` narrows the block to what
    the message actually claims -- an INSERTION can hide an obligation nobody
    has extracted; a DELETION cannot, because nothing is left for one to hide
    inside that `readPrompt` did not already contain.
  */
  const stale = edited && readPrompt !== null && !addsNothingUnread(readPrompt, prompt.trim());
  /*
    BROKEN, CHECKED INDEPENDENTLY OF WHETHER THE REQUEST WENT STALE.

    MEASURED 2026-08-24: a line's quote can stop appearing in the request
    WITHOUT the person editing anything. Re-reading replaces the "Found in the
    project" block wholesale — a fresh search does not return the same
    passages every time — and a line whose quote pointed at PREVIOUS retrieved
    evidence, not at the client's own words, is left quoting text the newest
    search no longer returns.

    `readIt()` keeps `readPrompt` and `prompt` in sync on every successful
    read, so `stale` is FALSE at exactly the moment this happens — this used
    to be checked only inside `stale && …`, so it was never seen, and Start
    stayed enabled. The person pressed it and the SERVER refused with
    `quote-not-in-request`, a message written for a person editing a plan by
    hand, not for a search that quietly returned something else.

    Attributed off `edited`, not `stale`: a TRIM that happens to delete the very
    words a line was quoting is still the person's own edit, not the search
    changing under them, and blaming the search would be the wrong-cause
    mistake this attribution exists to avoid.
  */
  const brokenQuotes = picked.filter((r) => r.quote.trim() && !quoteIsInRequest(r.quote, prompt));
  /** Broken by the person's own edit -- addition or trim, either way the
      request changed and a quote no longer resolves in it. */
  const staleQuotesBroken = edited && brokenQuotes.length > 0;
  /** Broken with NO edit in sight — evidence changed under an unmoved request. */
  const evidenceQuotesBroken = !edited && brokenQuotes.length > 0;
  /*
    ONE COMPOSER, TWO ENTRY POINTS.

    Answers to station 0`s questions and justifications for hand-picked lines
    are the same thing -- words a person added at the planning stop -- and they
    share one block. Written by two functions they would CLOBBER each other:
    the block is rewritten whole every time, so whichever ran last would erase
    the other`s work with no error and no sign on screen.
  */
  function clarificationLines(): string[] {
    const out: string[] = [];
    for (const q of proposal?.questions ?? []) {
      const a = (answers[q.ref] ?? "").trim();
      if (a) out.push("- " + q.question + " " + a);
    }
    for (const r of rows) {
      const w = (wants[r.line] ?? "").trim();
      /* The sentence goes in UNLABELLED. Prefixing it with the translated line
         name would put interface language into the REQUEST, which is the
         client`s document and is never translated. */
      if (r.picked && w) out.push("- " + justificationSentence(r.line, w));
    }
    return out;
  }

  const canApplyAnswers = clarificationLines().length > 0 && !busy;

  function applyAnswers() {
    const block = clarificationLines();
    if (!block.length) return;
    setPrompt(appendClarifications(prompt, block));
    /*
      The quote is set from the SAME string that just entered the request, so
      `validatePlan`s verbatim test passes by construction. An existing quote is
      never overwritten -- a model-proposed one is better evidence than a
      sentence written to satisfy the check.
    */
    setRows((c) =>
      c.map((r) => {
        const w = (wants[r.line] ?? "").trim();
        /* The quote is the WHOLE sentence, including the line id -- so the
           closing report shows what the justification was about, not a bare
           fragment. Still verbatim: this exact string just entered the request. */
        return r.picked && w && !r.quote.trim()
          ? { ...r, quote: justificationSentence(r.line, w) }
          : r;
      }),
    );
  }

  const canStart =
    Boolean(projectId) && picked.length > 0 && picked.every((r) => r.quote.trim())
    && !stale && brokenQuotes.length === 0 && !busy;

  return (
    <div className="space-y-6">
      {/* ------------------------------------------------------- the request */}
      <section className="k-card p-4">
        <label className="block text-sm font-semibold mb-2" htmlFor="chain-project">
          {t("chainsNew.projectLabel")}
        </label>
        <select
          id="chain-project"
          className="k-input w-full mb-4"
          value={projectId}
          disabled={Boolean(chainId)}
          onChange={(e) => setProjectId(e.target.value)}
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>

        <label className="block text-sm font-semibold mb-2" htmlFor="chain-output-name">
          {t("chainsNew.outputNameLabel")}
        </label>
        {/*
          EDITABLE THROUGH PLANNING, NOT LOCKED THE INSTANT A CHAIN ROW EXISTS.

          MEASURED 2026-08-24: `createChain` writes `output_name` exactly once,
          at whatever moment "read it" first creates the row -- and this field
          then locked, disabled, before most people have decided on a name at
          all. `startChain` now captures whatever is typed here at the moment
          Start is actually pressed, so there is no longer a single narrow
          window in which naming the output was possible.
        */}
        <input
          id="chain-output-name"
          className="k-input w-full mb-1"
          value={outputName}
          onChange={(e) => setOutputName(e.target.value)}
          placeholder={t("chainsNew.outputNamePlaceholder")}
        />
        {/* Said BEFORE it is typed. A rule a person meets as a refusal after
            pressing a button is a rule they meet twice. */}
        <p className="k-muted text-xs mb-4">{t("chainsNew.outputNameHint")}</p>

        <label className="block text-sm font-semibold mb-2" htmlFor="chain-prompt">
          {t("chainsNew.promptLabel")}
        </label>
        {/* `rows` rather than a min-height: the request is prose, and 25 LINES
            is the thing being asked for -- a pixel height only approximates it,
            and stops approximating it the moment the font changes. */}
        <textarea
          id="chain-prompt"
          rows={25}
          className="k-input w-full leading-relaxed"
          value={prompt}
          /*
            EDITABLE WHILE PLANNING. It used to lock as soon as the chain ROW
            existed -- which `readIt` creates -- so the request froze at exactly
            the moment station 0 raised questions about it.
          */
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t("chainsNew.promptPlaceholder")}
        />
        {/* Quoted from, never paraphrased. The person should know that before
            they write it — every obligation below is cut from these words. */}
        <p className="k-muted text-xs mt-2">{t("chainsNew.promptHint")}</p>
        {chainId && <p className="k-muted text-xs mt-2">{t("chainsNew.promptEditable")}</p>}
      </section>

      {/* ------------------------------------------------------ read it (paid) */}
      <section className="k-card p-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{t("chainsNew.readHeading")}</h2>
            <p className="k-muted text-xs mt-1 max-w-xl">{t("chainsNew.readLede")}</p>
          </div>
          <button type="button" className="k-btn px-4 py-2 text-sm" disabled={!canRead} onClick={readIt}>
            {working === "read" ? t("chainsNew.reading") : t("chainsNew.readButton")}
          </button>
        </div>
        {/* §13.4 — the control SAYS it costs money, before it is pressed. */}
        <div className="mt-3 flex items-center gap-3 flex-wrap">
          <span className="k-chip k-chip-stale">{t("chainsNew.readCosts")}</span>
          <ModelSelect
            value={readModel}
            onChange={setReadModel}
            disabled={busy}
            labelText={t("chainsNew.modelLabel")}
          />
          <EffortSelect
            value={readEffort}
            onChange={setReadEffort}
            disabled={busy || !modelIsClaude(readModel)}
            labelText={t("chainsNew.effortLabel")}
          />
        </div>

        {/*
          THE READ'S REFUSAL, UNDER THE READ'S OWN BUTTON.

          A person who presses this and is refused reads the reason here rather
          than at the foot of the form. Without it the only visible response to
          a failed re-read is the staleness banner five sections down, which
          says to read it again -- advice that has already been taken.
        */}
        {readError && (
          <p
            className="text-xs mt-3 px-3 py-2 rounded"
            style={{
              background: "var(--crit-bg)",
              color: "var(--crit)",
              borderLeft: "2px solid var(--crit)",
            }}
            role="alert"
          >
            {readError}
          </p>
        )}

        {proposal && !proposal.error && (
          <Proposal
            proposal={proposal}
            answers={answers}
            onAnswer={(ref, value) => setAnswers((c) => ({ ...c, [ref]: value }))}
            onApply={applyAnswers}
            canApply={canApplyAnswers}
          />
        )}
      </section>

      {/* --------------------------------------------------------- the lines */}
      <section className="k-card p-4">
        <h2 className="text-sm font-semibold mb-1">{t("chainsNew.linesHeading")}</h2>
        <p className="k-muted text-xs mb-3">{t("chainsNew.linesLede")}</p>

        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={r.line} className="border-t pt-2" style={{ borderColor: "var(--line, #e8e4dd)" }}>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={r.picked}
                  onChange={(e) =>
                    setRows((c) => c.map((x, j) => (j === i ? { ...x, picked: e.target.checked } : x)))
                  }
                />
                <span className="min-w-0">
                  {/* WHERE IT SITS IN THE SEQUENCE. Top to bottom IS the order the
                      chain walks, so the number is read off the list rather than
                      stored -- there is no second field to fall out of step. */}
                  {r.picked && (
                    <span className="k-chip k-chip-ink k-mono mr-2">
                      {picked.findIndex((p) => p.line === r.line) + 1}
                    </span>
                  )}
                  <span className="font-medium">{t(workflowLabelKey(r.line))}</span>
                  {r.fromModel && (
                    <span className="k-chip k-chip-quiet ml-2">{t("chainsNew.proposed")}</span>
                  )}
                  <span className="block k-muted text-xs">{t(workflowDescKey(r.line))}</span>
                </span>
              </label>
              {r.picked && (
                <div className="ml-6 mt-1.5">
                  <input
                    className="k-input w-full text-xs"
                    value={r.quote}
                    onChange={(e) =>
                      setRows((c) => c.map((x, j) => (j === i ? { ...x, quote: e.target.value, fromModel: false } : x)))
                    }
                    placeholder={t("chainsNew.quotePlaceholder")}
                    aria-label={t("chainsNew.quoteLabel")}
                  />
                  {/*
                    A REFUSAL THAT OFFERS A ROUTE OUT OF ITSELF.

                    Ticking a line the request does not ask for used to produce
                    `no-justification` at Calculate and nothing more -- a problem
                    named, with no way forward but to untick.

                    Karant does not write the sentence. A generated justification
                    is manufactured evidence, and the closing report would show it
                    as though the request had asked. The person writes it, it goes
                    into the request in their words, and the quote is cut from
                    those words.
                  */}
                  {!r.quote.trim() && (
                    <div
                      className="mt-1.5 p-2 rounded"
                      style={{ border: "1px solid var(--stale)" }}
                    >
                      <p className="text-xs" style={{ color: "var(--stale)" }}>
                        {t("chainsNew.lineUnjustified", { line: t(workflowLabelKey(r.line)) })}
                      </p>
                      <input
                        className="k-input w-full text-xs mt-1.5"
                        value={wants[r.line] ?? ""}
                        placeholder={t("chainsNew.wantPlaceholder")}
                        aria-label={t("chainsNew.wantPlaceholder")}
                        onChange={(e) => setWants((c) => ({ ...c, [r.line]: e.target.value }))}
                      />
                      {/* Warned, never blocked. The person may genuinely mean a
                          one-word answer, and it is their request. */}
                      {tooThinToAct(wants[r.line] ?? "") && (
                        <p className="text-xs mt-1" style={{ color: "var(--stale)" }}>
                          {t("chainsNew.wantTooThin")}
                        </p>
                      )}
                      {/*
                        A PREFILL, NOT A GENERATED JUSTIFICATION — and the
                        difference is the whole rule above.

                        The nine ISO phases are the CLIENT'S OWN folder names,
                        read from the delivery structure they already work to
                        (GIT Conf, 2026-09-11: nine numbered folders, "1.Project
                        Planning" through "9.Product Delivery"). Karant is not
                        inventing a reason to run this line; it is offering the
                        person a list they already own, INTO AN EDITABLE BOX.
                        They can cut it, reword it, or type something else, and
                        whatever stands when they press Add is what the request
                        says and what a quote is cut from. Karant never presses
                        the button, and nothing here reaches the request until
                        the person does.

                        ON `iso_documents` ONLY, since 2026-09-14. It sat on
                        `documentation`, which made that line produce the ISO
                        set whenever somebody pressed this — one line doing two
                        jobs. The nine phases have their own line now, and
                        `documentation` is back to whatever the request asks for.
                        Offering them anywhere else would be a suggestion nobody
                        asked for.
                      */}
                      {r.line === "iso_documents" && (
                        <button
                          type="button"
                          className="k-btn-ghost text-xs px-3 py-1.5 mt-1.5"
                          disabled={busy}
                          onClick={() =>
                            setWants((c) => ({ ...c, [r.line]: t("chainsNew.isoNineText") }))
                          }
                        >
                          {t("chainsNew.isoNineButton")}
                        </button>
                      )}
                      <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          className="k-btn-ghost text-xs px-3 py-1.5"
                          disabled={busy || !(wants[r.line] ?? "").trim()}
                          onClick={applyAnswers}
                        >
                          {t("chainsNew.addToRequest")}
                        </button>
                        <span className="k-muted text-xs">{t("chainsNew.orUntick")}</span>
                      </div>
                    </div>
                  )}
                  {/*
                    A TYPED QUOTE THAT IS NOT IN THE REQUEST, said HERE rather
                    than at Calculate. Same predicate the validator uses, so this
                    can never disagree with the refusal it is pre-empting.
                  */}
                  {r.quote.trim() && !quoteIsInRequest(r.quote, prompt) && (
                    <p className="text-xs mt-1" style={{ color: "var(--stale)" }}>
                      {t("chainsNew.quoteNotInRequest")}
                    </p>
                  )}
                  {/* Only for a line that will RUN. An unpicked line spends
                      nothing, so offering it a model is offering a choice with
                      no consequence. */}
                  <div className="mt-1.5 flex items-center gap-3 flex-wrap">
                    <ModelSelect
                      value={r.model}
                      onChange={(id) =>
                        setRows((c) => c.map((x, j) => (j === i ? { ...x, model: id } : x)))
                      }
                      disabled={busy}
                      labelText={t("chainsNew.modelLabel")}
                    />
                    <EffortSelect
                      value={r.effort}
                      onChange={(v) =>
                        setRows((c) => c.map((x, j) => (j === i ? { ...x, effort: v } : x)))
                      }
                      disabled={busy || !modelIsClaude(r.model)}
                      labelText={t("chainsNew.effortLabel")}
                    />
                    <span className="flex items-center gap-1">
                      <button
                        type="button"
                        className="k-btn-ghost text-xs px-2 py-1"
                        aria-label={t("chainsNew.moveUp")}
                        title={t("chainsNew.moveUp")}
                        disabled={busy || picked[0]?.line === r.line}
                        onClick={() => movePicked(r.line, -1)}
                      >
                        &uarr;
                      </button>
                      <button
                        type="button"
                        className="k-btn-ghost text-xs px-2 py-1"
                        aria-label={t("chainsNew.moveDown")}
                        title={t("chainsNew.moveDown")}
                        disabled={busy || picked[picked.length - 1]?.line === r.line}
                        onClick={() => movePicked(r.line, 1)}
                      >
                        &darr;
                      </button>
                    </span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        {/*
          THE ORDER IS WARNED ABOUT, NEVER CORRECTED BEHIND THE PERSON.

          chain-plan.ts calls a backwards step "worth a second look", not wrong
          -- planning after documenting is unusual, not invalid. So this offers
          a fix and leaves the choice; auto-sorting would overrule a decision
          somebody may have made deliberately.

          The button reads the SAME phase ladder the warning does, so pressing it
          is guaranteed to silence what prompted it. A fix that left the warning
          standing would cost the reader their trust in both.
        */}
        {orderNotes.length > 0 && (
          <div className="mt-3 flex items-start justify-between gap-3 flex-wrap">
            <p className="text-xs" style={{ color: "var(--stale)" }}>
              {t("chainsNew.orderBackwards", {
                list: orderNotes
                  .map((n) => t(workflowLabelKey(n.from)) + " → " + t(workflowLabelKey(n.to)))
                  .join(" · "),
              })}
            </p>
            <button
              type="button"
              className="k-btn-ghost text-xs px-3 py-1.5 shrink-0"
              disabled={busy}
              onClick={fixOrder}
            >
              {t("chainsNew.fixOrder")}
            </button>
          </div>
        )}
      </section>

      {/* ------------------------------------------------- calculate (free) */}
      <section className="k-card p-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-sm font-semibold">{t("chainsNew.calculateHeading")}</h2>
            <p className="k-muted text-xs mt-1">{t("chainsNew.calculateFree")}</p>
          </div>
          <button type="button" className="k-btn px-4 py-2 text-sm" disabled={!canCalculate} onClick={calculate}>
            {working === "calculate" ? t("chainsNew.calculating") : t("chainsNew.calculateButton")}
          </button>
        </div>

        {plan && <PlanVerdict plan={plan} />}
      </section>

      {/* ------------------------------------------------------ the one stop */}
      <section className="k-card p-4">
        <h2 className="text-sm font-semibold mb-1">{t("chainsNew.startHeading")}</h2>
        <p className="k-muted text-xs mb-3 max-w-2xl">{t("chainsNew.startLede")}</p>
        {/*
          A REFUSAL A PERSON CAN ACT ON, ABOVE THE CONTROL IT DISABLES — and the
          THIRD case is attributed to its real cause. Reusing `staleUnread`'s
          "the request changed" wording for `evidenceQuotesBroken` would blame
          an edit that never happened; the search changed, not the request.

          `staleQuotesBroken` is checked here TOO, not only inside `stale` --
          a pure trim clears `stale` on its own but can still be the thing that
          deleted a line's quoted evidence, and that still needs to be said.
        */}
        {(stale || staleQuotesBroken) && (
          <p className="text-xs mb-3" style={{ color: "var(--stale)" }}>
            {t(staleQuotesBroken ? "chainsNew.staleQuotes" : "chainsNew.staleUnread")}
          </p>
        )}
        {evidenceQuotesBroken && (
          <p className="text-xs mb-3" style={{ color: "var(--stale)" }}>
            {t("chainsNew.evidenceChanged")}
          </p>
        )}
        <div className="flex items-center gap-3 flex-wrap">
          <button type="button" className="k-btn px-4 py-2 text-sm" disabled={!canStart} onClick={start}>
            {working === "start" ? t("chainsNew.starting") : t("chainsNew.startButton")}
          </button>
          <Link href="/chains" className="text-xs underline k-muted">{t("chainsNew.cancel")}</Link>
        </div>
      </section>

      {message && (
        <p className="k-card p-3 text-sm" style={{ borderLeftWidth: "4px", borderLeftColor: "var(--crit)" }}>
          {message}
        </p>
      )}
    </div>
  );
}

/**
 * Which model runs a call.
 *
 * What this control sends is a REQUEST, never a wire name. `resolveModel` only
 * ever returns a model from the catalogue, so an id posted by a browser cannot
 * reach a vendor: an unrecognised one falls back to the org's `ai_settings` and
 * then to the component default.
 *
 * A HELD model is offered and DISABLED rather than hidden. CHAINS.md answers a
 * hold with "choose another model, or wait", and a person cannot choose to wait
 * for something they cannot see.
 *
 * Price rides along because section 13.1 is explicit that money leads here --
 * every ceiling in this product is USD, and across eleven stations a line the
 * gap between these three decides whether a chain fits its budget.
 */
function ModelSelect({
  value, onChange, disabled, labelText,
}: {
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  labelText: string;
}) {
  const t = useT();
  return (
    <label className="flex items-center gap-2 text-xs flex-wrap">
      <span className="k-muted shrink-0">{labelText}</span>
      <select
        className="k-select text-xs px-2 py-1"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {FACTORY_MODELS.map((m) => (
          <option key={m.id} value={m.id} disabled={m.readiness === "not_ready"}>
            {m.label}
            {m.pricing
              ? t("chainsNew.modelPrice", {
                  inPrice: m.pricing.inPerMTok, outPrice: m.pricing.outPerMTok,
                })
              : ""}
            {m.readiness === "not_ready" ? t("chainsNew.modelHeld") : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Extended thinking, for whichever model the row beside it names.
 *
 * `client.ts` maps this to `thinking.budget_tokens` -- there is no "effort"
 * parameter on the real Messages API. Disabled rather than hidden on a
 * non-Claude model, same reasoning as `ModelSelect`'s held row: a control
 * that vanishes when the model changes reads as a glitch, and disabled-with-
 * a-reason says which choice would bring it back.
 */
function EffortSelect({
  value, onChange, disabled, labelText,
}: {
  value: "" | "high" | "max";
  onChange: (v: "" | "high" | "max") => void;
  disabled?: boolean;
  labelText: string;
}) {
  const t = useT();
  return (
    <label className="flex items-center gap-2 text-xs flex-wrap">
      <span className="k-muted shrink-0">{labelText}</span>
      <select
        className="k-select text-xs px-2 py-1"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as "" | "high" | "max")}
      >
        <option value="">{t("chainsNew.effort.standard")}</option>
        <option value="high">{t("chainsNew.effort.high")}</option>
        <option value="max">{t("chainsNew.effort.max")}</option>
      </select>
    </label>
  );
}

/** What the model read out of the request. Nothing here is a decision. */
function Proposal({
  proposal, answers, onAnswer, onApply, canApply,
}: {
  proposal: ProposeResponse;
  answers: Record<string, string>;
  onAnswer: (ref: string, value: string) => void;
  onApply: () => void;
  canApply: boolean;
}) {
  const t = useT();
  const obligations = proposal.obligations ?? [];
  const questions = proposal.questions ?? [];
  const dropped = proposal.obligationsDropped ?? [];
  const unaddressed = proposal.unaddressed ?? [];

  return (
    <div className="mt-4 space-y-4">
      {/*
        THE SEARCH VERDICT, SEPARATE FROM THE BLOCK ITSELF.

        What was found is already appended into the request textarea above —
        this is a summary of it, because the block can sit past the fold of a
        long request and a person should not have to scroll to learn whether
        the search found anything at all.
      */}
      {proposal.retrieval && (
        <p className="k-muted text-xs">
          {proposal.retrieval.chunkCount > 0
            ? t("chainsNew.retrievalFound", { n: proposal.retrieval.chunkCount })
            : t("chainsNew.retrievalNone")}
        </p>
      )}

      <div>
        <h3 className="text-xs font-semibold mb-1.5">
          {t("chainsNew.obligationsHeading", { n: obligations.length })}
        </h3>
        {obligations.length === 0 ? (
          <p className="k-muted text-xs">{t("chainsNew.noObligations")}</p>
        ) : (
          <ul className="space-y-1.5">
            {obligations.map((o) => (
              <li key={o.ref} className="text-xs">
                <span className="k-mono k-muted">{o.ref}</span>{" "}
                <span className="font-medium">{o.title}</span>
                {/*
                  THE QUOTE IS REPRODUCED EXACTLY AND CARRIES ITS OWN `lang`.

                  CLAUDE.md: a quotation is never translated, and a rendered Thai
                  passage carries `lang="th"` in both interface languages so it
                  gets Sarabun rather than a fallback that drops tone marks.
                */}
                <span className="block k-muted" lang="th">&ldquo;{o.quote}&rdquo;</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* A drop is REPORTED. The count is what says the model is inventing
          rather than reading — silence here would hide exactly that. */}
      {dropped.length > 0 && (
        <p className="k-muted text-xs">
          {t("chainsNew.obligationsDropped", { n: dropped.length })}
        </p>
      )}

      {unaddressed.length > 0 && (
        <p className="text-xs" style={{ color: "var(--stale)" }}>
          {t("chainsNew.unaddressed", {
            list: unaddressed.map((u) => u.title).join(" · "),
          })}
        </p>
      )}

      <div>
        <h3 className="text-xs font-semibold mb-1.5">
          {t("chainsNew.questionsHeading", { n: questions.length })}
        </h3>
        {questions.length === 0 ? (
          <p className="k-muted text-xs">{t("chainsNew.noQuestions")}</p>
        ) : (
          <ul className="space-y-1.5">
            {questions.map((q) => (
              <li key={q.ref} className="text-xs">
                <span className="k-mono k-muted">{q.ref}</span> {q.question}
                {/* An anchored question shows the words that prompted it. An
                    unanchored one shows nothing rather than an invented quote —
                    it is about what the request does NOT say, which is often the
                    more useful kind. */}
                {q.about
                  ? <span className="block k-muted" lang="th">&ldquo;{q.about}&rdquo;</span>
                  : <span className="k-chip k-chip-quiet ml-2">{t("chainsNew.unanchored")}</span>}
                {/*
                  THE ANSWER GOES INTO THE REQUEST, NOT BESIDE IT.

                  Section 4.2 refuses any obligation not quoted verbatim from the
                  request, so an answer stored anywhere else could never BECOME
                  one. A person would be answering into a void: the stations
                  would owe it nothing and the closing report could not say it
                  had been honoured.
                */}
                <input
                  className="k-input w-full mt-1.5 text-xs"
                  value={answers[q.ref] ?? ""}
                  placeholder={t("chainsNew.answerPlaceholder")}
                  aria-label={t("chainsNew.answerPlaceholder")}
                  onChange={(e) => onAnswer(q.ref, e.target.value)}
                />
                {/*
                  FILLS THE BOX. DOES NOT SUBMIT IT.

                  The person still presses "Add to the request" themselves --
                  this button only saves them typing the sentence, it does not
                  skip the confirm. Shown only while the box is empty: once
                  something is typed, a second suggestion competing with it is
                  noise, not help.
                */}
                {looksLikeBackendQuestion(q.question) && !(answers[q.ref] ?? "").trim() && (
                  <button
                    type="button"
                    className="k-btn-ghost text-xs px-2 py-1 mt-1"
                    onClick={() => onAnswer(q.ref, SUPABASE_DEFAULT_ANSWER)}
                  >
                    {t("chainsNew.useSupabaseDefault")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/*
        ANSWERING IS NEVER REQUIRED. 0067: a chain may legitimately start with
        questions outstanding, and the closing report exists to say so. This
        control adds words to the request; it does not gate anything.
      */}
      {questions.length > 0 && (
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            className="k-btn-ghost text-xs px-3 py-1.5"
            disabled={!canApply}
            onClick={onApply}
          >
            {t("chainsNew.answerApply")}
          </button>
          <span className="k-muted text-xs">{t("chainsNew.answerHint")}</span>
        </div>
      )}

      <p className="k-muted text-xs">
        {t("chainsNew.proposalCost", {
          usd: (proposal.chargedUsd ?? 0).toFixed(4),
          tokens: (proposal.tokens ?? 0).toLocaleString("en-GB"),
        })}
      </p>
    </div>
  );
}

/** The free half: exact stops, and a cost that is absent rather than zero. */
function PlanVerdict({ plan }: { plan: PlanResponse }) {
  const t = useT();
  const problems = plan.problems ?? [];
  const notes = plan.notes ?? [];

  return (
    <div className="mt-4 space-y-3">
      {/* EXACT, and the only number on this page that is. */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="k-chip k-chip-crit k-mono">
          {t("chainsNew.stops", { n: plan.stops ?? 0 })}
        </span>
        <span className="k-chip k-chip-quiet k-mono">
          {t("chainsNew.decisions", { n: plan.decisions ?? 0 })}
        </span>
      </div>

      {/*
        THE COST IS NOT PRINTED. §13.3 and §13.5 both say so, and the sentence
        below is what goes in its place. `planCostBound` returns a floor and a
        ceiling; both are honest as BOUNDS and neither is a price, and a number
        beside an exact stop count would be read as one.
      */}
      <p className="k-muted text-xs">{t("chainsNew.costAbsent")}</p>

      {/* Except in a refusal, where the number IS the reason. */}
      {plan.spend && !plan.spend.allowed && (
        <p className="text-xs" style={{ color: "var(--crit)" }}>
          {t("chainsNew.spendRefused", {
            reason: plan.spend.reason,
            headroom: Number(plan.spend.headroom ?? 0).toFixed(2),
          })}
        </p>
      )}

      {/* §4.1 — the gate's verdict travels to the person, and names the file. */}
      {plan.coverage && !plan.coverage.ready && (
        <p className="text-xs" style={{ color: "var(--stale)" }}>
          {t("chainsNew.coverageNotReady", {
            reason: plan.coverage.reason,
            files: (plan.coverage.missingFiles ?? []).join(", ") || "—",
          })}
        </p>
      )}

      {/*
        THE KIND IS A DISCRIMINANT, NOT A SENTENCE.

        This printed `no-justification: documentation` at a person -- the literal
        union tag out of chain-plan.ts, and the line id rather than its name.
        CLAUDE.md's rule is that a data value is not a label and carries a
        `labelKey` beside it; the kinds are that vocabulary and they had none.

        An UNLISTED kind still prints raw, deliberately: a new problem type is a
        change in chain-plan.ts, and inventing wording for it would hide that.
      */}
      {problems.length > 0 && (
        <p className="text-xs" style={{ color: "var(--crit)" }}>
          {t("chainsNew.planProblems", {
            list: problems
              .map((p) => {
                const named = p.line ? t(workflowLabelKey(p.line)) : "";
                switch (p.kind) {
                  case "no-justification":
                    return t("chainsNew.problem.noJustification", { line: named });
                  case "quote-not-in-request":
                    return t("chainsNew.problem.quoteNotInRequest", { line: named });
                  case "unknown-line":
                    return t("chainsNew.problem.unknownLine", { line: p.line ?? "" });
                  case "duplicate-line":
                    return t("chainsNew.problem.duplicateLine", { line: named });
                  case "empty-plan":
                    return t("chainsNew.problem.emptyPlan");
                  case "too-long":
                    return t("chainsNew.problem.tooLong", { max: MAX_PLAN_LINES });
                  default:
                    return p.line ? `${p.kind}: ${p.line}` : p.kind;
                }
              })
              .join(" · "),
          })}
        </p>
      )}

      {/* Notes inform; problems block. Separate types, separate rendering — a
          note that looked like a refusal would be routed around. */}
      {notes.length > 0 && (
        <p className="k-muted text-xs">
          {t("chainsNew.planNotes", {
            list: notes
              .map((n) => (n.from && n.to ? `${n.from} → ${n.to}` : n.line ?? n.kind))
              .join(" · "),
          })}
        </p>
      )}
    </div>
  );
}

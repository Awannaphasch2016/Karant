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
import { createChain, startChain } from "./actions";

type Project = { id: string; name: string };

type PlanRow = { line: string; quote: string; picked: boolean; fromModel: boolean };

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

export function NewChainForm({ projects }: { projects: Project[] }) {
  const t = useT();
  const router = useRouter();

  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [prompt, setPrompt] = useState("");
  const [chainId, setChainId] = useState<string | null>(null);
  /* Learned when the chain is created — the form cannot work it out, because it
     lists projects across every org and the slug is only settled by the choice. */
  const [orgSlug, setOrgSlug] = useState<string | null>(null);

  const [rows, setRows] = useState<PlanRow[]>(
    WORKFLOW_TYPES.map((w) => ({ line: w.id, quote: "", picked: false, fromModel: false })),
  );

  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [proposal, setProposal] = useState<ProposeResponse | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const [working, setWorking] = useState<"calculate" | "read" | "start" | null>(null);

  const picked = useMemo(() => rows.filter((r) => r.picked), [rows]);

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
    const result = await createChain({ projectId, prompt });
    if (!result.ok) { setMessage(result.message); return null; }
    setChainId(result.chainId);
    setOrgSlug(result.orgSlug);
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
    setWorking("read");
    startTransition(async () => {
      try {
        const chain = await ensureChain();
        if (!chain) return;
        const response = await fetch("/api/chains/propose", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chainId: chain.id }),
        });
        const body = (await response.json()) as ProposeResponse;
        setProposal(body);
        if (body.error) { setMessage(body.error); return; }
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
        setMessage(err instanceof Error ? err.message : String(err));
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
        const result = await startChain({
          chainId: chain.id,
          plan: picked.map((r) => ({ line: r.line, quote: r.quote })),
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
  const canStart =
    Boolean(projectId) && picked.length > 0 && picked.every((r) => r.quote.trim()) && !busy;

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

        <label className="block text-sm font-semibold mb-2" htmlFor="chain-prompt">
          {t("chainsNew.promptLabel")}
        </label>
        <textarea
          id="chain-prompt"
          className="k-input w-full min-h-32"
          value={prompt}
          disabled={Boolean(chainId)}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t("chainsNew.promptPlaceholder")}
        />
        {/* Quoted from, never paraphrased. The person should know that before
            they write it — every obligation below is cut from these words. */}
        <p className="k-muted text-xs mt-2">{t("chainsNew.promptHint")}</p>
        {chainId && <p className="k-muted text-xs mt-2">{t("chainsNew.promptLocked")}</p>}
      </section>

      {/* ------------------------------------------------------ read it (paid) */}
      <section className="k-card p-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{t("chainsNew.readHeading")}</h2>
            <p className="k-muted text-xs mt-1 max-w-xl">{t("chainsNew.readLede")}</p>
          </div>
          <button type="button" className="k-btn" disabled={!canRead} onClick={readIt}>
            {working === "read" ? t("chainsNew.reading") : t("chainsNew.readButton")}
          </button>
        </div>
        {/* §13.4 — the control SAYS it costs money, before it is pressed. */}
        <p className="k-chip k-chip-stale mt-3 inline-block">{t("chainsNew.readCosts")}</p>

        {proposal && !proposal.error && <Proposal proposal={proposal} />}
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
                  {!r.quote.trim() && (
                    <p className="k-muted text-xs mt-1">{t("chainsNew.quoteRequired")}</p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------- calculate (free) */}
      <section className="k-card p-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-sm font-semibold">{t("chainsNew.calculateHeading")}</h2>
            <p className="k-muted text-xs mt-1">{t("chainsNew.calculateFree")}</p>
          </div>
          <button type="button" className="k-btn" disabled={!canCalculate} onClick={calculate}>
            {working === "calculate" ? t("chainsNew.calculating") : t("chainsNew.calculateButton")}
          </button>
        </div>

        {plan && <PlanVerdict plan={plan} />}
      </section>

      {/* ------------------------------------------------------ the one stop */}
      <section className="k-card p-4">
        <h2 className="text-sm font-semibold mb-1">{t("chainsNew.startHeading")}</h2>
        <p className="k-muted text-xs mb-3 max-w-2xl">{t("chainsNew.startLede")}</p>
        <div className="flex items-center gap-3 flex-wrap">
          <button type="button" className="k-btn k-btn-primary" disabled={!canStart} onClick={start}>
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

/** What the model read out of the request. Nothing here is a decision. */
function Proposal({ proposal }: { proposal: ProposeResponse }) {
  const t = useT();
  const obligations = proposal.obligations ?? [];
  const questions = proposal.questions ?? [];
  const dropped = proposal.obligationsDropped ?? [];
  const unaddressed = proposal.unaddressed ?? [];

  return (
    <div className="mt-4 space-y-4">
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
              </li>
            ))}
          </ul>
        )}
      </div>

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

      {problems.length > 0 && (
        <p className="text-xs" style={{ color: "var(--crit)" }}>
          {t("chainsNew.planProblems", {
            list: problems.map((p) => (p.line ? `${p.kind}: ${p.line}` : p.kind)).join(" · "),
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

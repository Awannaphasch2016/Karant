"use client";

import { useState, useTransition, useRef, useEffect } from "react";
import Link from "next/link";
import { InfoPopover } from "@/components/InfoPopover";
import { chipsFor } from "@/lib/answer/chips";
import { ask, exportAnswer, type AskResult } from "./ask-action";
import { buildBlueprint } from "./blueprint-action";
import { buildSprintPlan } from "./sprint-action";
import { readAttachment } from "./attach-action";

/*
  THE ONLY THAI LITERAL IN `src/`, and it is deliberate.

  `no-thai-in-ui` exists because a Thai string here is almost always a
  translated interface label that slipped back in — real Thai content arrives
  from the database at runtime. This is neither: it is the product's own
  wordmark, a proper noun, and no table holds it or ever will. The interface
  around it stays English, and it carries `lang="th"` at the element so it
  renders through Sarabun's Thai subset like any quoted passage.

  Requested 2026-08-03. If a second Thai literal ever wants this exemption, the
  answer is almost certainly no.
*/
const WORDMARK_TH = "ถาม การันต์"; // guard-allow:no-thai-in-ui — the product name, not a label

/**
 * The question box, as a conversation.
 *
 * ---------------------------------------------------------------------------
 * WHY A THREAD, AND WHAT IT MUST NOT BORROW FROM ONE
 * ---------------------------------------------------------------------------
 *
 * One question and one answer made every question look like the first. A thread
 * keeps earlier answers AND their citations on screen while the next is asked,
 * which matters more here than in a general chat: the thing usually being
 * compared is which document two answers rested on.
 *
 * What it does not borrow is the convention that the newest message is the only
 * one that matters. Every turn keeps its own citations, its own discarded
 * quotations and its own export, because provenance belongs to an answer and
 * not to a session.
 *
 * ---------------------------------------------------------------------------
 * WHY AN UNSUPPORTED SENTENCE IS SHOWN RATHER THAN HIDDEN
 * ---------------------------------------------------------------------------
 *
 * Chosen with the user from four options: leave it unmarked, MARK it, strip it,
 * or refuse the whole answer. Marking won because the other three each lie in
 * their own way — unmarked lets a reader assume everything is sourced,
 * stripping produces a fluent answer with an invisible hole, and refusing
 * discards a good answer over one framing sentence.
 *
 * ---------------------------------------------------------------------------
 * THE MISSING-DOCUMENT WARNING SITS ABOVE THE COMPOSER
 * ---------------------------------------------------------------------------
 *
 * When the gate refuses because a document was never uploaded, that refusal is
 * the most valuable output this product has. In a scrolling thread it would
 * leave the viewport the moment the next question is typed — so it is lifted
 * out of the thread and pinned directly above the input, where the next
 * question is being composed.
 */

const SENTENCE_SPLIT = /(?<=[.!?])\s+|\n+/;

/** Matches `answer.ts`'s own splitter, so what is marked is what was measured. */
function sentences(prose: string): string[] {
  return prose.split(SENTENCE_SPLIT).map((s) => s.trim()).filter(Boolean);
}

function UnsupportedInfo() {
  return (
    <InfoPopover title="What “unsupported” means" ariaLabel="Why a sentence is marked unsupported">
      <p>
        Every factual sentence should rest on a passage quoted verbatim from one of your files. A
        sentence is marked when no such quotation survived checking.
      </p>
      <p className="mt-2">That happens for three quite different reasons:</p>
      <ul className="mt-1 list-disc pl-4 space-y-1">
        <li>
          <strong>It is framing, not a claim</strong> — a heading, or “Here are the results:”.
          Nothing to support.
        </li>
        <li>
          <strong>It paraphrases</strong> rather than quoting. The underlying passage may be
          perfectly good; the sentence simply is not a quotation of it.
        </li>
        <li>
          <strong>Its quotation was refused</strong> — the span was not in the retrieved passages,
          or it came from a scanned page, which may inform an answer and may never be quoted.
        </li>
      </ul>
      <p className="mt-2">
        A marked sentence is not necessarily false. It is one this system cannot prove, and it is
        shown as such rather than removed.
      </p>
    </InfoPopover>
  );
}

export type AskModels = {
  resolvedId: string | null;
  resolvedLabel: string;
  resolvedApiName: string;
  held: boolean;
  holdReason: string | null;
  options: { id: string; label: string; apiName: string }[];
};

type Project = { id: string; name: string; client: string | null; docTypes: string[] };
type Turn = { question: string; result: AskResult };

function Answer({
  turn,
  projects,
  selected,
}: {
  turn: Turn;
  projects: Project[];
  selected: string[];
}) {
  const r = turn.result;

  if (r.kind === "error") {
    return <p className="text-sm" style={{ color: "var(--crit)" }}>{r.message}</p>;
  }

  if (r.kind === "pending") {
    return (
      <>
        <p className="font-semibold text-sm">Still indexing</p>
        <p className="text-sm mt-1">{r.sentence}</p>
      </>
    );
  }

  if (r.kind === "absent") {
    return (
      <div style={{ borderLeft: "4px solid var(--crit)", paddingLeft: "0.75rem" }}>
        <p className="font-bold text-sm" style={{ color: "var(--crit)" }}>
          A document you need has not been uploaded
        </p>
        <p className="text-sm mt-1">{r.sentence}</p>
        {r.missingFiles.length > 0 && (
          <ul className="mt-2 space-y-1">
            {r.missingFiles.map((f) => (
              <li key={f} className="text-sm flex items-center gap-2">
                <span className="k-chip k-chip-crit">missing</span>
                <span lang="th" className="font-semibold">{f}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs k-muted mt-2">
          This is not a failure to find an answer. Reporting the absence of a clause as the absence
          of an obligation is the worst thing this product could do.
        </p>
      </div>
    );
  }

  if (r.kind === "silent") {
    return (
      <>
        <p className="font-semibold text-sm">The documents are silent on this</p>
        <p className="text-sm mt-1">{r.sentence}</p>
        <p className="text-xs k-muted mt-1">
          {r.evidenceCount} passage(s) were searched
          {r.attachmentsUsed > 0 && `, including ${r.attachmentsUsed} file(s) you attached`}.
        </p>
        {r.dropped.length > 0 && (
          <details className="text-xs k-muted mt-2">
            <summary className="cursor-pointer">
              {r.dropped.length} quotation(s) were checked and discarded — see why
            </summary>
            <ul className="mt-1 space-y-0.5">
              {r.dropped.map((d, i) => (
                <li key={i}><span className="k-mono">{d.reason}</span> — {d.detail}</li>
              ))}
            </ul>
          </details>
        )}
      </>
    );
  }

  const uncited = new Set(r.uncited);

  return (
    <div className="space-y-3">
      {/*
        AN ANSWER THAT ONLY EXISTS BECAUSE THE CONTRACT WAS SWITCHED OFF SAYS SO.

        Demo mode relaxes the coverage gate and the no-surviving-citation rule.
        Both refusals are the product working, so an answer produced in spite of
        them is not evidence of anything and must never be screenshotted as if
        it were.
      */}
      {(r.demoRelaxed?.length ?? 0) > 0 && (
        <div
          className="text-xs"
          style={{ border: "1px solid var(--crit)", color: "var(--crit)", borderRadius: 6, padding: "0.5rem 0.6rem" }}
        >
          <strong>Demo mode — this is not a grounded answer.</strong>
          <ul className="list-disc pl-4 mt-1">
            {r.demoRelaxed!.map((d, i) => <li key={i}>Overridden: {d}</li>)}
          </ul>
        </div>
      )}
      {uncited.size > 0 && (
        <p className="text-sm k-muted flex items-center gap-1.5 flex-wrap">
          <span className="k-chip k-chip-stale">unsupported</span>
          <span>
            {uncited.size === 1 ? "1 sentence is" : `${uncited.size} sentences are`} not backed by a
            quotation.
          </span>
          <UnsupportedInfo />
        </p>
      )}

      <div className="space-y-1.5">
        {sentences(r.prose).map((s, i) =>
          uncited.has(s) ? (
            <p
              key={i}
              lang="th"
              className="text-sm k-muted"
              style={{ borderLeft: "3px solid var(--stale, #c9a227)", paddingLeft: "0.6rem" }}
              title="Not backed by a quotation from your documents"
            >
              {s}
            </p>
          ) : (
            <p key={i} lang="th" className="text-sm">{s}</p>
          ),
        )}
      </div>

      <div>
        <h3 className="font-semibold text-sm flex items-center gap-1.5">
          Where this comes from
          <InfoPopover title="How precise these citations are" ariaLabel="Citation precision">
            <p>
              {r.citationSource === "native"
                ? "The model returned character positions, so a citation can be highlighted exactly on the page."
                : "This route does not return character positions, so a citation resolves to a passage rather than to exact characters. The quoted text is still checked against your documents word for word — an invented quotation is discarded."}
            </p>
          </InfoPopover>
        </h3>
        <ul className="mt-1.5 space-y-2">
          {r.citations.map((c, i) => (
            <li key={i} className="text-sm">
              {/*
                AN ATTACHED FILE GETS NO LINK, because there is no indexed
                document behind it to open — and it is labelled, because a reader
                must be able to tell a quotation from their own attached copy
                apart from one their colleagues can also open. Same quote, very
                different standing.
              */}
              {c.attached ? (
                <>
                  <span lang="th" className="font-semibold">{c.filename}</span>
                  <span className="k-chip k-chip-quiet ml-1.5">attached by you</span>
                </>
              ) : (
                <Link
                  href={`/sources/${c.documentId}?chunk=${c.chunkId}&q=${encodeURIComponent(c.quote)}`}
                  className="underline"
                  lang="th"
                >
                  {c.filename}
                </Link>
              )}
              {c.page !== null && <span className="k-muted"> · page {c.page + 1}</span>}
              <blockquote className="mt-0.5 border-l-2 pl-2" lang="th">{c.quote}</blockquote>
            </li>
          ))}
          {r.citations.length === 0 && (
            <li className="text-sm k-muted">No quotation survived checking.</li>
          )}
        </ul>
      </div>

      {r.dropped.length > 0 && (
        <details className="text-xs k-muted">
          <summary className="cursor-pointer">{r.dropped.length} citation(s) were discarded</summary>
          <ul className="mt-1 space-y-0.5">
            {r.dropped.map((d, i) => (
              <li key={i}><span className="k-mono">{d.reason}</span> — {d.detail}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="flex items-center gap-3 flex-wrap">
        <button
          type="button"
          className="k-btn-ghost text-xs px-2.5 py-1"
          onClick={async () => {
            const md = await exportAnswer({
              question: turn.question,
              prose: r.prose,
              citations: r.citations,
              uncited: r.uncited,
              dropped: r.dropped,
              modelLabel: r.modelLabel,
              modelApiName: r.modelApiName,
              citationSource: r.citationSource,
              projects: projects
                .filter((p) => selected.includes(p.id))
                .map((p) => ({ id: p.id, name: p.name })),
              evidenceCount: r.evidenceCount,
            });
            const url = URL.createObjectURL(new Blob([md], { type: "text/markdown;charset=utf-8" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = "karant-answer.md";
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          Download with provenance
        </button>
        <span className="text-xs k-muted">
          {r.evidenceCount} passage(s) · {r.modelLabel}
          {r.modelApiName ? ` (${r.modelApiName})` : ""}
          {r.usd != null && ` · $${r.usd.toFixed(4)}`}
        </span>
      </div>
    </div>
  );
}

export function AskForm({
  projects,
  models,
  demoAllowed,
}: {
  projects: Project[];
  models: AskModels;
  /** Decided by the SERVER. The toggle is not drawn at all when false. */
  demoAllowed: boolean;
}) {
  const [demo, setDemo] = useState(false);
  const [selected, setSelected] = useState<string[]>(projects.length ? [projects[0].id] : []);
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [modelOverride, setModelOverride] = useState<string | null>(null);
  const [showChips, setShowChips] = useState(false);
  const [showScope, setShowScope] = useState(true);
  const [scopeFilter, setScopeFilter] = useState("");
  const [planning, setPlanning] = useState(false);
  const [sprinting, setSprinting] = useState(false);
  /*
    ENGLISH BY DEFAULT, and that is a decision rather than an oversight: the
    whole interface is English, and a live run answering entirely in Thai to a
    Thai question is why the prompt states the rule twice. The reader can change
    it; quotations are never translated whichever they pick.
  */
  const [language, setLanguage] = useState<"en" | "th" | "auto">("en");
  /*
    ATTACHMENTS LIVE IN COMPONENT STATE AND NOWHERE ELSE.

    Nothing is written to storage, to `documents`, or to `chunks` — a file
    attached to a question is one person's reference copy for one question, and
    persisting it would create a document with no ingest, no classification, no
    pre-upload scan and no RLS policy. Closing the tab is meant to lose them.
  */
  const [attachments, setAttachments] = useState<
    { name: string; text: string; kept: number; chars: number; truncated: boolean }[]
  >([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [planNote, setPlanNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  /*
    SCOPE AT TWENTY PROJECTS, not four.

    A flat chip row is the right control for a handful and the wrong one for a
    long list: it wraps into a wall, it cannot be searched, and it shows no sign
    of the single rule that governs it — that a search may not cross clients.

    So: filter by name, group by client, and derive which client is currently
    "active" from the selection itself rather than storing it. Deriving it means
    the two can never disagree, which a second piece of state would eventually
    let them do.
  */
  const filtered = projects.filter((p) =>
    scopeFilter.trim() === ""
      ? true
      : `${p.name} ${p.client ?? ""}`.toLowerCase().includes(scopeFilter.trim().toLowerCase()),
  );

  const activeClient =
    projects.find((p) => selected.includes(p.id))?.client ?? null;

  const groupedProjects = [...filtered.reduce((m, p) => {
    const key = p.client ?? "—";
    return m.set(key, [...(m.get(key) ?? []), p]);
  }, new Map<string, typeof projects>())]
    /* The client you are searching sorts first; it is the one you are working in. */
    .sort((a, b) => (a[0] === activeClient ? -1 : b[0] === activeClient ? 1 : a[0].localeCompare(b[0])));

  const selectedNames = projects.filter((p) => selected.includes(p.id)).map((p) => p.name);

  /** Above this many projects the chip row stops being readable and gains a filter. */
  const FILTER_FROM = 8;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns.length, pending]);

  function submit() {
    const q = question.trim();
    if (!q || pending) return;
    setQuestion("");
    start(async () => {
      const result = await ask(
        selected, q, modelOverride, demo, language,
        attachments.map((a) => ({ name: a.name, text: a.text })),
      );
      setTurns((t) => [...t, { question: q, result }]);
    });
  }

  const scopedTypes = (() => {
    const tally = new Map<string, number>();
    for (const p of projects) {
      if (!selected.includes(p.id)) continue;
      p.docTypes.forEach((t, i) => tally.set(t, (tally.get(t) ?? 0) + (p.docTypes.length - i)));
    }
    return [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  })();
  const chips = chipsFor(scopedTypes);

  /*
    The most recent refusal that names a missing document, lifted out of the
    thread so it survives the next question being typed.
  */
  const missing = [...turns].reverse().find((t) => t.result.kind === "absent");
  const missingFiles = missing && missing.result.kind === "absent" ? missing.result.missingFiles : [];

  /*
    THE COMPOSER SITS ON THE FLOOR OF THE SCREEN, not 140px above it.

    This column fills the viewport and the thread inside it takes `flex-1`, so
    the composer is pushed to the bottom whether the thread is empty or long.
    The previous `100vh - 13rem` subtracted app chrome that does not exist on
    desktop — the sidebar is a flex sibling, not a header — which left the box
    floating in the middle of empty space.

    `dvh`, not `vh`: on a mobile browser `vh` is the tallest the viewport can
    ever be, so a `vh`-sized column puts its last row under the address bar. And
    only from `md:` up, because below that the layout stacks and the sidebar
    takes real vertical space no constant can predict.
  */
  return (
    <div className="flex flex-col md:min-h-[calc(100dvh-4rem)]">
      {/*
        ---- title row -----------------------------------------------------
        The heading lives here rather than in the page so Demo Mode can sit
        beside it. It belongs at the top: it changes what every answer below is
        worth, and a switch with that reach reads as an afterthought down in the
        composer next to the model picker.
      */}
      <div className="flex items-baseline gap-3 flex-wrap mb-1">
        <h1 className="text-xl sm:text-2xl font-bold">
          Ask KarantAI{" "}
          <span lang="th" className="k-muted font-normal text-base align-middle">
            {WORDMARK_TH}
          </span>
        </h1>

        {demoAllowed && (
          <label
            className="text-xs flex items-center gap-1.5"
            style={demo ? { color: "var(--crit)", fontWeight: 600 } : undefined}
          >
            <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
            Demo Mode
            <InfoPopover title="What Demo Mode does" ariaLabel="What Demo Mode does">
              <p>
                Normally this product refuses in two situations, and both refusals are the point:
                when a document that would answer was never uploaded, and when no quotation in the
                answer could be verified against your files.
              </p>
              <p className="mt-2">
                Demo Mode switches off <strong>those two refusals only</strong>. Retrieval still
                runs, quotations are still checked, and an invented quote is still discarded — you
                lose the refusal, not the checking.
              </p>
              <p className="mt-2">
                It exists because a product whose best output is “that document was never uploaded”
                is hard to demonstrate. Any answer produced this way is marked in red and is{" "}
                <strong>not evidence of anything</strong>.
              </p>
              <p className="mt-2">
                It is unavailable in production — and the server checks its own environment, so the
                toggle cannot grant it.
              </p>
            </InfoPopover>
          </label>
        )}
      </div>
      <p className="text-sm k-muted mb-6">
        Answers quote your documents and link to the page they came from — or name the file that is
        missing.
      </p>

      {/* ---- scope, collapsible so it stops competing with the thread ------ */}
      <div className="mb-3">
        <button
          type="button"
          className="text-sm font-semibold flex items-center gap-1.5 text-left"
          onClick={() => setShowScope((v) => !v)}
          aria-expanded={showScope}
        >
          {/*
            NAMES THE SELECTION, not just its size. "Searching 1 of 4" is fine at
            four projects and useless at twenty — the one thing you need from a
            collapsed scope is WHICH documents the next answer will rest on, and a
            count cannot tell you that.
          */}
          <span>
            Searching{" "}
            <span lang="th">{selectedNames[0] ?? "nothing"}</span>
            {selectedNames.length > 1 && ` +${selectedNames.length - 1}`}
            <span className="k-muted font-normal"> of {projects.length}</span>
          </span>
          <span className="k-muted text-xs font-normal">{showScope ? "hide" : "change"}</span>
        </button>

        {showScope && (
          <div className="mt-2">
            {/*
              THE FILTER APPEARS ONLY WHEN IT EARNS ITS ROW. Below the threshold
              a search box is one more thing to read on a list you can already
              see whole.
            */}
            {projects.length > FILTER_FROM && (
              <input
                type="search"
                value={scopeFilter}
                onChange={(e) => setScopeFilter(e.target.value)}
                placeholder="Filter projects…"
                aria-label="Filter projects by name or client"
                className="k-select px-3 py-1.5 text-sm mb-2"
                style={{ minWidth: "14rem" }}
                spellCheck={false}
                /* Project names are Thai; the filter box has to render them. */
                lang="th"
              />
            )}

            {/*
              GROUPED BY CLIENT, BECAUSE THE DATABASE REFUSES A MIXED-CLIENT
              SEARCH.

              That rule used to be a sentence under the chips, which meant the
              only way to learn it was to break it: pick two clients, get an
              error back from `karant_search`. Grouping makes it structural — once
              a client is chosen the others are disabled and say why, so the
              constraint is visible before the click rather than explained after
              it. The refusal in the database does not move; this stops people
              walking into it.
            */}
            {groupedProjects.map(([client, group]) => {
              const locked = activeClient !== null && client !== activeClient;
              const allOn = group.every((p) => selected.includes(p.id));
              return (
                <div key={client} className="mb-2">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-semibold k-muted">{client}</span>
                    {!locked && group.length > 1 && (
                      <button
                        type="button"
                        className="k-btn-ghost text-[11px] px-1.5 py-0.5"
                        onClick={() =>
                          setSelected((s) =>
                            allOn
                              ? s.filter((x) => !group.some((p) => p.id === x))
                              : [...new Set([...s, ...group.map((p) => p.id)])],
                          )
                        }
                      >
                        {allOn ? "clear" : `all ${group.length}`}
                      </button>
                    )}
                    {locked && (
                      <span className="text-[11px] k-muted">
                        another client is selected
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {group.map((p) => {
                      const on = selected.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={locked}
                          title={locked ? "Clear the other client's selection first" : undefined}
                          onClick={() =>
                            setSelected((s) => (on ? s.filter((x) => x !== p.id) : [...s, p.id]))
                          }
                          className={on ? "k-chip k-chip-ink" : "k-chip k-chip-quiet"}
                          style={locked ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
                        >
                          <span lang="th">{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {groupedProjects.length === 0 && (
              <p className="text-xs k-muted">No project matches that filter.</p>
            )}

            <p className="text-xs k-muted mt-1">
              Several projects at once, provided they belong to the same client. The database
              refuses a mixed-client search rather than returning half of it.
            </p>
          </div>
        )}
      </div>

      {/* ---- the thread ---------------------------------------------------- */}
      <div className="flex-1 space-y-4 pb-4">
        {/*
          NOT a restatement of the subtitle above it, which is what this used to
          be. The heading already promises citation; the useful thing to say in
          the empty thread is the part people do not expect — that "the documents
          do not say" is a real answer here, and a different one from "nobody
          uploaded the file that would say".
        */}
        {turns.length === 0 && !pending && (
          <p className="text-sm k-muted">
            Ask in Thai or English. You will get one of three replies: what the documents state, that
            they are silent on it, or the name of the file that was never uploaded.
          </p>
        )}

        {turns.map((t, i) => (
          <div key={i} className="space-y-2">
            <div className="flex justify-end">
              <p className="k-card px-3 py-2 text-sm max-w-[85%]" lang="th">
                {t.question}
              </p>
            </div>
            <div className="k-card p-3">
              <Answer turn={t} projects={projects} selected={selected} />
            </div>
          </div>
        ))}

        {pending && <p className="text-sm k-muted">Reading the documents…</p>}
        <div ref={endRef} />
      </div>

      {/* ---- what is attached to the next question -------------------------- */}
      {(attachments.length > 0 || attachError) && (
        <div className="mb-2">
          {attachError && (
            <p className="text-xs mb-1" style={{ color: "var(--crit)" }}>{attachError}</p>
          )}
          {attachments.length > 0 && (
            <div className="flex gap-1.5 flex-wrap items-center">
              <span className="text-xs k-muted">Attached to your next question:</span>
              {attachments.map((a, i) => (
                <span key={i} className="k-chip k-chip-quiet flex items-center gap-1.5">
                  <span lang="th">{a.name}</span>
                  <span className="k-muted">
                    {a.kept.toLocaleString("en-GB")} chars
                    {/*
                      A truncated file is SAID to be truncated. Reading three
                      quarters of a document and answering as though it were the
                      whole one is the quiet version of the bug this product
                      exists to prevent.
                    */}
                    {a.truncated && ` of ${a.chars.toLocaleString("en-GB")} — truncated`}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${a.name}`}
                    onClick={() => setAttachments((list) => list.filter((_, n) => n !== i))}
                    style={{ color: "var(--crit)" }}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---- pinned above the composer ------------------------------------- */}
      {missingFiles.length > 0 && (
        <div className="k-card p-3 mb-2" style={{ borderLeft: "4px solid var(--crit)" }} role="status">
          <p className="text-sm font-bold" style={{ color: "var(--crit)" }}>
            Waiting on {missingFiles.length === 1 ? "a document" : `${missingFiles.length} documents`}
          </p>
          <div className="flex gap-1.5 flex-wrap mt-1">
            {missingFiles.map((f) => (
              <span key={f} className="k-chip k-chip-crit" lang="th">{f}</span>
            ))}
          </div>
          <p className="text-xs k-muted mt-1.5">
            Questions resting on {missingFiles.length === 1 ? "it" : "these"} will keep being refused
            until {missingFiles.length === 1 ? "it is" : "they are"} uploaded — which is the point,
            not a fault. <Link href="/upload" className="underline">Upload now</Link>
          </p>
        </div>
      )}

      {planNote && (
        <p className="text-xs k-muted mb-2">{planNote}</p>
      )}

      {models.held && (
        <p className="text-xs mb-2" style={{ color: "var(--crit)" }}>
          The configured model is on hold and cannot answer. {models.holdReason}
        </p>
      )}

      {/* ---- composer ------------------------------------------------------- */}
      <div className="k-card p-2" style={{ position: "sticky", bottom: "0.5rem" }}>
        <textarea
          className="w-full text-sm p-2"
          style={{ background: "transparent", border: "none", outline: "none", resize: "none" }}
          rows={2}
          lang="th"
          placeholder="Ask about these documents…"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div className="flex items-center gap-2 flex-wrap px-1 pb-1">
          <select
            className="k-select text-xs px-2 py-1"
            value={modelOverride ?? ""}
            onChange={(e) => setModelOverride(e.target.value || null)}
          >
            <option value="">
              {models.resolvedLabel}
              {models.resolvedApiName ? ` — ${models.resolvedApiName}` : ""}
            </option>
            {models.options
              .filter((o) => o.id !== models.resolvedId)
              .map((o) => (
                <option key={o.id} value={o.id}>{o.label} — {o.apiName}</option>
              ))}
          </select>
          <InfoPopover title="Why the model is named" ariaLabel="Why the model is named">
            <p>
              An answer&apos;s provenance is not only which documents it quoted — it is also which
              model read them. Choosing a different one here applies to this question only and
              changes nothing for anyone else.
            </p>
          </InfoPopover>

          {/*
            OUTPUT LANGUAGE, beside the model picker because it is the same kind
            of choice: it changes how this answer reads without changing what it
            rests on. Quotations are exempt in every branch — see LANGUAGE_RULE.
          */}
          <select
            className="k-select text-xs px-2 py-1"
            value={language}
            onChange={(e) => setLanguage(e.target.value as "en" | "th" | "auto")}
            aria-label="Language of the answer"
          >
            <option value="en">Answer in English</option>
            <option value="th">Answer in Thai</option>
            <option value="auto">Answer in the question&apos;s language</option>
          </select>
          <InfoPopover title="Which language you get back" ariaLabel="How the answer language works">
            <p>
              This changes the <strong>prose</strong> of an answer — the explanation written for
              you. It does not change what the answer rests on.
            </p>
            <p className="mt-2">
              <strong>Quotations never move.</strong> A quoted clause and a filename are reproduced
              exactly as they appear in your document, in the document&apos;s own language, whichever
              option is chosen here. That is not a limitation — it is the point. A translated quote
              could not be matched against the file on your disk, and the citation checker would
              discard it anyway, because a translation is not present in the passage it claims to
              come from.
            </p>
            <p className="mt-2">
              English is the default because the rest of this interface is English. Pick the third
              option and a Thai question gets a Thai answer.
            </p>
          </InfoPopover>

          {/*
            ATTACH — reference material for this question, not an upload.

            Deliberately beside the composer rather than in the scope picker
            above: the scope is the project's indexed corpus, and an attachment
            is none of that. The distinction is stated in the popover, and the
            citation list restates it on every quotation.
          */}
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            accept=".docx,.xlsx,.pdf,.txt,.md,.csv,.json,.html,.log"
            onChange={async (e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              if (!files.length) return;
              setAttachError(null);
              setAttaching(true);
              try {
                for (const f of files) {
                  if (attachments.length >= 5) {
                    setAttachError("Five attachments is the limit for one question.");
                    break;
                  }
                  const fd = new FormData();
                  fd.set("file", f);
                  const r = await readAttachment(fd);
                  if (!r.ok) { setAttachError(r.message); continue; }
                  setAttachments((a) => [...a, r.attachment]);
                }
              } finally {
                setAttaching(false);
              }
            }}
          />
          <button
            type="button"
            className="k-btn-ghost text-xs px-2 py-1"
            disabled={attaching}
            onClick={() => fileRef.current?.click()}
          >
            {attaching ? "Reading…" : "Attach a file"}
          </button>
          <InfoPopover title="What attaching does" ariaLabel="How attached files are used">
            <p>
              An attached file is <strong>reference material for this one question</strong>. It is
              read, it can be quoted, and quotations from it are labelled{" "}
              <em>attached by you</em> so nobody mistakes them for the project&apos;s own documents.
            </p>
            <p className="mt-2">
              <strong>It is not an upload.</strong> Nothing is stored, indexed or shared: your
              colleagues cannot see it, it will not appear in anyone else&apos;s answers, and it is
              gone when you close the tab. It also does not satisfy the missing-document check —
              attaching a contract to one question does not put that contract in the project, and
              the next person to ask would still be told it is missing.
            </p>
            <p className="mt-2">
              If the file belongs to the project, <Link href="/upload" className="underline">upload
              it</Link> instead. Then it is extracted properly, checked for another client&apos;s
              material and for secrets, and everyone with clearance can rely on it.
            </p>
            <p className="mt-2">
              Reads <code>.docx</code>, <code>.xlsx</code>, text-layer <code>.pdf</code> and plain
              text. A scanned PDF needs OCR, which costs money — that has to go through upload.
            </p>
          </InfoPopover>

          {chips.length > 0 && (
            <button
              type="button"
              className="k-btn-ghost text-xs px-2 py-1"
              onClick={() => setShowChips((v) => !v)}
            >
              {showChips ? "Hide suggestions" : "Not sure what to ask?"}
            </button>
          )}

          {/*
            THE BUILD PLAN, deliberately a separate action rather than a question.

            It is not an answer to anything typed above: it sweeps the whole
            selected scope, validates every requirement against a real passage,
            and produces a document with its unanswerable half kept visibly
            separate. Putting it behind the question box would let it read as
            "the model's reply", which is exactly the framing that makes an
            invented requirement look like a found one.
          */}
          <button
            type="button"
            className="k-btn-ghost text-xs px-2 py-1"
            disabled={planning || !selected.length}
            onClick={async () => {
              setPlanning(true);
              setPlanNote(null);
              try {
                const r = await buildBlueprint(selected);
                if (!r.ok) { setPlanNote(r.message); return; }
                const url = URL.createObjectURL(new Blob([r.html], { type: "text/html;charset=utf-8" }));
                const a = document.createElement("a");
                a.href = url;
                a.download = "karant-build-plan.html";
                a.click();
                URL.revokeObjectURL(url);
                /*
                  An empty plan has two causes needing opposite fixes, and one
                  sentence used to cover both. `read N passages` and `proposed N`
                  separate them: proposed 0 is a retrieval or model problem;
                  proposed many and dropped many means the model is inventing
                  clauses — the failure this action exists to catch.
                */
                setPlanNote(
                  `${r.requirements} requirement(s) traced to a quoted clause · ` +
                  `${r.openDecisions} open decision(s) · ${r.dropped} unverifiable quote(s) dropped · ` +
                  `read ${r.evidence} of ${r.retrieved} passage(s), model proposed ${r.proposed}` +
                  (r.denseProbes < r.probes
                    ? ` · MEANING SEARCH RAN ON ${r.denseProbes}/${r.probes} PROBES` +
                      (r.embedError ? ` — ${r.embedError}` : "")
                    : ""),
                );
              } finally {
                setPlanning(false);
              }
            }}
          >
            {planning ? "Reading the whole scope…" : "Build plan (0→100)"}
          </button>

          {/*
            THE SPRINT PLAN, a second document rather than a section of the first.

            They answer different questions and carry different weight: the build
            plan is almost entirely quoted, the sprint plan is almost entirely
            proposal. Bound into one file the reader loses track of which half
            they are in — which is precisely how an estimate becomes a
            commitment. They share their requirements, so the two cannot
            disagree about what the client asked for.
          */}
          <button
            type="button"
            className="k-btn-ghost text-xs px-2 py-1"
            disabled={sprinting || !selected.length}
            onClick={async () => {
              setSprinting(true);
              setPlanNote(null);
              try {
                const r = await buildSprintPlan(selected);
                if (!r.ok) { setPlanNote(r.message); return; }
                const url = URL.createObjectURL(new Blob([r.html], { type: "text/html;charset=utf-8" }));
                const a = document.createElement("a");
                a.href = url;
                a.download = "karant-sprint-plan.html";
                a.click();
                URL.revokeObjectURL(url);
                setPlanNote(
                  `${r.sprints} sprint(s) over ${r.requirements} traced requirement(s) · ` +
                  `${r.tracedCriteria} of ${r.criteria} criteria quote a clause · ` +
                  `${r.uncovered} requirement(s) covered by no sprint · ` +
                  `${r.blockedSprints} sprint(s) blocked by ${r.openDecisions} open decision(s) · ` +
                  `${r.dropped} unverifiable quote(s) dropped`,
                );
              } finally {
                setSprinting(false);
              }
            }}
          >
            {sprinting ? "Sequencing…" : "Sprint plan"}
          </button>

          <span className="text-xs k-muted">Enter to send · Shift+Enter for a new line</span>

          <button
            type="button"
            className="k-btn text-sm px-4 py-1.5 ml-auto"
            disabled={pending || !question.trim()}
            onClick={submit}
          >
            {pending ? "Reading…" : "Ask"}
          </button>
        </div>

        {showChips && chips.length > 0 && (
          <div className="px-1 pb-2">
            <p className="text-xs k-muted mb-1.5">
              Drawn from the document types these projects actually hold — nothing here should
              return “that document was never uploaded”.
            </p>
            <div className="flex flex-wrap gap-2">
              {chips.map((c) => (
                <button
                  key={c.question}
                  type="button"
                  className="k-chip k-chip-quiet text-left"
                  onClick={() => {
                    setQuestion(c.question);
                    setShowChips(false);
                  }}
                  title={`Suggested because this scope holds a ${c.docType.replace(/_/g, " ")}`}
                >
                  {c.question}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

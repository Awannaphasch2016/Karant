"use client";

import { useState, useTransition, useRef, useEffect } from "react";
import Link from "next/link";
import { InfoPopover } from "@/components/InfoPopover";
import { useT, useLocale } from "@/lib/i18n/provider";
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
  const t = useT();
  return (
    <InfoPopover title={t("ask.unsupported.title")} ariaLabel={t("ask.unsupported.aria")}>
      <p>{t("ask.unsupported.p1")}</p>
      <p className="mt-2">{t("ask.unsupported.reasonsLede")}</p>
      <ul className="mt-1 list-disc pl-4 space-y-1">
        <li>
          <strong>{t("ask.unsupported.framingLead")}</strong>
          {t("ask.unsupported.framingRest")}
        </li>
        <li>
          <strong>{t("ask.unsupported.paraphraseLead")}</strong>
          {t("ask.unsupported.paraphraseRest")}
        </li>
        <li>
          <strong>{t("ask.unsupported.refusedLead")}</strong>
          {t("ask.unsupported.refusedRest")}
        </li>
      </ul>
      <p className="mt-2">{t("ask.unsupported.p2")}</p>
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
  const t = useT();

  if (r.kind === "error") {
    return <p className="text-sm" style={{ color: "var(--crit)" }}>{r.message}</p>;
  }

  if (r.kind === "pending") {
    return (
      <>
        <p className="font-semibold text-sm">{t("ask.pending.title")}</p>
        <p className="text-sm mt-1">{r.sentence}</p>
      </>
    );
  }

  if (r.kind === "absent") {
    return (
      <div style={{ borderLeft: "4px solid var(--crit)", paddingLeft: "0.75rem" }}>
        <p className="font-bold text-sm" style={{ color: "var(--crit)" }}>
          {t("ask.absent.title")}
        </p>
        <p className="text-sm mt-1">{r.sentence}</p>
        {r.missingFiles.length > 0 && (
          <ul className="mt-2 space-y-1">
            {r.missingFiles.map((f) => (
              <li key={f} className="text-sm flex items-center gap-2">
                <span className="k-chip k-chip-crit">{t("ask.absent.chip")}</span>
                <span lang="th" className="font-semibold">{f}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs k-muted mt-2">{t("ask.absent.note")}</p>
      </div>
    );
  }

  if (r.kind === "silent") {
    return (
      <>
        <p className="font-semibold text-sm">{t("ask.silent.title")}</p>
        <p className="text-sm mt-1">{r.sentence}</p>
        <p className="text-xs k-muted mt-1">
          {t("ask.silent.searched", { count: r.evidenceCount })}
          {r.attachmentsUsed > 0 && t("ask.silent.including", { count: r.attachmentsUsed })}
        </p>
        {r.dropped.length > 0 && (
          <details className="text-xs k-muted mt-2">
            <summary className="cursor-pointer">
              {t("ask.silent.droppedSummary", { count: r.dropped.length })}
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
          <strong>{t("ask.demo.banner")}</strong>
          <ul className="list-disc pl-4 mt-1">
            {r.demoRelaxed!.map((d, i) => <li key={i}>{t("ask.demo.overridden", { reason: d })}</li>)}
          </ul>
        </div>
      )}
      {uncited.size > 0 && (
        <p className="text-sm k-muted flex items-center gap-1.5 flex-wrap">
          <span className="k-chip k-chip-stale">{t("ask.unsupported.chip")}</span>
          <span>
            {uncited.size === 1
              ? t("ask.unsupported.one")
              : t("ask.unsupported.many", { count: uncited.size })}{" "}
            {t("ask.unsupported.rest")}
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
              title={t("ask.unsupported.sentenceTitle")}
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
          {t("ask.citations.heading")}
          <InfoPopover title={t("ask.citations.title")} ariaLabel={t("ask.citations.aria")}>
            <p>
              {r.citationSource === "native"
                ? t("ask.citations.native")
                : t("ask.citations.textual")}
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
                  <span className="k-chip k-chip-quiet ml-1.5">{t("ask.citations.attachedByYou")}</span>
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
              {c.page !== null && (
                <span className="k-muted">{t("ask.citations.page", { page: c.page + 1 })}</span>
              )}
              <blockquote className="mt-0.5 border-l-2 pl-2" lang="th">{c.quote}</blockquote>
            </li>
          ))}
          {r.citations.length === 0 && (
            <li className="text-sm k-muted">{t("ask.citations.none")}</li>
          )}
        </ul>
      </div>

      {r.dropped.length > 0 && (
        <details className="text-xs k-muted">
          <summary className="cursor-pointer">
            {t("ask.citations.discarded", { count: r.dropped.length })}
          </summary>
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
          {t("ask.download")}
        </button>
        <span className="text-xs k-muted">
          {t("ask.evidenceMeta", { count: r.evidenceCount, model: r.modelLabel })}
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
  const t = useT();
  const uiLocale = useLocale();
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

  /*
    THE UPLOAD LINK CARRIES THE PROJECT — issue #16.

    Only when the scope is ONE project. Ask's scope is a set, and a set of three
    names no single destination for a file; guessing one of them would be the
    same defect this fix removes, arriving from a different page. With more than
    one selected (or none) the link stays bare, `/upload` resolves nothing, and
    the picker asks the question out loud instead of answering it wrongly.
  */
  const uploadHref = selected.length === 1 ? `/upload?project=${selected[0]}` : "/upload";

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
          {t("ask.title")}
          {/*
            The Thai heading IS the wordmark — `ask.title` reads "ถาม การันต์" there.
            Rendering both would print the product name twice, so the English
            heading alone carries it as a subtitle.
          */}
          {uiLocale === "en" && (
            <>
              {" "}
              <span lang="th" className="k-muted font-normal text-base align-middle">
                {WORDMARK_TH}
              </span>
            </>
          )}
        </h1>

        {demoAllowed && (
          <label
            className="text-xs flex items-center gap-1.5"
            style={demo ? { color: "var(--crit)", fontWeight: 600 } : undefined}
          >
            <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
            {t("ask.demoMode")}
            <InfoPopover title={t("ask.demo.title")} ariaLabel={t("ask.demo.title")}>
              <p>{t("ask.demo.p1")}</p>
              <p className="mt-2">
                {t("ask.demo.p2Lead")} <strong>{t("ask.demo.p2Strong")}</strong>
                {t("ask.demo.p2Rest")}
              </p>
              <p className="mt-2">
                {t("ask.demo.p3Lead")} <strong>{t("ask.demo.p3Strong")}</strong>
              </p>
              <p className="mt-2">{t("ask.demo.p4")}</p>
            </InfoPopover>
          </label>
        )}
      </div>
      <p className="text-sm k-muted mb-6">{t("ask.lede")}</p>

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
            {t("ask.scope.searching")}{" "}
            <span lang="th">{selectedNames[0] ?? t("ask.scope.nothing")}</span>
            {selectedNames.length > 1 && ` +${selectedNames.length - 1}`}
            <span className="k-muted font-normal">
              {t("ask.scope.ofTotal", { total: projects.length })}
            </span>
          </span>
          <span className="k-muted text-xs font-normal">
            {showScope ? t("ask.scope.hide") : t("ask.scope.change")}
          </span>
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
                placeholder={t("ask.scope.filter")}
                aria-label={t("ask.scope.filterAria")}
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
                        {allOn ? t("ask.scope.clear") : t("ask.scope.selectAll", { count: group.length })}
                      </button>
                    )}
                    {locked && (
                      <span className="text-[11px] k-muted">{t("ask.scope.otherClient")}</span>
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
                          title={locked ? t("ask.scope.clearOtherFirst") : undefined}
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
              <p className="text-xs k-muted">{t("ask.scope.noMatch")}</p>
            )}

            <p className="text-xs k-muted mt-1">{t("ask.scope.sameClientNote")}</p>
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
          <p className="text-sm k-muted">{t("ask.emptyThread")}</p>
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

        {pending && <p className="text-sm k-muted">{t("ask.reading")}</p>}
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
              <span className="text-xs k-muted">{t("ask.attach.attached")}</span>
              {attachments.map((a, i) => (
                <span key={i} className="k-chip k-chip-quiet flex items-center gap-1.5">
                  <span lang="th">{a.name}</span>
                  <span className="k-muted">
                    {t("ask.attach.chars", { count: a.kept.toLocaleString("en-GB") })}
                    {/*
                      A truncated file is SAID to be truncated. Reading three
                      quarters of a document and answering as though it were the
                      whole one is the quiet version of the bug this product
                      exists to prevent.
                    */}
                    {a.truncated &&
                      t("ask.attach.truncated", { total: a.chars.toLocaleString("en-GB") })}
                  </span>
                  <button
                    type="button"
                    aria-label={t("ask.attach.remove", { name: a.name })}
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
            {missingFiles.length === 1
              ? t("ask.waiting.one")
              : t("ask.waiting.many", { count: missingFiles.length })}
          </p>
          <div className="flex gap-1.5 flex-wrap mt-1">
            {missingFiles.map((f) => (
              <span key={f} className="k-chip k-chip-crit" lang="th">{f}</span>
            ))}
          </div>
          <p className="text-xs k-muted mt-1.5">
            {missingFiles.length === 1 ? t("ask.waiting.noteOne") : t("ask.waiting.noteMany")}{" "}
            <Link href={uploadHref} className="underline">
              {t("ask.waiting.upload")}
            </Link>
          </p>
        </div>
      )}

      {planNote && (
        <p className="text-xs k-muted mb-2">{planNote}</p>
      )}

      {models.held && (
        <p className="text-xs mb-2" style={{ color: "var(--crit)" }}>
          {t("ask.modelHeld", { reason: models.holdReason ?? "" })}
        </p>
      )}

      {/* ---- composer ------------------------------------------------------- */}
      <div className="k-card p-2" style={{ position: "sticky", bottom: "0.5rem" }}>
        <textarea
          className="w-full text-sm p-2"
          style={{ background: "transparent", border: "none", outline: "none", resize: "none" }}
          rows={2}
          lang="th"
          placeholder={t("ask.placeholder")}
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
          <InfoPopover title={t("ask.model.title")} ariaLabel={t("ask.model.title")}>
            <p>{t("ask.model.body")}</p>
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
            aria-label={t("ask.answerLanguage.aria")}
          >
            <option value="en">{t("ask.answerLanguage.en")}</option>
            <option value="th">{t("ask.answerLanguage.th")}</option>
            <option value="auto">{t("ask.answerLanguage.auto")}</option>
          </select>
          <InfoPopover
            title={t("ask.answerLanguage.title")}
            ariaLabel={t("ask.answerLanguage.ariaHelp")}
          >
            <p>
              {t("ask.answerLanguage.p1Lead")} <strong>{t("ask.answerLanguage.p1Strong")}</strong>{" "}
              {t("ask.answerLanguage.p1Rest")}
            </p>
            <p className="mt-2">
              <strong>{t("ask.answerLanguage.p2Strong")}</strong>{" "}
              {t("ask.answerLanguage.p2Rest")}
            </p>
            <p className="mt-2">{t("ask.answerLanguage.p3")}</p>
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
                    setAttachError(t("ask.attach.limit"));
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
            {attaching ? t("ask.attach.reading") : t("ask.attach.button")}
          </button>
          <InfoPopover title={t("ask.attach.title")} ariaLabel={t("ask.attach.aria")}>
            <p>
              {t("ask.attach.p1Lead")} <strong>{t("ask.attach.p1Strong")}</strong>
              {t("ask.attach.p1Mid")} <em>{t("ask.attach.p1Em")}</em> {t("ask.attach.p1Rest")}
            </p>
            <p className="mt-2">
              <strong>{t("ask.attach.p2Strong")}</strong> {t("ask.attach.p2Rest")}
            </p>
            <p className="mt-2">
              {t("ask.attach.p3Lead")}{" "}
              <Link href={uploadHref} className="underline">
                {t("ask.attach.p3Link")}
              </Link>{" "}
              {t("ask.attach.p3Rest")}
            </p>
            <p className="mt-2">
              {t("ask.attach.p4Lead")} <code>.docx</code>, <code>.xlsx</code>,{" "}
              <code>.pdf</code> {t("ask.attach.p4Rest")}
            </p>
          </InfoPopover>

          {chips.length > 0 && (
            <button
              type="button"
              className="k-btn-ghost text-xs px-2 py-1"
              onClick={() => setShowChips((v) => !v)}
            >
              {showChips ? t("ask.suggestions.hide") : t("ask.suggestions.show")}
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
                  t("ask.plan.buildNote", {
                    requirements: r.requirements,
                    openDecisions: r.openDecisions,
                    dropped: r.dropped,
                    evidence: r.evidence,
                    retrieved: r.retrieved,
                    proposed: r.proposed,
                  }) +
                    (r.denseProbes < r.probes
                      ? t("ask.plan.denseWarn", { dense: r.denseProbes, probes: r.probes }) +
                        (r.embedError ? t("ask.plan.embedError", { error: r.embedError }) : "")
                      : ""),
                );
              } finally {
                setPlanning(false);
              }
            }}
          >
            {planning ? t("ask.plan.buildBusy") : t("ask.plan.build")}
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
                  t("ask.plan.sprintNote", {
                    sprints: r.sprints,
                    requirements: r.requirements,
                    traced: r.tracedCriteria,
                    criteria: r.criteria,
                    uncovered: r.uncovered,
                    blocked: r.blockedSprints,
                    openDecisions: r.openDecisions,
                    dropped: r.dropped,
                  }),
                );
              } finally {
                setSprinting(false);
              }
            }}
          >
            {sprinting ? t("ask.plan.sprintBusy") : t("ask.plan.sprint")}
          </button>

          <span className="text-xs k-muted">{t("ask.enterHint")}</span>

          <button
            type="button"
            className="k-btn text-sm px-4 py-1.5 ml-auto"
            disabled={pending || !question.trim()}
            onClick={submit}
          >
            {pending ? t("ask.sending") : t("ask.send")}
          </button>
        </div>

        {showChips && chips.length > 0 && (
          <div className="px-1 pb-2">
            <p className="text-xs k-muted mb-1.5">{t("ask.suggestions.lede")}</p>
            <div className="flex flex-wrap gap-2">
              {chips.map((c) => (
                <button
                  key={c.questionKey}
                  type="button"
                  className="k-chip k-chip-quiet text-left"
                  onClick={() => {
                    setQuestion(t(c.questionKey));
                    setShowChips(false);
                  }}
                  title={t("ask.suggestions.chipTitle", {
                    type: c.docType.replace(/_/g, " "),
                  })}
                >
                  {t(c.questionKey)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

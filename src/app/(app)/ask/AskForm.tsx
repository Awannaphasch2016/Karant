"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { InfoPopover } from "@/components/InfoPopover";
import { ask, type AskResult } from "./ask-action";
import { chipsFor } from "@/lib/answer/chips";

/**
 * The question box, and the three answers it can give.
 *
 * ---------------------------------------------------------------------------
 * WHY AN UNSUPPORTED SENTENCE IS SHOWN RATHER THAN HIDDEN
 * ---------------------------------------------------------------------------
 *
 * Chosen with the user, 2026-08-03, from four options: leave it unmarked, MARK
 * it, strip it, or refuse the whole answer. Marking won because the other three
 * each lie in their own way — unmarked lets a reader assume everything is
 * sourced, stripping produces a fluent answer with a hole in it and no sign
 * that anything was removed, and refusing throws away a mostly-good answer
 * because one framing sentence carried no quotation.
 *
 * So the sentence stays, visibly marked, and the `i` beside the legend explains
 * what the mark means. A reader who wants only the sourced material can read
 * the citations; a reader who wants the model's reasoning can see it and see
 * that it is the model's.
 */

const SENTENCE_SPLIT = /(?<=[.!?])\s+|\n+/;

/** Matches `answer.ts`'s own splitter, so what is marked is what was measured. */
function sentences(prose: string): string[] {
  return prose.split(SENTENCE_SPLIT).map((s) => s.trim()).filter(Boolean);
}

function Legend({ count }: { count: number }) {
  return (
    <p className="text-sm k-muted flex items-center gap-1.5 flex-wrap">
      <span className="k-chip k-chip-stale">unsupported</span>
      <span>
        {count === 1 ? "1 sentence is" : `${count} sentences are`} not backed by a quotation from your
        documents.
      </span>
      <InfoPopover title="What “unsupported” means" ariaLabel="Why a sentence is marked unsupported">
        <p>
          Every factual sentence should rest on a passage quoted verbatim from one of your files.
          A sentence is marked when no such quotation survived checking.
        </p>
        <p className="mt-2">That happens for three quite different reasons:</p>
        <ul className="mt-1 list-disc pl-4 space-y-1">
          <li>
            <strong>It is framing, not a claim</strong> — a heading, or a line like “Here are the
            results:”. Nothing to support.
          </li>
          <li>
            <strong>It paraphrases</strong> rather than quoting. The underlying passage may be
            perfectly good; the sentence simply is not a quotation of it.
          </li>
          <li>
            <strong>Its quotation was refused.</strong> The span did not appear in the retrieved
            passages, or it came from a scanned page — a transcription may inform an answer and may
            never be quoted, because it can be slightly wrong in ways nobody can see.
          </li>
        </ul>
        <p className="mt-2">
          A marked sentence is not necessarily false. It is a sentence this system cannot prove, and
          it is shown as such rather than removed.
        </p>
      </InfoPopover>
    </p>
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

export function AskForm({
  projects,
  models,
}: {
  projects: { id: string; name: string; client: string | null; docTypes: string[] }[];
  models: AskModels;
}) {
  const [selected, setSelected] = useState<string[]>(projects.length ? [projects[0].id] : []);
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<AskResult | null>(null);
  /*
    `null` means "whatever the organisation has configured". Kept distinct from
    the resolved id so the page can say "using the org default" rather than
    silently pinning a model that an admin later changes.
  */
  const [modelOverride, setModelOverride] = useState<string | null>(null);
  const [showChips, setShowChips] = useState(false);
  const [pending, start] = useTransition();

  function submit() {
    start(async () => setResult(await ask(selected, question, modelOverride)));
  }

  const uncited = result?.kind === "answered" ? new Set(result.uncited) : new Set<string>();

  /*
    SUGGESTIONS FOR THE PROJECTS CURRENTLY SELECTED, recomputed as the scope
    changes — not a fixed list. Deselect the project holding the contract and
    the penalty-term suggestion disappears with it, because the corpus can no
    longer answer it.

    Ordered by how many documents of each type the selection holds, so the
    best-supported questions come first.
  */
  const scopedTypes = (() => {
    const tally = new Map<string, number>();
    for (const p of projects) {
      if (!selected.includes(p.id)) continue;
      p.docTypes.forEach((t, i) => tally.set(t, (tally.get(t) ?? 0) + (p.docTypes.length - i)));
    }
    return [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  })();
  const chips = chipsFor(scopedTypes);

  return (
    <div className="space-y-5">
      {/* ---- scope ------------------------------------------------------- */}
      <div>
        <p className="text-sm font-semibold mb-1">Search in</p>
        <div className="flex flex-wrap gap-2">
          {projects.map((p) => {
            const on = selected.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  setSelected((s) => (on ? s.filter((x) => x !== p.id) : [...s, p.id]))
                }
                className={on ? "k-chip k-chip-ink" : "k-chip k-chip-quiet"}
              >
                <span lang="th">{p.name}</span>
                {p.client ? <span className="k-muted"> · {p.client}</span> : null}
              </button>
            );
          })}
        </div>
        <p className="text-xs k-muted mt-1">
          Several projects may be searched at once, provided they belong to the same client. The
          database refuses a mixed-client search rather than returning half of it.
        </p>
      </div>

      {/* ---- the question ------------------------------------------------ */}
      <div>
        <textarea
          className="k-select w-full text-sm p-2"
          rows={3}
          lang="th"
          placeholder="Ask in Thai or English — for example, what the penalty terms are."
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
          }}
        />
        <div className="flex items-center gap-3 mt-2 flex-wrap">
          <button type="button" className="k-btn text-sm px-4 py-2" disabled={pending} onClick={submit}>
            {pending ? "Reading the documents…" : "Ask"}
          </button>
          <span className="text-xs k-muted">Ctrl/⌘ + Enter</span>
          {chips.length > 0 && (
            <button
              type="button"
              className="k-btn-ghost text-sm px-2 py-1 ml-auto"
              onClick={() => setShowChips((v) => !v)}
              aria-expanded={showChips}
            >
              {showChips ? "Hide suggestions" : "Not sure what to ask?"}
            </button>
          )}
        </div>

        {/*
          THE SUGGESTIONS ARE DERIVED FROM THE CORPUS, never hard-coded.

          `PHASE-1.md` cut the intake form with "a form in front of a question
          box kills adoption", and left "shortcut chips only". A fixed chip list
          would reintroduce the same problem in miniature: it would offer
          penalty-term questions to a project holding only a TOR, and reward the
          click with a refusal naming a contract nobody uploaded. Correct, but a
          poor thing to invite.

          So a chip exists only where the selected projects hold a document type
          that could answer it. Collapsed by default — a wall of options reads as
          work to be done rather than an example to borrow.
        */}
        {showChips && chips.length > 0 && (
          <div className="mt-3">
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

      {/* ---- which model answers ------------------------------------------ */}
      <div className="k-card p-3">
        <div className="flex items-center gap-1.5 flex-wrap text-sm">
          <span className="font-semibold">Answered by</span>
          <select
            className="k-select text-sm px-2 py-1"
            value={modelOverride ?? ""}
            onChange={(e) => setModelOverride(e.target.value || null)}
          >
            <option value="">
              {models.resolvedLabel}
              {models.resolvedApiName ? ` — ${models.resolvedApiName}` : ""} (organisation default)
            </option>
            {models.options
              .filter((o) => o.id !== models.resolvedId)
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label} — {o.apiName}
                </option>
              ))}
          </select>
          <InfoPopover title="Why the model is named" ariaLabel="Why the model is named">
            <p>
              An answer&apos;s provenance is not only which documents it quoted — it is also which
              model read them. Two models given the same passages do not produce the same answer, so
              the name and the exact API version are shown with every answer.
            </p>
            <p className="mt-2">
              Choosing a different one here applies to <strong>this question only</strong> and
              changes nothing for anyone else. The organisation&apos;s standing choice lives in
              Access control, where it is recorded with who changed it and when.
            </p>
            <p className="mt-2">
              Models on hold are not listed. They would be refused when the question was asked, and
              a choice that fails later is worse than one that is never offered.
            </p>
          </InfoPopover>
        </div>
        {models.held && (
          <p className="text-xs mt-2" style={{ color: "var(--crit)" }}>
            The configured model is on hold and cannot answer. {models.holdReason}
          </p>
        )}
      </div>

      {/* ---- the answer -------------------------------------------------- */}
      {result?.kind === "error" && (
        <p className="k-card p-3 text-sm" style={{ color: "var(--crit)" }}>{result.message}</p>
      )}

      {result?.kind === "absent" && (
        /*
          THE RED MARK. A refusal that names a missing file is the product's most
          valuable output, and it must not look like an error or like an answer.
        */
        <section className="k-card p-4" style={{ borderLeft: "4px solid var(--crit)" }}>
          <h2 className="font-bold" style={{ color: "var(--crit)" }}>
            A document you need has not been uploaded
          </h2>
          <p className="text-sm mt-2">{result.sentence}</p>
          {result.missingFiles.length > 0 && (
            <ul className="mt-3 space-y-1">
              {result.missingFiles.map((f) => (
                <li key={f} className="text-sm flex items-center gap-2">
                  <span className="k-chip k-chip-crit">missing</span>
                  <span lang="th" className="font-semibold">{f}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs k-muted mt-3">
            This is not a failure to find an answer. These documents are absent from the corpus, so
            no answer about them could be trusted — and reporting the absence of a clause as the
            absence of an obligation is the worst thing this product could do.
          </p>
          <Link href="/upload" className="k-btn text-sm px-3 py-1.5 inline-block mt-3">
            Upload the missing document
          </Link>
        </section>
      )}

      {result?.kind === "pending" && (
        <section className="k-card p-4">
          <h2 className="font-semibold">Still indexing</h2>
          <p className="text-sm mt-2">{result.sentence}</p>
        </section>
      )}

      {result?.kind === "silent" && (
        <section className="k-card p-4">
          <h2 className="font-semibold">The documents are silent on this</h2>
          <p className="text-sm mt-2">{result.sentence}</p>
          <p className="text-xs k-muted mt-2">
            {result.evidenceCount} passage(s) were searched. Nothing is missing — what is here does
            not address the question.
          </p>
          {result.dropped.length > 0 && (
            /*
              A refusal has to be auditable. Without this the reader is told a
              quotation failed and shown nothing, which asks for trust in exactly
              the place this product is supposed to replace trust with evidence.
            */
            <details className="text-xs k-muted mt-2">
              <summary className="cursor-pointer">
                {result.dropped.length} quotation(s) were checked and discarded — see why
              </summary>
              <ul className="mt-1 space-y-0.5">
                {result.dropped.map((d, i) => (
                  <li key={i}>
                    <span className="k-mono">{d.reason}</span> — {d.detail}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {result?.kind === "answered" && (
        <section className="k-card p-4 space-y-4">
          <div>
            {uncited.size > 0 && <Legend count={uncited.size} />}
            <div className="mt-2 space-y-1.5">
              {sentences(result.prose).map((s, i) =>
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
          </div>

          <div>
            <h3 className="font-semibold text-sm flex items-center gap-1.5">
              Where this comes from
              <InfoPopover title="How precise these citations are" ariaLabel="Citation precision">
                <p>
                  {result.citationSource === "native"
                    ? "The model returned character positions, so a citation can be highlighted exactly on the page."
                    : "This route does not return character positions, so a citation resolves to a passage rather than to exact characters. The quoted text is still checked against your documents word for word — an invented quotation is discarded."}
                </p>
              </InfoPopover>
            </h3>
            <ul className="mt-2 space-y-2">
              {result.citations.map((c, i) => (
                <li key={i} className="text-sm">
                  <Link
                    href={`/sources/${c.documentId}?chunk=${c.chunkId}&q=${encodeURIComponent(c.quote)}`}
                    className="underline"
                    lang="th"
                  >
                    {c.filename}
                  </Link>
                  {c.page !== null && <span className="k-muted"> · page {c.page + 1}</span>}
                  <blockquote className="mt-0.5 border-l-2 pl-2" lang="th">{c.quote}</blockquote>
                </li>
              ))}
              {result.citations.length === 0 && (
                <li className="text-sm k-muted">No quotation survived checking.</li>
              )}
            </ul>
          </div>

          {result.dropped.length > 0 && (
            <details className="text-xs k-muted">
              <summary className="cursor-pointer">
                {result.dropped.length} citation(s) were discarded
              </summary>
              <ul className="mt-1 space-y-0.5">
                {result.dropped.map((d, i) => (
                  <li key={i}>
                    <span className="k-mono">{d.reason}</span> — {d.detail}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <p className="text-xs k-muted">
            {result.evidenceCount} passage(s) considered · answered by {result.modelLabel}
            {result.modelApiName ? ` (${result.modelApiName})` : ""}
            {result.usd != null && ` · $${result.usd.toFixed(4)}`}
          </p>
        </section>
      )}
    </div>
  );
}

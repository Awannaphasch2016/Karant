"use client";

import { InfoPopover } from "@/components/InfoPopover";

/**
 * The two explanations on this page a user genuinely has to understand.
 *
 * Both exist because a number on screen provokes a question the screen does not
 * answer: "31 · 22 unquotable" and "Waiting on 2 commercial documents" each name
 * a state and then leave you with it.
 *
 * The popover mechanics moved to `@/components/InfoPopover` when the second one
 * was needed — including the `whitespace-normal` fix, which is not tidying:
 * these sit inside cells carrying `whitespace-nowrap`, and `white-space`
 * inherits into absolutely positioned descendants.
 */

export function ChunksHelp() {
  return (
    <InfoPopover title="Chunks, and what “unquotable” means" ariaLabel="What do the chunk numbers mean?">
      <p>
        A <b>chunk</b> is one searchable passage. A document is found through its chunks, so a
        document with <b>0</b> is invisible to search however healthy it looks.
      </p>
      <p>
        <b>Unquotable</b> chunks are retrievable but may never be shown as a quotation. There are
        two kinds, and they are not the same problem:
      </p>
      <ul className="space-y-2">
        <li>
          {/*
            The illustration is described rather than shown. A Thai word pair
            here would be a hard-coded Thai string in the interface, which
            `no-thai-in-ui` refuses — correctly: real Thai reaches the screen
            from the database, never from a source file.
          */}
          <b>Transcribed scans.</b> A page with no text layer was read by a vision model. It
          produces fluent text that may be <i>nearly</i> what the page said — on one page in this
          project it rendered the Thai word for “resources” as the Thai word for “lecturer”, a
          one-character difference. Close enough to find the document, not close enough to quote in
          front of a client.
        </li>
        <li>
          <b>Image captions.</b> A description of a diagram or screenshot. It was never words the
          document contained, so quoting it would attribute the model’s sentence to your client’s
          contract.
        </li>
      </ul>
      <p className="font-bold text-xs">Does it need fixing?</p>
      <ul className="space-y-1.5">
        <li>
          <b>Captions — no.</b> They are working as intended and will always be unquotable.
        </li>
        <li>
          <b>Scans — eventually.</b> Azure Document Intelligence returns the text <i>with
          coordinates</i>, which is what makes a scanned page quotable and lets a citation
          highlight the exact spot. Until it is configured, those pages stay searchable and
          unquotable. Nothing is lost meanwhile — it is recorded, not discarded.
        </li>
      </ul>
      <p className="text-[11px]">
        No answer is ever built on an unquotable chunk as evidence. That is enforced in the
        database, not by convention.
      </p>
    </InfoPopover>
  );
}

/**
 * "Waiting on N commercial documents" — what it blocks, and why it is not an
 * error.
 *
 * The distinction this has to land is the one the product turns on: these
 * documents are HERE. Nothing is missing, nothing needs uploading, and the
 * honest thing meanwhile is to refuse commercial questions rather than answer
 * them from a corpus known to be incomplete.
 */
export function WaitingHelp() {
  return (
    <InfoPopover
      title="Why commercial questions are held"
      align="left"
      ariaLabel="Why are commercial documents being waited on?"
    >
      <p>
        A <b>commercial</b> document is one that an answer about money, penalties, liability or
        scope would have to rest on — a contract, a statement of work, a cost sheet. They are
        listed separately because they are the ones worth refusing over.
      </p>
      <p>
        The documents below are <b>already in this project</b>. Nothing is missing and there is
        nothing for you to upload; they are still being read and indexed.
      </p>
      <p>
        Until they finish, commercial questions are <b>refused rather than answered</b>. That is
        deliberate: answering from a corpus known to be incomplete is how a system reports the
        absence of a clause as the absence of an obligation, which is the worst thing this product
        can do. Questions that do not depend on these documents are unaffected.
      </p>
      <p>
        This resolves on its own. If a document sits here showing <b>failed</b>, the error beside
        it is the reason — and that one does need attention.
      </p>
    </InfoPopover>
  );
}

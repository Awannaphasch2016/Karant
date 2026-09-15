"use client";

import { InfoPopover } from "@/components/InfoPopover";
import { useT } from "@/lib/i18n/provider";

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
  const t = useT();
  /*
    The illustration inside `chunksHelp.scansRest` names a Thai word pair. It
    lives in `src/messages/`, not here: `no-thai-in-ui` refuses a Thai literal
    in a component — correctly — and the dictionary is where translated
    interface copy belongs in either language.

    Emphasis survives only where it leads a sentence. A `<b>` in the middle of
    one pins the word order, and Thai does not share English's.
  */
  return (
    <InfoPopover title={t("chunksHelp.title")} ariaLabel={t("chunksHelp.aria")}>
      <p>{t("chunksHelp.p1")}</p>
      <p>{t("chunksHelp.p2")}</p>
      <ul className="space-y-2">
        <li>
          <b>{t("chunksHelp.scansLead")}</b> {t("chunksHelp.scansRest")}
        </li>
        <li>
          <b>{t("chunksHelp.captionsLead")}</b> {t("chunksHelp.captionsRest")}
        </li>
      </ul>
      <p className="font-bold text-xs">{t("chunksHelp.needFixing")}</p>
      <ul className="space-y-1.5">
        <li>
          <b>{t("chunksHelp.fixCaptionsLead")}</b> {t("chunksHelp.fixCaptionsRest")}
        </li>
        <li>
          <b>{t("chunksHelp.fixScansLead")}</b> {t("chunksHelp.fixScansRest")}
        </li>
      </ul>
      <p className="text-[11px]">{t("chunksHelp.footer")}</p>
    </InfoPopover>
  );
}

/**
 * "Waiting on N commercial documents" — what it blocks, and why it is not an
 * error.
 *
 * The distinction this has to land is the one the product turns on: these
 * documents are HERE. Nothing is missing, nothing needs uploading, and the
 * honest thing meanwhile is to refuse EVERY question rather than answer it from
 * a corpus known to be incomplete — `GATE_POLICY` in `src/lib/answer/gate.ts`,
 * `commercial_documents_not_ready`. Until 2026-09-15 `waitingHelp.p3` said
 * questions not resting on these documents were unaffected, which no layer of
 * the gate ever did; the copy is now pinned to that table by `gate-checks`.
 */
export function WaitingHelp() {
  const t = useT();
  return (
    <InfoPopover
      title={t("waitingHelp.title")}
      align="left"
      ariaLabel={t("waitingHelp.aria")}
    >
      <p>{t("waitingHelp.p1")}</p>
      <p>{t("waitingHelp.p2")}</p>
      <p>{t("waitingHelp.p3")}</p>
      <p>{t("waitingHelp.p4")}</p>
    </InfoPopover>
  );
}

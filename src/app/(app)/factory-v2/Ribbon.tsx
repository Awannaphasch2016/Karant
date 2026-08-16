import { FUNCTION_IDS } from "@/lib/factory/v2-model";

/**
 * Eleven dots — the whole model at a glance.
 *
 * A function this workflow does not use stays hollow rather than being removed,
 * because the SHAPE is the information: what makes Code Review different from
 * Feature Development is which dots are missing, and a compacted row of six
 * would look like a shorter workflow rather than a narrower one.
 *
 * -----------------------------------------------------------------------------
 * WHY IT LIVES IN ITS OWN FILE
 * -----------------------------------------------------------------------------
 *
 * It was declared at the bottom of `FactoryV2.tsx`, which carries `"use client"`
 * — so a server component could not import it, and the read-only transcript
 * would have needed a second copy. Two ribbons drifting apart is exactly the
 * failure this session kept finding in other places.
 *
 * There are no hooks here and no state. A module with no `"use client"` of its
 * own renders on the server where a server component imports it, and joins the
 * client bundle where a client component does. One file, both callers, no
 * directive needed.
 */
export function Ribbon({
  uses,
  at,
  large = false,
  current = true,
}: {
  uses: number[];
  /** How far along, as an INDEX into `uses` — not a station number. */
  at?: number;
  large?: boolean;
  /**
   * Whether the station AT `at` is being worked on right now.
   *
   * False on a finished run, where there is no "now" and `at` means only "this
   * many passed". It matters: an abandoned run that stopped after station 10
   * was drawing station 11 as the current one, so all eleven dots were filled
   * and the ribbon reported a completed walk on a run that never got there.
   */
  current?: boolean;
}) {
  const size = large ? "1.55rem" : "1.05rem";
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {FUNCTION_IDS.map((id, i) => {
        const n = i + 1;
        const used = uses.includes(n);
        const pos = uses.indexOf(n);
        const passed = used && at !== undefined && pos < at;
        const isNow = current && used && at !== undefined && pos === at;
        return (
          <span
            key={id}
            className="inline-flex items-center justify-center k-mono"
            style={{
              width: size,
              height: size,
              fontSize: large ? "0.7rem" : "0.55rem",
              borderRadius: "50%",
              border: `1px solid ${used ? "var(--verify)" : "var(--line)"}`,
              background: passed || isNow ? "var(--verify)" : "transparent",
              color: passed || isNow ? "var(--paper)" : used ? "var(--verify)" : "var(--muted)",
              opacity: used ? 1 : 0.4,
              outline: isNow ? "2px solid var(--verify)" : undefined,
              outlineOffset: "1px",
            }}
          >
            {n}
          </span>
        );
      })}
    </div>
  );
}

"use client";

/*
  PROTOTYPE — THROWAWAY. Two variants of the /solver Decision Surface chat on
  one route, switchable via ?impl= (handroll | assistant-ui), floating switcher
  bottom-centre. Arrow keys cycle unless an input is focused.
*/

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { HandRolled } from "./HandRolled";
import { AssistantUi } from "./AssistantUi";

const VARIANTS = [
  { key: "handroll", name: "Hand-rolled transcript" },
  { key: "assistant-ui", name: "assistant-ui (external store)" },
] as const;

export function PrototypeClient() {
  const router = useRouter();
  const params = useSearchParams();
  const current = params.get("impl") === "assistant-ui" ? 1 : 0;

  const go = (index: number) => {
    const next = VARIANTS[(index + VARIANTS.length) % VARIANTS.length];
    router.replace(`?impl=${next.key}`);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (e.key === "ArrowLeft") go(current - 1);
      if (e.key === "ArrowRight") go(current + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="pb-16">
      {/* key= so switching variants restarts the scripted run */}
      {current === 0 ? <HandRolled key="handroll" /> : <AssistantUi key="assistant-ui" />}

      <div
        className="fixed bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 px-4 py-2 rounded-full text-sm"
        style={{ background: "var(--ink)", color: "#e8ede7", boxShadow: "0 2px 12px rgba(0,0,0,0.3)" }}
      >
        <button type="button" onClick={() => go(current - 1)} aria-label="previous variant">
          ←
        </button>
        <span className="k-mono">
          {VARIANTS[current].key} — {VARIANTS[current].name}
        </span>
        <button type="button" onClick={() => go(current + 1)} aria-label="next variant">
          →
        </button>
      </div>
    </div>
  );
}

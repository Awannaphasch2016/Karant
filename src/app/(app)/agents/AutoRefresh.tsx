"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Polls by re-running the server component.
 *
 * Deliberately not Supabase Realtime in v1. Realtime means a WebSocket per open
 * tab against a 500-connection cap on the Pro plan, a second isolation surface
 * to test (a member of client A must receive nothing on client B's topic), and
 * a payload cap that markdown bodies would breach. A three-second poll on a
 * page a handful of people watch is cheaper in every dimension that matters,
 * and it inherits RLS for free because it is the same server query.
 *
 * Revisit when a customer has enough concurrent runs that the poll is visibly
 * behind — not before.
 */
export function AutoRefresh({ seconds = 3 }: { seconds?: number }) {
  const router = useRouter();

  useEffect(() => {
    // Stop polling when the tab is hidden. Without this a forgotten tab keeps
    // hitting the database all weekend.
    let timer: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (timer) return;
      timer = setInterval(() => router.refresh(), seconds * 1000);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };

    const onVisibility = () => (document.hidden ? stop() : (router.refresh(), start()));

    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router, seconds]);

  return null;
}

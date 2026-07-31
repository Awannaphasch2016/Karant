"use client";

import { useEffect, useId, useRef } from "react";

/**
 * Cloudflare Turnstile widget.
 *
 * Explicit rendering rather than the auto-scan `class="cf-turnstile"` div: the
 * automatic mode scans the DOM once when the script loads, which misses
 * anything React mounts afterwards, and gives no handle for the reset below.
 *
 * TOKENS ARE SINGLE-USE. Cloudflare's edge redeems a token at siteverify and
 * rejects any second attempt with `timeout-or-duplicate`. Every path that shows
 * an inline error and leaves the user on the page must reset before they retry,
 * or the second submit fails for a reason that has nothing to do with what they
 * typed. `resetSignal` is that hook: bump it and the widget re-issues.
 */

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
    onloadTurnstileCallback?: () => void;
  }
}

const SCRIPT_ID = "cf-turnstile-script";
const SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onloadTurnstileCallback";

/** Telemetry marker required by the Turnstile Spin integration. */
const TURNSTILE_ACTION = "turnstile-spin-v2";

export function TurnstileWidget({
  siteKey,
  resetSignal = 0,
  onToken,
}: {
  siteKey: string;
  /** Increment to force a fresh token after a failed submit. */
  resetSignal?: number;
  onToken?: (token: string | null) => void;
}) {
  const holder = useRef<HTMLDivElement | null>(null);
  const widgetId = useRef<string | null>(null);
  const domId = useId().replace(/:/g, "");

  useEffect(() => {
    let cancelled = false;

    function render() {
      if (cancelled || !holder.current || !window.turnstile) return;
      if (widgetId.current !== null) return; // already rendered
      widgetId.current = window.turnstile.render(holder.current, {
        sitekey: siteKey,
        action: TURNSTILE_ACTION,
        callback: (token: string) => onToken?.(token),
        "error-callback": () => onToken?.(null),
        "expired-callback": () => onToken?.(null),
      });
    }

    if (window.turnstile) {
      render();
    } else if (!document.getElementById(SCRIPT_ID)) {
      // The script calls this global once, after it loads.
      window.onloadTurnstileCallback = render;
      const s = document.createElement("script");
      s.id = SCRIPT_ID;
      s.src = SCRIPT_SRC;
      s.async = true;
      s.defer = true;
      document.head.appendChild(s);
    } else {
      // Script tag exists but the API is not ready yet — another instance is
      // still loading it. Chain rather than replace, or one widget never renders.
      const previous = window.onloadTurnstileCallback;
      window.onloadTurnstileCallback = () => {
        previous?.();
        render();
      };
    }

    return () => {
      cancelled = true;
      if (widgetId.current !== null) {
        try {
          window.turnstile?.remove(widgetId.current);
        } catch {
          /* already gone — Turnstile throws if the container was unmounted first */
        }
        widgetId.current = null;
      }
    };
    // siteKey is fixed per deployment; onToken is re-created each render and
    // must not retrigger a re-render of the widget.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteKey]);

  // Fresh token on demand, after a rejected submit.
  useEffect(() => {
    if (resetSignal === 0 || widgetId.current === null) return;
    window.turnstile?.reset(widgetId.current);
    onToken?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  return (
    <div
      ref={holder}
      id={domId}
      className="cf-turnstile"
      data-action={TURNSTILE_ACTION}
      data-sitekey={siteKey}
    />
  );
}

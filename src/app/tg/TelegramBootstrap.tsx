"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { createClient } from "@/lib/supabase/client";

/**
 * Turn a Telegram launch into a Karant session, then get out of the way.
 *
 * ---------------------------------------------------------------------------
 * WHERE THE CREDENTIAL LIVES, AND WHY NOT IN THIS WEBVIEW
 * ---------------------------------------------------------------------------
 *
 * Telegram's `CloudStorage` is per-user, per-bot, and held on Telegram's
 * servers. `localStorage` in a Mini App WebView is none of those: iOS clears it
 * without warning, and it does not follow the person to a new phone. Storing
 * the connection there would mean a password prompt at unpredictable
 * intervals, which reads as "this app keeps logging me out" rather than as the
 * storage decision it actually is.
 *
 * What is stored is a `krnt_v1` connection — the same credential `/mcp` issues
 * for a laptop — so it is revocable from a page that already exists, per
 * device, without touching anyone's browser session.
 *
 * ---------------------------------------------------------------------------
 * FOUR STATES, AND A REASON IS SHOWN FOR EVERY ONE
 * ---------------------------------------------------------------------------
 *
 * A Mini App that fails shows a blank white rectangle inside Telegram, with no
 * console anybody will open. So `outside` (not launched from Telegram),
 * `linking` (first run, needs a password), `working`, and `failed` each render
 * a sentence. `verify.ts` returns a REASON per refusal for the same purpose.
 */

const STORAGE_KEY = "karant_connection";

type Phase = "starting" | "outside" | "linking" | "working";

/**
 * `krnt_v1.<base64url({r,c})>` — the same packing `src/lib/mcp/connections.ts`
 * writes. Unpacked HERE rather than posted to a server: the refresh token is
 * the caller's own, and a round trip would put it in a request log.
 */
function unpack(token: string): { r: string; c: string } | null {
  if (!token.startsWith("krnt_v1.")) return null;
  try {
    const json = atob(token.slice("krnt_v1.".length).replace(/-/g, "+").replace(/_/g, "/"));
    const body: unknown = JSON.parse(json);
    if (body && typeof body === "object") {
      const { r, c } = body as { r?: unknown; c?: unknown };
      if (typeof r === "string" && typeof c === "string") return { r, c };
    }
  } catch {
    /* A truncated copy looks exactly like this. The caller falls back to linking. */
  }
  return null;
}

export function TelegramBootstrap() {
  const t = useT();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("starting");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [initData, setInitData] = useState("");

  /**
   * Where to land.
   *
   * `/waiting` by default — the page that already answers "what is waiting on
   * me", rather than a second copy of it.
   *
   * With a `startapp` payload (`/karantai DMCR` in a channel) it is a project
   * SLUG, and the slug is resolved to an id here, after the session exists.
   * Reading it to choose a destination is not trusting it: RLS decides what
   * opens, so a forged or borrowed slug resolves to nothing and lands on
   * `/waiting` like any other. The payload names a door; the database still
   * decides whether it opens.
   */
  const handOff = useCallback(async (startParam?: string) => {
    setPhase("working");
    if (startParam) {
      const { data } = await createClient()
        .from("projects")
        .select("id")
        .eq("slug", startParam)
        .maybeSingle();
      const id = (data as { id?: string } | null)?.id;
      if (id) {
        router.replace(`/projects/${id}`);
        return;
      }
      /* Named a project they cannot see, or one that does not exist — the two
         are deliberately the same outcome. `/waiting` is never wrong. */
    }
    router.replace("/waiting");
  }, [router]);

  /** `start_param` out of the signed payload, used only to pick a destination. */
  const startParamOf = (raw: string): string | undefined => {
    try {
      return new URLSearchParams(raw).get("start_param") ?? undefined;
    } catch {
      return undefined;
    }
  };

  useEffect(() => {
    /*
      The script is `afterInteractive` (see `page.tsx` for why), so
      `window.Telegram` is not there on the first tick. Waited for, with a
      bound: a browser outside Telegram never gets it, and neither does one
      whose network drops telegram.org — both must end in a sentence rather
      than a spinner that never stops.
    */
    let cancelled = false;
    const deadline = Date.now() + 5000;

    const start = () => {
      if (cancelled) return;
      const app = window.Telegram?.WebApp;
      if (!app || !app.initData) {
        if (Date.now() < deadline) {
          window.setTimeout(start, 100);
          return;
        }
        /* Opened in an ordinary browser, or the script never arrived. Not an
           error — just not a Mini App, and the page says so. */
        setPhase("outside");
        return;
      }
      begin(app);
    };
    window.setTimeout(start, 0);
    return () => { cancelled = true; };

    function begin(app: TelegramWebApp) {
    app.ready();
    app.expand();
    setInitData(app.initData);

    const store = app.CloudStorage;
    if (!store) {
      setPhase("linking");
      return;
    }

    store.getItem(STORAGE_KEY, (err, value) => {
      if (err || !value) {
        setPhase("linking");
        return;
      }
      const unpacked = unpack(value);
      if (!unpacked) {
        setPhase("linking");
        return;
      }
      /*
        `refreshSession` on the BROWSER client writes the same cookies the
        server pages read (@supabase/ssr), which is what lets `/waiting` render
        as this person with no further work. A refusal means the connection was
        revoked or expired (0054) — recoverable by linking again, so it falls
        through to the form rather than failing.
      */
      void createClient()
        .auth.refreshSession({ refresh_token: unpacked.r })
        .then(({ data, error }) => {
          if (error || !data.session) {
            setMessage(t("telegram.signedOut"));
            setPhase("linking");
            return;
          }
          void handOff(startParamOf(app.initData));
        })
        .catch(() => {
          setMessage(t("telegram.signedOut"));
          setPhase("linking");
        });
    });
    }
  }, [handOff, t]);

  async function link(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setMessage("");

    /*
      The email IS asked for. `initData` names a Telegram account, and a
      Telegram account is not a Karant identity — inferring one from the other
      is exactly the guess this flow exists to avoid making.
    */
    const email = (form.elements.namedItem("email") as HTMLInputElement).value.trim();
    const password = (form.elements.namedItem("password") as HTMLInputElement).value;

    try {
      const supabase = createClient();
      const { data: signIn, error: signInError } =
        await supabase.auth.signInWithPassword({ email, password });
      if (signInError || !signIn.session) {
        setMessage(t("telegram.error.notSignedIn"));
        setBusy(false);
        return;
      }

      const res = await fetch("/api/v1/telegram/link", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${signIn.session.access_token}`,
        },
        body: JSON.stringify({ initData, password }),
      });
      const body: unknown = await res.json().catch(() => null);
      const out = body as { ok?: boolean; token?: string; message?: string } | null;
      if (!res.ok || !out?.ok || !out.token) {
        setMessage(out?.message ?? t("telegram.error.linkFailed", { error: String(res.status) }));
        setBusy(false);
        return;
      }

      /*
        Stored, then hand off — not the other way round. A navigation that
        raced the write would leave the next open asking for a password again,
        with nothing to show for the one just given.
      */
      const store = window.Telegram?.WebApp?.CloudStorage;
      if (store) store.setItem(STORAGE_KEY, out.token);
      void handOff(startParamOf(initData));
    } catch {
      setMessage(t("telegram.error.linkFailed", { error: "" }));
      setBusy(false);
    }
  }

  if (phase === "starting" || phase === "working") {
    return (
      <main className="p-8 max-w-lg">
        <p>{t("telegram.linking")}</p>
      </main>
    );
  }

  if (phase === "outside") {
    return (
      <main className="p-8 max-w-lg">
        <h1 className="text-lg font-bold">{t("telegram.title")}</h1>
        <p className="mt-3 leading-relaxed">{t("telegram.error.badSignature")}</p>
      </main>
    );
  }

  return (
    <main className="p-5 max-w-md">
      <h1 className="text-lg font-bold">{t("telegram.linkHeading")}</h1>
      <p className="mt-2 leading-relaxed text-sm">{t("telegram.linkIntro")}</p>
      <form onSubmit={link} className="mt-4 grid gap-3">
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          aria-label={t("telegram.email")}
          placeholder={t("telegram.email")}
          className="k-select px-3 py-2 text-base"
        />
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          aria-label={t("telegram.password")}
          placeholder={t("telegram.password")}
          className="k-select px-3 py-2 text-base"
        />
        <button type="submit" disabled={busy} className="k-btn px-4 py-2.5 text-base">
          {busy ? t("telegram.linking") : t("telegram.link")}
        </button>
      </form>
      {message && <p className="mt-3 leading-relaxed text-sm">{message}</p>}
    </main>
  );
}

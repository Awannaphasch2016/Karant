import Script from "next/script";
import { TelegramBootstrap } from "./TelegramBootstrap";

/**
 * `/tg` — the Telegram Mini App's front door, and nothing more.
 *
 * ---------------------------------------------------------------------------
 * IT HANDS OFF. IT DOES NOT RE-IMPLEMENT THE PRODUCT
 * ---------------------------------------------------------------------------
 *
 * The obvious build is a phone-shaped copy of "waiting on you" living inside
 * Telegram. That would be a SECOND definition of what is waiting, and
 * `src/lib/workflow/attention.ts` exists precisely so there is one — derived,
 * never stored, shared by both machines. A copy would drift, and it would
 * drift in the direction of telling somebody nothing is waiting when something
 * is.
 *
 * So this page does the one thing Telegram makes possible and the web app
 * cannot: turn a Telegram identity into a Karant session without a password,
 * every time after the first. Then it sends the reader to `/waiting`, which
 * was already built, already translated, and already correct.
 *
 * ---------------------------------------------------------------------------
 * WHY THE SCRIPT TAG IS A URL AND NOT A DEPENDENCY
 * ---------------------------------------------------------------------------
 *
 * Telegram serves `telegram-web-app.js` and expects it to be loaded from
 * telegram.org. A vendored copy is a snapshot of an API that changes under it,
 * and — more to the point — the object it installs is the bridge to the native
 * client. There is nothing to bundle: off Telegram, there is no bridge for it
 * to talk to, which is why `initData` is empty and this page says so.
 */
export default function TelegramPage() {
  return (
    <>
      {/*
        `afterInteractive`, NOT `beforeInteractive`, and this was measured.

        Telegram's script writes `--tg-viewport-height` onto `<html>` as soon as
        it runs. Loaded before hydration that happens between the server render
        and React taking over, so React finds a root element it did not write
        and reports a hydration mismatch it says it "won't patch up" — on the
        document root, which is the worst place to have one.

        After hydration the same write is an ordinary DOM mutation and React
        never compares it. The cost is that `window.Telegram` does not exist on
        the first effect tick, which `TelegramBootstrap` waits for rather than
        assuming.
      */}
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="afterInteractive" />
      <TelegramBootstrap />
    </>
  );
}

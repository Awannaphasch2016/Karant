/**
 * The slice of Telegram's Mini App API this product uses.
 *
 * Hand-written rather than pulled from `@twa-dev/types`: four calls and two
 * fields do not justify a dependency, and a type package that drifts from the
 * script Telegram actually serves would describe an API that is not there.
 * `telegram-web-app.js` is loaded from telegram.org at runtime — it cannot be
 * bundled, so there is nothing for a package to be checked against anyway.
 */
export {};

declare global {
  interface TelegramCloudStorage {
    getItem(key: string, cb: (err: string | null, value?: string) => void): void;
    setItem(key: string, value: string, cb?: (err: string | null, ok?: boolean) => void): void;
    removeItem(key: string, cb?: (err: string | null, ok?: boolean) => void): void;
  }
  interface TelegramWebApp {
    /** The signed payload. Empty string when the page was not opened by Telegram. */
    initData: string;
    ready(): void;
    expand(): void;
    CloudStorage?: TelegramCloudStorage;
  }
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

import type { ProviderId } from "./catalogue.ts";

/**
 * The disclosure shown before a third-party provider can be selected, and the
 * version identifier recorded alongside the acknowledgement.
 *
 * ---------------------------------------------------------------------------
 * WHY THE VERSION MATTERS MORE THAN THE TEXT
 * ---------------------------------------------------------------------------
 *
 * `provider_acknowledgements.notice_version` records WHICH text was on screen.
 * Without it, rewriting this file retroactively changes what every past
 * administrator is recorded as having agreed to — and the record becomes
 * evidence of nothing.
 *
 * So: **bump the version whenever the substance changes.** Fixing a typo does
 * not need a bump; adding, removing or materially reweighting a bullet does.
 * The old version string is never reused and never edited.
 */

/** Bump on any substantive change. Never reuse or edit a released version. */
export const PROVIDER_NOTICE_VERSION = "2026-08-02.1";

export type ProviderNotice = {
  version: string;
  title: string;
  /** The one sentence that must be read even if nothing else is. */
  lede: string;
  points: readonly { heading: string; body: string }[];
  /** What the administrator is actually asserting by clicking. */
  attestation: string;
  /** Stated plainly, because the record is often mistaken for the agreement. */
  limits: string;
};

const OPENROUTER: ProviderNotice = {
  version: PROVIDER_NOTICE_VERSION,
  title: "OpenRouter adds processors to your customers' documents",
  lede:
    "Every document this component touches will be sent to OpenRouter, which forwards it to a model provider. That is at least two companies handling your customers' contracts instead of one — and your customers have not agreed to either of them yet.",
  points: [
    {
      heading: "Get the customer's written agreement first",
      body:
        "These are Thai government procurement documents, contracts and MOUs belonging to your clients, not to you. Adding a processor to them is their decision. Obtain it in writing, naming OpenRouter and the model provider, before enabling this.",
    },
    {
      heading: "The saving is about US$7 per month",
      body:
        "Under BYOK, OpenRouter's fee is waived at this volume, so routing Claude through it costs the same as calling Anthropic directly. The saving only appears if you also switch to a different model, which is a separate decision with its own quality risk on Thai.",
    },
    {
      heading: "A routing fallback can put a human reviewer on a contract",
      body:
        "If the router fails over to an unpaid Google tier, Google's terms permit human reviewers to read, annotate and process API input. That failover returns a normal, successful response and leaves no trace in your logs.",
    },
    {
      heading: "PDFs can reach a vendor nobody chose",
      body:
        "Posting a PDF to OpenRouter's chat endpoint without naming an engine runs mistral-ocr on OpenRouter's own key, regardless of BYOK. Karant refuses that call path, but any future code that bypasses Karant would not.",
    },
    {
      heading: "Two defaults work against you",
      body:
        "BYOK silently falls back to OpenRouter's shared capacity when your key rate-limits — a change of data path under load. And BYOK spend does not count toward OpenRouter's own budget guardrails, so a cap there can read as untouched while you spend. Karant's per-project spend cap reads its own ledger and is unaffected.",
    },
    {
      heading: "You cannot pin a jurisdiction",
      body:
        "BYOK endpoints are prioritised regardless of the provider ordering you set, and there is no way to change that. If a customer requires processing in a named region, this route cannot promise it.",
    },
    {
      heading: "Turning it off later does not undo it",
      body:
        "Captions and extractions can be regenerated cheaply — roughly US$0.08 for a whole project. What cannot be reversed is that the documents were sent. Anything processed while this is on has been disclosed to those companies permanently.",
    },
  ],
  attestation:
    "I am authorised to make this change, and the customer whose documents this affects has agreed in writing that OpenRouter and the selected model provider may process them.",
  limits:
    "This record does not constitute the customer's agreement. It records that you stated you have it, with your name and the time.",
};

/**
 * The notice for a provider, or null when none is required.
 *
 * `anthropic`, `azure` and `cloudflare` return null — each is a processor the
 * customer already contracted with by using the product, so selecting one adds
 * nobody. That is the only reason they are exempt, and a new provider is NOT
 * exempt by default: add it here and to `provider_needs_acknowledgement()` in
 * 0023, which enforces the same list independently.
 */
export function noticeFor(provider: ProviderId): ProviderNotice | null {
  return provider === "openrouter" ? OPENROUTER : null;
}

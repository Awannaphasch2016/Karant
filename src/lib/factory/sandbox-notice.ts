/**
 * What an admin must read before a third party executes their code.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS A SEPARATE NOTICE FROM THE MODEL PROVIDERS'
 * ---------------------------------------------------------------------------
 *
 * `provider-notice.ts` covers sending DOCUMENTS to a model provider. This is a
 * different bargain: generated code derived from a client's TOR is executed on
 * machines a third party operates, with whatever that code does while it runs.
 * A customer who is comfortable with the first may not be comfortable with the
 * second, and one notice covering both would hide that.
 *
 * ---------------------------------------------------------------------------
 * THE VERSION IS THE GATE
 * ---------------------------------------------------------------------------
 *
 * `provider_acknowledgements` records WHICH TEXT was on screen, so a rewritten
 * notice cannot retroactively change what somebody is recorded as agreeing to.
 * Dispatch requires an acknowledgement of THIS version — so changing the words
 * below re-gates the feature until somebody agrees to the new ones.
 *
 * **Bump the version whenever the meaning changes.** Fixing a typo does not
 * need one; adding a vendor, a region, or a retention term does.
 */
export const SANDBOX_NOTICE_VERSION = "2026-08-07.1";

/** The component id these acknowledgements are recorded against, in 0023's table. */
export const SANDBOX_COMPONENT_ID = "runner_sandbox";

export const SANDBOX_NOTICE = {
  version: SANDBOX_NOTICE_VERSION,
  title: "A managed sandbox runs your generated code on someone else's machines",
  lede:
    "A self-hosted runner executes on hardware you operate and nothing leaves your network. A managed sandbox does not: the code Karant generated from your client's documents is uploaded to a third party and run there. Your client has not agreed to that company.",
  points: [
    "What crosses is the generated application and the generated tests — never the corpus, never the requirements, never the quotes, and never a document your client gave you.",
    "The code is executed, not merely stored. Whatever it does while running, it does on that provider's infrastructure.",
    "For a Thai government delivery the answer to this is often no. A self-hosted runner is the default for exactly that reason, and needs no notice at all.",
    "This is recorded against your organisation with the text you are reading now, who agreed, and when. Changing this notice re-gates the feature until somebody agrees to the new wording.",
    "To stop it later, revoke the sandbox runner. An acknowledgement is not withdrawn — it is a record that somebody read this and agreed, and that stays true.",
  ],
} as const;

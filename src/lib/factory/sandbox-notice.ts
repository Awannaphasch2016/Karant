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
 *
 * ---------------------------------------------------------------------------
 * THIS MODULE HAS NO IMPORTER, AND IT IS NOT DEAD. DO NOT DELETE IT.
 * ---------------------------------------------------------------------------
 *
 * Audited 2026-08-31 (gap `g-20260831-b0012c`; `docs/record/deltas/register-
 * audit/PROPOSAL.md` flagged it first, as "importers: none at all"). The search
 * was exhaustive and it came back empty, so the next reader will reach the same
 * place — the point of this note is to stop them concluding the obvious thing.
 *
 * What was searched, and found nothing:
 *   - the path `sandbox-notice` anywhere outside docs and the gap log
 *   - each exported name — SANDBOX_NOTICE_VERSION, SANDBOX_COMPONENT_ID,
 *     SANDBOX_NOTICE — across the whole tree
 *   - a re-export or barrel: `src/lib/factory/` has no `index.ts`
 *   - a dynamic `import()`, an `import.meta.glob`, or a `readdirSync` loader
 *
 * WHY IT IS STILL REACHABLE-IN-PRINCIPLE, which is the part a grep cannot see:
 *
 * `0053_sandbox_transport.sql` is APPLIED HISTORY, and it is live. Its
 * `runner_sandbox_acknowledged(check_org, p_version)` gates `runner_claim_job`
 * on `component_id = 'runner_sandbox'` — the constant below, matched by STRING
 * across the TypeScript/SQL boundary, which is exactly the kind of edge no
 * importer graph traverses. 0053's header states the split outright: the
 * database asks "was there consent AT ALL?" and the app asks "is the consent
 * CURRENT?", *"because the text lives in TypeScript"*. This file IS that text.
 * Delete it and the database half keeps running with its counterpart gone.
 *
 * And the stronger reason, which has nothing to do with future callers:
 * `provider_acknowledgements` rows are recorded against a version STRING.
 * Any row carrying "2026-08-07.1" is a record that a named person agreed to
 * the specific words below. Deleting the file does not delete those rows — it
 * makes them unreadable, and destroys the one guarantee the header above
 * exists to give: that a rewritten notice cannot retroactively change what
 * somebody is recorded as agreeing to. A consent record whose text is gone is
 * worse than no record, because it still looks like consent.
 *
 * The reason it has no importer is recorded in `docs/spec/RUNNER.md` §0: the
 * runner was superseded on 2026-08-09 and its daemon, routes, admin panel and
 * suite were deleted, while *"the schema stays"* and reinstating is *"restoring
 * deleted files against a schema that never went away."* This is one of the
 * files that was correctly NOT deleted. Its absence of callers is the recorded
 * state of that decision, not evidence against it.
 *
 * VERDICT: unreachable, not dead. If the managed sandbox is ever ruled out for
 * good, this file goes in the same change that drops `0053`'s function and the
 * acknowledgement rows — never on its own, and never because a grep was empty.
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

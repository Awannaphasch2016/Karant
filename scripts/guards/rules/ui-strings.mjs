/**
 * What a person reads on screen, and the numbers a component must not restate.
 *
 * Every rule here fails silently in production if it is absent: an untranslated
 * label renders English to a Thai reader with nothing logging, and a bare
 * clearance threshold is a second copy of a number 0003_roles.sql owns.
 */

import { grepRule } from "../lib/grep.mjs";

export function checkUiStrings() {
  /*
    A Thai string in `src/` is a HARD-CODED LABEL unless it lives in `src/messages/`.

    ---------------------------------------------------------------------------
    AMENDED 2026-08-04, WHEN THE INTERFACE GAINED A THAI TRANSLATION
    ---------------------------------------------------------------------------

    This rule used to read "the interface is English, full stop", and the reason it
    gave was precise and still holds: a Thai literal in a component is a label
    somebody typed inline, because real Thai CONTENT arrives from the database at
    runtime and never appears in source.

    The product now ships an EN/TH switcher, so there is a third category the old
    wording had no room for: Thai that is neither a slipped-in label nor corpus
    content, but a deliberate translation of the interface. Those live in exactly
    one place — `src/messages/th.json` — and nowhere else.

    So the rule is not relaxed, it is aimed. Everything under `src/` still fails on
    a Thai character; `src/messages/` is excluded because that directory's entire
    purpose is to hold them. A Thai literal in a `.tsx` is still the bug it always
    was, and now it is also a translation that would never switch back to English.

    `scripts/` and `mcp/` remain out of scope: the first holds the corpus fixtures
    that prove segmentation works, the second the U+0E33 explanation.
  */
  grepRule({
    id: "no-thai-in-ui",
    why: "Thai in src/ is a hard-coded label. Translations belong in src/messages/, which is excluded; everywhere else still fails.",
    scope: ["src/"],
    exclude: ["src/messages/"],
    pattern: /[฀-๿]/,
  });

  /*
    A SENTENCE IN A COMPONENT IS A STRING NOBODY CAN TRANSLATE.

    The interface has two languages as of 2026-08-04, and every user-facing string
    moved to `src/messages/`. What makes that stay true is not the migration — it
    is this. A literal typed into JSX next month renders English to a Thai reader
    with nothing failing, nothing logging, and no way to notice short of opening
    the page in Thai and reading it.

    DELIBERATELY NARROW. It matches two shapes only, both of which are prose by
    construction:

      <p>Two or more English words</p>     a JSX text node
      placeholder="Two or more words"      the four attributes a reader SEES:
                                            placeholder, title, aria-label, label

    It does NOT try to catch every string in `src/`. `className`, `href`, a
    Postgres error code, a `doc_type`, a mermaid fragment and a model id are all
    string literals and none of them are interface copy; a rule wide enough to
    reach the last few sentences would fail on hundreds of those, get muted, and
    then catch nothing. A guard that cries wolf is worse than no guard.

    Attribute values are checked in the RAW line rather than the comment-stripped
    one, because `title="…"` inside a JSX comment is not code — but `strip` would
    also remove `//` inside a URL, so the pattern requires two words and a letter
    start, which no URL has.

    The exemption is `guard-allow:no-hardcoded-ui-string`, and nothing in the tree
    needs it today. The wordmark `Karant` and the env-var name `TURNSTILE_SITE_KEY`
    survive on their own, because both are single words and the pattern demands
    two — a proper noun is not prose, and neither is translated in any language.
  */
  grepRule({
    id: "no-hardcoded-ui-string",
    why: "A user-facing sentence in a component cannot be translated. It belongs in src/messages/, reached through t().",
    scope: ["src/app/", "src/components/"],
    exclude: ["src/app/api/"],
    pattern:
      />\s*[A-Z][A-Za-z']*(?:\s+[A-Za-z'][A-Za-z']*){1,}[.?!]?\s*</,
  });

  grepRule({
    id: "no-hardcoded-ui-attribute",
    why: "placeholder / title / aria-label / label are read by a person. A literal there is untranslatable; use t().",
    scope: ["src/app/", "src/components/"],
    exclude: ["src/app/api/"],
    pattern: /\b(?:placeholder|title|aria-label|label)="[A-Za-z][^"]*\s[^"]*"/,
  });

  /*
    The role ladder lives in ONE place.

    `role_rank()` in 0003_roles.sql is the source of truth, and its own comment
    says the ranks are spaced by 10 so "you change ONE number and not a single
    policy breaks". That guarantee dies the moment a component restates `>= 30`.

    Found on 2026-07-31: five bare thresholds across four files, plus the entire
    ladder duplicated as literal ranks in MemberRow.tsx. Now
    `src/lib/auth/clearance.ts` names them once — and better, most call sites use
    the booleans `karant_whoami()` already computes server-side, so no threshold
    is re-derived in TypeScript at all.
  */
  grepRule({
    id: "no-bare-clearance",
    why: "Clearance thresholds belong in src/lib/auth/clearance.ts, or better, use the booleans karant_whoami() already returns. A bare >= 30 is a second copy of a number 0003_roles.sql owns.",
    scope: ["src/"],
    pattern: /\b(clearance|rank)\s*[<>]=?\s*\d+|\bclearance\s*===?\s*\d+/i,
  });

  grepRule({
    id: "no-empty-tail-separator",
    why: "A splitter whose separator ladder ends in '' falls back to splitting mid-character-cluster, which silently destroys Thai. CLAUDE.md.",
    scope: ["src/", "mcp/", "scripts/", "tools/"],
    // An array LITERAL of string elements whose last element is empty. A bare
    // `, '',` anywhere would match half the SQL fixtures in rls-test.mjs and mean
    // nothing.
    pattern: /\[\s*(['"`][^'"`]*['"`]\s*,\s*)+(""|''|``)\s*\]/,
  });
}

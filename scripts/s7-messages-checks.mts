import en from "../src/messages/en.json" with { type: "json" };
import th from "../src/messages/th.json" with { type: "json" };
import { LOCALES, LOCALE_LABELS, DEFAULT_LOCALE } from "../src/lib/i18n/config.ts";
import { summary } from "./lib/summary.mjs";

/**
 * The two dictionaries, checked against each other.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS NOT OPTIONAL
 * ---------------------------------------------------------------------------
 *
 * `dictionary.ts` falls back to English per KEY, which is the right behaviour
 * and also the thing that hides mistakes: a Thai key with a typo in its name
 * renders the English string, silently, forever. It looks like an untranslated
 * label rather than a broken one, so nobody investigates.
 *
 * Every check here exists because a person cannot eyeball two 90-key JSON files
 * and be sure. `guards.mjs` cannot do it either — it greps lines; this needs the
 * parsed shape.
 */

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { fail++; console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
}

console.log("\nKarant — interface translations\n");

/** Every leaf path in an object, dotted. Arrays are leaves by index. */
function paths(node: unknown, prefix = ""): string[] {
  if (node === null || typeof node !== "object") return [prefix];
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) =>
    paths(v, prefix ? `${prefix}.${k}` : k),
  );
}

const enKeys = paths(en).sort();
const thKeys = paths(th).sort();

check("both dictionaries carry at least one key", enKeys.length > 0 && thKeys.length > 0,
  `en ${enKeys.length} · th ${thKeys.length}`);

/*
  A KEY CONTAINING A DOT IS UNREACHABLE, AND EVERY OTHER CHECK HERE IS BLIND TO IT.

  `t()` splits its argument on "." and walks the object. So a literal key
  `"chainsNew.title"` sitting at the top level is never found — the lookup asks
  for `chainsNew` first, gets undefined, and falls back to printing the key.

  `paths()` above flattens the nested tree to dotted strings, which means a flat
  key and a nested one produce the SAME path. Every check in this file compares
  paths, so a whole section added in the wrong shape passes parity, passes the
  empty-value test, passes the placeholder test, and renders as `chainsNew.title`
  on screen in both languages.

  Measured 2026-08-20: 54 strings were added flat, `messages-checks` reported
  8 passed, and nothing in the suite could have said otherwise.
*/
function dottedKeys(node: unknown, prefix = ""): string[] {
  if (node === null || typeof node !== "object") return [];
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => [
    ...(k.includes(".") ? [prefix ? `${prefix}.${k}` : k] : []),
    ...dottedKeys(v, prefix ? `${prefix}.${k}` : k),
  ]);
}
const dotted = [...dottedKeys(en), ...dottedKeys(th)];
check("no key contains a dot, at any level", dotted.length === 0,
  dotted.length
    ? `unreachable: ${dotted.slice(0, 4).join(", ")} — t() splits on "." and would never find them`
    : "a flat key would pass every other check here and render as its own name");

const missingInTh = enKeys.filter((k) => !thKeys.includes(k));
check("every English key has a Thai counterpart", missingInTh.length === 0,
  missingInTh.length ? missingInTh.slice(0, 8).join(", ") : `${enKeys.length} keys`);

/*
  A Thai key English does not have is the typo case, and it is the DANGEROUS
  direction: the reader sees English, assumes the translation is pending, and the
  real bug — a misspelled key nothing will ever read — is invisible.
*/
const orphanInTh = thKeys.filter((k) => !enKeys.includes(k));
check("CANARY: no Thai key exists that English lacks", orphanInTh.length === 0,
  orphanInTh.length ? `orphaned: ${orphanInTh.slice(0, 8).join(", ")}` : "none");

/* ---------------------------------------------------------------- values --- */

function valueAt(source: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>(
    (n, part) => (n && typeof n === "object" ? (n as Record<string, unknown>)[part] : undefined),
    source,
  );
}

const blank = enKeys.filter((k) => {
  const v = valueAt(th, k);
  return typeof v === "string" && v.trim() === "";
});
check("no Thai value is an empty string", blank.length === 0,
  blank.length ? blank.slice(0, 6).join(", ") : "none — a blank would render as nothing at all");

/*
  A Thai value identical to its English one is usually an untranslated
  placeholder. A few are legitimately the same — a product name, a variable-only
  string — so this REPORTS rather than fails. A check that cries wolf on
  "KarantAI" gets muted, and then it catches nothing.
*/
const identical = enKeys.filter((k) => {
  const e = valueAt(en, k), t = valueAt(th, k);
  return typeof e === "string" && e === t;
});
console.log(
  `  \x1b[2mNOTE\x1b[0m  ${identical.length} value(s) identical in both languages` +
  (identical.length ? `: ${identical.slice(0, 5).join(", ")}` : ""),
);

/*
  PLACEHOLDERS MUST SURVIVE TRANSLATION.

  `{email}` dropped from a Thai string does not fail, error or warn — it renders
  a sentence with the address missing, which reads as a bug in the product
  rather than in a translation file. Word ORDER may differ freely; the SET of
  placeholders may not.
*/
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const drifted: string[] = [];
for (const k of enKeys) {
  const e = valueAt(en, k), t = valueAt(th, k);
  if (typeof e !== "string" || typeof t !== "string") continue;
  const a = placeholders(e).join(","), b = placeholders(t).join(",");
  if (a !== b) drifted.push(`${k} (en: ${a || "none"} · th: ${b || "none"})`);
}
check("CANARY: every {placeholder} survives translation", drifted.length === 0,
  drifted.length ? drifted.slice(0, 5).join(" | ") : "checked every string pair");

/* ----------------------------------------------------------------- config --- */

check("the default locale is one of the configured locales",
  (LOCALES as readonly string[]).includes(DEFAULT_LOCALE), `default=${DEFAULT_LOCALE}`);

check("every locale has an endonym for the switcher",
  LOCALES.every((l) => (LOCALE_LABELS[l] ?? "").trim().length > 0),
  LOCALES.map((l) => `${l}=${LOCALE_LABELS[l]}`).join(" · "));

/*
  The dictionaries are named after the locales, so a third language added to
  LOCALES without a file would otherwise fail at build time in `dictionary.ts`
  with an import error that names a path rather than a cause.
*/
check("a dictionary exists for each configured locale", LOCALES.length === 2,
  `${LOCALES.join(", ")} — add the import in dictionary.ts when this changes`);

summary({ name: "messages-checks", passed: pass, failed: fail });

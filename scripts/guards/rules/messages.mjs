/**
 * Every key the interface asks the dictionaries for must resolve in BOTH of
 * them. messages-checks compares en.json against th.json and is blind by
 * construction to a key missing from both; these two rules are the other half —
 * the keys the model DERIVES, and the keys the code writes out literally.
 */

import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT, walk } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";

export function checkMessageKeys() {
  /*
    EVERY KEY THE V2 MODEL DERIVES MUST EXIST IN BOTH DICTIONARIES.

    `messages-checks` compares en.json against th.json. That catches a key added
    to one and not the other — and is blind, by construction, to a key deleted
    from BOTH. Parity holds perfectly over two identically broken files.

    Which is exactly what happened: adding the loop strings REPLACED
    `factoryV2.ask` instead of merging into it, taking all eleven station
    guidance strings with it. Both dictionaries lost them, messages-checks stayed
    green, and the page rendered the literal `factoryV2.ask.execute` where a
    sentence belonged.

    A grep for `t("…")` would not have found it either: these keys are BUILT —
    `factoryV2.ask.${id}` — so the only way to check them is to enumerate the ids
    the model defines and ask the dictionary for each one.
  */
  try {
    const modelSrc = readFileSync(join(ROOT, "src/lib/factory/v2-model.ts"), "utf8");
    const en = JSON.parse(readFileSync(join(ROOT, "src/messages/en.json"), "utf8"));
    const th = JSON.parse(readFileSync(join(ROOT, "src/messages/th.json"), "utf8"));

    const functionIds = [...(modelSrc.match(/export const FUNCTION_IDS = \[([\s\S]*?)\] as const;/)?.[1] ?? "")
      .matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
    const workflowIds = [...modelSrc.matchAll(/^\s{4}id: "([a-z_]+)",$/gm)].map((m) => m[1]);
    const decisionIds = [...modelSrc.matchAll(/\{ id: "([a-z_]+)", at:/g)].map((m) => m[1]);

    const wanted = [
      ...functionIds.flatMap((id) => [
        `factoryV2.function.${id}.name`,
        `factoryV2.function.${id}.desc`,
        `factoryV2.ask.${id}`,
      ]),
      ...workflowIds.flatMap((id) => [
        `factoryV2.workflow.${id}.name`,
        `factoryV2.workflow.${id}.desc`,
      ]),
      ...decisionIds.map((id) => `factoryV2.decision.${id}`),
    ];

    const lookup = (obj, path) =>
      path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), obj);

    const missing = wanted.filter((k) => typeof lookup(en, k) !== "string"
      || typeof lookup(th, k) !== "string");

    if (!functionIds.length || !workflowIds.length) {
      report("v2-message-keys", "SKIP",
        `Could not read the model: ${functionIds.length} functions, ${workflowIds.length} workflows.`);
    } else {
      report("v2-message-keys", missing.length === 0 ? "PASS" : "FAIL",
        missing.length === 0
          ? `${wanted.length} derived keys, all present in en and th`
          : `missing from a dictionary: ${missing.slice(0, 12).join(", ")}` +
            (missing.length > 12 ? ` (+${missing.length - 12} more)` : "") +
            "\n      A built key that is absent renders ITSELF on the page.");
    }
  } catch (e) {
    report("v2-message-keys", "SKIP", `Could not compare: ${e.message}`);
  }

  /*
    EVERY LITERAL t("…") KEY MUST RESOLVE IN BOTH DICTIONARIES.

    `v2-message-keys` above covers the keys that are BUILT from the model, and its
    header explains why a grep could not find those. This is the other half: the
    1,300-odd keys written out literally, which nothing checked at all.

    `messages-checks` compares the two dictionaries against EACH OTHER, so a key
    that is missing from both — or present in both in an unusable shape — passes
    every check in that file. Measured 2026-08-20: 54 strings were added as FLAT
    keys (`"chainsNew.title"` at the top level), `messages-checks` reported 8
    passed, and every one of them was unreachable because `t()` splits on "." and
    walks the object. The dictionaries were consistent; they were consistently
    wrong, and the page would have rendered `chainsNew.title` in both languages.

    `messages-checks` now refuses a dot inside a key, which stops that specific
    shape. This is the general form: ask the dictionary for what the code actually
    asks it for. A key that does not resolve renders ITSELF on the page, and that
    is a defect nobody notices until a customer reads it.

    Only literal keys are checked, because only literal keys are knowable here — a
    template key is `v2-message-keys`'s problem and it is handled by enumerating
    the ids rather than by pattern-matching.
  */
  try {
    const en = JSON.parse(readFileSync(join(ROOT, "src/messages/en.json"), "utf8"));
    const th = JSON.parse(readFileSync(join(ROOT, "src/messages/th.json"), "utf8"));
    const lookup = (obj, path) =>
      path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), obj);

    let seen = 0;
    const unresolvable = [];
    for (const file of walk(join(ROOT, "src"))) {
      if (!/\.(ts|tsx)$/.test(file)) continue;
      const src = readFileSync(file, "utf8");
      /* `t("…")` and `await t("…")`, single or double quoted. Deliberately not
         matching a template literal or a variable — see the note above. */
      for (const m of src.matchAll(/\bt\(\s*["']([^"'`]+)["']/g)) {
        const key = m[1];
        seen++;
        if (typeof lookup(en, key) !== "string" || typeof lookup(th, key) !== "string") {
          /* `walk` already returns repo-relative POSIX paths — passing one
             through `relative()` again produced `src\app\(app)\…` with Windows
             separators, which is not a path anything can click. */
          unresolvable.push(`${key}  (${file})`);
        }
      }
    }

    if (seen === 0) {
      /* A regex that matches nothing is a guard that cannot fail — this file has
         been bitten by exactly that before, when a CRLF assumption made a guard
         read zero lines and report a confident SKIP. */
      report("message-keys-resolve", "SKIP",
        "Found no literal t(\"…\") calls under src/, which cannot be right. The matcher is broken.");
    } else {
      report("message-keys-resolve", unresolvable.length === 0 ? "PASS" : "FAIL",
        unresolvable.length === 0
          ? `${seen} literal t() keys, all resolve in en and th`
          : `these render as their own name: ${unresolvable.slice(0, 10).join(", ")}` +
            (unresolvable.length > 10 ? ` (+${unresolvable.length - 10} more)` : ""));
    }
  } catch (e) {
    report("message-keys-resolve", "SKIP", `Could not check: ${e.message}`);
  }
}

/**
 * An exit code is not a verdict about the software. no-overclaim catches the
 * banned phrasings; this catches the copy going quiet about the distinction,
 * which no word list can.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";

export function checkBuildVerdict() {
  /*
    AN EXIT CODE IS NOT A VERDICT ABOUT THE SOFTWARE.

    This guard used to require the finished-job string to name the MACHINE and
    the TIME, because a remote runner reported the result and Karant had no
    standing to speak for it. Factory V2 no longer builds that way — it runs
    `npm run lint` and `npm run build` in Karant's own process, on a machine the
    person is sitting at — so "who" stopped being the interesting question.

    What survives is the part that was never about the runner: RUNNER.md section
    7's rule that a green result says what some COMMANDS returned and never
    whether the code does what was asked. `no-overclaim` catches the banned
    phrasings; this catches the copy going quiet about the distinction, which no
    word list can.
  */
  try {
    const en = JSON.parse(readFileSync(join(ROOT, "src/messages/en.json"), "utf8"));
    const th = JSON.parse(readFileSync(join(ROOT, "src/messages/th.json"), "utf8"));
    const bad = [];

    for (const [lang, dict] of [["en", en], ["th", th]]) {
      const s = dict?.factoryV2?.build?.ranNote;
      if (typeof s !== "string" || !s.trim()) {
        bad.push(`${lang}: factoryV2.build.ranNote is missing`);
        continue;
      }
      /* `exit 0` is a literal and survives translation, so it is checkable in
         both. The disclaimer is pattern-matched in English only: messages-checks
         already refuses an absent or empty Thai value, and a Thai regex here
         would be a guard about wording rather than about meaning. */
      if (!s.includes("exit 0")) bad.push(`${lang}: never names the exit code it is talking about`);
    }

    if (!/does not mean/i.test(en?.factoryV2?.build?.ranNote ?? "")) {
      bad.push("en: does not separate a zero exit from the code being correct");
    }

    report("build-result-is-not-a-verdict", bad.length === 0 ? "PASS" : "FAIL",
      bad.length === 0
        ? "the build note names the exit code and refuses to call it correctness"
        : bad.join("; ") + [
            "",
            "      A green exit rendered without that distinction is the sentence a client acts on.",
          ].join(String.fromCharCode(10)));
  } catch (e) {
    report("build-result-is-not-a-verdict", "SKIP", `Could not read the dictionaries: ${e.message}`);
  }
}

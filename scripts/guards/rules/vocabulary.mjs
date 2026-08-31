/**
 * One vocabulary, held in more than one file.
 *
 * Three rules with one shape: a list that TypeScript and SQL both carry, and
 * nothing but somebody remembering keeps them equal. Every drift here is silent
 * and lands on a person who is waiting for an answer.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, walk } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";

export function checkSharedVocabulary() {
  /*
    NO HARD-CODED CLAIM ABOUT WHICH LINES THE DATABASE ACCEPTS.

    `v2-model.ts` carried `inFactory: boolean` per line, meaning "the CHECK on
    `runs.workflow_row` accepts this". It went stale for FOUR of ten lines when
    `0055` widened that CHECK, and four cards went on telling people a line could
    not be run for months after the database had accepted it.

    Correcting the values was not the fix — a hard-coded fact about the database
    is what went stale, and re-hard-coding it just resets the clock.
    `workflow-row-vocabulary` above already requires this list, the CHECK and
    `karant_workflow_rows()` to be IDENTICAL, which makes `inFactory: false`
    unreachable beside a passing guard: the field could no longer be anything but
    `true`, so its border, chips and note were branches nothing could take.

    It is DERIVED now — `isKnownRow()` reads `WORKFLOW_ROWS`, the copy of the
    CHECK. This guard fails if the declaration comes back, because the next person
    to add a line will reach for the field they see beside the others.
  */
  try {
    const model = readFileSync(join(ROOT, "src/lib/factory/v2-model.ts"), "utf8");
    const declared = [...model.matchAll(/^\s*inFactory\s*:/gm)].length;
    if (declared > 0) {
      report("no-declared-infactory", "FAIL",
        `v2-model.ts declares \`inFactory\` ${declared} time(s).` + "\n" +
        "      It is a hard-coded claim about a CHECK, and that is what went stale for four lines\n" +
        "      when 0055 widened it. Derive it with isKnownRow() from WORKFLOW_ROWS instead.");
    } else {
      report("no-declared-infactory", "PASS",
        "no line declares whether the database accepts it; the UI derives it from WORKFLOW_ROWS");
    }
  } catch (e) {
    report("no-declared-infactory", "SKIP", `Could not check: ${e.message}`);
  }

  /*
    ONE DECISION-POINT VOCABULARY, IN TWO FILES.

    `0060` puts a CHECK on `asks.decision_point` and `decisions.decision_point`;
    `v2-model.ts` carries the same vocabulary as the decisions each production
    line stops at. Two places holding one list is two places that drift, and this
    is the third time in this repository — `WORKFLOW_ROWS` against 0055's CHECK
    and the bundle path rules against the key rules were the first two.

    The drift is silent in the worst direction: add a decision to a line in
    TypeScript, and the run walks to it, stops a person there, and the database
    refuses to record the ask — at the moment somebody is waiting to answer it.

    Compared as SETS. Order is the model's and is not a correctness property.
  */
  try {
    const modelSrc = readFileSync(join(ROOT, "src/lib/factory/v2-model.ts"), "utf8");
    const sql = readFileSync(join(ROOT, "supabase/migrations/0060_decision_points.sql"), "utf8");

    /* Each workflow block, so a decision is paired with the line it belongs to —
       the stored value is `line.decision` and a bare id would compare clean while
       being wrong. */
    const fromModel = new Set();
    for (const block of modelSrc.split(/\n  \{/)) {
      const line = block.match(/id:\s*"([a-z_]+)",/);
      if (!line) continue;
      for (const m of block.matchAll(/\{\s*id:\s*"([a-z_]+)",\s*at:/g)) {
        fromModel.add(`${line[1]}.${m[1]}`);
      }
    }

    const fromSql = new Set(
      [...sql.matchAll(/'([a-z_]+\.[a-z_]+)'/g)].map((m) => m[1]),
    );

    const missingInSql = [...fromModel].filter((v) => !fromSql.has(v));
    const missingInModel = [...fromSql].filter((v) => !fromModel.has(v));

    if (fromModel.size === 0 || fromSql.size === 0) {
      report("decision-point-vocabulary", "SKIP",
        `Could not read both lists: ${fromModel.size} from the model, ${fromSql.size} from 0060.`);
    } else if (missingInSql.length === 0 && missingInModel.length === 0) {
      report("decision-point-vocabulary", "PASS",
        `${fromModel.size} decision points, identical in v2-model.ts and 0060's CHECK`);
    } else {
      report("decision-point-vocabulary", "FAIL",
        [
          missingInSql.length ? `in the model, NOT in 0060: ${missingInSql.join(", ")}` : "",
          missingInModel.length ? `in 0060, NOT in the model: ${missingInModel.join(", ")}` : "",
          "      A line that stops at a decision the database refuses fails when somebody is waiting to answer it.",
        ].filter(Boolean).join(String.fromCharCode(10) + "      "));
    }
  } catch (e) {
    report("decision-point-vocabulary", "SKIP", `Could not compare: ${e.message}`);
  }

  /*
    ONE LINE VOCABULARY, NOW IN THREE FILES.

    `v2-model.ts` carries WORKFLOW_TYPES. `0055` puts the same ten values in
    `runs.workflow_row`'s CHECK. `0065` adds a third copy — `karant_workflow_rows()`
    — because a CHECK cannot subquery, so constraining `run_chains.plan_lines`
    needed the list reachable from an IMMUTABLE function.

    This guard's own predecessor already names the pattern: "Two places holding one
    list is two places that drift, and this is the third time in this repository."
    Three places is worse, and the third was added knowingly, so it arrives with
    the check rather than before it.

    The drift is silent and it lands on a person. Add a line in TypeScript only,
    and the planner offers it, somebody picks it, and `run_chains` refuses the
    plan. Add it to 0065 only, and a plan stores clean and then every `runs` row
    it tries to create is refused by 0055's CHECK — one layer further in, with the
    money already spent on station 0.

    Compared as SETS across all three. Order is presentational.
  */
  try {
    const modelSrc = readFileSync(join(ROOT, "src/lib/factory/v2-model.ts"), "utf8");
    const sql55 = readFileSync(join(ROOT, "supabase/migrations/0055_workflow_rows_ten.sql"), "utf8");
    const sql65 = readFileSync(join(ROOT, "supabase/migrations/0065_run_chains.sql"), "utf8");

    /* The model's ids are the `id:` of each WORKFLOW_TYPES entry — the same shape
       the decision-point guard above walks, minus the nested decisions. */
    const fromModel = new Set(
      /*
        `\s*` between the fields, not a literal newline and indent.

        The first version of this read ZERO lines and reported a confident SKIP:
        v2-model.ts is CRLF on this checkout, so `,\n    uses:` could never match.
        A guard that cannot read its input is not a guard, and SKIP is exactly the
        status that makes that comfortable to walk past — the runner prints "A
        skipped guard has NOT passed" for this reason.
      */
      [...modelSrc.matchAll(/id:\s*"([a-z_]+)",\s*uses:/g)].map((m) => m[1]),
    );
    const inCheck = sql55.slice(sql55.indexOf("runs_workflow_row_check"));
    const from55 = new Set([...inCheck.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]));
    const fnBody = sql65.slice(sql65.indexOf("karant_workflow_rows()"));
    const from65 = new Set(
      [...fnBody.slice(0, fnBody.indexOf("$$", fnBody.indexOf("$$") + 2)).matchAll(/'([a-z_]+)'/g)].map((m) => m[1]),
    );

    const sizes = [fromModel.size, from55.size, from65.size];
    if (sizes.some((n) => n === 0)) {
      report("workflow-row-vocabulary", "SKIP",
        `Could not read all three lists: model ${sizes[0]}, 0055 ${sizes[1]}, 0065 ${sizes[2]}.`);
    } else {
      const all = new Set([...fromModel, ...from55, ...from65]);
      const gaps = [];
      for (const v of all) {
        const missing = [
          !fromModel.has(v) ? "v2-model.ts" : "",
          !from55.has(v) ? "0055" : "",
          !from65.has(v) ? "0065" : "",
        ].filter(Boolean);
        if (missing.length) gaps.push(`${v} missing from ${missing.join(" and ")}`);
      }
      if (gaps.length === 0) {
        report("workflow-row-vocabulary", "PASS",
          `${all.size} workflows, identical in v2-model.ts, 0055's CHECK and 0065's karant_workflow_rows()`);
      } else {
        report("workflow-row-vocabulary", "FAIL",
          gaps.concat([
            "A line the planner offers and the database refuses fails AFTER station 0 has been paid for.",
          ]).join(String.fromCharCode(10) + "      "));
      }
    }
  } catch (e) {
    report("workflow-row-vocabulary", "SKIP", `Could not compare: ${e.message}`);
  }
}

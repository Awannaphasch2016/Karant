/**
 * One vocabulary, held in more than one file.
 *
 * Three rules with one shape: a list that TypeScript and SQL both carry, and
 * nothing but somebody remembering keeps them equal. Every drift here is silent
 * and lands on a person who is waiting for an answer.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT, walk } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";

/*
  THE CURRENT DEFINITION, NOT THE MIGRATION THAT HAPPENED TO INTRODUCE IT.

  These rules used to read `0055`, `0060` and `0065` BY FILENAME. That made the
  correct way to add a workflow — a NEW migration re-issuing the constraint —
  fail the build reporting a drift that did not exist, and left exactly one
  green path: EDITING AN APPLIED MIGRATION, which `0060`'s own header calls the
  worse option ("rewriting applied history is worse than a comment that
  disagrees with a constraint sitting one file away"). The guard punished the
  right behaviour and rewarded the wrong one.

  A migration directory is an ordered log and the LAST writer wins, so the
  current definition is the one in the highest-numbered migration that defines
  it. That is what these helpers resolve, and every rule below REPORTS which
  file it resolved — a guard that silently changes which artefact it is reading
  is a guard nobody can audit.

  Comments are stripped before any value is extracted: the extractors read
  quoted literals, and a SQL note inside a CHECK body — `0055` carries "the
  original six — software delivery" — is not part of the vocabulary. The old
  filename-pinned code got away with not stripping only because those particular
  comments happen to hold no quoted lowercase word.
*/

/** Every migration, oldest first. The filenames sort lexically because they are zero-padded. */
function migrationFiles() {
  try {
    return readdirSync(join(ROOT, "supabase/migrations"))
      .filter((f) => /^\d+_.*\.sql$/.test(f))
      .sort();
  } catch {
    return [];
  }
}

/** SQL with `--` line comments and block comments removed. */
function stripSql(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n]*/g, " ");
}

/**
 * The LAST migration whose (comment-stripped) body matches `defines`, with the
 * extracted value. `extract` returns null when it cannot read the definition,
 * which is treated as "this file does not define it" rather than as an empty set —
 * an empty set would compare as a total drift and blame the wrong artefact.
 */
function latestDefinition(defines, extract) {
  for (const name of migrationFiles().slice().reverse()) {
    let sql;
    try {
      sql = stripSql(readFileSync(join(ROOT, "supabase/migrations", name), "utf8"));
    } catch {
      continue;
    }
    if (!defines.test(sql)) continue;
    const value = extract(sql);
    if (value && value.size) return { file: name, values: value };
  }
  return null;
}

/** The quoted literals inside the parentheses that follow `in (` at `from`. */
function inListAt(sql, from) {
  const open = sql.indexOf("(", sql.indexOf(" in ", from));
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < sql.length; i++) {
    if (sql[i] === "(") depth++;
    else if (sql[i] === ")" && --depth === 0) {
      return new Set([...sql.slice(open, i).matchAll(/'([a-z_.]+)'/g)].map((m) => m[1]));
    }
  }
  return null;
}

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

    /* Whichever migration last re-issued `asks_decision_point_check` — see the
       header. `0060` is that migration today, and the day it stops being it,
       this reads the new one instead of failing on a drift that does not exist. */
    const sql = latestDefinition(
      /add\s+constraint\s+asks_decision_point_check/i,
      (src) => inListAt(src, src.lastIndexOf("add constraint asks_decision_point_check")),
    );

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

    const fromSql = sql ? new Set([...sql.values].filter((v) => v.includes("."))) : new Set();

    const missingInSql = [...fromModel].filter((v) => !fromSql.has(v));
    const missingInModel = [...fromSql].filter((v) => !fromModel.has(v));

    if (fromModel.size === 0 || fromSql.size === 0) {
      report("decision-point-vocabulary", "SKIP",
        `Could not read both lists: ${fromModel.size} from the model, ${fromSql.size} from ` +
        `${sql ? sql.file : "no migration defining asks_decision_point_check"}.`);
    } else if (missingInSql.length === 0 && missingInModel.length === 0) {
      report("decision-point-vocabulary", "PASS",
        `${fromModel.size} decision points, identical in v2-model.ts and ${sql.file}'s CHECK`);
    } else {
      report("decision-point-vocabulary", "FAIL",
        [
          missingInSql.length ? `in the model, NOT in ${sql.file}: ${missingInSql.join(", ")}` : "",
          missingInModel.length ? `in ${sql.file}, NOT in the model: ${missingInModel.join(", ")}` : "",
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

    /*
      RESOLVED, NOT PINNED. `0055` and `0065` are where these two live today;
      a new migration re-issuing either is the CORRECT way to add a workflow,
      and this reads whichever file last did it. See the header.
    */
    const check = latestDefinition(
      /add\s+constraint\s+runs_workflow_row_check/i,
      (src) => inListAt(src, src.lastIndexOf("add constraint runs_workflow_row_check")),
    );
    const fn = latestDefinition(
      /create\s+(or\s+replace\s+)?function\s+karant_workflow_rows\s*\(/i,
      (src) => {
        /* The last CREATE, not the last mention: `comment on function
           karant_workflow_rows() is …` sits after the definition in 0065 and a
           plain lastIndexOf lands on it, where there is no body to read. */
        let at = -1;
        for (const m of src.matchAll(/create\s+(?:or\s+replace\s+)?function\s+karant_workflow_rows\s*\(/gi)) at = m.index;
        if (at < 0) return null;
        const open = src.indexOf("$$", at);
        const close = open < 0 ? -1 : src.indexOf("$$", open + 2);
        if (open < 0 || close < 0) return null;
        return new Set([...src.slice(open, close).matchAll(/'([a-z_]+)'/g)].map((m) => m[1]));
      },
    );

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
      /*
        COMMENTS ARE ALLOWED BETWEEN `id` AND `uses`, and this pattern refused
        them until 2026-09-13. `code_review` gained a comment explaining its new
        Execute and this rule reported it "missing from v2-model.ts" — a line
        that was plainly there, three lines further down. A vocabulary guard
        that answers "absent" when it means "not formatted the way I expected"
        is worse than no guard, because the message sends the reader to look for
        a deletion that never happened.
      */
      /* `\/\/.*` rather than `[^\n]*` — `.` already stops at a newline without
         the `s` flag, and writing the escape got it emitted as a literal
         newline once, which split the pattern in half and CRASHED the suite
         rather than failing it. */
      [...modelSrc.matchAll(/id:\s*"([a-z_]+)",(?:\s|\/\*[\s\S]*?\*\/|\/\/.*)*uses:/g)].map((m) => m[1]),
    );
    const fromCheck = check ? check.values : new Set();
    const fromFn = fn ? fn.values : new Set();
    const checkName = check ? check.file.slice(0, 4) : "the CHECK";
    const fnName = fn ? fn.file.slice(0, 4) : "karant_workflow_rows()";

    const sizes = [fromModel.size, fromCheck.size, fromFn.size];
    if (sizes.some((n) => n === 0)) {
      report("workflow-row-vocabulary", "SKIP",
        `Could not read all three lists: model ${sizes[0]}, ` +
        `${check ? check.file : "no migration defines runs_workflow_row_check"} ${sizes[1]}, ` +
        `${fn ? fn.file : "no migration defines karant_workflow_rows()"} ${sizes[2]}.`);
    } else {
      const all = new Set([...fromModel, ...fromCheck, ...fromFn]);
      const gaps = [];
      for (const v of all) {
        const missing = [
          !fromModel.has(v) ? "v2-model.ts" : "",
          !fromCheck.has(v) ? checkName : "",
          !fromFn.has(v) ? fnName : "",
        ].filter(Boolean);
        if (missing.length) gaps.push(`${v} missing from ${missing.join(" and ")}`);
      }
      if (gaps.length === 0) {
        report("workflow-row-vocabulary", "PASS",
          `${all.size} workflows, identical in v2-model.ts, ${check.file}'s CHECK ` +
          `and ${fn.file}'s karant_workflow_rows()`);
      } else {
        report("workflow-row-vocabulary", "FAIL",
          gaps.concat([
            `Read from ${check.file} (CHECK) and ${fn.file} (karant_workflow_rows()) — the latest migration defining each.`,
            "A line the planner offers and the database refuses fails AFTER station 0 has been paid for.",
          ]).join(String.fromCharCode(10) + "      "));
      }
    }
  } catch (e) {
    report("workflow-row-vocabulary", "SKIP", `Could not compare: ${e.message}`);
  }
}

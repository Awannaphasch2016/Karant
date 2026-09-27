#!/usr/bin/env node
/*
  Fixtures for the fleet alarm's binding rule.

  THE SECOND ARROW. Anak, 2026-09-20: a fault he finds should not stop at prose
  — it should become a check. He caught that the alarm could not tell "down"
  from "done". This is that fault, as a suite. Row 12 of assumption-types.md is
  the prose half; this is the half that bites.

  Every case is drawn from the real fleet on the day the fault was found.
*/
import { alarmDecisions } from "./lib/fleet-alarm.mjs";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const decl = JSON.parse(readFileSync(resolve(REPO, "docs/agents/bodies.json"), "utf8"));
const NOW = Date.parse("2026-09-20T21:00:00Z");
const mins = (n) => NOW - n * 60000;

let pass = 0, fail = 0;
const check = (name, ok, detail) => { console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`); ok ? pass++ : fail++; };
const kinds = (d) => Object.fromEntries(d.map((x) => [x.id, x.kind]));

/* The two alarms that were firing wrongly on the day. */
const realWorld = { "aws-lambda": mins(3), "codespace": mins(2), "aws-fargate": mins(5491), "daytona-eadff164": mins(5746) };
const d1 = kinds(alarmDecisions(decl, realWorld, NOW));
check("a finished EPHEMERAL body does not alarm", d1["aws-fargate"] === undefined,
  "aws-fargate self-terminated on purpose after 5 beats");
check("a RETIRED body does not alarm", d1["daytona-eadff164"] === undefined,
  "credits depleted 4 days earlier, nothing to act on");
check("a healthy STANDING body does not alarm", d1["aws-lambda"] === undefined && d1["codespace"] === undefined);

/* The alarm must still bite when a declared standing body actually dies. */
const lambdaDown = { ...realWorld, "aws-lambda": mins(75) };
check("a STANDING body past its limit DOES alarm", kinds(alarmDecisions(decl, lambdaDown, NOW))["aws-lambda"] === "red",
  "75min against a 20min limit");

/* Per-body limits, not one global 40. */
const lambdaLate = { ...realWorld, "aws-lambda": mins(30) };
check("per-body limit is honoured", kinds(alarmDecisions(decl, lambdaLate, NOW))["aws-lambda"] === "red",
  "30min passes codespace's 40 and fails lambda's 20");

/* Absence is not innocence. */
const neverBeat = { "codespace": mins(2) };
check("a STANDING body that NEVER beat alarms", kinds(alarmDecisions(decl, neverBeat, NOW))["aws-lambda"] === "red",
  "silence must not skip the subject");

/* Binding is not blindness. */
const stranger = { ...realWorld, "mystery-vps": mins(1) };
check("an UNDECLARED beating body is reported", kinds(alarmDecisions(decl, stranger, NOW))["mystery-vps"] === "undeclared");

/* Recovery. */
const recovered = kinds(alarmDecisions(decl, realWorld, NOW, { "aws-lambda": true }));
check("a recovered body goes green", recovered["aws-lambda"] === "green");

console.log(`SUMMARY fleet-alarm-checks ${pass}/${pass + fail}${fail ? ` · ${fail} failed` : ""}`);
process.exit(fail ? 1 : 0);

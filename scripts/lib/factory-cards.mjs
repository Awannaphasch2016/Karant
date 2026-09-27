/*
  FACTORY CARDS — what a factory run looks like from a phone.

  Anak, 2026-09-21: "we can do a Telegram UI/UX for the software factories.
  I want a prototype of that one."

  The web punch-card shows the MODEL. This shows the EXPERIENCE: a run walks
  its line's stations, and at each station where a decision is owed it STOPS
  and asks the person one question — the one its decision type names.

  Three card kinds, and they are different on purpose:

    STATION  a station ran. One line, in flow, below the last. No buttons —
             nothing is owed, and a card with buttons that do nothing is the
             rubber-stamp failure.
    GATE     a person is owed an answer. The question is the DECISION TYPE's
             question, not a container title: "which way?" not "Direction".
             Buttons are the answers. The walk does not advance until one is
             pressed — a gate that can be scrolled past is not a gate.
    RUN      the whole picture: the dot ribbon, where it stopped, what is owed.

  A DRY WALK builds nothing and bills nothing, and every card says so. The
  banner is not softened per card, because a wording chosen per deliverable
  is a wording that can be softened per deliverable.
*/

export const STATIONS = ["trigger","perceive","interpret","reconstruct","evaluate",
                         "decide","plan","execute","verify","confirm","continue"];

/** The six decision types, bound to the station that asks each. */
export const TYPES = {
  interpret: { type: "Scope",      ask: "what is in scope here?",       answers: ["as written", "narrower", "ask the client"] },
  evaluate:  { type: "Assessment", ask: "how serious is this?",          answers: ["blocking", "material", "minor"] },
  decide:    { type: "Direction",  ask: "which way?",                    answers: ["option A", "option B", "neither — rethink"] },
  plan:      { type: "Approach",   ask: "how, and when?",                answers: ["as planned", "smaller first", "sequence it differently"] },
  verify:    { type: "Accuracy",   ask: "is this right?",                answers: ["correct", "wrong — send back", "cannot tell yet"] },
  confirm:   { type: "Approval",   ask: "may this go?",                  answers: ["approve", "hold", "reject"] },
};

/** The dot ribbon: where the run is, at a glance, in one line. */
export function ribbon(line, at, answered = new Set()) {
  const on = new Set(line.uses);
  const gates = new Set(line.decisions.map((d) => d.at));
  return STATIONS.map((s, i) => {
    const n = i + 1;
    if (!on.has(n)) return "·";                       // skipped by this line
    // A station with two decisions stays a gate until BOTH are answered.
    const owed = line.decisions.filter((d) => d.at === s && !answered.has(d.id)).length;
    if (owed) return s === at ? "⏸" : "◆";
    if (s === at) return "▶";
    return STATIONS.indexOf(at) > i ? "●" : "○";      // done vs not yet reached
  }).join(" ");
}

export function stationCard(line, station, n) {
  return { text: `${n}. *${station}* — ran\n\`${ribbon(line, station)}\`` };
}

/*
  KEYED BY DECISION, NOT BY STATION. Found by the dry walk before a button was
  ever pressed: requirement_discovery and customer_support each declare TWO
  decisions at `decide` — solution_approach and what_not_to_build are
  different questions owed at the same station. A walk that marks a STATION
  answered asks the first and silently swallows the second, which is a gate
  that never gets asked: worse than a missing gate, because the ribbon would
  show it satisfied.
*/
export function gatesAt(line, station, answered) {
  return line.decisions.filter((d) => d.at === station && !answered[d.id]);
}

export function gateCard(line, station, decisionId, runId, nth = null) {
  const t = TYPES[station];
  if (!t) return null;
  return {
    text: [
      `⏸ *${t.ask}*`,
      ``,
      `_${t.type} · at ${station} · ${decisionId.replace(/_/g, " ")}${nth ? ` · ${nth}` : ""}_`,
      `\`${ribbon(line, station)}\``,
      ``,
      `_The walk is stopped. It does not advance until you answer._`,
    ].join("\n"),
    kb: { inline_keyboard: [t.answers.map((a, i) => ({
      text: a, callback_data: `fac:${runId}:${decisionId}:${i}`.slice(0, 60) }))] },
  };
}

export function runCard(line, at, answered, dry = true) {
  const gates = line.decisions.length, done = answered.size;
  return {
    text: [
      `🏭 *${line.id}*  ${line.uses.length} of 11 stations`,
      `\`${ribbon(line, at, answered)}\``,
      ``,
      `at *${at}* · ${done} of ${gates} decisions answered`,
      dry ? `\n⚠ *DRY WALK* — no station does work, nothing is built, nothing is billed. The STOPS are real; the WORK is not.` : "",
    ].join("\n"),
  };
}

/** ▶ here · ⏸ stopped on you · ◆ a gate ahead · ● done · ○ not yet · · skipped */
export const LEGEND = "▶ here · ⏸ stopped on you · ◆ gate ahead · ● done · ○ ahead · · skipped by this line";

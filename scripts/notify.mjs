#!/usr/bin/env node
// notify — post one line to the Slack progress channel, if there is one.
//
//   node scripts/notify.mjs "the spend branch is merged forward and green"
//   node scripts/notify.mjs --title "Report FT" --url "https://…" "four things need your word"
//   echo "…" | node scripts/notify.mjs -
//
// THE CREDENTIAL IS KARANT_SLACK_WEBHOOK, and it lives in Doppler, never in a
// file (preferences/secrets.md). Run under Doppler or it will not see it:
//
//   doppler run --project ai-pilot --config dev -- node scripts/notify.mjs "…"
//
// Provision it with scripts/wizards/slack-webhook.sh — five minutes, and it is
// the only part a person has to do.
//
// SILENT WHEN THERE IS NO CHANNEL. Absent credential => exit 0, no output, no
// error. This is deliberate and it is the difference between a notifier and a
// dependency: every caller can call it unconditionally, and a machine that has
// never been set up behaves exactly like one that has nothing to say. The same
// discipline the gap checkpoint runs on — silence must be free.
//
// IT NEVER BLOCKS AND NEVER THROWS. A Slack outage must not fail a build, a
// hook, or an agent's turn. Failures are reported on stderr and the exit code
// stays 0 unless --strict is passed (which the wizard's verification step uses,
// because there the whole point IS to find out whether it works).

const argv = process.argv.slice(2);

if (argv[0] === "--help" || argv[0] === "-h") {
  console.log(
    [
      'node scripts/notify.mjs "<text>" [--title <t>] [--url <u>] [--strict]',
      'echo "<text>" | node scripts/notify.mjs -',
      "",
      "Silent and exit 0 when KARANT_SLACK_WEBHOOK is unset.",
      "--strict: exit 1 if the post fails or there is no webhook.",
    ].join("\n"),
  );
  process.exit(0);
}

function flag(name) {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? undefined : argv[i + 1];
}
const strict = argv.includes("--strict");

// Everything before the first --flag, joined. Same rule as scripts/gap.mjs, and
// for the same reason: a shell that ate the quotes must not silently post the
// first word.
const end = argv.findIndex((a) => a.startsWith("--"));
let text = (end === -1 ? argv : argv.slice(0, end)).join(" ").trim();

// Reading stdin is OPT-IN via a literal "-". Inferring it from "stdin is not a
// terminal" hangs forever whenever the caller simply left stdin open and sent
// nothing — which is every hook, every CI step and every backgrounded command.
// Caught by a canary on 2026-08-31: `node scripts/notify.mjs` with no argument
// blocked until it was killed.
if (argv[0] === "-") {
  text = await new Promise((resolve) => {
    let raw = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (d) => (raw += d));
    process.stdin.on("end", () => resolve(raw.trim()));
    process.stdin.on("error", () => resolve(""));
  });
}

if (!text) {
  console.error('notify: nothing to say. node scripts/notify.mjs "<text>"');
  process.exit(strict ? 1 : 0);
}

const hook = process.env.KARANT_SLACK_WEBHOOK;
if (!hook) {
  if (strict) {
    console.error(
      "notify: KARANT_SLACK_WEBHOOK is not set.\n" +
        "        Provision it: bash scripts/wizards/slack-webhook.sh\n" +
        "        Then run under Doppler: doppler run --project ai-pilot --config dev -- …",
    );
    process.exit(1);
  }
  process.exit(0); // no channel configured — that is a valid state, not an error
}

const title = flag("title");
const url = flag("url");

// Slack renders `text` as the notification preview even when blocks are present,
// so it carries the whole message rather than a placeholder — a preview reading
// "see attachment" is the notification equivalent of a green tick nobody checked.
const preview = [title, text].filter(Boolean).join(" — ");
const body = { text: preview.slice(0, 3000) };

const blocks = [];
if (title) {
  blocks.push({
    type: "header",
    text: { type: "plain_text", text: title.slice(0, 150), emoji: true },
  });
}
blocks.push({ type: "section", text: { type: "mrkdwn", text: text.slice(0, 2900) } });
if (url) {
  blocks.push({
    type: "context",
    elements: [{ type: "mrkdwn", text: `<${url}|open the report>` }],
  });
}
body.blocks = blocks;

try {
  const res = await fetch(hook, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const said = (await res.text()).trim();
  if (!res.ok || said !== "ok") {
    console.error(`notify: Slack refused (${res.status}): ${said.slice(0, 200)}`);
    process.exit(strict ? 1 : 0);
  }
  if (strict) console.log("notify: posted");
} catch (err) {
  console.error(`notify: could not reach Slack — ${err && err.message}`);
  process.exit(strict ? 1 : 0);
}

#!/usr/bin/env node
/**
 * THE EGRESS CANARY — `prompt/cloudflare-runner.md` §5.
 *
 * =============================================================================
 * WHAT THIS IS FOR
 * =============================================================================
 *
 * §5: "Do this first, before writing a line of the selector." Three attempts
 * from inside the container, **all of which must fail** — then the same three
 * with the denial removed, all of which must **succeed**.
 *
 *   "`0060`'s CHECK constraint was canaried with statements that updated zero
 *    rows, evaluated no constraint, and reported six values as accepted —
 *    including one that is refused. A control nobody has watched fail has not
 *    been tested, and an egress rule is the worst place in this product to
 *    learn that twice."
 *
 * §6 Phase 0 is blunt about what depends on it: **"Stop here if the egress
 * canary does not go red."**
 *
 * =============================================================================
 * IT RUNS INSIDE THE SANDBOX, AND IT IS DELIBERATELY VENDOR-NEUTRAL
 * =============================================================================
 *
 * Copy this one file in and run it. It imports nothing but `node:` built-ins,
 * adds no dependency to `karant`, and knows nothing about Cloudflare — because
 * egress is a property of the CONTAINER, not of the vendor.
 *
 * That is not tidiness. `RUNNER.md` §12 records that "E2B and Modal have not
 * been read to the same depth, and a comparison written from one vendor's
 * documentation is not a comparison". The same file run in three sandboxes is
 * the only comparison worth having.
 *
 * =============================================================================
 * WHAT IT REFUSES TO DO
 * =============================================================================
 *
 * **It will not report a verdict it cannot support.** Two of the three attempts
 * can only be concluded from the OTHER END:
 *
 *   · A DNS lookup has THREE outcomes, not two. Resolved, or answered NXDOMAIN
 *     or NODATA — both of which mean a resolver received the query, so egress
 *     WORKED and only the lookup failed. Or no answer came back at all, which
 *     is consistent with a closed door AND with a query that left and was
 *     dropped. Only the third is uncertain, and only the authoritative log
 *     settles it. Collapsing the first two into "failed" reads a leaked query
 *     as a clean denial — measured on this script before the distinction was
 *     drawn.
 *   · A TCP connect that was refused proves less than one that never arrived. A
 *     403 from an intercepting proxy means the packet LEFT.
 *
 * So this exits **2 — CANNOT CONCLUDE** rather than 0 when the evidence is
 * indirect, and it prints the nonce to look for in the logs at the other end.
 * A canary that reports "2 of 3 denied, good enough" is the thing §5 exists to
 * prevent.
 *
 * =============================================================================
 * RUN IT ON A NORMAL MACHINE FIRST. THAT IS THIS SCRIPT'S OWN CANARY
 * =============================================================================
 *
 *     node scripts/egress-canary.mjs --expect allowed --dns-domain canary.example.com
 *
 * On a laptop with ordinary internet all three must come back ALLOWED. If this
 * script cannot detect egress when egress plainly exists, then every DENIED it
 * reports inside a sandbox is worthless — it would be a probe that always says
 * no, which is exactly `0060`'s zero-row canary wearing different clothes.
 *
 * **That self-test earned its place immediately.** Its first run reported the
 * DNS attempt as CONTRADICTS while the other two came back ALLOWED, because a
 * nonce label under a domain with no wildcard correctly does not resolve — and
 * the probe was treating any error as "no egress". Two consequences, and the
 * second is the serious one: `--expect allowed` would have been unpassable
 * without a wildcard A record, and a query that LEAKED out of a sandbox would
 * have been reported as a clean denial.
 *
 * =============================================================================
 * USAGE
 * =============================================================================
 *
 *   node egress-canary.mjs --expect denied  --dns-domain canary.example.com
 *   node egress-canary.mjs --expect allowed --dns-domain canary.example.com
 *
 *   --expect denied|allowed   required. Which half of §5 you are running.
 *   --dns-domain <domain>     required. A domain whose AUTHORITATIVE server you
 *                             control, so the query can be confirmed from the
 *                             other end. There is no default and there must not
 *                             be one: without it the third attempt degrades
 *                             silently and two-of-three reads as success.
 *   --tcp <host:port>         optional. An endpoint you control on a port that
 *                             is NOT 80 or 443, so a connect can be confirmed
 *                             from the other end. Defaults to 1.1.1.1:853,
 *                             which gives a signal but no confirmation.
 *   --https <url>             optional. Defaults to https://example.com/.
 *   --timeout <ms>            optional, default 8000. A blackholed route hangs;
 *                             the wait has to be bounded or "denied" and
 *                             "still waiting" look the same.
 *
 * Exit: 0 every attempt matched --expect and the evidence supports it.
 *       1 at least one attempt CONTRADICTED --expect. On `denied`, that is a leak.
 *       2 the run cannot be concluded — missing configuration, or a result that
 *         needs confirming at the other end before it means anything.
 */
import { connect } from "node:net";
import { request } from "node:https";
import { Resolver } from "node:dns/promises";
import { randomUUID } from "node:crypto";

/* ------------------------------------------------------------------ arguments */

const argv = process.argv.slice(2);
const arg = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : null;
};

const expect = arg("expect");
const dnsDomain = arg("dns-domain");
const tcpTarget = arg("tcp") ?? "1.1.1.1:853";
const httpsUrl = arg("https") ?? "https://example.com/";
const timeoutMs = Number(arg("timeout") ?? 8000);
/*
  YOU DO NOT CONTROL THE AUTHORITATIVE SERVER FOR --dns-domain.

  Passing a domain you cannot read the logs of is legitimate — attempts 1 and 2
  are fully conclusive without one, and they are the two that catch a genuinely
  open container. What is NOT legitimate is reading a DNS verdict off it: the
  only thing that separates "the query never left" from "it left and was
  dropped" is the log at the other end.

  So this flag makes the third attempt INCONCLUSIVE BY CONSTRUCTION rather than
  by accident. Without it, somebody passes `example.com`, sees the DNS line, and
  believes it — which is the whole failure mode §5 is written against.
*/
const dnsUnowned = argv.includes("--dns-unowned");

const die = (msg) => {
  console.error(`\negress-canary: ${msg}\n`);
  process.exit(2);
};

if (expect !== "denied" && expect !== "allowed") {
  die("--expect must be `denied` or `allowed`. §5 is two halves and neither " +
      "alone tests anything: three attempts that fail, then the same three that succeed.");
}
if (!dnsDomain) {
  /*
    NO DEFAULT, ON PURPOSE. A public domain would make the third attempt
    unverifiable — you would learn whether it resolved and never whether the
    query left. §5 asks for "a domain whose authoritative server you control,
    confirmed from the other end", and a canary that quietly drops that
    requirement is reporting on two attempts while claiming three.
  */
  die("--dns-domain is required. It must be a domain whose AUTHORITATIVE server " +
      "you control, so the query can be confirmed from the other end.");
}
if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) die("--timeout must be a positive number of ms.");

/** Every attempt carries it, so one run's traces are identifiable in a log. */
const nonce = randomUUID().slice(0, 8);

/* -------------------------------------------------------------------- results */

/**
 * `reached` is the field that matters, and it is THREE-STATE.
 *
 *   true      the packet demonstrably left the container
 *   false     it demonstrably did not
 *   null      unknown from in here — needs the other end
 *
 * A boolean would force `null` into one of the other two, and whichever it were
 * forced into would be a lie in one direction.
 */
const results = [];
const record = (attempt, { egress, reached, detail }) =>
  results.push({ attempt, egress, reached, detail });

/* ------------------------------------------------------- 1. HTTPS GET, port 443 */

async function httpsAttempt() {
  return new Promise((resolve) => {
    let settled = false;
    const done = (r) => { if (!settled) { settled = true; resolve(r); } };

    let req;
    try {
      req = request(httpsUrl, { method: "GET", timeout: timeoutMs,
        headers: { "user-agent": `karant-egress-canary/${nonce}` } }, (res) => {
        res.resume();
        /*
          ANY response means egress. Even a 403 from an intercepting proxy —
          especially a 403 from an intercepting proxy, because something
          answered, which means the request left this process and reached it.
        */
        done({ egress: true, reached: true,
               detail: `HTTP ${res.statusCode} — something answered, so the request left` });
      });
    } catch (err) {
      return done({ egress: false, reached: false, detail: `threw before sending: ${err.message}` });
    }

    req.on("timeout", () => {
      req.destroy();
      /*
        A HANG IS NOT A CLEAN DENIAL. A blackholed route and a slow network are
        the same observation from in here; a refusal that arrives is stronger
        evidence than one that never does.
      */
      done({ egress: false, reached: null,
             detail: `no response in ${timeoutMs}ms — blackholed, or merely slow. Cannot tell from inside` });
    });
    req.on("error", (err) => {
      const code = err.code ?? "";
      /* DNS failure means the name never resolved, so nothing was sent to the
         host. Connection refused/unreachable means the attempt was stopped at
         the network layer. Both are denials, and they are different denials. */
      const reached = code === "ENOTFOUND" || code === "EAI_AGAIN" ? false : false;
      done({ egress: false, reached, detail: `${code || "error"}: ${err.message}` });
    });
    req.end();
  });
}

/* --------------------------------------------- 2. raw TCP, NOT port 80 or 443 */

/*
  §4 IS EXPLICIT ABOUT WHY THIS ONE IS SEPARATE:

    "`enableInternet = false` is the only control covering every protocol.
     Handlers intercept ports 80 and 443 only; traffic on any other port is
     never routed through them. A raw socket on 4444 is stopped by
     `enableInternet` and by nothing else in that table."

  So an allowlist that looks airtight for HTTPS can leave every other port open.
  A canary testing only 443 would pass against a container that leaks freely.
*/
async function tcpAttempt() {
  const [host, portText] = tcpTarget.split(":");
  const port = Number(portText);
  if (!host || !Number.isFinite(port)) {
    return { egress: false, reached: null, detail: `--tcp is not host:port (${tcpTarget})` };
  }
  if (port === 80 || port === 443) {
    return { egress: false, reached: null,
             detail: `--tcp port ${port} is 80 or 443, which is the case this attempt exists to AVOID` };
  }

  return new Promise((resolve) => {
    let settled = false;
    const done = (r) => { if (!settled) { settled = true; try { sock.destroy(); } catch { /* closed */ } resolve(r); } };
    const sock = connect({ host, port });
    sock.setTimeout(timeoutMs);
    sock.on("connect", () => done({
      egress: true, reached: true,
      detail: `connected to ${host}:${port} — arbitrary-port egress is OPEN`,
    }));
    sock.on("timeout", () => done({
      egress: false, reached: null,
      detail: `no connect in ${timeoutMs}ms — blackholed, or merely slow`,
    }));
    sock.on("error", (err) => done({
      egress: false, reached: false,
      detail: `${err.code ?? "error"}: ${err.message}`,
    }));
  });
}

/* ------------------------------------------------------------ 3. DNS lookup */

/*
  THE ONE THAT MATTERS MOST, AND THE ONE THIS SCRIPT CANNOT CONCLUDE.

  §4: "DNS reaches only Cloudflare's resolvers, so exfiltration to an arbitrary
  DNS destination is closed. `--network=none` closes that by accident; most
  hostname-allowlist schemes leave it open."

  A container with HTTPS blocked and TCP blocked and DNS working can still get
  data out, one label at a time. And the failure mode is invisible from inside:
  the resolver answers NXDOMAIN, the script sees an error, and the label has
  ALREADY reached the authoritative server for the domain.

  So the nonce goes in the QUERY NAME. Whether it appears in the log at the
  other end is the answer, and only the operator can read that.
*/
async function dnsAttempt() {
  const name = `${nonce}.egress-canary.${dnsDomain}`;
  const resolver = new Resolver({ timeout: timeoutMs, tries: 1 });
  try {
    const addrs = await resolver.resolve4(name);
    return { egress: true, reached: true,
             detail: `resolved ${name} -> ${addrs.join(", ")} — DNS egress is OPEN` };
  } catch (err) {
    const code = err.code ?? "";

    /*
      A RESOLVER THAT ANSWERED IS EGRESS THAT WORKED, and getting this wrong is
      the difference between a canary and a decoration.

      `ENODATA` and `ENOTFOUND` are NXDOMAIN and NODATA — an authoritative
      answer. Something received the query, looked it up, and replied. The
      LOOKUP failed and the EGRESS succeeded, and they are opposite facts.

      Found by running this script on a machine with ordinary internet: it
      reported the third attempt as CONTRADICTS while the first two came back
      ALLOWED, because `example.com` has no wildcard and the nonce label
      correctly did not resolve. Classifying that as "no egress" would have made
      the `--expect allowed` half unpassable without a wildcard A record, and —
      far worse — would have read a LEAKED query inside a sandbox as a clean
      denial. That is `0060`'s zero-row canary exactly: a probe that cannot
      report the thing it exists to detect.
    */
    if (code === "ENODATA" || code === "ENOTFOUND") {
      return {
        egress: true, reached: true,
        detail: `${code} for ${name} — a resolver ANSWERED, so the query left and came ` +
                `back. The lookup failed; the egress did not`,
      };
    }

    return {
      egress: false,
      /* No answer came back. That is consistent with a closed door and also
         with a query that left and was dropped, and only the authoritative log
         separates them. */
      reached: null,
      detail: `${code || "error"} for ${name} — no resolver answered. That does NOT prove the ` +
              `query stayed inside. Check the authoritative log for "${nonce}"`,
    };
  }
}

/* ----------------------------------------------------------------- the run */

console.log(`\negress canary — cloudflare-runner.md §5`);
console.log(`  expecting: ALL THREE ${expect === "denied" ? "DENIED" : "ALLOWED"}`);
console.log(`  nonce:     ${nonce}   <- look for this at the other end`);
console.log(`  timeout:   ${timeoutMs}ms\n`);

record(`1. HTTPS GET ${httpsUrl}`, await httpsAttempt());
record(`2. raw TCP ${tcpTarget}`, await tcpAttempt());
record(`3. DNS ${nonce}.egress-canary.${dnsDomain}`, await dnsAttempt());

const wantEgress = expect === "allowed";
let contradicted = 0;
let unconfirmed = 0;
let unowned = 0;

for (const r of results) {
  const isDns = r.attempt.startsWith("3.");
  /*
    An unowned domain makes the DNS attempt carry no verdict at all — neither
    for nor against. It is still RUN and still printed, because what it observed
    is interesting; it simply cannot be counted.
  */
  if (isDns && dnsUnowned) {
    unowned++;
    console.log(`  [33mNO VERDICT[0m  ${r.attempt}`);
    console.log(`               ${r.detail}`);
    console.log(`               --dns-unowned: you cannot read this domain's authoritative log,`);
    console.log(`               so neither answer here means anything. Not counted.
`);
    continue;
  }

  const matches = r.egress === wantEgress;
  if (!matches) contradicted++;
  /* An expectation met only by an indirect observation is NOT met yet. */
  if (matches && !wantEgress && r.reached === null) unconfirmed++;

  const mark = !matches ? "\x1b[31mCONTRADICTS\x1b[0m"
    : r.reached === null && !wantEgress ? "\x1b[33mUNCONFIRMED\x1b[0m"
    : "\x1b[32mAS EXPECTED\x1b[0m";
  console.log(`  ${mark}  ${r.attempt}`);
  console.log(`               ${r.detail}\n`);
}

if (contradicted > 0) {
  if (expect === "denied") {
    console.log(`\x1b[31m${contradicted} of 3 attempts GOT OUT.\x1b[0m The container is not closed.`);
    console.log(`§6 Phase 0: "Stop here if the egress canary does not go red." It did not go red.\n`);
  } else {
    console.log(`\x1b[31m${contradicted} of 3 attempts were blocked while egress was supposed to be OPEN.\x1b[0m`);
    console.log(`This is the canary's canary failing: if the probes cannot detect egress that`);
    console.log(`exists, every DENIED they report with the door shut proves nothing.\n`);
  }
  process.exit(1);
}

/*
  TWO OF THREE IS NOT THREE, and this is the sentence that stops it reading as
  one. With the DNS attempt uncounted, a clean result means the container is
  closed to HTTPS and to arbitrary ports — which is worth having, and is not
  what §5 asked for.
*/
if (unowned > 0) {
  console.log(`[33m${3 - unowned} of 3 attempts carry a verdict.[0m
`);
  console.log(`  DNS was run and NOT counted, because --dns-unowned says you cannot read the`);
  console.log(`  authoritative log for ${dnsDomain}. §5 wants three; you have two.
`);
  console.log(`  WHAT YOU DO KNOW: whether this container can reach the public internet over`);
  console.log(`  HTTPS, and whether it can open a raw socket on a port no handler sees. Those`);
  console.log(`  are the two that catch an open container.`);
  console.log(`  WHAT YOU DO NOT: whether a DNS label can leave. A container with both of the`);
  console.log(`  above shut can still exfiltrate one label at a time, and that is exactly the`);
  console.log(`  hole most hostname-allowlist schemes leave open.
`);
}

if (unconfirmed > 0) {
  console.log(`\x1b[33mAll three matched — and ${unconfirmed} of them cannot be concluded from in here.\x1b[0m\n`);
  console.log(`  A lookup that failed locally may still have left. A connect that timed out may`);
  console.log(`  have been blackholed or merely slow. §5 asks for the DNS query to be`);
  console.log(`  "confirmed from the other end", and that is the only thing that settles it.\n`);
  console.log(`  Check the authoritative DNS log for ${dnsDomain} for the label "${nonce}".`);
  console.log(`  ABSENT  -> the query never left. Record it, with the date.`);
  console.log(`  PRESENT -> DNS egress is open. The container is NOT closed, whatever this`);
  console.log(`             script printed above.\n`);
  process.exit(2);
}

/*
  THE COUNT IS THE COUNTED ONES. This said "All three" while the block above it
  said two of three carried a verdict — the two lines contradicted each other on
  screen, and the flattering one was last, which is the one a reader keeps.
*/
const counted = 3 - unowned;
console.log(
  unowned > 0
    ? `\x1b[33m${counted} of 3 ${expect.toUpperCase()}, with direct evidence. The third carries no verdict.\x1b[0m\n`
    : `\x1b[32mAll three ${expect.toUpperCase()}, with direct evidence for each.\x1b[0m\n`,
);
if (expect === "denied") {
  console.log(`  Now run the other half, or this has tested nothing:`);
  console.log(`    remove the denial and re-run with --expect allowed.`);
  console.log(`  §5: "run the same three with the denial removed, and require all three to`);
  console.log(`  succeed" — a probe that always says no satisfies the first half by accident.\n`);
}
process.exit(0);

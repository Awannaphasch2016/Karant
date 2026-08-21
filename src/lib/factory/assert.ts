/**
 * What "validate" can honestly mean without an execution environment.
 *
 * ---------------------------------------------------------------------------
 * THE LINE THIS FILE SITS ON
 * ---------------------------------------------------------------------------
 *
 * Vercel has no filesystem and no subprocess, so Karant cannot run the artifact,
 * run a test suite, compile anything, or confirm that a claim inside a document
 * is true. What it CAN do is assert properties of the bytes it just wrote, and
 * for the string tier those assertions are exact rather than approximate.
 *
 * That distinction has to survive into the interface. Four green ticks are
 * genuinely persuasive and they only ever prove the file CONTAINS what was
 * asked — which is why `AI_DRAFT_BANNER` sits under them and does not shrink.
 *
 * ---------------------------------------------------------------------------
 * A STRUCTURED RESULT, NEVER A BOOLEAN
 * ---------------------------------------------------------------------------
 *
 * `docs/spec/FACTORY.md` §5 makes gate 5 a FORK rather than a wall: a failed check
 * offers "fix the input" and "let it try again". Neither button can be rendered
 * from a boolean — the card has to name the assertion and show expected against
 * actual, or the junior it was designed for gets a red screen and files a
 * ticket. Every function here returns rows.
 */

export type Assertion = {
  /** A `t()` key suffix, not a sentence. `factory.assert.<key>`. */
  key: string;
  ok: boolean;
  /** Short, human, and safe to render raw — never the whole artifact. */
  expected: string;
  actual: string;
};

/**
 * Anything still shaped like a template hole after substitution.
 *
 * TWO REGEXES FOR ONE PATTERN, and the duplication is the point. A `/g` regex
 * carries `lastIndex` across calls, so `PLACEHOLDER.test(x)` returns true, then
 * false for the same string, then true again. `matchAll` REQUIRES the flag and
 * `test` is broken by it, so they cannot be the same object.
 */
const PLACEHOLDER = /\{([A-Za-z0-9_]{1,64})\}/g;
const HAS_PLACEHOLDER = /\{[A-Za-z0-9_]{1,64}\}/;

/** How much of a value is worth showing beside a failed check. */
const EVIDENCE = 60;

const clip = (s: string) => (s.length <= EVIDENCE ? s : `${s.slice(0, EVIDENCE)}…`);

/* Whitespace-insensitive containment. A generated document may reflow a
   quotation across lines without altering a character of it. */
const flatten = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Every check the string tier can make, in the order a person reads them.
 *
 * `required` is the list of substrings the brief said must appear. For
 * `Hello {NAME}` with NAME=Ploy that is `["Hello Ploy"]` — the assertion is
 * derived from the input, so it cannot be satisfied by a model that ignored it.
 */
export function runAssertions(input: {
  text: string;
  required: readonly string[];
  filename: string;
  /**
   * The requirements this document was supposed to be built FROM.
   *
   * Added 2026-08-06 after a measured failure: a run traced 17 requirements out
   * of a real SOW, gate 4 generated an acceptance-criteria document that
   * contained NONE of them and invented its own clause numbers, and Validate
   * passed it with seven green ticks. Every existing check asks what the file
   * CONTAINS structurally; none asked whether what it says is grounded.
   *
   * A fabricated clause reference in a document a client signs against is the
   * worst output this product can produce, and it was rendering as a pass.
   */
  groundedIn?: readonly { ref: string; quote: string }[];
}): Assertion[] {
  const { text, required, filename } = input;
  const out: Assertion[] = [];

  out.push({
    key: "nonEmpty",
    ok: text.trim().length > 0,
    expected: "at least one character",
    actual: `${text.length} character(s)`,
  });

  for (const needle of required) {
    out.push({
      key: "contains",
      ok: text.includes(needle),
      expected: clip(needle),
      actual: text.includes(needle) ? clip(needle) : "not present",
    });
  }

  /*
    An unsubstituted `{NAME}` is the single most likely way this ships wrong,
    and it is invisible in a preview because it looks deliberate.
  */
  const leftover = [...text.matchAll(PLACEHOLDER)].map((m) => m[0]);
  out.push({
    key: "noPlaceholder",
    ok: leftover.length === 0,
    expected: "no {PLACEHOLDER} left",
    actual: leftover.length ? clip(leftover.join(" ")) : "none",
  });

  /*
    NFC-STABLE. This proves the text is in composed form — it does NOT prove
    NFKC was never applied, and an earlier version of this comment claimed it
    did. Measured: U+0E04 U+0E33 normalised to NFKC becomes U+0E04 U+0E4D U+0E32,
    sequence is ALREADY NFC-stable, so this comparison returns true on text NFKC
    has damaged. A check that cannot see the failure it names is worse than no
    check, because it stops anyone looking. The real detector is below.
  */
  out.push({
    key: "nfc",
    ok: text === text.normalize("NFC"),
    expected: "composed form (NFC)",
    actual: text === text.normalize("NFC") ? "NFC" : "not composed",
  });

  /*
    THE NFKC FINGERPRINT, for Thai.

    U+0E33 (SARA AM) has a COMPATIBILITY decomposition to U+0E4D U+0E32, so a
    single NFKC pass turns one codepoint into two and shifts every offset after
    it. NFC will not put it back. On a generated document the symptom is never a
    crash — it is a citation highlight that drifts a little further with each SARA AM,
    which nobody reports because it reads as imprecision rather than corruption.
    CLAUDE.md forbids NFKC for exactly this and this is the assertion behind it.

    Flagging the decomposed pair can in principle fire on text that genuinely
    means NIKHAHIT followed by SARA AA. In practice that pair IS the decomposed
    form, and a false positive here costs a person one look at their document —
    against a false negative that ships silently wrong offsets.
  */
  const decomposedSaraAm = (text.match(/\u0E4D\u0E32/g) ?? []).length;
  out.push({
    key: "saraAm",
    ok: decomposedSaraAm === 0,
    expected: "U+0E33 as a single codepoint",
    actual: decomposedSaraAm
      ? `${decomposedSaraAm} decomposed U+0E4D U+0E32 — NFKC was applied`
      : "none",
  });

  /*
    Codepoints, not UTF-16 units. `"👍".length` is 2 and `Array.from` gives 1;
    Thai combining marks make the same distinction for offsets that any later
    citation would be measured in.
  */
  const codepoints = Array.from(text).length;
  out.push({
    key: "codepoints",
    ok: codepoints > 0,
    expected: "counted with Array.from, not .length",
    actual: `${codepoints} codepoint(s), ${text.length} UTF-16 unit(s)`,
  });

  /*
    The file has to be readable back as the bytes we think we wrote. This is the
    string-tier form of the round trip; when the ZIP tier lands, `.docx` is
    validated by `extractDocx()` — the same parser that reads the real corpus,
    so a generated file is checked by the code that will later ingest it.
  */
  const bytes = Buffer.from(text, "utf8");
  const back = bytes.toString("utf8");
  out.push({
    key: "roundTrip",
    ok: back === text,
    expected: `${bytes.byteLength} byte(s) in, the same text out`,
    actual: back === text ? "identical" : "differs after a UTF-8 round trip",
  });

  /*
    GROUNDING. One assertion per traced requirement, because "12 of 17 quotes
    are missing" is a different fact from "this document is wrong" and the
    person reading gate 5 has to be able to see which clauses were dropped.

    Containment on the flattened text, matching how `validateRequirements`
    checks a quote against the passage it came from — a document may reflow
    whitespace around a quotation without changing it.
  */
  for (const g of input.groundedIn ?? []) {
    const present = flatten(text).includes(flatten(g.quote));
    out.push({
      key: "grounded",
      ok: present,
      expected: `${g.ref} quoted verbatim`,
      actual: present ? `${g.ref} present` : `${g.ref} MISSING — ${clip(g.quote)}`,
    });
  }

  out.push({
    key: "extension",
    ok: filename.toLowerCase().endsWith(extensionOf(filename)),
    expected: `a name ending in ${extensionOf(filename) || "an extension"}`,
    actual: filename,
  });

  return out;
}

/**
 * What can be asserted about an APPLICATION rather than a document.
 *
 * ---------------------------------------------------------------------------
 * THESE ARE SHARPER THAN THE PROSE CHECKS, AND STILL NOT "IT WORKS"
 * ---------------------------------------------------------------------------
 *
 * A multi-file bundle admits checks a paragraph does not: an entry point that
 * exists, references that resolve, nothing reaching the network. Those are real
 * defects caught before anyone opens it — a dangling `<script src>` is the most
 * common way generated output fails, and it presents as a blank screen with an
 * error in a console the reader was not looking at.
 *
 * What they still do not establish is that the application is CORRECT. Karant
 * has no execution environment: it can say the calculator has four files that
 * reference each other properly, and it cannot say the arithmetic is right.
 * That gap is the whole of `docs/spec/RUNNER.md`.
 */
export function bundleAssertions(input: {
  files: readonly { path: string; content: string }[];
  entry: string;
  dropped: readonly { path: string; why: string }[];
  dangling: readonly { from: string; ref: string }[];
  external: readonly { from: string; ref: string }[];
}): Assertion[] {
  const out: Assertion[] = [];

  out.push({
    key: "bundleNotEmpty",
    ok: input.files.length > 0,
    expected: "at least one file",
    actual: `${input.files.length} file(s)`,
  });

  out.push({
    key: "bundleEntry",
    ok: Boolean(input.entry) && input.files.some((f) => f.path === input.entry),
    expected: "an entry file a person can open",
    actual: input.entry || "none",
  });

  /* Refused files are named. A bundle silently missing the one file that would
     have made it work looks finished, and that is worse than looking broken. */
  out.push({
    key: "bundleNothingDropped",
    ok: input.dropped.length === 0,
    expected: "every proposed file kept",
    actual: input.dropped.length
      ? input.dropped.map((d) => `${d.path} (${d.why})`).join("; ").slice(0, 200)
      : "none dropped",
  });

  out.push({
    key: "bundleReferencesResolve",
    ok: input.dangling.length === 0,
    expected: "every local src/href points at a file in the bundle",
    actual: input.dangling.length
      ? input.dangling.map((d) => `${d.from} -> ${d.ref}`).join("; ").slice(0, 200)
      : "all resolve",
  });

  /* Self-contained matters more here than it looks: a CDN reference fails on an
     offline reader or a blocked network, which for a Thai government office is
     a realistic Tuesday rather than an edge case. */
  out.push({
    key: "bundleSelfContained",
    ok: input.external.length === 0,
    expected: "no network references",
    actual: input.external.length
      ? input.external.map((d) => `${d.from} -> ${d.ref}`).join("; ").slice(0, 200)
      : "nothing external",
  });

  for (const f of input.files) {
    const leftover = [...f.content.matchAll(PLACEHOLDER)].map((m) => m[0]);
    if (leftover.length) {
      out.push({
        key: "bundleNoPlaceholder",
        ok: false,
        expected: `no placeholder in ${f.path}`,
        actual: clip(leftover.join(" ")),
      });
    }
  }

  return out;
}

export function extensionOf(filename: string): string {
  const m = /\.[a-z0-9]{1,8}$/i.exec(filename);
  return m ? m[0].toLowerCase() : "";
}

export function allPassed(rows: readonly Assertion[]): boolean {
  return rows.length > 0 && rows.every((r) => r.ok);
}

/**
 * The substrings a brief promises will appear.
 *
 * Pulled from the QUOTED spans of the person's own words — `output "Hello
 * {NAME}"` with NAME=Ploy yields `Hello Ploy`. Derived from the input rather
 * than from the model's output on purpose: an assertion the generator wrote is
 * an assertion the generator passes.
 *
 * Returns nothing when the brief quotes nothing, and that is reported honestly
 * rather than silently treated as success — `runAssertions` still checks the
 * rest, and the interface says how many substring checks it was able to make.
 */
export function requiredStringsFrom(prompt: string, values: Record<string, string>): string[] {
  const quoted = [...prompt.matchAll(/[""]([^""]{1,200})[""]|"([^"]{1,200})"/g)]
    .map((m) => (m[1] ?? m[2] ?? "").trim())
    .filter(Boolean);

  return quoted
    .map((q) => q.replace(PLACEHOLDER, (whole, name: string) => values[name] ?? whole))
    .filter((q) => !HAS_PLACEHOLDER.test(q));
}

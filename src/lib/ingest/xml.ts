/**
 * A small, correct XML walker for OOXML — S3 step 3.
 *
 * ------------------------------------------------------------------------
 * WHY NOT A REGEX, IN THE SPECIFIC TERMS THIS CODEBASE ALREADY MEASURED
 * ------------------------------------------------------------------------
 *
 * CLAUDE.md: **never** `/<w:t[^>]*>(.*?)<\/w:t>/` on DOCX — "it matches
 * `<w:tab/>` too and inflated one measured extraction 6×."
 *
 * The reason is worth keeping in front of whoever edits this. `[^>]*` is happy
 * to run past the end of the opening tag, so `<w:t>` matches the prefix of
 * `<w:tab/>`, and the lazy `(.*?)` then swallows everything up to the next
 * `</w:t>` — which may be paragraphs away. The result is not a parse failure.
 * It is text, in the right language, containing large duplicated spans, and it
 * indexes and embeds and gets cited exactly like good text.
 *
 * Every "just tighten the regex" fix has the same shape as the last one. A
 * tokeniser that knows where a tag ends does not.
 *
 * ------------------------------------------------------------------------
 * WHY NOT A LIBRARY
 * ------------------------------------------------------------------------
 *
 * DOMParser is not in Node. An XML dependency would be one more thing between
 * the corpus and the index, and the subset OOXML needs — elements, attributes,
 * self-closing tags, entities, CDATA, comments — is small and closed.
 *
 * This is a TOKENISER, not a DOM. It never builds a tree, so a 40 MB
 * `document.xml` costs one pass and no retained structure.
 */

export type XmlEvent =
  | { type: "open"; name: string; attrs: Record<string, string>; selfClosing: boolean }
  | { type: "close"; name: string }
  | { type: "text"; value: string };

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
};

/**
 * Resolve XML entities.
 *
 * Numeric forms matter here specifically because Word writes Thai as literal
 * UTF-8 but escapes the odd character as `&#xE01;`, and leaving those unresolved
 * puts a literal ampersand-hash sequence into a chunk that will later be quoted
 * verbatim in an answer.
 */
export function decodeEntities(s: string): string {
  if (!s.includes("&")) return s;
  return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, body: string) => {
    if (body[0] === "#") {
      const cp = body[1] === "x" || body[1] === "X"
        ? parseInt(body.slice(2), 16)
        : parseInt(body.slice(1), 10);
      // Reject non-characters rather than emitting U+FFFD, which would look
      // like glyph corruption further down the pipeline.
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : whole;
    }
    return ENTITIES[body] ?? whole;
  });
}

/** Parse the attribute list of an opening tag. */
function parseAttrs(src: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) attrs[m[1]] = decodeEntities(m[3] ?? m[4] ?? "");
  return attrs;
}

/**
 * Walk an XML document, emitting events in document order.
 *
 * A generator so the caller decides what to keep. Nothing is buffered beyond
 * the current tag.
 */
export function* parseXml(xml: string): Generator<XmlEvent> {
  let i = 0;
  const n = xml.length;

  while (i < n) {
    const lt = xml.indexOf("<", i);

    if (lt === -1) {
      const tail = xml.slice(i);
      if (tail) yield { type: "text", value: decodeEntities(tail) };
      return;
    }

    if (lt > i) {
      yield { type: "text", value: decodeEntities(xml.slice(i, lt)) };
    }

    // <!-- comment -->
    if (xml.startsWith("<!--", lt)) {
      const end = xml.indexOf("-->", lt + 4);
      i = end === -1 ? n : end + 3;
      continue;
    }

    // <![CDATA[ ... ]]> — content is literal, entities are NOT resolved.
    if (xml.startsWith("<![CDATA[", lt)) {
      const end = xml.indexOf("]]>", lt + 9);
      const value = xml.slice(lt + 9, end === -1 ? n : end);
      if (value) yield { type: "text", value };
      i = end === -1 ? n : end + 3;
      continue;
    }

    // <?xml … ?> and <!DOCTYPE …>
    if (xml.startsWith("<?", lt) || xml.startsWith("<!", lt)) {
      const end = xml.indexOf(">", lt);
      i = end === -1 ? n : end + 1;
      continue;
    }

    /*
      Find the end of the tag, respecting quoted attribute values. A bare
      indexOf('>') would stop inside `w:val="a>b"` — rare, but it is exactly
      the class of bug the regex approach has, and skipping it here costs
      nothing.
    */
    let j = lt + 1;
    let quote: string | null = null;
    while (j < n) {
      const ch = xml[j];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      j++;
    }
    if (j >= n) return;                       // truncated document

    const raw = xml.slice(lt + 1, j);
    i = j + 1;

    if (raw.startsWith("/")) {
      yield { type: "close", name: raw.slice(1).trim() };
      continue;
    }

    const selfClosing = raw.endsWith("/");
    const body = selfClosing ? raw.slice(0, -1) : raw;
    const space = body.search(/\s/);
    const name = (space === -1 ? body : body.slice(0, space)).trim();
    const attrs = space === -1 ? {} : parseAttrs(body.slice(space));

    yield { type: "open", name, attrs, selfClosing };
  }
}

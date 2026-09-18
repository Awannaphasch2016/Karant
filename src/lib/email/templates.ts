/**
 * The emails Karant sends, their placeholders, and the rules a template must
 * keep — 0083/0084. Each organisation's Owner or Admin edits that
 * organisation's copy on /admin; these are the defaults everyone else gets.
 *
 * -----------------------------------------------------------------------------
 * WHY A TEMPLATE IS VALIDATED, WHEN SUPABASE'S IS NOT
 * -----------------------------------------------------------------------------
 *
 * Supabase lets you save anything. Two mistakes that editor allows are the ones
 * worth refusing here:
 *
 *   - AN INVITATION WITHOUT ITS LINK. Delete `{{ .InviteURL }}` while editing
 *     and every invitation afterwards arrives with no way to accept it — and
 *     nothing on the sending side notices, because the send itself succeeds.
 *     A REQUIRED placeholder must be present or the save is refused.
 *   - A MISTYPED PLACEHOLDER. `{{ .InviteUrl }}` is not a placeholder; it would
 *     be filled with nothing, leaving a blank where the link should be. Unknown
 *     names are refused by name.
 *
 * And scripts, event handlers and `javascript:` links are refused outright:
 * email clients strip them, so they only ever do harm in the /admin preview.
 *
 * -----------------------------------------------------------------------------
 * ONLY KARANT'S OWN LINKS (decided 2026-09-18, with 0084)
 * -----------------------------------------------------------------------------
 *
 * Each organisation's Owner or Admin writes its templates (0084), sign-up is
 * public, and the email leaves from Karant's verified domain. Without a rule on
 * links, any stranger's organisation could send a phishing link under Karant's
 * name to whoever it adds. So a template may link only to:
 *
 *   - one of ITS OWN link placeholders (`{{ .SignInURL }}`, `{{ .AppURL }}`,
 *     `{{ .InviteURL }}` — whichever it declares), optionally followed by a
 *     path: Karant fills those, always with Karant's address;
 *   - a `mailto:` address, or an in-page `#anchor`;
 *   - for an image, an embedded one (`data:image/…`, `cid:…`).
 *
 * Any other web address is refused WHEREVER it is — a link, an image, CSS, or
 * plain text, because mail clients turn `evil.example/login` typed as text into
 * a link by themselves. An email address in the text is allowed (a reply goes
 * to a person, not a page), and so is the XHTML doctype's w3.org address, which
 * nothing fetches or follows.
 *
 * The same `validateTemplate` runs on save AND at send (`chooseTemplate` in
 * member-added.ts), so a template written straight through PostgREST —
 * which the policies allow an Owner to do — is still never sent: the default
 * goes instead.
 *
 * -----------------------------------------------------------------------------
 * EVERY INSERTED VALUE IS ESCAPED
 * -----------------------------------------------------------------------------
 *
 * An organisation's NAME is typed by whoever created it. Inserted raw into an
 * HTML email it is markup — `<a href=…>` in an org name becomes a link Karant
 * sent. `renderTemplate` escapes every value for HTML, and strips line breaks
 * from the subject, where a CR/LF is a header-injection vector.
 *
 * Escaping stops MARKUP, not a bare address: mail clients turn
 * `evil.example/login` typed into a name into a link by themselves. Values an
 * organisation controls are therefore also passed through `defangLinks` by the
 * sender (src/lib/email/member-added.ts).
 *
 * Pure and dependency-free, so `scripts/email-template-checks.mts` imports it
 * directly.
 */

export const TEMPLATE_KEYS = ["invitation", "member_added"] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

export type Placeholder = {
  name: string;
  /** The save is refused when a required placeholder is missing from the HTML. */
  required: boolean;
  /** What the preview inserts. English, because the emails are English-only (0083). */
  sample: string;
};

export type TemplateSpec = {
  key: TemplateKey;
  placeholders: Placeholder[];
  subject: string;
  html: string;
};

const APP = "https://karant-ai.vercel.app";

/* ------------------------------------------------------------------ defaults */

const layout = (heading: string, body: string, button: { href: string; label: string }, footnote: string) => `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f4f5f0;font-family:Helvetica,Arial,sans-serif;color:#18211b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f0;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e4e7de;border-radius:10px;">
            <tr>
              <td style="padding:28px 32px 8px 32px;font-size:18px;font-weight:bold;color:#0f1d15;">Karant</td>
            </tr>
            <tr>
              <td style="padding:8px 32px 0 32px;">
                <h1 style="margin:0 0 12px 0;font-size:20px;line-height:1.3;color:#18211b;">${heading}</h1>
                ${body}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px 8px 32px;">
                <a href="${button.href}" style="display:inline-block;background:#177a48;color:#fafaf6;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px;">${button.label}</a>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 28px 32px;font-size:12px;line-height:1.5;color:#66716a;">${footnote}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

export const DEFAULT_TEMPLATES: Record<TemplateKey, TemplateSpec> = {
  invitation: {
    key: "invitation",
    placeholders: [
      { name: "InviteURL", required: true, sample: `${APP}/invite/kinv_example` },
      { name: "OrgName", required: false, sample: "Acme Software" },
      { name: "OrgSlug", required: false, sample: "acme" },
      { name: "InviterEmail", required: false, sample: "somchai@acme.co.th" },
      { name: "RoleName", required: false, sample: "Project Manager" },
      { name: "ExpiresAt", required: false, sample: "25 Sep 2026" },
      { name: "AppURL", required: false, sample: APP },
    ],
    subject: "You're invited to {{ .OrgName }} on Karant",
    html: layout(
      "Join {{ .OrgName }} on Karant",
      `<p style="margin:0 0 12px 0;font-size:15px;line-height:1.55;">{{ .InviterEmail }} invited you to join <strong>{{ .OrgName }}</strong> as {{ .RoleName }}.</p>
                <p style="margin:0;font-size:13px;line-height:1.55;color:#66716a;">Organisation: {{ .OrgName }} ({{ .OrgSlug }}). Karant does not verify organisation names, so only accept an invitation you were expecting.</p>`,
      { href: "{{ .InviteURL }}", label: "Accept the invitation" },
      "This link expires on {{ .ExpiresAt }} and works only for the address it was sent to. If you were not expecting it, you can ignore this email.",
    ),
  },
  member_added: {
    key: "member_added",
    placeholders: [
      { name: "SignInURL", required: true, sample: `${APP}/login` },
      { name: "OrgName", required: false, sample: "Acme Software" },
      { name: "OrgSlug", required: false, sample: "acme" },
      { name: "AddedByEmail", required: false, sample: "somchai@acme.co.th" },
      { name: "RoleName", required: false, sample: "Developer" },
      { name: "AppURL", required: false, sample: APP },
    ],
    subject: "You've been added to {{ .OrgName }} on Karant",
    html: layout(
      "You're now in {{ .OrgName }}",
      `<p style="margin:0 0 12px 0;font-size:15px;line-height:1.55;">{{ .AddedByEmail }} added you to <strong>{{ .OrgName }}</strong> ({{ .OrgSlug }}) as {{ .RoleName }}.</p>
                <p style="margin:0;font-size:13px;line-height:1.55;color:#66716a;">Sign in with this email address to see the projects you have been given.</p>`,
      { href: "{{ .SignInURL }}", label: "Open Karant" },
      "You received this because {{ .AddedByEmail }} added this address to {{ .OrgName }}. Replying to this email reaches them. Karant does not verify organisation names: if you do not recognise this one, you can ignore this email.",
    ),
  },
};

/* ---------------------------------------------------------------- placeholders */

/** `{{ .Name }}`, spaces optional — the Supabase / Go-template spelling. */
const PLACEHOLDER = /\{\{\s*\.([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;
/** `{{Name}}` or `{{ Name }}` — a placeholder missing its dot. Named, not guessed at. */
const DOTLESS = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;

export function placeholdersIn(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((m) => m[1]);
}

export const escapeHtml = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * Fill a template. Values are HTML-escaped in the body and line-breaks are
 * stripped from the subject. A placeholder with no value becomes empty — the
 * validator is what stops an unknown name reaching here.
 */
export function renderTemplate(
  template: { subject: string; html: string },
  values: Record<string, string>,
): { subject: string; html: string } {
  const valueOf = (name: string) => values[name] ?? "";
  return {
    subject: template.subject
      .replace(PLACEHOLDER, (_, name: string) => valueOf(name))
      .replace(/[\r\n]+/g, " ")
      .trim()
      .slice(0, 200),
    html: template.html.replace(PLACEHOLDER, (_, name: string) => escapeHtml(valueOf(name))),
  };
}

/** The preview: the template filled with each placeholder's sample value. */
export function renderSample(key: TemplateKey, template: { subject: string; html: string }) {
  const values = Object.fromEntries(DEFAULT_TEMPLATES[key].placeholders.map((p) => [p.name, p.sample]));
  return renderTemplate(template, values);
}

/* -------------------------------------------------------------------- validation */

/** A problem found in a template. `code` maps to `admin.email.error.<code>` in the dictionaries. */
export type TemplateProblem = {
  code: "subjectEmpty" | "subjectTooLong" | "subjectLineBreak" | "htmlEmpty" | "htmlTooLong"
    | "requiredMissing" | "unknownPlaceholder" | "dotless" | "script"
    | "foreignLink" | "webAddress";
  detail?: string;
};

/* ------------------------------------------------------------------- links */

/** The placeholders that ARE links — Karant's own addresses, filled by Karant. */
const linkPlaceholders = (key: TemplateKey) =>
  new Set(DEFAULT_TEMPLATES[key].placeholders.map((p) => p.name).filter((n) => n.endsWith("URL")));

/* Attributes a mail client follows or fetches. */
const URL_ATTR = /\b(href|src|srcset|background|action|formaction|poster|lowsrc|dynsrc|longdesc|cite|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
/* A link placeholder, optionally followed by a path, query or fragment. */
const OWN_LINK = /^\{\{\s*\.([A-Za-z][A-Za-z0-9]*)\s*\}\}(?:[/?#]\S*)?$/;
/* Web addresses anywhere else: with a scheme, starting www., or bare. */
const SCHEME = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>)]*/gi;
const WWW = /\bwww\.[^\s"'<>)]*/gi;
/* A bare domain a mail client would link by itself. Not straight after `@`,
   a word character, a dot or a dash, so an email address is left alone. */
const BARE = /(^|[^@\w.-])((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})(?![\w-])(?:\/[^\s"'<>)]*)?/gi;
const CSS_REMOTE = /url\(\s*['"]?\s*\/\//gi;
/* The XHTML doctype and namespace: an identifier, never fetched or followed. */
const W3 = /^https?:\/\/www\.w3\.org\//i;

const clip = (v: string) => (v.length > 80 ? `${v.slice(0, 77)}…` : v);

function linkProblems(key: TemplateKey, subject: string, html: string): TemplateProblem[] {
  const own = linkPlaceholders(key);
  const out: TemplateProblem[] = [];

  /* Pass 1 — every attribute a client follows. Each is judged, then blanked
     out of the working copy, so pass 2 does not report it a second time. */
  const rest = html.replace(URL_ATTR, (whole, attr: string, dq?: string, sq?: string, bare?: string) => {
    const name = attr.toLowerCase();
    const v = (dq ?? sq ?? bare ?? "").trim();
    const placeholder = v.match(OWN_LINK);
    const ok =
      v === "" ||
      (placeholder ? own.has(placeholder[1]) : false) ||
      (name === "href" && (/^mailto:/i.test(v) || /^#/.test(v))) ||
      (name !== "href" && /^(data:image\/|cid:)/i.test(v));
    if (!ok) out.push({ code: "foreignLink", detail: clip(`${name}="${v}"`) });
    return " ".repeat(whole.length);
  });

  /* Pass 2 — addresses in the text, in other attributes and in CSS, and in
     the subject. Each kind is blanked once reported, so one address is one
     problem. */
  for (let text of [subject, rest]) {
    text = text.replace(SCHEME, (m) => {
      if (!W3.test(m)) out.push({ code: "webAddress", detail: clip(m) });
      return " ".repeat(m.length);
    });
    text = text.replace(WWW, (m) => {
      out.push({ code: "webAddress", detail: clip(m) });
      return " ".repeat(m.length);
    });
    for (const m of text.matchAll(BARE)) out.push({ code: "webAddress", detail: clip(m[0].slice(m[1].length)) });
    for (const m of text.matchAll(CSS_REMOTE)) out.push({ code: "foreignLink", detail: clip(m[0]) });
  }
  return out;
}

export function validateTemplate(key: TemplateKey, subject: string, html: string): TemplateProblem[] {
  const problems: TemplateProblem[] = [];
  const spec = DEFAULT_TEMPLATES[key];
  const known = new Set(spec.placeholders.map((p) => p.name));

  if (!subject.trim()) problems.push({ code: "subjectEmpty" });
  if (subject.length > 200) problems.push({ code: "subjectTooLong" });
  if (/[\r\n]/.test(subject)) problems.push({ code: "subjectLineBreak" });
  if (!html.trim()) problems.push({ code: "htmlEmpty" });
  if (html.length > 100000) problems.push({ code: "htmlTooLong" });

  const used = new Set([...placeholdersIn(subject), ...placeholdersIn(html)]);
  for (const p of spec.placeholders) {
    /* Required means IN THE BODY: a link in the subject line is not a link. */
    if (p.required && !placeholdersIn(html).includes(p.name)) problems.push({ code: "requiredMissing", detail: p.name });
  }
  for (const name of used) {
    if (!known.has(name)) problems.push({ code: "unknownPlaceholder", detail: name });
  }
  for (const m of `${subject}\n${html}`.matchAll(DOTLESS)) {
    problems.push({ code: "dotless", detail: m[1] });
  }
  if (/<\s*script\b|\son[a-z]+\s*=|javascript\s*:/i.test(html)) problems.push({ code: "script" });
  problems.push(...linkProblems(key, subject, html));

  /* One problem per thing: the same address written twice is listed once. */
  const seen = new Set<string>();
  return problems.filter((p) => {
    const k = `${p.code}:${p.detail ?? ""}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
}

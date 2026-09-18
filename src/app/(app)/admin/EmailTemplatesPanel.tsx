"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  DEFAULT_TEMPLATES,
  renderSample,
  validateTemplate,
  type TemplateKey,
} from "@/lib/email/templates";
import type { EmailTemplateView } from "@/lib/admin/email-templates";
import { saveEmailTemplate, resetEmailTemplate, sendTestEmail } from "./email-template-actions";

/**
 * The email-template editor on /admin — 0083. Supabase's shape: a list of
 * emails, a subject, an HTML body with placeholders, a preview, Save.
 *
 * WHAT IT ADDS TO THAT SHAPE, and why each is here:
 *
 * - THE PROBLEMS ARE SHOWN WHILE TYPING, from the same `validateTemplate` the
 *   server runs on save. An invitation that has lost its link, or a placeholder
 *   spelt `InviteUrl`, is named before the Save button is pressed — and Save
 *   stays disabled while it is there, because the server would refuse it anyway.
 * - THE PREVIEW IS SANDBOXED. It renders the admin's own HTML in an iframe with
 *   `sandbox=""`: no scripts, no same-origin access, no forms. The template
 *   validator refuses scripts too; the sandbox is what holds if it misses one.
 * - A PLACEHOLDER IS INSERTED WHERE THE CURSOR IS, so it is never mistyped.
 * - SEND TEST (0085) sends the version on screen, saved or not, to one address
 *   — the reader's own unless they type another. Disabled while the draft has
 *   a problem, since the server refuses it for the same reasons; the limit
 *   (10 per person per 24 hours) is shown before it is reached.
 *
 * One organisation's emails (0084). Shown only to that organisation's Owner or
 * Admin; the database is what enforces that.
 */
export function EmailTemplatesPanel({
  orgId,
  templates,
  canEdit,
  myEmail,
  testsLeft: testsLeftAtLoad,
  testLimit,
}: {
  orgId: string;
  templates: EmailTemplateView[];
  canEdit: boolean;
  myEmail: string | null;
  testsLeft: number;
  testLimit: number;
}) {
  const t = useT();
  const router = useRouter();
  const [selected, setSelected] = useState<TemplateKey>(templates[0]?.key ?? "invitation");
  const current = templates.find((x) => x.key === selected) ?? templates[0];

  /* Drafts are kept per template, so switching between two does not lose work. */
  const [drafts, setDrafts] = useState<Record<string, { subject: string; html: string }>>(() =>
    Object.fromEntries(templates.map((x) => [x.key, { subject: x.subject, html: x.html }])),
  );
  const draft = drafts[selected] ?? { subject: current.subject, html: current.html };
  const setDraft = (patch: Partial<{ subject: string; html: string }>) =>
    setDrafts((d) => ({ ...d, [selected]: { ...draft, ...patch } }));

  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, startTransition] = useTransition();
  const [testTo, setTestTo] = useState(myEmail ?? "");
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testsLeft, setTestsLeft] = useState(testsLeftAtLoad);
  const [testing, startTest] = useTransition();
  const htmlRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const lastField = useRef<"subject" | "html">("html");

  const problems = useMemo(() => validateTemplate(selected, draft.subject, draft.html), [selected, draft.subject, draft.html]);
  /* Keyed on the two strings, not the `draft` object — that object is rebuilt on
     every render, so depending on it re-rendered the preview on every keystroke
     anywhere on the page. */
  const preview = useMemo(
    () => renderSample(selected, { subject: draft.subject, html: draft.html }),
    [selected, draft.subject, draft.html],
  );
  const changed = draft.subject !== current.subject || draft.html !== current.html;
  const spec = DEFAULT_TEMPLATES[selected];

  /* Insert at the cursor of whichever field was used last. */
  function insert(name: string) {
    const token = `{{ .${name} }}`;
    const field = lastField.current === "subject" ? subjectRef.current : htmlRef.current;
    const value = lastField.current === "subject" ? draft.subject : draft.html;
    const start = field?.selectionStart ?? value.length;
    const end = field?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + token + value.slice(end);
    setDraft(lastField.current === "subject" ? { subject: next } : { html: next });
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function save() {
    setMessage(null);
    startTransition(async () => {
      try {
        const r = await saveEmailTemplate(orgId, selected, draft.subject, draft.html);
        setMessage({ ok: r.ok, text: r.message });
        if (r.ok) router.refresh();
      } catch (e) {
        setMessage({ ok: false, text: e instanceof Error ? e.message : String(e) });
      }
    });
  }

  function reset() {
    setMessage(null);
    startTransition(async () => {
      try {
        const r = await resetEmailTemplate(orgId, selected);
        setMessage({ ok: r.ok, text: r.message });
        if (r.ok) {
          setDrafts((d) => ({ ...d, [selected]: { subject: spec.subject, html: spec.html } }));
          setConfirmReset(false);
          router.refresh();
        }
      } catch (e) {
        setMessage({ ok: false, text: e instanceof Error ? e.message : String(e) });
      }
    });
  }

  function sendTest() {
    setTestMsg(null);
    startTest(async () => {
      try {
        const r = await sendTestEmail(orgId, selected, draft.subject, draft.html, testTo);
        setTestMsg({ ok: r.ok, text: r.message });
        if (typeof r.left === "number") setTestsLeft(r.left);
      } catch (e) {
        setTestMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
      }
    });
  }

  const date = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
      {/* --- the emails ------------------------------------------------- */}
      <nav aria-label={t("admin.email.listAria")} className="flex lg:flex-col gap-1.5 flex-wrap">
        {templates.map((x) => {
          const on = x.key === selected;
          return (
            <button
              key={x.key}
              type="button"
              aria-current={on ? "true" : undefined}
              onClick={() => { setSelected(x.key); setMessage(null); }}
              className="k-card text-left px-3 py-2.5 text-sm"
              style={on ? { borderColor: "var(--verify)", boxShadow: "inset 3px 0 0 var(--verify)" } : undefined}
            >
              <span className="font-medium block">{t(`admin.email.template.${x.key}.name`)}</span>
              <span className="k-muted text-xs">{x.isDefault ? t("admin.email.default") : t("admin.email.edited")}</span>
            </button>
          );
        })}
      </nav>

      {/* --- the editor ------------------------------------------------- */}
      <div className="k-card p-4 sm:p-5 min-w-0 space-y-4">
        <div>
          <h3 className="font-bold text-sm">{t(`admin.email.template.${selected}.name`)}</h3>
          <p className="k-muted text-sm mt-0.5 max-w-2xl">{t(`admin.email.template.${selected}.desc`)}</p>
          <p className="k-muted text-xs mt-1">
            {current.isDefault
              ? t("admin.email.defaultNote")
              : current.updatedByMe
                ? t("admin.email.editedByYou", { date: date(current.updatedAt ?? "") })
                : t("admin.email.editedOn", { date: date(current.updatedAt ?? "") })}
          </p>
          {!canEdit && <p className="text-xs mt-2" style={{ color: "var(--stale-ink)" }}>{t("admin.email.readOnly")}</p>}
        </div>

        <div>
          <label htmlFor="email-subject" className="text-sm font-medium block mb-1">{t("admin.email.subject")}</label>
          <input
            id="email-subject"
            ref={subjectRef}
            className="k-input w-full text-sm"
            value={draft.subject}
            readOnly={!canEdit}
            onFocus={() => { lastField.current = "subject"; }}
            onChange={(e) => setDraft({ subject: e.target.value })}
          />
        </div>

        <div>
          <p className="text-sm font-medium mb-1.5">{t("admin.email.placeholders")}</p>
          <ul className="flex flex-wrap gap-1.5">
            {spec.placeholders.map((p) => (
              <li key={p.name}>
                <button
                  type="button"
                  className="k-btn-ghost k-mono text-xs px-2 py-1"
                  disabled={!canEdit}
                  title={p.sample}
                  onClick={() => insert(p.name)}
                >
                  {`{{ .${p.name} }}`}
                  {p.required && <span className="ml-1" style={{ color: "var(--crit)" }}>{t("admin.email.required")}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="email-html" className="text-sm font-medium block mb-1">{t("admin.email.html")}</label>
            <textarea
              id="email-html"
              ref={htmlRef}
              className="k-input w-full k-mono text-xs leading-relaxed"
              rows={22}
              spellCheck={false}
              value={draft.html}
              readOnly={!canEdit}
              onFocus={() => { lastField.current = "html"; }}
              onChange={(e) => setDraft({ html: e.target.value })}
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium mb-1">{t("admin.email.preview")}</p>
            <p className="k-muted text-xs mb-1.5 break-words">{t("admin.email.previewSubject", { subject: preview.subject })}</p>
            <iframe
              title={t("admin.email.previewAria")}
              sandbox=""
              srcDoc={preview.html}
              className="w-full rounded-lg"
              style={{ height: "33rem", border: "1px solid var(--line)", background: "#ffffff" }}
            />
            <p className="k-muted text-xs mt-1.5">{t("admin.email.previewNote")}</p>
          </div>
        </div>

        {problems.length > 0 && (
          <ul className="text-sm space-y-1" style={{ color: "var(--crit)" }} aria-live="polite">
            {problems.map((pr, i) => (
              <li key={`${pr.code}-${pr.detail ?? i}`}>{t(`admin.email.error.${pr.code}`, { name: pr.detail ?? "" })}</li>
            ))}
          </ul>
        )}

        {canEdit && (
          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" className="k-btn text-sm px-4 py-2" disabled={busy || !changed || problems.length > 0} onClick={save}>
              {busy ? t("admin.email.saving") : t("admin.email.save")}
            </button>
            <button type="button" className="k-btn-ghost text-sm px-4 py-2" disabled={busy || current.isDefault} onClick={() => setConfirmReset(true)}>
              {t("admin.email.resetButton")}
            </button>
            {!changed && !message && <span className="k-muted text-xs">{t("admin.email.unchanged")}</span>}
            {message && (
              <span className="text-xs" style={{ color: message.ok ? "var(--verify-ink)" : "var(--crit)" }}>{message.text}</span>
            )}
          </div>
        )}

        {canEdit && (
          <div className="pt-4 space-y-2" style={{ borderTop: "1px solid var(--line)" }}>
            <div>
              <h4 className="text-sm font-medium">{t("admin.email.test.heading")}</h4>
              <p className="k-muted text-xs mt-0.5 max-w-2xl leading-relaxed">
                {t("admin.email.test.lede", { limit: testLimit, left: testsLeft })}
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <label htmlFor="email-test-to" className="sr-only">{t("admin.email.test.to")}</label>
              <input
                id="email-test-to"
                type="email"
                autoComplete="email"
                className="k-input text-sm flex-1 min-w-0 sm:max-w-sm"
                placeholder="name@example.com"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
              />
              <button
                type="button"
                className="k-btn-ghost text-sm px-4 py-2"
                disabled={testing || busy || !testTo.trim() || problems.length > 0 || testsLeft <= 0}
                onClick={sendTest}
              >
                {testing ? t("admin.email.test.sending") : t("admin.email.test.send")}
              </button>
            </div>
            {testMsg && (
              <p className="text-xs" aria-live="polite" style={{ color: testMsg.ok ? "var(--verify-ink)" : "var(--crit)" }}>
                {testMsg.text}
              </p>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmReset}
        title={t("admin.email.resetTitle")}
        body={t("admin.email.resetBody")}
        confirmLabel={t("admin.email.resetButton")}
        tone="destructive"
        busy={busy}
        onConfirm={reset}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}

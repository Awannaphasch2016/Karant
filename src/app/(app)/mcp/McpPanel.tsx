"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useT } from "@/lib/i18n/provider";
import { createConnection, revokeConnection, sweepExpiredConnections } from "./actions";
import { TTL_DAYS, DEFAULT_TTL_DAYS, type TtlDays } from "@/lib/mcp/ttl";
import { ConfirmDialog } from "@/components/ConfirmDialog";

export type ConnectionRow = {
  id: string;
  label: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  /** When it stops being accepted. NULL is never — 0054. */
  expires_at: string | null;
};

/**
 * The whole pairing surface: what you can reach, how to pair, what is paired.
 *
 * ---------------------------------------------------------------------------
 * THE TOKEN IS SHOWN ONCE AND THE PAGE SAYS SO BEFORE IT IS ISSUED
 * ---------------------------------------------------------------------------
 *
 * Karant stores the refresh token behind a column-level revoke and never reads
 * it back to a browser, so "show it again" is not a feature that was skipped —
 * there is no request shape that could serve it. Telling someone that AFTER
 * they have clicked away is how a support ticket starts, so the warning sits
 * above the button rather than beside the result.
 */

/*
  The tools, for the page to list.

  An earlier version carried a `needsAsks` flag per tool, scaffolding for a
  distinction that turned out not to exist: none of the seven is gated on a
  clearance the caller might lack. `karant_add_note` writes through
  `write_document_chunks`, which 0003 deliberately puts no clearance floor on —
  taxing contribution with a role check is how vaults end up empty — and the
  other six are reads that RLS narrows rather than refuses.

  So what varies between a junior and a manager is the ROWS each tool returns,
  never which tools they may call. The flag was removed rather than left at
  `false` everywhere, because a field nobody reads is a claim nobody checks.
*/
/*
  THIS LIST AND `mcp/index.mjs` MUST AGREE, AND A GUARD MAKES THEM.

  It said seven while the server registered eleven, because the page cannot
  import from `mcp/` — a separate module tree with its own node_modules — so
  the two were only ever kept in step by somebody remembering. Nobody did.

  `npm run guards` now compares them by name. A tool added to the server and
  not to this table is a tool a person is never told they have; one removed
  from the server and left here is a promise the connection cannot keep.
*/
const TOOLS = [
  { key: "whoami", name: "karant_whoami" },
  { key: "listProjects", name: "karant_list_projects" },
  { key: "checkCoverage", name: "karant_check_coverage" },
  { key: "search", name: "karant_search" },
  { key: "getDecisions", name: "karant_get_decisions" },
  { key: "getDocument", name: "karant_get_document" },
  { key: "addNote", name: "karant_add_note" },
  { key: "listRuns", name: "karant_list_runs" },
  { key: "listRequirements", name: "karant_list_requirements" },
  { key: "getTestResults", name: "karant_get_test_results" },
  { key: "findPrecedent", name: "karant_find_precedent" },
] as const;

/** Where the reader's own answer is remembered. Per browser, never sent. */
const CLONE_PATH_KEY = "karant-mcp-clone-path";

/*
  THE PROMPTS, for the page to list — and kept in step with the server by the
  same guard that keeps TOOLS in step, for the same reason it had to exist.

  A prompt is not a tool. It runs nothing and reaches nothing; it is a message
  TEMPLATE the client offers as `/karant:name`. What it carries is the ORDER the
  tools are meant to be called in, which is the part no tool surface enforces —
  the coverage gate runs before retrieval on purpose, and a client is otherwise
  free to skip straight to search, find three plausible passages, and write a
  confident paragraph while every tool behaved.
*/
const PROMPTS = [
  { key: "answerFromCorpus", name: "answer_from_corpus" },
  { key: "whatIsMissing", name: "what_is_missing" },
  { key: "priorDecision", name: "prior_decision" },
  { key: "traceRequirement", name: "trace_requirement" },
  { key: "testStatus", name: "test_status" },
  { key: "orientProject", name: "orient_project" },
] as const;

function when(value: string | null): string | null {
  if (!value) return null;
  return new Date(value).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });
}

/**
 * How a connection's expiry should read, from the row alone.
 *
 * `null` is never, and never is not a state worth a chip — a connection with no
 * expiry is just a connection. Only a date says anything.
 *
 * The day count is deliberately coarse. "Expires in 12 days" is what somebody
 * needs to decide whether to re-pair before a trip; "in 11 days, 4 hours" is
 * the same fact told in a way that has to be re-read. Anything inside today
 * collapses to "expires today", because a countdown in hours implies a
 * precision the heartbeat interval does not have.
 */
function expiryState(expiresAt: string | null): {
  expired: boolean;
  chip: { key: string; vars?: Record<string, string | number> } | null;
} {
  if (!expiresAt) return { expired: false, chip: null };
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return { expired: true, chip: null };
  const days = Math.floor(ms / 86_400_000);
  if (days < 1) return { expired: false, chip: { key: "mcp.expiry.expiresToday" } };
  if (days <= 14) return { expired: false, chip: { key: "mcp.expiry.expiresInDays", vars: { days } } };
  return { expired: false, chip: { key: "mcp.expiry.expiresOn", vars: { when: when(expiresAt) ?? "" } } };
}

export function McpPanel({
  hasOrg,
  orgName,
  roleLabel,
  clearance,
  visibleProjects,
  supabaseUrl,
  supabaseKey,
  connections,
}: {
  hasOrg: boolean;
  orgName: string;
  roleLabel: string;
  clearance: number;
  visibleProjects: number;
  supabaseUrl: string;
  supabaseKey: string;
  connections: ConnectionRow[];
}) {
  const t = useT();
  const [label, setLabel] = useState("");
  const [ttl, setTtl] = useState<TtlDays>(DEFAULT_TTL_DAYS);
  /*
    BLANK ON A FIRST VISIT, ON PURPOSE.

    A pre-filled path would have to come from somewhere, and every candidate is
    wrong: a literal in this component is one developer's machine shipped to
    every tenant, and an environment default is a deployment-wide answer to a
    per-machine question. So the field asks, the example sits beside it where it
    cannot be copied by mistake, and what the reader types is remembered.

    That remembering is read in an effect rather than in the initialiser:
    `localStorage` does not exist while the server renders, and reaching for it
    during the first client render is how a hydration mismatch happens.
  */
  const [clonePath, setClonePath] = useState("");
  useEffect(() => {
    const saved = window.localStorage.getItem(CLONE_PATH_KEY);
    if (saved) setClonePath(saved);
  }, []);
  const [password, setPassword] = useState("");
  const [issued, setIssued] = useState<{ label: string; token: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  /* WHICH connection is being revoked — the label rides along so the dialog can
     name it. `null` is the closed state; there is no separate boolean to fall
     out of step with it. */
  const [revoking, setRevoking] = useState<{ id: string; label: string } | null>(null);
  const [pending, start] = useTransition();

  /*
    ---------------------------------------------------------------------------
    THE LAZY SWEEP
    ---------------------------------------------------------------------------

    `mcp_heartbeat()` refuses an expired connection, so the client stops within
    the hour. Ending the underlying Supabase session needs the stored refresh
    token, which `mcp_revoke()` hands only to the owner — and a timer has no
    owner to hand it to. So the owner is picked up the next time they are here.

    It fires only when a past-due row is actually on screen, so the ordinary
    visit costs no round trip. `sweepExpiredConnections()` never throws (a throw
    in a server action is a crash page) and calls `revalidatePath`, which is
    what re-renders this list — hence no router here.

    `swept` guards React's development double-invoke, which would otherwise run
    the sweep twice; the second pass is harmless because `mcp_revoke` returns
    nothing for an already-revoked row, but a wasted round trip on every page
    load is still a wasted round trip.
  */
  const swept = useRef(false);
  useEffect(() => {
    if (swept.current) return;
    const due = connections.some(
      (c) => !c.revoked_at && c.expires_at && new Date(c.expires_at).getTime() <= Date.now(),
    );
    if (!due) return;
    swept.current = true;
    void sweepExpiredConnections();
  }, [connections]);

  const token = issued?.token ?? "krnt_v1.…";

  function copy(text: string, id: string) {
    void navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied((c) => (c === id ? null : c)), 1800);
  }

  /*
    THE COMMAND IS `node` AND A PATH, AND IT USED TO BE `npx -y @karant/mcp`.

    That package does not exist. `npm view @karant/mcp` answers E404 — it has
    never been published — so every config this page handed out failed to spawn,
    for all three clients, since the page shipped. The client shows nothing: an
    MCP server that dies during startup is a silent red dot in Cline and a
    missing entry in Claude Desktop, so it reads as "Karant is broken" rather
    than "that command is not a real command". Measured 2026-08-07.

    So the snippet points at a clone. It is worse ergonomics and it is true,
    which is the trade this product makes everywhere else. When @karant/mcp is
    published, this constant is the only thing that changes.

    `mcp/` HAS ITS OWN node_modules and is not hoisted to the root, so the
    install line beside this is load-bearing rather than decorative — without it
    the server dies on `Cannot find package '@modelcontextprotocol/sdk'`, which
    presents identically to the E404 above.
  */
  /*
    A PLACEHOLDER BEHIND A COPY BUTTON GETS PASTED.

    This was the literal string `/absolute/path/to/karant/mcp/index.mjs`, sitting
    inside a block with a Copy button on it — and it was pasted verbatim into a
    real config within minutes of shipping, producing
    `Cannot find module 'C:\\absolute\\path\\to\\karant\\mcp\\index.mjs'`. Copying
    exactly what is shown is what the button is FOR; expecting a reader to edit
    the thing they just copied is expecting them to undo the affordance.

    So the page asks. An empty field still renders the placeholder, because a
    snippet that is obviously incomplete is better than one that looks finished
    and is not — but the moment a path is typed, every block below is correct
    and copyable as-is.

    Backslashes are normalised to forward slashes rather than escaped. Node
    accepts them on Windows, and a single `\` inside a JSON string is an escape
    character — `"D:\github\..."` is not a Windows path, it is invalid JSON with
    a `\g` in it, which fails in a different place with a worse message.
  */
  const PATH_PLACEHOLDER = "/absolute/path/to/karant";
  const cloneRoot = clonePath.trim().replace(/\\/g, "/").replace(/\/+$/, "");
  const SERVER_PATH = `${cloneRoot || PATH_PLACEHOLDER}/mcp/index.mjs`;

  const CONFIGS: { key: string; path: string; body: string }[] = [
    {
      key: "claudeCode",
      path: "claude mcp add",
      body:
        `claude mcp add karant \\\n` +
        `  --env KARANT_MCP_TOKEN=${token} \\\n` +
        `  --env NEXT_PUBLIC_SUPABASE_URL=${supabaseUrl} \\\n` +
        `  --env NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${supabaseKey} \\\n` +
        `  -- node ${SERVER_PATH}`,
    },
    {
      key: "claudeDesktop",
      path: "claude_desktop_config.json",
      body: JSON.stringify(
        {
          mcpServers: {
            karant: {
              command: "node",
              args: [SERVER_PATH],
              env: {
                KARANT_MCP_TOKEN: token,
                NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
                NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabaseKey,
              },
            },
          },
        },
        null,
        2,
      ),
    },
    {
      key: "cline",
      path: "cline_mcp_settings.json",
      body: JSON.stringify(
        {
          mcpServers: {
            karant: {
              command: "node",
              args: [SERVER_PATH],
              env: {
                KARANT_MCP_TOKEN: token,
                NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
                NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabaseKey,
              },
            },
          },
        },
        null,
        2,
      ),
    },
  ];

  return (
    <div className="space-y-8">
      {/* --- what this connection reaches ---------------------------------- */}
      <section className="k-card p-5">
        <h2 className="text-sm font-bold mb-3">{t("mcp.who.heading")}</h2>
        <div className="flex gap-6 flex-wrap text-sm">
          <Stat label={t("mcp.who.org")} value={orgName || "—"} />
          <Stat label={t("mcp.who.role")} value={roleLabel || "—"} />
          <Stat label={t("mcp.who.clearance")} value={String(clearance)} />
          <Stat label={t("mcp.who.projects")} value={visibleProjects.toLocaleString("en-GB")} />
        </div>
        <p className="k-muted text-xs mt-3 leading-relaxed">{t("mcp.who.note")}</p>
      </section>

      {/* --- the tools ------------------------------------------------------ */}
      <section>
        <h2 className="text-sm font-bold mb-2">{t("mcp.tools.heading")}</h2>
        <div className="k-card k-scroll-x">
          <table className="w-full text-sm min-w-[34rem]">
            <tbody>
              {TOOLS.map((tool) => (
                <tr key={tool.key} style={{ borderTop: "1px solid var(--line)" }}>
                  <td className="px-4 py-2.5 k-mono text-xs whitespace-nowrap">{tool.name}</td>
                  <td className="px-4 py-2.5 k-muted text-xs">{t(`mcp.tools.${tool.key}`)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <span className="k-chip k-chip-verify">{t("mcp.tools.available")}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* --- the prompts ----------------------------------------------------- */}
      <section>
        <h2 className="text-sm font-bold mb-1">{t("mcp.prompts.heading")}</h2>
        <p className="k-muted text-sm max-w-2xl mb-3 leading-relaxed">{t("mcp.prompts.lede")}</p>
        <div className="k-card k-scroll-x">
          <table className="w-full text-sm min-w-[34rem]">
            <tbody>
              {PROMPTS.map((p) => (
                <tr key={p.key} style={{ borderTop: "1px solid var(--line)" }}>
                  <td className="px-4 py-2.5 k-mono text-xs whitespace-nowrap">/karant:{p.name}</td>
                  <td className="px-4 py-2.5 k-muted text-xs">{t(`mcp.prompts.${p.key}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/*
          Said here because the person reading this page is the one who will
          otherwise file "the slash commands are missing" as a bug against us.
          Prompt support is per client, and its absence costs nothing: the tools
          above work either way.
        */}
        <p className="k-muted text-xs mt-2 leading-relaxed">{t("mcp.prompts.support")}</p>
      </section>

      {/* --- create --------------------------------------------------------- */}
      <section>
        <h2 className="text-sm font-bold mb-1">{t("mcp.create.heading")}</h2>
        <p className="k-muted text-sm max-w-2xl mb-3 leading-relaxed">{t("mcp.create.lede")}</p>

        {!hasOrg ? (
          <p className="k-card p-4 text-sm k-muted max-w-2xl">{t("mcp.error.noOrg")}</p>
        ) : (
          <div className="k-card p-4 space-y-3 max-w-lg">
            <label className="flex flex-col gap-1">
              <span className="text-xs k-muted">{t("mcp.create.label")}</span>
              <input
                className="k-select px-3 py-2 text-sm"
                value={label}
                maxLength={60}
                placeholder={t("mcp.create.labelPlaceholder")}
                onChange={(e) => setLabel(e.target.value)}
                disabled={pending}
              />
            </label>

            {/*
              BEFORE the password, on purpose. Naming it and choosing how long
              it lasts are both decisions about the connection; the password is
              the confirmation of them. Putting the select after would ask
              somebody to re-read a form they had already finished.

              The value posted is a DAY COUNT from a fixed list, never a date —
              see TTL_DAYS in actions.ts for why that distinction is the whole
              defence.
            */}
            <label className="flex flex-col gap-1">
              <span className="text-xs k-muted">{t("mcp.expiry.label")}</span>
              <select
                className="k-select px-3 py-2 text-sm"
                value={ttl === null ? "never" : String(ttl)}
                onChange={(e) =>
                  setTtl(e.target.value === "never" ? null : (Number(e.target.value) as TtlDays))
                }
                disabled={pending}
              >
                {TTL_DAYS.map((d) => (
                  <option key={d === null ? "never" : d} value={d === null ? "never" : String(d)}>
                    {t(d === null ? "mcp.expiry.never" : `mcp.expiry.days${d}`)}
                  </option>
                ))}
              </select>
              {ttl === null && (
                <span className="k-muted text-[11px] leading-relaxed">
                  {t("mcp.expiry.neverNote")}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs k-muted">{t("mcp.create.password")}</span>
              <input
                type="password"
                className="k-select px-3 py-2 text-sm"
                value={password}
                autoComplete="current-password"
                onChange={(e) => setPassword(e.target.value)}
                disabled={pending}
              />
              <span className="k-muted text-[11px] leading-relaxed">
                {t("mcp.create.passwordNote")}
              </span>
            </label>

            {error && (
              <p className="text-sm px-3 py-2 rounded" role="alert"
                 style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}>
                {error}
              </p>
            )}

            <button
              type="button"
              className="k-btn px-4 py-2 text-sm"
              disabled={pending || !label.trim() || !password}
              onClick={() =>
                start(async () => {
                  setError(null);
                  const r = await createConnection(label, password, ttl);
                  setPassword("");
                  if (!r.ok) { setError(r.message); return; }
                  setIssued({ label: r.connection.label, token: r.token });
                  setLabel("");
                })
              }
            >
              {pending ? t("mcp.create.submitting") : t("mcp.create.submit")}
            </button>
          </div>
        )}
      </section>

      {/* --- the token, once ------------------------------------------------ */}
      {issued && (
        <section className="k-card p-4" style={{ borderLeft: "3px solid var(--verify)" }}>
          <h2 className="text-sm font-bold">{t("mcp.issued.heading")}</h2>
          <p className="k-muted text-xs mt-1 mb-2 leading-relaxed">{t("mcp.issued.note")}</p>
          <div className="flex items-start gap-2 flex-wrap">
            <code className="k-mono text-xs break-all flex-1 p-2 rounded"
                  style={{ background: "var(--paper)", border: "1px solid var(--line)" }}>
              {issued.token}
            </code>
            <button type="button" className="k-btn-ghost text-xs px-3 py-1.5"
                    onClick={() => copy(issued.token, "token")}>
              {copied === "token" ? t("mcp.issued.copied") : t("mcp.issued.copy")}
            </button>
          </div>
          <button type="button" className="k-btn-ghost text-xs px-3 py-1.5 mt-3"
                  onClick={() => setIssued(null)}>
            {t("mcp.issued.done")}
          </button>
        </section>
      )}

      {/* --- where to paste it ---------------------------------------------- */}
      <section>
        <h2 className="text-sm font-bold mb-2">{t("mcp.clients.heading")}</h2>

        {/*
          ABOVE the snippets, not below them. A correction offered after the
          thing it corrects has already been copied is a correction nobody
          reads — which is exactly how the placeholder path ended up pasted
          into a real config.
        */}
        <label className="flex flex-col gap-1 mb-3 max-w-lg">
          <span className="text-xs k-muted flex items-center gap-1.5">
            {t("mcp.clients.pathLabel")}
            {/*
              The example lives here and in the hint, and NOT as a default
              value, because a value in the field is a value behind the Copy
              button — which is the exact mistake this whole control exists to
              stop. An example you can read is not an example you can paste.
            */}
            <span
              className="inline-flex items-center justify-center k-mono not-italic"
              style={{
                width: "1.05rem", height: "1.05rem", borderRadius: "50%",
                border: "1px solid var(--line)", fontSize: "0.6rem",
                fontStyle: "normal", cursor: "help",
              }}
              title={t("mcp.clients.pathInfo")}
              aria-label={t("mcp.clients.pathInfo")}
            >
              i
            </span>
          </span>
          <input
            className="k-select px-3 py-2 text-sm k-mono"
            value={clonePath}
            placeholder={t("mcp.clients.pathPlaceholder")}
            spellCheck={false}
            onChange={(e) => {
              setClonePath(e.target.value);
              /* Per browser, per person. It is a filesystem path, not a
                 credential — nothing here is worth protecting, and typing it
                 once per machine is the whole point. */
              window.localStorage.setItem(CLONE_PATH_KEY, e.target.value);
            }}
          />
          <span className="k-muted text-[11px] leading-relaxed">
            {clonePath.trim() ? t("mcp.clients.pathSet") : t("mcp.clients.pathHint")}
          </span>
        </label>

        <div className="space-y-3">
          {CONFIGS.map((c) => (
            <div key={c.key} className="k-card p-3">
              <div className="flex items-baseline justify-between gap-3 flex-wrap mb-1.5">
                <span className="text-sm font-semibold">{t(`mcp.clients.${c.key}`)}</span>
                <span className="k-mono text-[11px] k-muted">{c.path}</span>
                <button type="button" className="k-btn-ghost text-[11px] px-2 py-1 ml-auto"
                        onClick={() => copy(c.body, c.key)}>
                  {copied === c.key ? t("mcp.issued.copied") : t("mcp.issued.copy")}
                </button>
              </div>
              <pre className="k-mono text-[11px] overflow-x-auto p-2 rounded"
                   style={{ background: "var(--paper)", border: "1px solid var(--line)" }}>{c.body}</pre>
            </div>
          ))}
        </div>
        <p className="k-muted text-xs mt-2 leading-relaxed">{t("mcp.clients.localNote")}</p>
        <p className="k-muted text-xs mt-2 leading-relaxed">{t("mcp.clients.restartNote")}</p>
      </section>

      {/* --- expiry --------------------------------------------------------- */}
      <section className="k-card p-4">
        <h2 className="text-sm font-bold mb-1">{t("mcp.expiry.heading")}</h2>
        <p className="k-muted text-sm leading-relaxed max-w-2xl">{t("mcp.expiry.body")}</p>
        {/*
          THE LIMIT IS PRINTED, NOT IMPLIED.

          Expiry stops the CLIENT at the heartbeat. It does not reach Supabase
          on its own — the sweep does that, and only when the owner next opens
          this page. A reader who assumes otherwise would treat "expired" as
          "the credential is dead", and act on it.
        */}
        <p className="text-xs mt-3 px-3 py-2 rounded leading-relaxed"
           style={{ background: "var(--stale-bg)", color: "var(--stale)" }}>
          {t("mcp.expiry.limits")}
        </p>
      </section>

      {/* --- existing connections ------------------------------------------- */}
      <section>
        <h2 className="text-sm font-bold mb-2">{t("mcp.list.heading")}</h2>
        {connections.length === 0 ? (
          <p className="k-card p-4 text-sm k-muted">{t("mcp.list.none")}</p>
        ) : (
          <ul className="space-y-2">
            {connections.map((c) => {
              const revoked = Boolean(c.revoked_at);
              const expiry = expiryState(c.expires_at);
              /* Expired wins the chip when both are true. A sweep marks the row
                 revoked, so after one runs EVERY expired connection also reads
                 as revoked — and "revoked" would then be the last word on a
                 connection nobody revoked. */
              const chipKey = expiry.expired
                ? "mcp.expiry.expired"
                : revoked
                  ? "mcp.list.revokedChip"
                  : "mcp.list.active";
              return (
                <li key={c.id} className="k-card p-3 flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm">{c.label}</span>
                      <span
                        className={`k-chip ${
                          expiry.expired ? "k-chip-crit" : revoked ? "k-chip-quiet" : "k-chip-verify"
                        }`}
                      >
                        {t(chipKey)}
                      </span>
                      {!revoked && !expiry.expired && expiry.chip && (
                        <span className="k-chip k-chip-quiet">{t(expiry.chip.key, expiry.chip.vars)}</span>
                      )}
                    </div>
                    <div className="k-muted text-[11px] mt-1 k-tabular">
                      {t("mcp.list.created", { when: when(c.created_at) ?? "" })}
                      {" · "}
                      {c.last_used_at
                        ? t("mcp.list.lastUsed", { when: when(c.last_used_at) ?? "" })
                        : t("mcp.list.neverUsed")}
                      {revoked && ` · ${t("mcp.list.revoked", { when: when(c.revoked_at) ?? "" })}`}
                    </div>
                  </div>
                  {!revoked && (
                    <button
                      type="button"
                      className="k-btn-ghost text-xs px-3 py-1.5 shrink-0"
                      style={{ color: "var(--crit)" }}
                      disabled={pending}
                      onClick={() => setRevoking({ id: c.id, label: c.label })}
                    >
                      {pending ? t("mcp.list.revoking") : t("mcp.list.revoke")}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/*
          ONE DIALOG FOR THE WHOLE LIST, not one per row.

          A dialog rendered inside the `map` would mount a `<dialog>` per
          connection, and a page with eleven of them would carry eleven modal
          elements waiting to be told which of them the person meant. The id
          being asked about IS the state, so it lives beside the list.

          It names the connection. "Revoke this connection?" over a list of
          eleven identically-shaped rows is the question a person cannot answer
          — which is precisely what `confirm()` could not do.
        */}
        <ConfirmDialog
          open={revoking !== null}
          tone="destructive"
          title={t("mcp.list.revokeTitle")}
          /* The label, then a blank line, then the consequence — which
             `ConfirmDialog` splits into a lead and a quieter note. An
             ESCAPE rather than two real newlines inside the template: a
             formatter re-indenting that literal would prepend the
             indentation to the second paragraph, silently. */
          body={revoking
            ? `${revoking.label}\n\n${t("mcp.list.revokeConfirm")}`
            : t("mcp.list.revokeConfirm")}
          confirmLabel={t("mcp.list.revoke")}
          busy={pending}
          onCancel={() => setRevoking(null)}
          onConfirm={() => {
            const target = revoking;
            setRevoking(null);
            if (!target) return;
            start(async () => {
              setError(null);
              const r = await revokeConnection(target.id);
              if (!r.ok) setError(r.message);
            });
          }}
        />
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="k-muted text-[11px] uppercase tracking-wide">{label}</div>
      <div className="k-tabular font-bold">{value}</div>
    </div>
  );
}

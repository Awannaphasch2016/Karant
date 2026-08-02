import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AiComponentRow, type ComponentView } from "./AiComponentRow";
import { providerEnvStatus } from "./ai-actions";
import {
  AI_COMPONENTS,
  MODELS_BY_ID,
  PROVIDERS,
  modelsFor,
  resolveModel,
} from "@/lib/ai/catalogue";
import { HELD_TYPES, CAVEAT_TYPES } from "@/lib/ingest/file-types";

export const dynamic = "force-dynamic";

/**
 * How many audit entries the permission-history panel shows.
 *
 * A cap, not a page — `permission_audit` is append-only and grows forever, and
 * the panel exists to answer "what changed lately", not to be the record. The
 * record is the table, and the answer to "who granted access to our project and
 * when" is a query against it, not this list.
 */
const AUDIT_ENTRIES_SHOWN = 12;

/** Characters of a user id to show when their email is not resolvable. */
const ID_PREFIX_LEN = 8;

const MATRIX: Array<[string, boolean, boolean, boolean, boolean]> = [
  // capability,                                              junior senior manager admin
  ["Read documents in an assigned project", true, true, true, true],
  ["Upload documents / write notes", true, true, true, true],
  ["Draft an ADR (status: proposed)", true, true, true, true],
  ["Accept an ADR (status: accepted)", false, true, true, true],
  ["Answer questions an agent sends back", false, true, true, true],
  ["See every project in the organisation", false, false, true, true],
  ["See contracts and cost sheets", false, false, true, true],
  ["Answer high-risk questions (auth · production · PII · budget)", false, false, true, true],
  ["See spend", false, false, true, true],
  ["Delete documents / create projects", false, false, true, true],
  ["Add and remove members · change roles · assign projects", false, false, false, true],
];

export default async function AdminPage() {
  const supabase = await createClient();

  const { data: whoami } = await supabase.rpc("karant_whoami");
  const me = whoami?.[0];

  // Courtesy, not enforcement. Everything below returns empty for anyone who
  // is not admin or owner even with this removed — org_member_list() gates
  // internally and every write policy refuses.
  if (!me?.can_manage_people) redirect("/projects");

  const [{ data: members }, { data: projects }, { data: audit }, { data: aiSaved }, envReady] =
    await Promise.all([
      supabase.rpc("org_member_list"),
      supabase.from("projects").select("id, name").order("name"),
      supabase
        .from("permission_audit")
        .select("id, action, from_value, to_value, created_at, target_id, project_id")
        .order("created_at", { ascending: false })
        .limit(AUDIT_ENTRIES_SHOWN),
      supabase.rpc("ai_settings_for_org", { p_org_id: me.org_id }),
      providerEnvStatus(),
    ]);

  const emailFor = new Map((members ?? []).map((m: any) => [m.user_id, m.email]));
  const nameFor = new Map((projects ?? []).map((p: any) => [p.id, p.name]));

  // Build the AI view from the catalogue, overlaying whatever this org saved.
  // The catalogue is the source of truth for what exists; the table only
  // supplies the choice.
  const savedByComponent = new Map<string, string>(
    (aiSaved ?? []).map((r: any) => [r.component_id, r.model_id]),
  );

  /*
    WHETHER A SCANNED PAGE IS QUOTABLE IS A LIVE QUESTION, NOT A CONSTANT.

    Step 7 can be served by two kinds of model. Azure returns spans and polygons,
    so a citation can be highlighted on the page and quoted; a vision model
    returns prose, so its chunks are stored `citable = false`. Printing the
    file-type table's stock caveat regardless would state the wrong one of those
    the moment Azure is selected — and it would keep stating it, because nothing
    else on this screen would contradict it.

    So the caveat for the `ocr` route is resolved from the model actually
    selected, and the stock wording is used only where the live answer agrees
    with what that wording assumes.
  */
  const ocrResolved = resolveModel("ocr", savedByComponent.get("ocr") ?? null);
  const ocrQuotable =
    ocrResolved?.readiness === "ready" && ocrResolved.model.returnsCoordinates === true;

  const aiComponents: ComponentView[] = AI_COMPONENTS.map((c) => {
    const savedModelId = savedByComponent.get(c.id) ?? null;
    const resolved = resolveModel(c.id, savedModelId);
    const model = resolved?.model ?? MODELS_BY_ID.get(c.defaultModelId);
    const provider = model ? PROVIDERS[model.provider] : undefined;

    return {
      id: c.id,
      step: c.step,
      label: c.label,
      purpose: c.purpose,
      capability: c.capability,
      defaultModelId: c.defaultModelId,
      readiness: resolved?.readiness ?? c.readiness,
      holdReason: resolved?.holdReason ?? c.holdReason,
      costPerProjectUsd: c.costPerProjectUsd,
      // A saved id that is no longer in the catalogue reads as "unset" here, so
      // the picker shows the default it will actually use rather than an option
      // that no longer exists.
      savedModelId: resolved?.chosen ? savedModelId : null,
      options: modelsFor(c.id).map((m) => ({
        id: m.id,
        label: m.label,
        provider: m.provider,
        note: m.note,
        readiness: m.readiness,
      })),
      providerConfigured: provider ? envReady[provider.id] === true : false,
      providerLabel: provider?.label ?? "—",
      providerNote: provider?.processorNote ?? "",
    };
  });

  const heldComponents = aiComponents.filter((c) => c.readiness === "not_ready");
  const missingEnv = aiComponents.filter((c) => !c.providerConfigured);

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-5xl mx-auto w-full">
      <header className="mb-2">
        <div className="k-mono text-[11px] tracking-wider uppercase" style={{ color: "var(--verify)" }}>
          {me.org_name}
        </div>
        <h1 className="text-2xl font-bold mt-1">Access control</h1>
      </header>

      <p className="k-muted text-sm max-w-2xl mb-6">
        This page is an administration tool, not a security boundary. Hiding a nav
        link and redirecting are courtesies. What actually enforces access is Row
        Level Security in the database, and it applies the same rules to the web
        app, the MCP server and the CLI alike.
      </p>

      {/* ----------------------------------------------------------------
          Members and roles moved to /admin/members. A link, not a second copy:
          two role pickers over the same table is how one of them quietly stops
          matching the policy it is supposed to mirror.
      ------------------------------------------------------------------- */}
      <section className="mb-10">
        <div className="k-card p-5 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-sm font-bold mb-1">
              Members &amp; roles ({members?.length ?? 0})
            </h2>
            <p className="k-muted text-sm">
              Assign roles and project access on their own page.
            </p>
          </div>
          <Link href="/admin/members" className="k-btn px-4 py-2 text-sm">
            Manage members →
          </Link>
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      <section className="mb-10">
        <h2 className="text-sm font-bold mb-3">What each role can do</h2>
        <div className="k-card overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead>
              <tr className="k-muted text-[11px] uppercase tracking-wide">
                <th className="text-left font-medium px-4 py-2.5">Capability</th>
                <th className="font-medium px-3 py-2.5 w-20">Junior</th>
                <th className="font-medium px-3 py-2.5 w-20">Senior</th>
                <th className="font-medium px-3 py-2.5 w-20">Manager</th>
                <th className="font-medium px-3 py-2.5 w-20">Admin</th>
              </tr>
            </thead>
            <tbody>
              {MATRIX.map(([label, j, s, mg, ad]) => (
                <tr key={label} style={{ borderTop: "1px solid var(--line)" }}>
                  <td className="px-4 py-2">{label}</td>
                  {[j, s, mg, ad].map((v, i) => (
                    <td key={i} className="text-center px-3 py-2">
                      <span
                        aria-label={v ? "allowed" : "not allowed"}
                        style={{ color: v ? "var(--verify)" : "var(--muted)" }}
                      >
                        {v ? "●" : "○"}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="k-muted text-xs mt-2">
          <b>Only an admin or an owner can grant permissions.</b> A manager sees every
          project, sees contracts, sees costs, and can sign off high-risk items — but
          cannot add a person, remove a person, or change anyone&rsquo;s role. Document
          sensitivity is derived automatically from
          <code className="k-mono"> doc_type</code>: contracts and cost sheets sit at
          level 30 (manager), SOWs and TORs at level 20 (senior). Override an
          individual document from its own page.
        </p>
      </section>

      {/* ---------------------------------------------------------------- */}
      <section className="mb-10">
        <h2 className="text-sm font-bold mb-1">Which AI runs at each step</h2>
        <p className="k-muted text-sm max-w-2xl mb-3">
          The whole system calls a real AI model in {aiComponents.length} places; everything
          else is ordinary code. Choose the vendor and version here.{" "}
          <b>Only an admin or an owner can change these</b> — changing a model changes
          who processes your clients&rsquo; documents, which makes it the same class of
          decision as granting a person access.
        </p>

        {heldComponents.length > 0 && (
          <div
            className="mb-3 px-3 py-2.5 rounded text-sm"
            style={{
              background: "var(--stale-bg)",
              color: "var(--text)",
              borderLeft: "3px solid var(--stale)",
            }}
          >
            <b>
              {heldComponents.length} component{heldComponents.length === 1 ? "" : "s"} not
              ready yet
            </b>{" "}
            — {heldComponents.map((c) => c.label).join(" · ")}
            <div className="k-muted text-xs mt-1.5 leading-relaxed">
              The code is written and reachable. It stops at the point of spend and says
              so — rather than running quietly, or arriving as a bill you did not expect.
            </div>
          </div>
        )}

        <div className="k-card overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="k-muted text-[11px] uppercase tracking-wide">
                <th className="text-left font-medium px-4 py-2.5">Component</th>
                <th className="text-left font-medium px-4 py-2.5 w-72">Vendor / version</th>
                <th className="text-left font-medium px-4 py-2.5">Processor</th>
                <th className="text-left font-medium px-4 py-2.5">Cost</th>
              </tr>
            </thead>
            <tbody>
              {aiComponents.map((c) => (
                <AiComponentRow key={c.id} component={c} canEdit={me.can_manage_people} />
              ))}
            </tbody>
          </table>
        </div>

        {missingEnv.length > 0 && (
          <p className="k-muted text-xs mt-2">
            {missingEnv.length} component{missingEnv.length === 1 ? " has" : "s have"} no
            environment variable set — {missingEnv.map((c) => c.label).join(" · ")}. This
            check only asks whether a value is present; it never reads a key, and never
            sends one to the browser.
          </p>
        )}

        {/*
          Rendered only when something is actually held. This was an
          unconditional heading over an array that is now empty, so it would
          have printed "File types on hold" above nothing at all.
        */}
        {HELD_TYPES.length > 0 && (
          <>
            <h3 className="text-sm font-bold mt-6 mb-2">File types on hold</h3>
            <div className="k-card overflow-x-auto">
              <table className="w-full text-sm min-w-[560px]">
                <thead>
                  <tr className="k-muted text-[11px] uppercase tracking-wide">
                    <th className="text-left font-medium px-4 py-2.5">Type</th>
                    <th className="text-left font-medium px-4 py-2.5">Extensions</th>
                    <th className="text-left font-medium px-4 py-2.5">Why it is on hold</th>
                  </tr>
                </thead>
                <tbody>
                  {HELD_TYPES.map((t) => (
                    <tr key={t.id} style={{ borderTop: "1px solid var(--line)" }}>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="font-medium">{t.label}</span>
                        <div className="k-muted text-[11px] mt-0.5">{t.costNote}</div>
                      </td>
                      <td className="px-4 py-2.5 k-mono text-xs k-muted">
                        {t.extensions.join(" ") || "—"}
                      </td>
                      <td className="px-4 py-2.5 k-muted text-xs max-w-md leading-relaxed">
                        {t.holdReason}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/*
          THIS TABLE REPLACED "File types on hold". IT DID NOT MERELY LOSE ROWS.

          The three paid routes were held pending a vendor decision. That
          decision was made, they ran, and they were billed — so the hold table
          emptied. Deleting the section at that point would have taken the paid
          routes off the screen at the exact moment they began spending money,
          and taken the `citable = false` limit off with them.

          A hold answers "has this run?". This answers "what may I do with the
          result?", which is the question that outlives the hold.
        */}
        <h3 className="text-sm font-bold mt-6 mb-2">
          Paid routes, and what may be quoted from them
        </h3>
        <div className="k-card overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead>
              <tr className="k-muted text-[11px] uppercase tracking-wide">
                <th className="text-left font-medium px-4 py-2.5">Type</th>
                <th className="text-left font-medium px-4 py-2.5">Extensions</th>
                <th className="text-left font-medium px-4 py-2.5">Limit on the result</th>
              </tr>
            </thead>
            <tbody>
              {CAVEAT_TYPES.map((t) => {
                // Only the `ocr` route's answer moves with the selection. A
                // caption is an inference whichever model writes it.
                const live = t.route === "ocr" && ocrQuotable;
                return (
                  <tr key={t.id} style={{ borderTop: "1px solid var(--line)" }}>
                    <td className="px-4 py-2.5">
                      <span className="font-medium whitespace-nowrap">{t.label}</span>
                      <div className="k-muted text-[11px] mt-0.5 max-w-xs leading-relaxed">
                        {t.costNote}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 k-mono text-xs k-muted">
                      {t.extensions.join(" ") || "—"}
                    </td>
                    <td className="px-4 py-2.5 k-muted text-xs max-w-md leading-relaxed">
                      <span className={`k-chip ${live ? "k-chip-verify" : "k-chip-stale"} mr-2`}>
                        {live ? "quotable" : "not quotable"}
                      </span>
                      {live
                        ? `Step 7 is set to ${ocrResolved?.model.label}, which returns coordinates, so pages from this route are stored citable and a citation can highlight the exact spot on the page.`
                        : t.caveat}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="k-muted text-xs mt-2">
          Every type <b>uploads normally</b>, is classified, and gets a row. These three
          reach a paid vendor, and their text is recorded either way — what differs is
          whether it may be quoted back as evidence. A chunk marked{" "}
          <b>not quotable</b> is still searched and may still inform an answer; it is
          never shown as a quotation. Reporting a paraphrase as a verbatim clause is
          exactly the failure this product exists to prevent.
        </p>
      </section>

      {/* ---------------------------------------------------------------- */}
      <section>
        <h2 className="text-sm font-bold mb-3">Permission history</h2>
        <div className="k-card p-4">
          {!audit?.length ? (
            <p className="k-muted text-sm">No changes yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {audit.map((a: any) => (
                <li key={a.id} className="flex gap-3 items-baseline">
                  <span className="k-mono text-[11px] k-muted k-tabular shrink-0">
                    {new Date(a.created_at).toLocaleString("en-GB", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </span>
                  <span>
                    {emailFor.get(a.target_id) ?? a.target_id?.slice(0, ID_PREFIX_LEN)}{" "}
                    {a.action === "role_changed" && (
                      <>
                        role changed <b>{a.from_value}</b> → <b>{a.to_value}</b>
                      </>
                    )}
                    {a.action === "role_granted" && <>added as <b>{a.to_value}</b></>}
                    {a.action === "role_revoked" && <>removed (was <b>{a.from_value}</b>)</>}
                    {a.action === "project_assigned" && (
                      <>assigned to <b>{nameFor.get(a.project_id) ?? "—"}</b></>
                    )}
                    {a.action === "project_unassigned" && (
                      <>unassigned from <b>{nameFor.get(a.project_id) ?? "—"}</b></>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="k-muted text-xs mt-2">
          Written by a database trigger, not by application code — it cannot be edited or
          deleted. When a client&rsquo;s security team asks who was granted access to their
          project and when, this table is the answer.
        </p>
      </section>
    </div>
  );
}

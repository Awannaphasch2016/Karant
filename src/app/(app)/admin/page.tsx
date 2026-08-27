import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { ReworkLaps } from "./ReworkLaps";
import { REWORK_LAPS_CEILING, reworkCeiling } from "@/lib/factory/v2-loop";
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
import { getT } from "@/lib/i18n/dictionary";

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
  // capability key,          junior senior manager admin
  ["admin.matrix.read", true, true, true, true],
  ["admin.matrix.upload", true, true, true, true],
  ["admin.matrix.draftAdr", true, true, true, true],
  ["admin.matrix.acceptAdr", false, true, true, true],
  ["admin.matrix.answerAsks", false, true, true, true],
  ["admin.matrix.seeAllProjects", false, false, true, true],
  ["admin.matrix.seeContracts", false, false, true, true],
  ["admin.matrix.answerHighRisk", false, false, true, true],
  ["admin.matrix.seeSpend", false, false, true, true],
  ["admin.matrix.deleteDocs", false, false, true, true],
  ["admin.matrix.managePeople", false, false, false, true],
];

export default async function AdminPage() {
  const supabase = await createClient();
  const t = await getT();

  /* Row zero until 2026-08-06 — see src/lib/org/config.ts. `can_manage_people`
     is per-org, so an owner of one org and a junior of another was previously
     admitted or refused here on whichever row came back first. */
  const { current: me } = await getCurrentOrg();

  // Courtesy, not enforcement. Everything below returns empty for anyone who
  // is not admin or owner even with this removed — org_member_list() gates
  // internally and every write policy refuses.
  if (!me?.can_manage_people) redirect("/projects");

  /*
    The org's current ceiling. Read here rather than in the component because
    `orgs` is readable to every member through `org_read` and a client component
    cannot query — and because a value fetched on the server cannot disagree
    with the one `set_rework_laps` will compare against.
  */
  const { data: orgRow } = await supabase
    .from("orgs").select("rework_laps").eq("id", me.org_id as string).maybeSingle();
  const reworkLaps = reworkCeiling(orgRow?.rework_laps ?? null);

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
        <h1 className="text-2xl font-bold mt-1">{t("admin.title")}</h1>
      </header>

      <p className="k-muted text-sm max-w-2xl mb-6">{t("admin.lede")}</p>

      {/* ----------------------------------------------------------------
          Members and roles moved to /admin/members. A link, not a second copy:
          two role pickers over the same table is how one of them quietly stops
          matching the policy it is supposed to mirror.
      ------------------------------------------------------------------- */}
      <section className="mb-10">
        <div className="k-card p-5 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-sm font-bold mb-1">
              {t("admin.members.heading", { count: members?.length ?? 0 })}
            </h2>
            <p className="k-muted text-sm">{t("admin.members.lede")}</p>
          </div>
          <Link href="/admin/members" className="k-btn px-4 py-2 text-sm">
            {t("admin.members.manage")}
          </Link>
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      <section className="mb-10 mt-10">
        <h2 className="text-sm font-bold mb-3">{t("admin.roles.heading")}</h2>
        <div className="k-card overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead>
              <tr className="k-muted text-[11px] uppercase tracking-wide">
                <th className="text-left font-medium px-4 py-2.5">{t("admin.roles.capability")}</th>
                <th className="font-medium px-3 py-2.5 w-20">{t("roles.junior")}</th>
                <th className="font-medium px-3 py-2.5 w-20">{t("roles.senior")}</th>
                <th className="font-medium px-3 py-2.5 w-20">{t("roles.manager")}</th>
                <th className="font-medium px-3 py-2.5 w-20">{t("roles.admin")}</th>
              </tr>
            </thead>
            <tbody>
              {MATRIX.map(([labelKey, j, s, mg, ad]) => (
                <tr key={labelKey} style={{ borderTop: "1px solid var(--line)" }}>
                  <td className="px-4 py-2">{t(labelKey)}</td>
                  {[j, s, mg, ad].map((v, i) => (
                    <td key={i} className="text-center px-3 py-2">
                      <span
                        aria-label={v ? t("admin.roles.allowed") : t("admin.roles.notAllowed")}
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
          <b>{t("admin.roles.noteStrong")}</b> {t("admin.roles.noteRest")}
          <code className="k-mono"> doc_type</code>
          {t("admin.roles.noteTail")}
        </p>
      </section>

      {/* ---------------------------------------------------------------- */}
      <section className="mb-10">
        <h2 className="text-sm font-bold mb-1">{t("admin.ai.heading")}</h2>
        <p className="k-muted text-sm max-w-2xl mb-3">
          {t("admin.ai.ledeLead", { count: aiComponents.length })}{" "}
          <b>{t("admin.ai.ledeStrong")}</b> {t("admin.ai.ledeRest")}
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
              {heldComponents.length === 1
                ? t("admin.ai.heldOne")
                : t("admin.ai.heldMany", { count: heldComponents.length })}
            </b>{" "}
            — {heldComponents.map((c) => c.label).join(" · ")}
            <div className="k-muted text-xs mt-1.5 leading-relaxed">{t("admin.ai.heldNote")}</div>
          </div>
        )}

        <div className="k-card overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="k-muted text-[11px] uppercase tracking-wide">
                <th className="text-left font-medium px-4 py-2.5">{t("admin.ai.colComponent")}</th>
                <th className="text-left font-medium px-4 py-2.5 w-72">{t("admin.ai.colVendor")}</th>
                <th className="text-left font-medium px-4 py-2.5">{t("admin.ai.colProcessor")}</th>
                <th className="text-left font-medium px-4 py-2.5">{t("admin.ai.colCost")}</th>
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
            {missingEnv.length === 1
              ? t("admin.ai.missingEnvOne", {
                  list: missingEnv.map((c) => c.label).join(" · "),
                })
              : t("admin.ai.missingEnvMany", {
                  count: missingEnv.length,
                  list: missingEnv.map((c) => c.label).join(" · "),
                })}{" "}
            {t("admin.ai.missingEnvNote")}
          </p>
        )}

        {/*
          Rendered only when something is actually held. This was an
          unconditional heading over an array that is now empty, so it would
          have printed "File types on hold" above nothing at all.
        */}
        {HELD_TYPES.length > 0 && (
          <>
            <h3 className="text-sm font-bold mt-6 mb-2">{t("admin.held.heading")}</h3>
            <div className="k-card overflow-x-auto">
              <table className="w-full text-sm min-w-[560px]">
                <thead>
                  <tr className="k-muted text-[11px] uppercase tracking-wide">
                    <th className="text-left font-medium px-4 py-2.5">{t("admin.held.colType")}</th>
                    <th className="text-left font-medium px-4 py-2.5">{t("admin.held.colExtensions")}</th>
                    <th className="text-left font-medium px-4 py-2.5">{t("admin.held.colWhy")}</th>
                  </tr>
                </thead>
                <tbody>
                  {HELD_TYPES.map((ft) => (
                    <tr key={ft.id} style={{ borderTop: "1px solid var(--line)" }}>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="font-medium">{ft.label}</span>
                        <div className="k-muted text-[11px] mt-0.5">{ft.costNote}</div>
                      </td>
                      <td className="px-4 py-2.5 k-mono text-xs k-muted">
                        {ft.extensions.join(" ") || "—"}
                      </td>
                      <td className="px-4 py-2.5 k-muted text-xs max-w-md leading-relaxed">
                        {ft.holdReason}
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
        <h3 className="text-sm font-bold mt-6 mb-2">{t("admin.paid.heading")}</h3>
        <div className="k-card overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead>
              <tr className="k-muted text-[11px] uppercase tracking-wide">
                <th className="text-left font-medium px-4 py-2.5">{t("admin.paid.colType")}</th>
                <th className="text-left font-medium px-4 py-2.5">{t("admin.paid.colExtensions")}</th>
                <th className="text-left font-medium px-4 py-2.5">{t("admin.paid.colLimit")}</th>
              </tr>
            </thead>
            <tbody>
              {CAVEAT_TYPES.map((ft) => {
                // Only the `ocr` route's answer moves with the selection. A
                // caption is an inference whichever model writes it.
                const live = ft.route === "ocr" && ocrQuotable;
                return (
                  <tr key={ft.id} style={{ borderTop: "1px solid var(--line)" }}>
                    <td className="px-4 py-2.5">
                      <span className="font-medium whitespace-nowrap">{ft.label}</span>
                      <div className="k-muted text-[11px] mt-0.5 max-w-xs leading-relaxed">
                        {ft.costNote}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 k-mono text-xs k-muted">
                      {ft.extensions.join(" ") || "—"}
                    </td>
                    <td className="px-4 py-2.5 k-muted text-xs max-w-md leading-relaxed">
                      <span className={`k-chip ${live ? "k-chip-verify" : "k-chip-stale"} mr-2`}>
                        {live ? t("admin.paid.quotable") : t("admin.paid.notQuotable")}
                      </span>
                      {live
                        ? t("admin.paid.liveCaveat", { model: ocrResolved?.model.label ?? "" })
                        : ft.caveat}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="k-muted text-xs mt-2">
          {t("admin.paid.noteLead")} <b>{t("admin.paid.noteUploads")}</b>
          {t("admin.paid.noteMid")} <b>{t("admin.paid.noteNotQuotable")}</b>{" "}
          {t("admin.paid.noteRest")}
        </p>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/*
        THE REWORK CEILING — CHAINS.md §6.4.

        It sits here rather than on the factory floor because it is a SPEND
        control and this is the page where spend controls live, and because
        §6.4 gives it the same bar as the per-org model choice: admin or owner.
        A manager sees every cost line and still cannot change what a run may
        spend on being reworked.
      */}
      <ReworkLaps
        current={reworkLaps}
        ceiling={REWORK_LAPS_CEILING}
        /* `can_manage_people` is the same capability 0006 uses for the model
           choice, and `set_rework_laps` checks it again in the database — this
           only decides whether a control is rendered. */
        canEdit={Boolean(me?.can_manage_people)}
      />

      {/* ---------------------------------------------------------------- */}
      <section>
        <h2 className="text-sm font-bold mb-3">{t("admin.history.heading")}</h2>
        <div className="k-card p-4">
          {!audit?.length ? (
            <p className="k-muted text-sm">{t("admin.history.none")}</p>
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
                        {t("admin.history.roleChanged")} <b>{a.from_value}</b> →{" "}
                        <b>{a.to_value}</b>
                      </>
                    )}
                    {a.action === "role_granted" && (
                      <>
                        {t("admin.history.roleGranted")} <b>{a.to_value}</b>
                      </>
                    )}
                    {a.action === "role_revoked" && (
                      <>
                        {t("admin.history.roleRevokedLead")} <b>{a.from_value}</b>
                        {t("admin.history.roleRevokedRest")}
                      </>
                    )}
                    {a.action === "project_assigned" && (
                      <>
                        {t("admin.history.projectAssigned")}{" "}
                        <b>{nameFor.get(a.project_id) ?? "—"}</b>
                      </>
                    )}
                    {a.action === "project_unassigned" && (
                      <>
                        {t("admin.history.projectUnassigned")}{" "}
                        <b>{nameFor.get(a.project_id) ?? "—"}</b>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="k-muted text-xs mt-2">{t("admin.history.note")}</p>
      </section>
    </div>
  );
}

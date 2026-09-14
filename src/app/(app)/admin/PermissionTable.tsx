"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { savePermissions, addRole } from "./actions";
import type { Matrix, Change } from "@/lib/admin/permissions";

/**
 * The permission table — roles across, capabilities down, every cell a box.
 *
 * -----------------------------------------------------------------------------
 * IT REPLACED A PICTURE OF THE RULES WITH THE RULES
 * -----------------------------------------------------------------------------
 *
 * What stood here was "What each role can do": a hardcoded `MATRIX` constant
 * rendered as filled and hollow circles against junior/senior/manager/admin. It
 * was a DRAWING of `0003`'s ladder — accurate on the day it was written, with
 * nothing keeping it accurate and nothing an admin could change.
 *
 * Now every cell is `role_permissions`, and `0076` derives each role's clearance
 * from the boxes ticked in its column. Unticking one changes what RLS enforces,
 * not what this page displays.
 *
 * -----------------------------------------------------------------------------
 * SAVE IS EXPLICIT, AND IT SENDS ONLY WHAT MOVED
 * -----------------------------------------------------------------------------
 *
 * Not save-on-click. A permission matrix is read as a whole and adjusted in
 * several places before it is right, and a table that wrote on every tick would
 * publish half-finished intent — including the half-second in which nobody
 * could manage permissions.
 *
 * `dirty` holds only the cells that differ from what the server sent, so two
 * admins editing different columns do not overwrite each other's untouched
 * cells, and the save says how many boxes actually moved.
 */

/** `role:capability`, the key of one moved box. */
function cellKey(role: string, cap: string): string {
  return `${role}:${cap}`;
}

export function PermissionTable({
  orgId, matrix, canEdit,
}: {
  orgId: string;
  matrix: Matrix;
  /** False for a member who may read the rules but not change them. */
  canEdit: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [newRole, setNewRole] = useState("");
  const [adding, setAdding] = useState(false);

  /** Only the boxes that differ from the server's answer. */
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const working = busy || pending;

  const areas = useMemo(() => {
    const seen: string[] = [];
    for (const c of matrix.capabilities) if (!seen.includes(c.area)) seen.push(c.area);
    return seen;
  }, [matrix.capabilities]);

  function valueOf(role: string, cap: string): boolean {
    const k = cellKey(role, cap);
    return k in dirty ? dirty[k] : (matrix.granted[role]?.[cap] ?? false);
  }

  function toggle(role: string, cap: string) {
    const k = cellKey(role, cap);
    const server = matrix.granted[role]?.[cap] ?? false;
    const next = !valueOf(role, cap);
    setDirty((d) => {
      const copy = { ...d };
      /* Back to what the server said is NOT a change. Without this, ticking a
         box and unticking it would still be sent, and the save would report
         moving a box that ended where it started. */
      if (next === server) delete copy[k];
      else copy[k] = next;
      return copy;
    });
    setMessage(null);
  }

  const changes: Change[] = Object.entries(dirty).map(([k, granted]) => {
    const [role, capability] = k.split(":");
    return { role, capability, granted };
  });

  function save() {
    if (changes.length === 0) return;
    setMessage(null);
    setBusy(true);
    start(async () => {
      try {
        const r = await savePermissions(orgId, changes);
        setMessage({ ok: r.ok, text: r.message });
        if (r.ok) { setDirty({}); router.refresh(); }
      } catch (err) {
        setMessage({ ok: false, text: err instanceof Error ? err.message : String(err) });
      } finally {
        setBusy(false);
      }
    });
  }

  function create() {
    const label = newRole.trim();
    if (!label) return;
    setMessage(null);
    setBusy(true);
    start(async () => {
      try {
        const r = await addRole(orgId, label);
        setMessage({ ok: r.ok, text: r.message });
        if (r.ok) { setNewRole(""); setAdding(false); router.refresh(); }
      } catch (err) {
        setMessage({ ok: false, text: err instanceof Error ? err.message : String(err) });
      } finally {
        setBusy(false);
      }
    });
  }

  return (
    <>
      <div className="k-card k-scroll-x">
        <table className="w-full text-sm" style={{ minWidth: `${18 + matrix.roles.length * 7}rem` }}>
          <thead>
            <tr className="k-muted text-[11px]">
              <th className="text-left font-medium px-4 py-2.5">{t("perm.capability")}</th>
              {matrix.roles.map((r) => (
                <th key={r.key} className="font-medium px-2 py-2.5 align-bottom" style={{ width: "7rem" }}>
                  <span className="block">{r.label}</span>
                  {/*
                    THE DERIVED RANK, shown because it is not obvious and it is
                    load-bearing: it is what 65 older policies actually read, and
                    it moves when a box moves. A number that changes under you
                    with no explanation is worse than one nobody mentions.
                  */}
                  <span className="k-mono k-muted block text-[10px] font-normal">
                    {t("perm.rank", { n: r.rank })}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {areas.map((area) => (
              <Area
                key={area}
                area={area}
                matrix={matrix}
                canEdit={canEdit}
                working={working}
                valueOf={valueOf}
                toggle={toggle}
                t={t}
              />
            ))}
          </tbody>
        </table>
      </div>

      {canEdit && (
        <div className="flex items-center gap-3 flex-wrap mt-3">
          <button
            type="button"
            className="k-btn px-4 py-2 text-sm"
            disabled={working || changes.length === 0}
            onClick={save}
          >
            {working ? t("perm.saving") : t("perm.save")}
          </button>
          {/* The count is the point: it says what pressing this does, and it is
              the only thing on screen that distinguishes a full table from an
              edited one. */}
          <span className="k-muted text-xs">
            {changes.length === 0 ? t("perm.noChanges") : t("perm.pending", { n: changes.length })}
          </span>

          {adding ? (
            <span className="flex items-center gap-2 flex-wrap">
              <input
                className="k-input text-sm"
                style={{ width: "14rem" }}
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                placeholder={t("perm.newRolePlaceholder")}
                aria-label={t("perm.newRolePlaceholder")}
                disabled={working}
              />
              <button
                type="button"
                className="k-btn-ghost text-xs px-3 py-1.5"
                disabled={working || !newRole.trim()}
                onClick={create}
              >
                {t("perm.newRoleCreate")}
              </button>
              <button
                type="button"
                className="k-btn-ghost text-xs px-3 py-1.5"
                disabled={working}
                onClick={() => { setAdding(false); setNewRole(""); }}
              >
                {t("perm.cancel")}
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="k-btn-ghost text-xs px-3 py-1.5"
              disabled={working}
              onClick={() => setAdding(true)}
            >
              {t("perm.newRole")}
            </button>
          )}
        </div>
      )}

      {message && (
        <p
          className="text-xs mt-2"
          role={message.ok ? "status" : "alert"}
          style={{ color: message.ok ? "var(--verify)" : "var(--crit)" }}
        >
          {message.text}
        </p>
      )}
    </>
  );
}

/**
 * One area of the product, as a labelled band of rows.
 *
 * Twenty-one undifferentiated rows is a wall. The bands are the areas `0076`
 * stores on each capability — documents, knowledge, delivery, workflows,
 * commercial, administration — so the grouping is a fact about the capability
 * rather than a decision this component made and will forget to update.
 */
function Area({
  area, matrix, canEdit, working, valueOf, toggle, t,
}: {
  area: string;
  matrix: Matrix;
  canEdit: boolean;
  working: boolean;
  valueOf: (role: string, cap: string) => boolean;
  toggle: (role: string, cap: string) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}) {
  const caps = matrix.capabilities.filter((c) => c.area === area);
  return (
    <>
      <tr>
        <th
          colSpan={matrix.roles.length + 1}
          className="text-left px-4 pt-4 pb-1 text-[11px] font-semibold k-muted"
          scope="colgroup"
        >
          {t(`perm.area.${area}`)}
        </th>
      </tr>
      {caps.map((c) => (
        <tr key={c.key} style={{ borderTop: "1px solid var(--line)" }}>
          <td className="px-4 py-2">
            <span>{t(`perm.cap.${c.key}`)}</span>
            <span className="k-muted block text-[11px]">{t(`perm.capDesc.${c.key}`)}</span>
          </td>
          {matrix.roles.map((r) => {
            const on = valueOf(r.key, c.key);
            return (
              <td key={r.key} className="text-center px-2 py-2">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!canEdit || working}
                  onChange={() => toggle(r.key, c.key)}
                  /* Named for a screen reader, which otherwise announces
                     twenty-one identical checkboxes nine times over. */
                  aria-label={t("perm.cellAria", {
                    capability: t(`perm.cap.${c.key}`),
                    role: r.label,
                  })}
                />
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

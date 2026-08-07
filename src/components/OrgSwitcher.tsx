"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { setCurrentOrg } from "@/app/org-action";
import type { Membership } from "@/lib/org/config";

/**
 * Which organisation the interface is showing.
 *
 * ---------------------------------------------------------------------------
 * A `<select>`, WHERE THE LANGUAGE SWITCHER USES TWO BUTTONS
 * ---------------------------------------------------------------------------
 *
 * The languages are a closed set of two, so buttons show both choices without a
 * click. Memberships are unbounded and named by other people — a row of buttons
 * would wrap unpredictably in a 240px sidebar the first time someone joined a
 * fourth org. The control that is ceremony at two options is the right one here.
 *
 * ---------------------------------------------------------------------------
 * ONE MEMBERSHIP STILL RENDERS THE NAME
 * ---------------------------------------------------------------------------
 *
 * A picker with a single option is noise, so it degrades to plain text. It does
 * not disappear: until now nothing in the sidebar said which organisation you
 * were in, which was survivable only while everyone was in exactly one. The
 * moment a second exists, "which org am I looking at" becomes a question every
 * screen implicitly answers, and the answer should be visible without opening a
 * menu.
 *
 * ---------------------------------------------------------------------------
 * IT SWITCHES A VIEW, NOT A PERMISSION
 * ---------------------------------------------------------------------------
 *
 * Every option here came from `karant_whoami()`, so the list is exactly the
 * caller's memberships. Choosing one writes a cookie that carries no authority
 * and that every server read narrows again through `pickOrg`. If this component
 * were deleted, or its options forged, RLS would return precisely the same rows.
 */
export function OrgSwitcher({
  memberships,
  currentOrgId,
  className = "",
}: {
  memberships: Membership[];
  currentOrgId: string | undefined;
  className?: string;
}) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (memberships.length === 0) return null;

  if (memberships.length === 1) {
    return (
      <div className={`k-mono text-[10px] truncate ${className}`} style={{ color: "var(--nav-fg)" }}>
        {memberships[0].org_name}
      </div>
    );
  }

  return (
    <div className={className}>
      <select
        aria-label={t("org.switcherLabel")}
        title={t("org.switcherLabel")}
        disabled={pending}
        value={currentOrgId ?? ""}
        onChange={(e) => {
          const next = e.target.value;
          start(async () => {
            setError(null);
            const r = await setCurrentOrg(next);
            if (!r.ok) {
              setError(r.message);
              return;
            }
            /*
              The cookie is written by the time this runs, so the refresh
              re-renders every server component against the new organisation —
              including the layout, which is what decides the nav's permissions.
            */
            router.refresh();
          });
        }}
        className="k-select text-xs w-full px-2 py-1.5"
        style={{
          color: "var(--nav-fg)",
          background: "transparent",
          borderColor: "#2c3f34",
        }}
      >
        {memberships.map((m) => (
          <option key={m.org_id} value={m.org_id} style={{ color: "var(--text)" }}>
            {m.org_name}
          </option>
        ))}
      </select>

      {error && (
        <p className="text-[10px] mt-1 leading-snug" role="alert" style={{ color: "var(--crit)" }}>
          {error}
        </p>
      )}
    </div>
  );
}

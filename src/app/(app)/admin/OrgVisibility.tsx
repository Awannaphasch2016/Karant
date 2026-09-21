"use client";

import { useState, useTransition } from "react";
import { useT } from "@/lib/i18n/provider";
import { setOrgVisibility } from "./actions";

/**
 * Whether this organisation can be found — 0083.
 *
 * OWNER ONLY, and the control is absent rather than disabled for everybody
 * else. A disabled switch invites the question "why can I see this"; the
 * database refuses the write either way, so hiding it is courtesy and not
 * enforcement — the same split the member rows already draw.
 *
 * The consequence is spelled out under the choice rather than left to the
 * words "public" and "private". "Public" sounds like an open door and is not
 * one: it lists the organisation, and joining still needs approval. A person
 * publishing their client's name should read what that means before pressing.
 */
export function OrgVisibility({
  current,
  isOwner,
}: {
  current: string;
  isOwner: boolean;
}) {
  const t = useT();
  const [value, setValue] = useState(current);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (!isOwner) return null;

  function choose(next: string) {
    const previous = value;
    setValue(next);
    start(async () => {
      const r = await setOrgVisibility(next);
      setMsg({ ok: r.ok, text: r.message });
      /* Put it back if the database said no. A control that keeps the value it
         failed to save tells the reader the opposite of what happened. */
      if (!r.ok) setValue(previous);
    });
  }

  return (
    <section className="k-card p-4">
      <h2 className="text-sm font-semibold">{t("admin.visibilityHeading")}</h2>
      <div className="mt-2 flex flex-col gap-1.5">
        {(["private", "public"] as const).map((v) => (
          <label key={v} className="flex items-start gap-2 text-sm cursor-pointer">
            <input
              type="radio"
              name="org-visibility"
              className="mt-0.5"
              checked={value === v}
              disabled={pending}
              onChange={() => choose(v)}
            />
            <span>{t(v === "private" ? "admin.visibilityPrivate" : "admin.visibilityPublic")}</span>
          </label>
        ))}
      </div>
      <p className="k-muted text-xs mt-2">{t("admin.visibilityNote")}</p>
      {msg && (
        <p className="text-xs mt-2" style={{ color: msg.ok ? "var(--ok)" : "var(--crit)" }}>
          {msg.text}
        </p>
      )}
    </section>
  );
}

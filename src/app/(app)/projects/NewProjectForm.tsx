"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { createProject } from "./actions";
import { actionErrorMessage } from "@/lib/stale-deployment";

export type ClientOption = { id: string; name: string };

const NEW_CLIENT = "__new__";

export function NewProjectForm({ clients }: { clients: ClientOption[] }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(clients.length === 0);
  const [clientId, setClientId] = useState(clients[0]?.id ?? NEW_CLIENT);
  const [newClientName, setNewClientName] = useState("");
  const [projectName, setProjectName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const creatingClient = clientId === NEW_CLIENT;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);

    // See OnboardingForm: the call can throw independently of the action's own
    // ok:false result, and version skew is the commonest reason in production.
    let result;
    try {
      result = await createProject({
        clientId: creatingClient ? undefined : clientId,
        newClientName: creatingClient ? newClientName : undefined,
        projectName,
      });
    } catch (err) {
      setError(actionErrorMessage(t, err));
      setBusy(false);
      return;
    }

    if (!result.ok) {
      setError(result.message);
      setBusy(false);
      return;
    }

    setProjectName("");
    setNewClientName("");
    setBusy(false);
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <button className="k-btn px-4 py-2 text-sm" onClick={() => setOpen(true)}>
        {t("projects.new.open")}
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="k-card p-5 flex flex-col gap-3 max-w-lg">
      <h2 className="font-bold text-sm">{t("projects.new.heading")}</h2>

      <label className="flex flex-col gap-1">
        <span className="text-xs k-muted">{t("projects.new.client")}</span>
        <select
          className="k-select px-3 py-2 text-sm"
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          disabled={busy}
        >
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value={NEW_CLIENT}>{t("projects.new.newClient")}</option>
        </select>
      </label>

      {creatingClient && (
        <label className="flex flex-col gap-1">
          <span className="text-xs k-muted">{t("projects.new.newClientName")}</span>
          <input
            type="text"
            required
            minLength={2}
            maxLength={160}
            className="k-select px-3 py-2 text-sm"
            placeholder={t("projects.new.clientPlaceholder")}
            value={newClientName}
            onChange={(e) => setNewClientName(e.target.value)}
            disabled={busy}
          />
        </label>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-xs k-muted">{t("projects.new.projectName")}</span>
        <input
          type="text"
          required
          minLength={2}
          maxLength={160}
          className="k-select px-3 py-2 text-sm"
          placeholder={t("projects.new.namePlaceholder")}
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          disabled={busy}
        />
      </label>

      {error && (
        <p
          className="text-sm px-3 py-2 rounded"
          style={{
            background: "var(--crit-bg)",
            color: "var(--crit)",
            borderLeft: "2px solid var(--crit)",
          }}
          role="alert"
        >
          {error}
        </p>
      )}

      <div className="flex gap-2">
        <button type="submit" className="k-btn px-4 py-2 text-sm" disabled={busy}>
          {busy ? t("projects.new.creating") : t("projects.new.create")}
        </button>
        {clients.length > 0 && (
          <button
            type="button"
            className="k-btn-ghost px-4 py-2 text-sm"
            onClick={() => setOpen(false)}
            disabled={busy}
          >
            {t("common.cancel")}
          </button>
        )}
      </div>
    </form>
  );
}

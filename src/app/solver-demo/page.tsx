/*
  PROTOTYPE — THROWAWAY. Public mount of /solver-prototype for UI automation,
  on branch proto/solver-surfaces only; must never merge.

  Exists because the prototype touches no data — no runs row, no asks row, no
  reads — so a browser driver can walk it without a Supabase login. The
  matching middleware exception is one line in PUBLIC_PATHS, same branch.
  Refuses to exist in production, same as the (app) mount.
*/

import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrototypeClient } from "../(app)/solver-prototype/PrototypeClient";

export default function SolverDemoPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div className="p-6 space-y-4 max-w-4xl mx-auto">
      <div>
        <h1 className="text-lg font-semibold">/solver — Decision Surface prototype (demo mount)</h1>
        <p className="text-sm k-muted">Throwaway. Scripted run, nothing persisted, no sign-in — this route exists for UI automation.</p>
      </div>
      <Suspense>
        <PrototypeClient />
      </Suspense>
    </div>
  );
}

/*
  PROTOTYPE — THROWAWAY. Branch `proto/solver-surfaces`; must never merge.

  Question (issue #71): can a chat transcript carry the five typed Decision
  Surfaces, and does assistant-ui buy anything over a hand-rolled transcript?
  Everything is in-memory and scripted — no runs row, no asks row, no model.
  Refuses to exist in production.
*/

import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrototypeClient } from "./PrototypeClient";

export default function SolverPrototypePage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div className="p-6 space-y-4">
      <div>
        <h1 className="text-lg font-semibold">/solver — Decision Surface prototype</h1>
        <p className="text-sm k-muted">
          Throwaway (branch proto/solver-surfaces). Scripted run, nothing persisted, strings
          deliberately not in messages/. Switch implementations with the bar below or ←/→.
        </p>
      </div>
      <Suspense>
        <PrototypeClient />
      </Suspense>
    </div>
  );
}

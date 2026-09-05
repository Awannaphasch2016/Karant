/*
  PROTOTYPE — the #71 Decision Surface showcase, DSL-driven. Everything the
  organization model can say comes from src/lib/dsl; everything it cannot is
  in data.ts, labeled by layer, and counted on the page itself. Dev-only.
*/

import { notFound } from "next/navigation";
import { ShowcaseClient } from "./ShowcaseClient";

export default function SolverShowcasePage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div className="p-6 space-y-4">
      <div>
        <h1 className="text-lg font-semibold">/solver — Decision Surfaces, derived from the DSL</h1>
        <p className="text-sm k-muted">
          Prototype. The line, decision points, stations and judgment shapes come from src/lib/dsl;
          the panel below the title counts what the org model could not derive. Nothing persisted.
        </p>
      </div>
      <ShowcaseClient />
    </div>
  );
}

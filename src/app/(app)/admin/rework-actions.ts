"use server";
// one-door: src/lib/chains/ops.ts

import { buildCtx } from "@/lib/api/ctx";
import * as chains from "@/lib/chains/ops";

export type ReworkResult = chains.ReworkResult;

export async function setReworkLaps(laps: number): Promise<chains.ReworkResult> {
  return chains.setReworkLaps(await buildCtx({ kind: "cookie" }), laps);
}

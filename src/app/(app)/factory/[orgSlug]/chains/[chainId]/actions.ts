"use server";
// one-door: src/lib/chains/ops.ts

import { buildCtx } from "@/lib/api/ctx";
import * as chains from "@/lib/chains/ops";

export type StopResult = chains.PlainResult;

export async function stopChain(chainId: string): Promise<chains.PlainResult> {
  return chains.stopChain(await buildCtx({ kind: "cookie" }), chainId);
}

export async function restartChain(chainId: string): Promise<chains.ChainResult> {
  return chains.restartChain(await buildCtx({ kind: "cookie" }), chainId);
}

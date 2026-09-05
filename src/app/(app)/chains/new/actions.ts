"use server";
// one-door: src/lib/chains/ops.ts

import { buildCtx } from "@/lib/api/ctx";
import * as chains from "@/lib/chains/ops";

export type ActionResult = chains.ChainResult;

export async function createChain(input: {
  projectId: string;
  prompt: string;
  outputName?: string;
}): Promise<chains.ChainResult> {
  return chains.createChain(await buildCtx({ kind: "cookie" }), input);
}

export async function updateChainPrompt(input: {
  chainId: string;
  prompt: string;
}): Promise<chains.PlainResult> {
  return chains.updateChainPrompt(await buildCtx({ kind: "cookie" }), input);
}

export async function startChain(input: {
  chainId: string;
  plan: { line: string; quote: string; model?: string | null; effort?: "high" | "max" | null }[];
  outputName?: string;
}): Promise<chains.ChainResult> {
  return chains.startChain(await buildCtx({ kind: "cookie" }), input);
}

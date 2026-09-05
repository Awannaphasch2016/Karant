"use server";

// one-door: src/lib/answer/ask.ts

import { buildCtx } from "@/lib/api/ctx";
import type { OutputLanguage } from "@/lib/answer/answer";
import {
  ask as askOp,
  exportAnswer as exportOp,
  demoModeAvailable,
  type AskResult,
} from "@/lib/answer/ask";

/**
 * Thin wrappers over `src/lib/answer/ask.ts` — docs/adr/0006-one-door.md.
 * The operation, its header and its reasoning live in the module; this file
 * builds the cookie context and keeps the signatures `AskForm.tsx` calls.
 */

export type { AskResult };

export async function ask(
  projectIds: string[],
  question: string,
  modelOverride?: string | null,
  demo?: boolean,
  language?: OutputLanguage,
  attachments?: { name: string; text: string }[],
): Promise<AskResult> {
  const ctx = await buildCtx({ kind: "cookie" });
  return askOp(ctx, { projectIds, question, modelOverride, demo, language, attachments });
}

export async function exportAnswer(input: Parameters<typeof exportOp>[0]): Promise<string> {
  return exportOp(input);
}

/** Whether demo mode may be offered at all — decided by the server's environment. */
export async function demoModeAllowed(): Promise<boolean> {
  return demoModeAvailable();
}

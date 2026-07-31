#!/usr/bin/env node
/**
 * Refuse to build without the public Supabase configuration.
 *
 * Wired as `prebuild`, so it runs ahead of `next build` everywhere — locally,
 * in CI, and on Vercel.
 *
 * Measured 2026-07-31: with these unset, `next build` succeeds, reports
 * "Compiled successfully", generates all 6 static pages — and every route then
 * returns HTTP 500 at runtime. On Vercel that is a green deployment badge over a
 * completely dead site, and the cause appears nowhere in the build log.
 *
 * NEXT_PUBLIC_* values are INLINED INTO THE BUNDLE AT BUILD TIME. Setting them
 * in the Vercel dashboard after a deployment does nothing until the next build:
 * the old bundle still carries the old (empty) values. That is the single most
 * common way this goes wrong, so the message says it.
 *
 * Only build-time requirements belong here. Nothing that is merely read at
 * runtime, and nothing a later sprint needs — a check that fails for something
 * you have not built yet gets disabled, and then it protects nothing.
 */

import "./load-env.mjs";

const problems = [];

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const key = (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  ""
).trim();

if (!url) {
  problems.push("NEXT_PUBLIC_SUPABASE_URL is empty");
} else if (!/^https?:\/\/.+/.test(url)) {
  problems.push(`NEXT_PUBLIC_SUPABASE_URL is not a URL: ${url}`);
}

if (!key) {
  problems.push(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and NEXT_PUBLIC_SUPABASE_ANON_KEY are both empty (either one is fine)",
  );
} else if (key.startsWith("sb_secret_")) {
  // The one case worth failing on rather than warning: this key bypasses RLS
  // and would be inlined into the browser bundle.
  problems.push(
    "the public key is an sb_secret_ key — that is the SERVICE-ROLE key and it would be published to every visitor",
  );
}

if (problems.length === 0) process.exit(0);

console.error(
  [
    "",
    "Refusing to build — the public Supabase configuration is missing or wrong.",
    "",
    ...problems.map((p) => `  · ${p}`),
    "",
    "These are inlined into the browser bundle AT BUILD TIME. A build without",
    "them succeeds, and then every route returns HTTP 500 at runtime — a green",
    "deployment over a dead site.",
    "",
    "Local:   set them in .env.local",
    "Vercel:  Project > Settings > Environment Variables, then REDEPLOY.",
    "         Setting them without rebuilding changes nothing: the deployed",
    "         bundle still carries the values it was built with.",
    "",
    "Check everything at once with:  npm run env-check",
    "",
  ].join("\n"),
);
process.exit(1);

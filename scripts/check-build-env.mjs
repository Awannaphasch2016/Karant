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
import { createConnection } from "node:net";

const problems = [];

/*
  ----------------------------------------------------------------------------
  REFUSE TO BUILD OVER A RUNNING DEV SERVER
  ----------------------------------------------------------------------------

  `next build` and `next dev` share `.next`. Building while the dev server is
  running overwrites the chunks it is serving, and the dev server does not
  notice: every route then fails with

      Cannot find module './vendor-chunks/@supabase.js'

  or, worse, serves HTML whose client bundle 404s — so pages render but nothing
  hydrates, and every button silently does nothing. That reads exactly like a
  bug in whatever was last edited, and it cost this project two debugging
  sessions before the cause was found. It happened twice.

  A restart is the only fix once it has happened, so this refuses beforehand.
  CI and Vercel never have a dev server on the port; the override exists for a
  deliberate local build.
  ----------------------------------------------------------------------------
*/
const DEV_PORT = Number(process.env.PORT ?? 3000);
let devServerProblem = false;

async function devServerListening(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host: "127.0.0.1" });
    const done = (v) => { socket.destroy(); resolve(v); };
    socket.setTimeout(400);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

if (!process.env.KARANT_ALLOW_BUILD_OVER_DEV && (await devServerListening(DEV_PORT))) {
  devServerProblem = true;
  problems.push(
    `Something is listening on port ${DEV_PORT} — almost certainly \`npm run dev\`.
` +
    `      \`next build\` writes to the same .next directory the dev server is serving from,
` +
    `      and overwriting it breaks that server until it is restarted. Symptoms are
` +
    `      "Cannot find module './vendor-chunks/...'" or pages that render but never hydrate.
` +
    `      Stop the dev server first, or run: KARANT_ALLOW_BUILD_OVER_DEV=1 npm run build`,
  );
}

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
    /*
      The headline has to match the problem. It used to name the Supabase
      configuration unconditionally, so a dev-server collision was reported as a
      missing environment variable — sending whoever hit it to check `.env.local`,
      where nothing was wrong.
    */
    devServerProblem && problems.length === 1
      ? "Refusing to build — a dev server is running on the same .next directory."
      : "Refusing to build — the build-time configuration is missing or wrong.",
    "",
    ...problems.map((p) => `  · ${p}`),
    "",
    ...(devServerProblem && problems.length === 1
      ? []
      : [
          "NEXT_PUBLIC_* values are inlined into the browser bundle AT BUILD TIME. A",
          "build without them succeeds, and then every route returns HTTP 500 at",
          "runtime — a green deployment over a dead site.",
        ]),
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

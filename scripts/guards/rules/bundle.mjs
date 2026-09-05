/**
 * Section 5: the client bundle.
 *
 * PHASE-1.md §A says to grep .next/static for `eyJ`. That grep fails against a
 * CORRECT build: the Supabase publishable key is itself a JWT beginning `eyJ`
 * and is inlined on purpose. Decoding the payload and reading `role` is the
 * check that was meant — it passes the anon key and fails the service-role key,
 * which is the only distinction that matters. PHASE-1.md §A has been corrected
 * to say so.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { ROOT } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";
import { SCAN_BUNDLE } from "../lib/flags.mjs";

export function checkClientBundle() {
  const staticDir = join(ROOT, ".next", "static");

  if (!SCAN_BUNDLE) {
    report("bundle-no-secrets", "SKIP", "Not requested. Run `npm run build` then `node scripts/guards.mjs --bundle`.");
    return;
  }
  if (!existsSync(staticDir)) {
    report("bundle-no-secrets", "SKIP", "No .next/static on disk — the build has not run. This guard cannot pass without one.");
    return;
  }

  const files = [];
  (function collect(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) collect(full);
      else if (statSync(full).size < 20 * 1024 * 1024) files.push(full);
    }
  })(staticDir);

  const hits = [];
  let jwtsSeen = 0;

  for (const full of files) {
    let src;
    try {
      src = readFileSync(full, "utf8");
    } catch {
      continue; // binary asset
    }
    const rel = relative(ROOT, full).split(sep).join("/");

    if (src.includes("sk-ant-")) hits.push(`${rel}: contains an Anthropic key prefix 'sk-ant-'`);
    if (/postgres(ql)?:\/\/[^\s"']+/.test(src)) hits.push(`${rel}: contains a Postgres connection string`);

    /*
      Supabase's current key format is NOT a JWT, so the decoder below cannot
      see it. `sb_publishable_…` is browser-safe by design and expected here;
      `sb_secret_…` is the service-role equivalent and must never be inlined.
      They differ by one word, they are adjacent in the dashboard, and copying
      the wrong one produces a working app that has silently turned RLS off.
    */
    if (/\bsb_secret_[A-Za-z0-9_-]{8,}/.test(src)) {
      hits.push(`${rel}: contains a Supabase SECRET key ('sb_secret_…') — that is the service-role key`);
    }

    for (const m of src.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}/g)) {
      const payload = decodeJwtPayload(m[0]);
      if (!payload) continue;
      jwtsSeen++;
      const role = String(payload.role ?? "");
      if (role && role !== "anon") {
        hits.push(`${rel}: JWT with role='${role}' is in the client bundle`);
      }
    }
  }

  if (hits.length) {
    report("bundle-no-secrets", "FAIL", "No secret VALUE may reach the client bundle. PHASE-1.md §A.", [...new Set(hits)]);
    return;
  }

  /*
    A build made with NEXT_PUBLIC_SUPABASE_ANON_KEY empty inlines nothing, so
    this guard finds nothing and reports green having proved nothing at all.
    That is the exact shape of a check that stops anyone looking again. Say so
    instead.
  */
  const publicKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    "";
  const sawPublishable = files.some((full) => {
    try {
      return /\bsb_publishable_[A-Za-z0-9_-]{8,}/.test(readFileSync(full, "utf8"));
    } catch {
      return false;
    }
  });
  if (jwtsSeen === 0 && !sawPublishable && publicKey.trim() === "") {
    report(
      "bundle-no-secrets",
      "SKIP",
      "Scanned a build made with an EMPTY Supabase public key — no key was inlined, so finding none proves nothing.\n" +
        "      Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or the legacy NEXT_PUBLIC_SUPABASE_ANON_KEY)\n" +
        "      in .env.local, rebuild, and re-run.",
    );
    return;
  }

  const inlined = sawPublishable
    ? `sb_publishable_ key inlined (browser-safe by design)`
    : `${jwtsSeen} inlined JWT${jwtsSeen === 1 ? "" : "s"}, all role='anon'`;

  report(
    "bundle-no-secrets",
    "PASS",
    `No secret values in the client bundle. PHASE-1.md §A.  (${files.length} files, ${inlined})`,
  );
}

function decodeJwtPayload(token) {
  try {
    const part = token.split(".")[1];
    const json = Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const parsed = JSON.parse(json);
    return typeof parsed === "object" && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

import type { NextConfig } from "next"; 

const nextConfig: NextConfig = {
  typescript: { ignoreBuildErrors: false },
  eslint: { ignoreDuringBuilds: false },

  /*
    Version skew between the page a browser loaded and the server handling its
    next request.

    Server Action ids are content hashes baked into the HTML at build time. A tab
    opened before a deploy keeps posting the OLD id, and the NEW deployment does
    not have it:

      Failed to find Server Action "40f94f…". This request might be from an
      older or newer deployment.

    Passing the deployment id makes Next.js send it with every request so Vercel
    can route back to the deployment that actually served the page.

    This alone is not enough — **Skew Protection must also be enabled** in
    Vercel: Project > Settings > Advanced. Vercel then populates
    VERCEL_DEPLOYMENT_ID, which is undefined everywhere else, and `undefined`
    here is the correct no-op for local dev.
  */
  deploymentId: process.env.VERCEL_DEPLOYMENT_ID,

  /*
    pdfjs-dist must NOT be bundled.

    pdf.js resolves its worker at runtime by path, relative to the module that
    loaded it. Bundled into a server chunk, that path becomes one inside .next
    that no file was ever emitted to, and every PDF fails identically:

      Setting up fake worker failed: Cannot find module
      '…/.next/server/vendor-chunks/pdf.worker.mjs'

    Measured on the real corpus: 26 of 55 documents failed this way while the
    same files extracted cleanly through a plain `node` script — which is
    precisely why a standalone harness cannot stand in for the route. Marking it
    external leaves it in node_modules where its own path arithmetic holds.
  */
  serverExternalPackages: ["pdfjs-dist"],

  /*
    `tools/mermaid.min.js` is read at RUNTIME, not imported.

    The build plan inlines the mermaid renderer so a downloaded document draws
    its diagrams from `file://` with no network — the same decision
    `tools/build-flow-doc.mjs` made for the hand-written documents. Because it is
    read by path rather than imported, Next.js's dependency tracing cannot see
    it, and it would simply be absent from the deployment: the plan would still
    generate, diagrams would quietly degrade to source, and nothing would say why
    it worked locally.

    THAT IS NOT HYPOTHETICAL — it is what shipped. This trace was correct and
    could not help, because the file was in `.gitignore`: a 3.5 MB artifact that
    existed on one laptop and in no commit, so no Vercel build ever had a file to
    include. Every plan generated from the deployed app carried mermaid SOURCE
    where a chart belonged, and the same code drew charts locally. Measured
    2026-08-07 on two real plans.

    `scripts/build-mermaid-bundle.mjs` now DERIVES the file in `prebuild`, from a
    version pinned in `package.json`, before `next build` traces anything. It
    stays gitignored, which is right for something generated — but it is now
    generated, rather than absent.
  */
  outputFileTracingIncludes: {
    "/ask": ["./tools/mermaid.min.js"],
  },

  /*
    Server Actions verify that the request's Origin matches the host the server
    believes it is on. In a GitHub Codespace the browser reaches `next dev`
    through the port-forwarding proxy, so Origin is
    `https://<codespace>-3000.app.github.dev` while the server sees
    `localhost:3000` — and every action POST is refused as

      Invalid Server Actions request.

    The page itself renders fine; only form submissions die, which presents as
    "sign-in is broken" (measured 2026-08-20 on /login, with Turnstile already
    passing). Codespaces sets CODESPACES=true and the forwarding domain in
    GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN, so the allowance is derived from
    the environment that needs it and is undefined everywhere else — Vercel and
    a plain laptop keep the default same-origin check.

    NOTE the direction, because it is backwards from what you'd write first:
    the Codespaces proxy REWRITES Origin to `localhost:3000` and carries the
    real browser host in x-forwarded-host — and Next checks allowedOrigins
    against Origin. So `localhost:3000` is the entry that does the work here;
    the wildcard covers a proxy that passes the real origin through. Measured
    from the dev-server log, 2026-08-20: with only the wildcard, the action
    still aborted, naming both header values.
  */
  experimental: {
    serverActions:
      process.env.CODESPACES === "true"
        ? {
            allowedOrigins: [
              "localhost:3000",
              // The Codespaces proxy rewrites Origin to localhost:<forwarded port>;
              // the dev server can run on 3001 when 3000 is taken (e.g. the Buzz
              // relay), so both ports are allowed. Measured 2026-09-03: a 3001
              // forward aborted sign-in with only :3000 present.
              "localhost:3001",
              `*.${process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN ?? "app.github.dev"}`,
            ],
          }
        : undefined,
  },
};

export default nextConfig;

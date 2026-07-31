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
};

export default nextConfig;

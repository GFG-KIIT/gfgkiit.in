import type { NextConfig } from "next";
import { headers } from "./src/lib/headers";
import { redirects } from "./src/lib/redirects";

/** Uploaded photos live in Supabase storage. Only its public buckets, on our own project, may pass through the image optimizer. */
const storage = process.env.NEXT_PUBLIC_SUPABASE_URL;

const nextConfig: NextConfig = {
  images: {
    remotePatterns: storage ? [new URL("/storage/v1/object/public/**", storage)] : [],
    // An hour, like the photos themselves, and not Next's four: a picture someone wants gone mustn't linger resized.
    minimumCacheTTL: 3600,
  },
  headers,
  redirects,
  poweredByHeader: false,
  // The PDF of a bill. Vercel itself stops at 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  cacheComponents: true,
  // Nothing is kept in a server's own memory. updateTag only reaches the server it runs on, so another one could redraw a page from its old copy and bring a hidden photo back.
  cacheMaxMemorySize: 0,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

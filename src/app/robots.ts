import type { MetadataRoute } from "next";
import { siteIsLive } from "@/lib/content-db";
import { absolute } from "@/lib/seo";

/** Closed to everyone until SITE_LIVE=1. Read when the site is built, so changing it needs a new deploy. */
export default function robots(): MetadataRoute.Robots {
  if (!siteIsLive()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/me", "/pass", "/auth", "/api"].flatMap((p) => [`${p}$`, `${p}/`]) },
    sitemap: absolute("/sitemap.xml"),
  };
}

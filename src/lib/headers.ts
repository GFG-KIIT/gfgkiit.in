import type { NextConfig } from "next";

const origin = (url?: string) => { try { return new URL(url ?? "").origin; } catch { return ""; } };

/**
 * What a page may load, and from where. Anything not listed is refused by the browser.
 *
 * The trade-off: 'unsafe-inline' for scripts. Next puts a page's data in small inline scripts. Blocking other people's inline
 * scripts needs a fresh random number in every response, and then no page can be prepared ahead of time: every visit
 * would wait for the server. So an injected inline script would run here. What stops one getting in: React escapes everything
 * people type, and nobody's text is ever printed as raw HTML. Outside scripts, frames, plugins and form targets stay blocked.
 */
export function contentPolicy(env: Record<string, string | undefined> = process.env) {
  const dev = env.NODE_ENV === "development";
  const supabase = origin(env.NEXT_PUBLIC_SUPABASE_URL);
  const turnstile = "https://challenges.cloudflare.com";
  const rules: Record<string, string[]> = {
    "default-src": ["'self'"],
    // React needs eval in development only, for its error messages.
    "script-src": ["'self'", "'unsafe-inline'", turnstile, dev ? "'unsafe-eval'" : ""],
    // Motion, GSAP and React all write style attributes.
    "style-src": ["'self'", "'unsafe-inline'"],
    // blob: is a photo shown before it's uploaded, data: is a pass's QR code.
    "img-src": ["'self'", "data:", "blob:", supabase],
    "font-src": ["'self'"],
    "connect-src": ["'self'", supabase, dev ? "ws:" : ""],
    "media-src": ["'self'", "blob:"],
    "worker-src": ["'self'", "blob:"],
    "frame-src": [turnstile],
    // The sign-in button is a form that ends up at Google by way of Supabase, and Chrome checks every stop.
    "form-action": ["'self'", supabase, supabase && "https://accounts.google.com"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(rules).map(([name, from]) => [name, ...from.filter(Boolean)].join(" ")).join("; ");
}

export const headers: NonNullable<NextConfig["headers"]> = async () => {
  const everywhere = [
    { key: "Content-Security-Policy", value: contentPolicy() },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // The door scanner needs the camera. Nothing here needs the rest.
    { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
    // Only this address: other gfgkiit.in sites decide for themselves.
    ...(process.env.VERCEL_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=63072000" }] : []),
    // robots.txt asks crawlers not to look. This also keeps an address someone shared out of the results.
    ...(process.env.SITE_LIVE === "1" ? [] : [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]),
  ];
  return [
    { source: "/:path*", headers: everywhere },
    // Whoever holds a pass's address holds the place, so it never travels on to another site or into a search engine.
    // Not "no-referrer": that sticks for the rest of the visit, and makes browsers hide where our own forms were sent from.
    { source: "/pass/:path*", headers: [{ key: "Referrer-Policy", value: "same-origin" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    // Somebody's uploaded file, opened by itself: it may show, and do nothing else.
    { source: "/dashboard/money/bills/:id/file", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" }] },
    { source: "/dashboard/meetings/:id/file", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; sandbox" }] },
  ];
};

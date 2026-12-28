import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { sessionCookie } from "./lib/account";

/**
 * Keeps a Google session alive. Pages can't write cookies, so the new token is fetched and stored here, before they run.
 * It decides nothing about who may see what: every page and action asks for itself.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let response = NextResponse.next({ request });
  if (!url || !key) return response;
  const client = createServerClient(url, key, {
    cookieOptions: sessionCookie,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        // On the request for the page about to render, and on the response for the browser.
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });
  await client.auth.getClaims();
  return response;
}

/** Only for browsers that hold a Supabase cookie, so a visitor who never signed in doesn't pay for this. Not for files, or links fetched ahead. */
export const config = {
  matcher: [
    {
      source: "/((?!_next/|auth/|.*\\.[\\w]+$).*)",
      has: [{ type: "header", key: "cookie", value: "(.*)sb-(.*)" }],
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};

"use client";

import { Logo } from "@/components/site/Logo";

/** The last net: the layout itself broke, so none of the site's styles, fonts or metal can be counted on. Everything it needs is in here. */
const css = `
  body { margin: 0; min-height: 100vh; display: grid; align-content: center; padding: 32px clamp(22px, 8vw, 140px); box-sizing: border-box; color: #e8efeb; background: radial-gradient(120% 90% at 90% 100%, #1b2620, #0c120f 60%); font: 18px/1.5 system-ui, sans-serif; }
  svg { width: 120px; color: #3a9c53; }
  h1 { max-width: 12ch; margin: 36px 0 18px; font-size: clamp(40px, 7vw, 96px); font-weight: 500; line-height: 1; letter-spacing: -0.04em; }
  p { max-width: 44ch; margin: 0 0 30px; }
  small { display: block; margin-top: 30px; color: #a7b4ad; font-size: 15px; overflow-wrap: anywhere; }
  button, a.home { display: inline-flex; align-items: center; min-height: 48px; margin: 0 10px 10px 0; padding: 0 24px; border: 0; border-radius: 99px; font: inherit; font-weight: 600; text-decoration: none; cursor: pointer; }
  button { color: #f1f7f3; background: linear-gradient(#1c7d4b, #115b36 55%, #0b4327); }
  a.home { color: inherit; background: #1c2621; box-shadow: 0 0 0 1px rgb(232 239 235 / 0.2); }
  small a { color: #93d1aa; }
  :focus-visible { outline: 3px solid #93d1aa; outline-offset: 4px; }
`;

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const code = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : "";
  return (
    <html lang="en">
      <body>
        <title>Something broke | GFG KIIT</title>
        <style>{css}</style>
        <main role="alert">
          <Logo title="GFG KIIT" />
          <h1>This part of the site fell over</h1>
          <p>That’s on us. The rest may still work. Try again in a moment.</p>
          <button type="button" onClick={() => retry()}>Try again</button>
          {/* A full page load on purpose: the app that would handle a <Link> is the thing that broke. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="home" href="/">Go home</a>
          <small>Still down after a few minutes? Write to <a href="mailto:gfg.cse@kiit.ac.in">gfg.cse@kiit.ac.in</a>{code && ` and mention the code ${code}`}.</small>
        </main>
      </body>
    </html>
  );
}

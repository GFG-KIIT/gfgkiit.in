import { site } from "@/lib/content";

/** For a part of the page that only arrives with JavaScript. */
export const NoScript = ({ what }: { what: string }) => (
  <noscript><p>{what} needs JavaScript, and it’s off in this browser. Turn it on and reload the page, or write to <a href={`mailto:${site.email}`}>{site.email}</a>.</p></noscript>
);

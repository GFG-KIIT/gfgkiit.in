import type { Metadata } from "next";
import { NotFound } from "@/components/site/NotFound";
import SiteLayout from "./(site)/layout";

export const metadata: Metadata = { title: "Page not found" };

/** Unknown addresses match no route group, so this brings the site's header, footer and metal with it. */
export default function RootNotFound() {
  return <SiteLayout params={Promise.resolve({})}><NotFound /></SiteLayout>;
}

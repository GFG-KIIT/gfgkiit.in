import type { Metadata, Viewport } from "next";
import { Zalando_Sans, Zalando_Sans_Expanded } from "next/font/google";
import { site } from "@/lib/content";
import { siteIsLive } from "@/lib/content-db";
import { siteUrl } from "@/lib/env";
import { wake } from "@/components/site/theme/theme";
import "./globals.css";

const text = Zalando_Sans({ subsets: ["latin"], variable: "--font-text" });
const display = Zalando_Sans_Expanded({ subsets: ["latin"], variable: "--font-display" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${site.name}, ${site.longName}`, template: `%s | ${site.name}` },
  description: site.about,
  robots: siteIsLive() ? undefined : { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#0c120f" };

/** The loader and the light switch mark <html> before React arrives, hence suppressHydrationWarning. It only covers this one tag. */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`antialiased ${text.variable} ${display.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `(${wake})()` }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

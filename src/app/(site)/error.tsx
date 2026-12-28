"use client";

import { type Broke, Broken } from "@/components/site/Broken";

export default function SiteError(broke: Broke) {
  return <Broken {...broke} shape="ai-ml" title="We tied ourselves in a knot" text="This page broke, and it’s our fault, not yours. Trying again works more often than we’d like to admit." back={{ href: "/", label: "Go home" }} />;
}

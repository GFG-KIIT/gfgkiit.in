"use client";

import { type Broke, Broken } from "@/components/site/Broken";

/** The same as for an event: an album nobody has opened yet has no kept copy to show. */
export default function AlbumError(broke: Broke) {
  return <Broken {...broke} shape="frames" title="Give it a minute" text="This album won’t load right now. Try again in a minute." back={{ href: "/memories", label: "See all albums" }} />;
}

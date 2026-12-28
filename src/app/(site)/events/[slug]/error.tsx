"use client";

import { type Broke, Broken } from "@/components/site/Broken";

/** Mostly the database being away for a moment. An event nobody has opened yet has no kept copy to show. */
export default function EventError(broke: Broke) {
  return <Broken {...broke} shape="ticket" title="Give it a minute" text="This event won’t load right now. Try again in a minute. If you’ve booked a seat, it’s still yours." back={{ href: "/events", label: "See all events" }} />;
}

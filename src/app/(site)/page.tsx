import { cacheLife } from "next/cache";
import { rsvpClosed } from "@/components/events/time";
import { Alumni } from "@/components/home/Alumni";
import { Domains } from "@/components/home/Domains";
import { Hero } from "@/components/home/Hero";
import { JoinCall } from "@/components/home/JoinCall";
import { MemoriesTeaser } from "@/components/home/MemoriesTeaser";
import { Story } from "@/components/home/Story";
import { Team } from "@/components/home/Team";
import { Timeline } from "@/components/home/Timeline";
import { getAlbums, getPastEvents, getUpcomingEvents, untilNextIsOver } from "@/lib/content-db";

/** Checked again every hour and once the next event is over, so a finished event moves on to the clock without a new deploy. */
async function calendar() {
  "use cache";
  const now = Date.now();
  const [past, upcoming, albums] = await Promise.all([getPastEvents(now), getUpcomingEvents(now), getAlbums(now)]);
  cacheLife(untilNextIsOver(upcoming, now));
  const next = upcoming.find((e) => !e.cancelled);
  return { past, next, open: next && !rsvpClosed(next, now), albums };
}

export default async function Home() {
  const { past, next, open, albums } = await calendar();
  return (
    <main id="main">
      <Hero />
      <Story />
      <Domains />
      <Timeline past={past} next={next} open={open} />
      <Team />
      <MemoriesTeaser albums={albums} />
      <Alumni />
      <JoinCall />
    </main>
  );
}

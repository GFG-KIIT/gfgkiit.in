import "server-only";
import type { Defaults } from "@/components/dash";
import { toLocalInput } from "@/components/dash/helpers";
import type { Stop } from "@/components/dash-events/RunningOrder";
import { ADMIN, atLeast } from "@/lib/access";
import { domainName, domains } from "@/lib/content";
import { wired } from "@/lib/env";
import type { Me } from "@/lib/session";
import type { EventRow } from "./data";

/** An event as the form's starting values. */
export function formValues(e: EventRow, sheet: string | null): { defaults: Defaults; stops: Stop[] } {
  const first = Date.parse(toLocalInput(e.startsAt).slice(0, 10));
  return {
    defaults: {
      title: e.title, slug: e.slug, kind: e.kind, domain: e.domain, starts: e.startsAt.toISOString(), ends: e.endsAt.toISOString(), venue: e.venue, summary: e.summary,
      details: e.details, bring: e.bring, linkHref: e.linkHref, linkLabel: e.linkLabel, seats: e.seats, closes: e.rsvpClosesAt?.toISOString(),
      precision: e.precision, sheet: sheet && `https://docs.google.com/spreadsheets/d/${sheet}/edit`,
    },
    stops: e.schedule.map((s) => {
      const at = toLocalInput(s.at);
      return { day: (Date.parse(at.slice(0, 10)) - first) / 864e5 + 1, time: at.slice(11), title: s.title, note: s.note };
    }),
  };
}

/** What the form shows depends on who is asking: the core team picks any domain, a lead has their own. */
export const formFor = (me: Me) => ({
  domains: atLeast(me.access, "core") ? domains.filter((d) => d.slug !== ADMIN).map((d) => ({ value: d.slug, label: d.name })) : undefined,
  domain: me.domain ? domainName(me.domain) : "None yet. Ask the president to set yours",
  sheets: wired.sheets() ? process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL! : null,
});

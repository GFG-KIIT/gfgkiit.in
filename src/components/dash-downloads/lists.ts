import "server-only";
import { kindWords, type Kind } from "@/components/certificates/words";
import { topicLabel } from "@/components/dash-messages/words";
import { billStates, type BillState } from "@/components/dash-money/amounts";
import { payerName } from "@/components/dash-money/read";
import { domainLabel, yearLabel } from "@/components/dash-people/words";
import { type Stage, stageName } from "@/components/dash-sponsors/shared";
import { nameOfDomain } from "@/components/join/words";
import { type Access, accessName, isTop, mayEnter } from "@/lib/access";
import { firstName } from "@/lib/account";
import type { Tx } from "@/lib/db";
import { siteUrl } from "@/lib/env";
import type { Me } from "@/lib/session";
import type { Cell } from "@/lib/sheet";

/**
 * Every list that leaves the site as a file, for mailing people and for keeping. The database is asked as the person who downloads,
 * so its own rules decide which rows and addresses they get. `may` only says who is offered the list at all.
 */
export type Filter = { show: string; domain: string; event: string };
type List = { label: string; /** What it's good for. */ what: string; may: (me: Me) => boolean; head: string[]; rows: (tx: Tx, filter: Filter) => Promise<Cell[][]> };

const top = (me: Me) => isTop(me.access);
const clock = (tx: Tx, column: string) => tx`to_char(${tx(column)} at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')`;
const standing: Record<string, string> = { new: "Account not finished", student: "Account only", waiting: "Applied", approved: "Member", declined: "Declined", alumni: "Alumni" };
const place: Record<string, string> = { going: "Going", waitlist: "Waitlist", cancelled: "Cancelled" };
const state: Record<string, string> = { new: "New", open: "Open", done: "Done", draft: "Draft", published: "Published", cancelled: "Cancelled" };
const rupees = (paise: string | null) => (paise === null ? null : Number(paise) / 100);

export const lists = {
  people: {
    label: "People", what: "Every account with its email: members, the team, alumni, applicants and people who only made an account.", may: top,
    head: ["First name", "Name", "Email", "Is", "Title", "Access", "Domain", "Year", "Joined the site"],
    rows: async (tx, { show, domain }) => {
      const wanted = show === "members" ? tx`p.status = 'approved' and p.access <= 'member'` : show === "team" ? tx`p.status = 'approved' and p.access > 'member'` : show === "accounts" ? tx`p.status in ('new', 'student')`
        : ["waiting", "alumni", "declined"].includes(show) ? tx`p.status::text = ${show}` : tx`true`;
      const rows = await tx<{ name: string; email: string | null; status: string; title: string; access: Access; domain: string | null; year: number | null; joined: string }[]>`
        select p.name, v.email, p.status, p.role_title as title, p.access, p.domain, p.year, ${clock(tx, "p.created_at")} as joined
        from people p left join people_private v on v.person_id = p.id
        where ${wanted} ${domain ? tx`and p.domain = ${domain}` : tx``} and p.role_title <> 'Chapter account' order by p.status, lower(p.name), p.id`;
      return rows.map((p) => {
        const member = p.status === "approved";
        return [firstName(p.name), p.name, p.email, standing[p.status], member ? p.title : null, member ? accessName[p.access] : null, domainLabel(p.domain), yearLabel(p.year), p.joined];
      });
    },
  },
  rsvps: {
    label: "RSVPs", what: "Everyone who booked, for every event of the last six months. One event's list is on its own page.", may: top,
    head: ["Event", "Event starts", "First name", "Name", "Email", "Year", "Branch", "Team", "Is", "Booked", "Checked in"],
    rows: async (tx) => {
      const rows = await tx<{ event: string; starts: string; name: string; email: string; year: string | null; branch: string | null; team: string | null; status: string; booked: string; arrived: string | null }[]>`
        select e.title as event, ${clock(tx, "e.starts_at")} as starts, r.name, r.email, r.year, r.branch, r.team, r.status, ${clock(tx, "r.created_at")} as booked, ${clock(tx, "r.checked_in_at")} as arrived
        from rsvps r join events e on e.id = r.event_id where r.email is not null order by e.starts_at desc, r.status, lower(r.name), r.id`;
      return rows.map((r) => [r.event, r.starts, firstName(r.name), r.name, r.email, r.year, r.branch, r.team, place[r.status], r.booked, r.arrived]);
    },
  },
  certificates: {
    label: "Certificates", what: "Each person's own certificate link, to send them.", may: (me) => mayEnter(me, "certificates"),
    head: ["Event", "First name", "Name", "Email", "For", "Detail", "Link", "Made", "Taken back"],
    rows: async (tx, { event }) => {
      const rows = await tx<{ event: string; name: string; email: string | null; kind: Kind; detail: string | null; code: string; made: string; revoked: string | null }[]>`
        select e.title as event, c.name, r.email, c.kind, c.detail, c.code, ${clock(tx, "c.issued_at")} as made, ${clock(tx, "c.revoked_at")} as revoked
        from certificates c join events e on e.id = c.event_id left join rsvps r on r.id = c.rsvp_id
        where ${event ? tx`e.slug = ${event}` : tx`true`} order by e.starts_at desc, lower(c.name), c.id`;
      return rows.map((c) => [c.event, firstName(c.name), c.name, c.email, kindWords[c.kind].short, c.detail, `${siteUrl()}/certificates/${c.code}`, c.made, c.revoked]);
    },
  },
  applications: {
    label: "Applications", what: "Who applied in each recruitment drive, and what was decided. The answers are in the drive's own download.", may: top,
    head: ["Drive", "First name", "Name", "Email", "Domain", "Stage", "Decision", "Interview", "Sent"],
    rows: async (tx) => {
      const rows = await tx<{ drive: string; name: string; email: string | null; domain: string; stage: string; decision: string; interview: string | null; sent: string }[]>`
        select d.title as drive, p.name, v.email, a.domain, a.stage, coalesce(r.decision::text, 'undecided') as decision, ${clock(tx, "s.starts_at")} as interview, ${clock(tx, "a.created_at")} as sent
        from applications a join drives d on d.id = a.drive_id join people p on p.id = a.person_id left join people_private v on v.person_id = p.id
          left join reviews r on r.application_id = a.id left join slots s on s.id = a.slot_id
        where a.person_id <> app.me() order by d.closes_at desc, a.domain, lower(p.name), a.id`;
      return rows.map((a) => [a.drive, firstName(a.name), a.name, a.email, nameOfDomain(a.domain), a.stage, a.decision, a.interview, a.sent]);
    },
  },
  messages: {
    label: "Messages", what: "What people wrote on the contact page, and how to reach them.", may: (me) => mayEnter(me, "messages"),
    head: ["Received", "First name", "Name", "Email", "About", "Also", "Message", "Is", "Taken by"],
    rows: async (tx) => {
      const rows = await tx<{ at: string; name: string; email: string; topic: string; label: string | null; extra: string | null; body: string; state: string; owner: string | null }[]>`
        select ${clock(tx, "m.created_at")} as at, m.name, m.email, m.topic, m.extra_label as label, m.extra, m.body, m.state, o.name as owner
        from messages m left join people o on o.id = m.owner_id order by m.created_at desc, m.id`;
      return rows.map((m) => [m.at, firstName(m.name), m.name, m.email, topicLabel(m.topic), m.extra && [m.label, m.extra].filter(Boolean).join(": "), m.body, state[m.state], m.owner]);
    },
  },
  sponsors: {
    label: "Sponsors", what: "Each sponsor's contact, and where the talks stand.", may: (me) => mayEnter(me, "sponsors"),
    head: ["Sponsor", "Contact", "Email", "Stage", "Event", "Rupees", "Goods or services", "Next step", "Next date", "Looked after by", "Notes"],
    rows: async (tx) => {
      const rows = await tx<{ name: string; contact: string | null; email: string | null; stage: Stage; event: string | null; paise: string | null; kind: string | null; step: string | null; on: string | null; owner: string | null; notes: string | null }[]>`
        select s.name, s.contact_name as contact, s.contact_email as email, s.stage, e.title as event, s.amount_paise::text as paise, s.in_kind as kind, s.next_step as step, s.next_on::text as on, p.name as owner, s.notes
        from sponsors s left join events e on e.id = s.event_id left join people p on p.id = s.owner_id order by s.stage, lower(s.name), s.id`;
      return rows.map((s) => [s.name, s.contact, s.email, stageName[s.stage], s.event, rupees(s.paise), s.kind, s.step, s.on, s.owner, s.notes]);
    },
  },
  bills: {
    label: "Bills", what: "What was spent, by whom, and what is still owed.", may: (me) => mayEnter(me, "money"),
    head: ["Date", "Event", "What for", "Rupees", "Who paid", "State", "Photo or PDF", "Added by"],
    rows: async (tx, { event }) => {
      const rows = await tx<{ day: string; event: string | null; title: string; paise: string; payer: string; state: BillState; file: boolean; added: string | null }[]>`
        select b.spent_on::text as day, e.title as event, b.title, b.amount_paise::text as paise, ${payerName(tx)} as payer, b.state, b.file_path is not null as file, a.name as added
        from bills b left join events e on e.id = b.event_id left join people p on p.id = b.paid_by left join people a on a.id = b.added_by
        where ${event ? tx`coalesce(e.slug, 'chapter') = ${event}` : tx`true`} order by b.spent_on, b.created_at, b.id`;
      return rows.map((b) => [b.day, b.event ?? "Not for one event", b.title, rupees(b.paise), b.payer, billStates[b.state], b.file ? "Yes" : "No", b.added]);
    },
  },
  events: {
    label: "Events", what: "Every event with its date, place and how many came.", may: top,
    head: ["Event", "Starts", "Ends", "Venue", "Domain", "Is", "Seats", "Going", "Waitlist", "Checked in"],
    rows: async (tx) => {
      const rows = await tx<{ title: string; starts: string; ends: string; venue: string | null; domain: string | null; state: string; seats: number | null; going: number; waiting: number; inside: number }[]>`
        select e.title, ${clock(tx, "e.starts_at")} as starts, ${clock(tx, "e.ends_at")} as ends, e.venue, e.domain, e.state, e.seats,
          count(r.id) filter (where r.status = 'going')::int as going, count(r.id) filter (where r.status = 'waitlist')::int as waiting, count(r.id) filter (where r.checked_in_at is not null)::int as inside
        from events e left join rsvps r on r.event_id = e.id group by e.id order by e.starts_at desc`;
      return rows.map((e) => [e.title, e.starts, e.ends, e.venue, domainLabel(e.domain), state[e.state], e.seats, e.going, e.waiting, e.inside]);
    },
  },
} satisfies Record<string, List>;
export type ListName = keyof typeof lists;
export const listNames = Object.keys(lists) as ListName[];
export const isList = (name: string): name is ListName => Object.hasOwn(lists, name);

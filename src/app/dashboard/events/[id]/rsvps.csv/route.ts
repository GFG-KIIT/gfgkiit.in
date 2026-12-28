import { mayEnter } from "@/lib/access";
import { asMe, getMe } from "@/lib/session";
import { csvFile, noSuchList } from "@/lib/sheet";
import { loadEvent } from "../../data";

type Row = Record<"name" | "email" | "year" | "branch" | "team" | "status" | "booked" | "arrived", string | null>;
const statusName: Record<string, string> = { going: "Going", waitlist: "Waitlist", cancelled: "Cancelled" };

/** The RSVP list as a file, with the same columns as the Google Sheet. For people who run the event. To anyone else it isn't there. */
export async function GET(_: Request, { params }: RouteContext<"/dashboard/events/[id]/rsvps.csv">) {
  const { id } = await params;
  const me = await getMe();
  const event = me && mayEnter(me, "events") ? await loadEvent(id) : null;
  if (!event) return noSuchList();
  const rows = await asMe((tx) => tx<Row[]>`
    select name, email, year, branch, team, status, to_char(created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') as booked, to_char(checked_in_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') as arrived
    from rsvps where event_id = ${id} order by status, lower(name), id`);
  return csvFile(`${event.slug}-rsvps.csv`, {
    head: ["Name", "Email", "Year", "Branch", "Team", "Status", "Booked at", "Checked in at"],
    rows: rows.map((r) => [r.name, r.email, r.year, r.branch, r.team, statusName[r.status ?? ""] ?? r.status, r.booked, r.arrived]),
  });
}

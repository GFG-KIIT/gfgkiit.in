import { showTime } from "@/components/dash/helpers";
import type { Answer, Ask, Found } from "@/components/dash-events/door";
import { mayEnter } from "@/lib/access";
import { sameOrigin } from "@/lib/account";
import { reason, type Tx } from "@/lib/db";
import { asMe, getMe } from "@/lib/session";
import { afterwards, isId, like } from "../../events/data";

const no = (status: number) => Response.json({}, { status, headers: { "Cache-Control": "no-store" } });

/**
 * One door for the scanner. A route and not a server action, because actions wait in line for each other:
 * one that hangs on bad campus wifi would hold up everybody behind it. This one the phone can give up on.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request.headers)) return no(403);
  const me = await getMe();
  if (!me) return no(401);
  if (!mayEnter(me, "scan")) return no(403);
  const ask = (await request.json().catch(() => null)) as Partial<Record<keyof Ask | "code" | "id" | "name", unknown>> | null;
  const event = String(ask?.event ?? "");
  if (!isId(event)) return no(400);
  try {
    if (ask?.do === "find") return Response.json({ found: await find(event, String(ask.name ?? "").trim().slice(0, 80)) }, { headers: { "Cache-Control": "no-store" } });
    const answer = await asMe((tx) => work(tx, event, ask ?? {}));
    if (!answer) return no(400);
    if (answer.result === "ok" || answer.result === "undone") afterwards(event);
    return Response.json(answer, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return no(["not_allowed", "not_running"].includes(reason(error)) ? 403 : 500);
  }
}

type Checked = { result: Exclude<Answer["result"], "undone">; id?: string; name?: string; year?: string | null; branch?: string | null; team?: string | null; at?: string };
const about = (r: { year?: string | null; branch?: string | null; team?: string | null }) => [r.year, r.branch, r.team].filter(Boolean).join(", ");

async function work(tx: Tx, event: string, ask: { do?: unknown; code?: unknown; id?: unknown }): Promise<Answer | null> {
  // The event may have been cancelled since this phone opened the page.
  const [door] = await tx`select 1 from events where id = ${event} and state = 'published' and app.runs_event(id)`;
  if (!door) throw Object.assign(new Error("not_running"), { code: "P0001" });
  const count = async () => (await tx<{ inside: number; going: number }[]>`
    select count(checked_in_at)::int as inside, count(*) filter (where status = 'going')::int as going from rsvps where event_id = ${event}`)[0];

  if (ask.do === "undo" && isId(String(ask.id))) {
    const [row] = await tx<{ name: string }[]>`select name, app.undo_check_in(id) from rsvps where id = ${String(ask.id)} and event_id = ${event}`;
    return { result: row ? "undone" : "unknown", name: row?.name, ...(await count()) };
  }
  let code = String(ask.code ?? "");
  if (ask.do === "in" && isId(String(ask.id))) {
    const [row] = await tx<{ code: string }[]>`select code from rsvps where id = ${String(ask.id)} and event_id = ${event}`;
    code = row?.code ?? "";
  } else if (ask.do !== "scan") return null;
  if (!/^[0-9a-f]{32}$/.test(code)) return { result: "unknown", ...(await count()) };

  const [{ r }] = await tx<{ r: Checked }[]>`select app.check_in(${event}, ${code}) as r`;
  // Row level security keeps this empty unless they run that event too, or it's their own pass.
  const [other] = r.result === "wrong_event" ? await tx<{ title: string }[]>`select e.title from rsvps x join events e on e.id = x.event_id where x.code = ${code}` : [];
  return {
    result: r.result, id: r.id, name: r.name, about: about(r), other: other?.title,
    ...(r.at && { at: showTime(r.at), secondsAgo: Math.max(0, Math.round((Date.now() - Date.parse(r.at)) / 1000)) }),
    ...(await count()),
  };
}

async function find(event: string, name: string): Promise<Found[]> {
  if (name.length < 2) return [];
  // The right to this door is asked once, not for every name on the list. That's the difference between 0.6 and 0.03 seconds.
  const rows = await asMe((tx) => tx<{ id: string; name: string; year: string | null; branch: string | null; team: string | null; status: Found["status"]; in: Date | null }[]>`
    select id, name, year, branch, team, status, checked_in_at as "in" from rsvps
    where event_id = ${event} and (select app.runs_event(${event})) and name ilike ${like(name)} order by status, name ilike ${like(name).slice(1)} desc, lower(name), id limit 12`);
  return rows.map((r) => ({ id: r.id, name: r.name, about: about(r), status: r.status, in: r.in && showTime(r.in) }));
}

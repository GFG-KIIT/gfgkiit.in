import "server-only";
import { asSystem } from "./db";
import { wired } from "./env";
import { GoogleError, google } from "./google";
import { outside } from "./mail/outside";

/** The event team's copy of the RSVP list. It goes one way: the database is the truth, and anything typed into these columns is written over. */
const TAB = "RSVPs";
const heads = ["Name", "Email", "Year", "Branch", "Team", "Status", "Booked at", "Checked in at"];
const scope = "https://www.googleapis.com/auth/spreadsheets";
const base = () => outside("https://sheets.googleapis.com/v4", "FAKE_GOOGLE_SHEETS");
const statusName: Record<string, string> = { going: "Going", waitlist: "Waitlist", cancelled: "Cancelled" };

/** Google keeps these as plain text already. The quote mark is for whoever downloads the sheet and opens it in Excel, which would run them. */
const safe = (value: string) => (/^[\s]*[=+\-@\t\r\n]/.test(value) ? `'${value}` : value);

async function read(tx: Parameters<Parameters<typeof asSystem>[0]>[0], eventId: string) {
  const rows = await tx<Record<string, string | null>[]>`
    select name, email, year, branch, team, status, to_char(created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') as booked, to_char(checked_in_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') as arrived
    from rsvps where event_id = ${eventId} order by created_at, id`;
  return [heads, ...rows.map((r) => [r.name, r.email, r.year, r.branch, r.team, statusName[r.status ?? ""] ?? r.status, r.booked, r.arrived].map((v) => safe(v ?? "")))];
}

type Tab = { properties: { sheetId: number; title: string; gridProperties?: { rowCount?: number; columnCount?: number } } };
/** One request that either all happens or not at all, so nobody opens a half-written list. Rows left over from a longer list are emptied. */
async function put(sheet: string, list: string[][]) {
  const url = `${base()}/spreadsheets/${encodeURIComponent(sheet)}`;
  const { sheets = [] } = await google<{ sheets?: Tab[] }>(scope, `${url}?fields=sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))`);
  const tab = sheets.find((s) => s.properties.title.toLowerCase() === TAB.toLowerCase())?.properties;
  let id = tab?.sheetId ?? 1;
  while (!tab && sheets.some((s) => s.properties.sheetId === id)) id++;
  const size = { rowCount: Math.max(list.length + 50, tab?.gridProperties?.rowCount ?? 0), columnCount: Math.max(heads.length, tab?.gridProperties?.columnCount ?? 0) };
  await google(scope, `${url}:batchUpdate`, { requests: [
    tab ? { updateSheetProperties: { properties: { sheetId: id, gridProperties: size }, fields: "gridProperties(rowCount,columnCount)" } } : { addSheet: { properties: { sheetId: id, title: TAB, gridProperties: { ...size, frozenRowCount: 1 } } } },
    { updateCells: { range: { sheetId: id, startRowIndex: 0, startColumnIndex: 0, endColumnIndex: heads.length }, fields: "userEnteredValue", rows: list.map((row) => ({ values: row.map((v) => ({ userEnteredValue: v ? { stringValue: v } : undefined })) })) } },
  ] });
}

/** An event moved to another Sheet, or to none. The old one keeps the headings and loses the people. Call it inside after(). Never throws. */
export async function emptySheet(eventId: string, sheet: string): Promise<void> {
  if (!wired.sheets() || !wired.database()) return;
  try {
    // asSystem: like syncSheet(). The lock waits for a copy that is still being written to the old one.
    await asSystem(async (tx) => {
      await tx`set local idle_in_transaction_session_timeout = '60s'`;
      await tx`select pg_advisory_xact_lock(7012028, hashtext(${eventId}))`;
      if (!(await tx`select from events where sheet_id = ${sheet} limit 1`).length) await put(sheet, [heads]);
    });
  } catch (e) {
    console.error("Emptying an old sheet failed:", e instanceof GoogleError ? e.message : ((e as { code?: string })?.code ?? "unknown"));
  }
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Writes the whole list for one event. Call it inside after() when an RSVP changes. Never throws.
 *
 * Only one writer per event at a time. Anyone who finds one at work leaves, because the writer always looks again after letting go,
 * and goes round once more if the list has changed. So the last thing written is the newest, and a hundred RSVPs at once are a few writes.
 * `budget` is long, because stopping while people still book leaves out whoever came during the last write.
 */
export async function syncSheet(eventId: string, budget = 240_000): Promise<void> {
  if (!wired.sheets() || !wired.database()) return;
  try {
    const end = Date.now() + budget;
    let written = "", failures = 0;
    for (;;) {
      // asSystem: the copy is the site's own work, whoever's RSVP set it off. Nothing here goes back to them.
      const step = await asSystem(async (tx): Promise<"written" | "nothing" | "again"> => {
        const [event] = await tx<{ sheet_id: string | null }[]>`select sheet_id from events where id = ${eventId}`;
        if (!event?.sheet_id) return "nothing";
        const [{ mine }] = await tx<{ mine: boolean }[]>`select pg_try_advisory_xact_lock(7012028, hashtext(${eventId})) as mine`;
        if (!mine) return "nothing";
        // If the host freezes this function halfway, the database lets go of the lock for it.
        await tx`set local idle_in_transaction_session_timeout = '60s'`;
        const list = await read(tx, eventId), now = event.sheet_id + JSON.stringify(list);
        if (now === written) return "nothing";
        try {
          await put(event.sheet_id, list);
          written = now;
          // Google allows 60 writes a minute. Staying a moment, still holding the lock, gathers a burst into one write.
          await pause(1500);
          return "written";
        } catch (e) {
          // Too fast, or their trouble: worth another go. A wrong key or a sheet nobody shared is not.
          const status = e instanceof GoogleError ? e.status : "unknown";
          if (++failures < 4 && (status === "timeout" || status === 429 || (typeof status === "number" && status >= 500))) return "again";
          throw e;
        }
      });
      if (step === "nothing" || Date.now() > end) return;
      if (step === "again") await pause(1000 * 2 ** failures);
    }
  } catch (e) {
    console.error("Sheet copy failed:", e instanceof GoogleError ? e.message : ((e as { code?: string })?.code ?? "unknown"));
  }
}

import type { NextRequest } from "next/server";
import { isList, listNames, lists } from "@/components/dash-downloads/lists";
import { today } from "@/components/dash-money/amounts";
import { mayEnter } from "@/lib/access";
import { asMe, getMe } from "@/lib/session";
import { csvFile, excelFile, noSuchList } from "@/lib/sheet";

/** One list as people.csv, or all of them as the tabs of everything.xlsx. */
export async function GET(request: NextRequest, { params }: RouteContext<"/dashboard/downloads/[file]">) {
  const { file } = await params, me = await getMe();
  if (!me) return noSuchList();
  if (file === "everything.xlsx") {
    if (!mayEnter(me, "downloads")) return noSuchList();
    // One transaction, so the tabs agree with each other.
    const tabs = await asMe(async (tx) => {
      const made = [];
      for (const name of listNames) made.push({ name: lists[name].label, head: lists[name].head, rows: await lists[name].rows(tx, { show: "", domain: "", event: "" }) });
      return made;
    });
    return excelFile(`gfg-kiit-everything-${today()}.xlsx`, tabs);
  }
  const name = file.replace(/\.csv$/, "");
  if (name === file || !isList(name) || !lists[name].may(me)) return noSuchList();
  const ask = (key: string) => request.nextUrl.searchParams.get(key)?.slice(0, 80) ?? "";
  const filter = { show: ask("show"), domain: ask("domain"), event: ask("event") };
  const rows = await asMe((tx) => lists[name].rows(tx, filter));
  const which = [filter.show, filter.domain, filter.event].filter((w) => /^[a-z0-9-]+$/.test(w));
  return csvFile(`gfg-kiit-${[name, ...which, today()].join("-")}.csv`, { head: lists[name].head, rows });
}

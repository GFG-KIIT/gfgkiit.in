import { showWhen } from "@/components/dash/helpers";
import { nameOfDomain, type Question } from "@/components/join/words";
import { isTop, mayEnter } from "@/lib/access";
import { asMe, getMe } from "@/lib/session";
import { csvFile, noSuchList } from "@/lib/sheet";

type Row = { name: string | null; email: string | null; domain: string; stage: string; sentAt: Date; startsAt: Date | null; answers: Record<string, string>; mine: number | null; average: number | null; decision: string };

/** The same people and the same hidden scores as the list on screen. Emails come out empty for leads, because the database keeps them back. */
export async function GET(_: Request, { params }: RouteContext<"/dashboard/recruitment/[drive]/download">) {
  const me = await getMe();
  if (!me || !mayEnter(me, "recruitment")) return noSuchList();
  const { drive: slug } = await params;
  const found = await asMe(async (tx) => {
    const [drive] = await tx<{ id: string; slug: string; questions: Question[] }[]>`select id, slug, questions from drives where slug = ${slug}`;
    if (!drive) return null;
    const rows = await tx<Row[]>`
      select p.name, v.email, a.domain, a.stage, a.created_at as "sentAt", s.starts_at as "startsAt", a.answers, mine.score as mine, coalesce(r.decision, 'undecided') as decision,
        case when mine.score is not null then (select round(avg(x.score), 1)::float from scores x where x.application_id = a.id) end as average
      from applications a
      left join people p on p.id = a.person_id left join people_private v on v.person_id = a.person_id
      left join scores mine on mine.application_id = a.id and mine.by_person = app.me()
      left join reviews r on r.application_id = a.id left join slots s on s.id = a.slot_id
      where a.drive_id = ${drive.id} and a.person_id <> app.me() order by a.domain, a.created_at, a.id`;
    return { drive, rows };
  });
  if (!found) return noSuchList();
  const { drive, rows } = found, top = isTop(me.access);
  return csvFile(`applications-${drive.slug}.csv`, {
    head: ["Name", ...(top ? ["Email"] : []), "Domain", "Stage", "Sent", "Interview", "Your score", "Average", "Decision", ...drive.questions.map((q) => q.label)],
    rows: rows.map((a) => [a.name, ...(top ? [a.email] : []), nameOfDomain(a.domain), a.stage, showWhen(a.sentAt), a.startsAt && showWhen(a.startsAt), a.mine, a.average, a.decision, ...drive.questions.map((q) => a.answers[q.id])]),
  });
}

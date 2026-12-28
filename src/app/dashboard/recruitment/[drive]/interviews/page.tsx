import Link from "next/link";
import { ButtonLink, ConfirmButton, Empty, FilterSelect, InlineAction, LinkTabs, oneParam, Panel, showDay, showTime } from "@/components/dash";
import { domainFrom, everyone, findDrive, listSlots } from "@/components/dash-recruitment/data";
import { base, DomainFilter, DriveHead, nameOf, notTheirs } from "@/components/dash-recruitment/parts";
import s from "@/components/dash-recruitment/recruitment.module.css";
import { nameOfDomain } from "@/components/join/words";
import { isTop } from "@/lib/access";
import { requireRoom } from "@/lib/session";
import { removeSlot } from "../../actions";

export const metadata = { title: "Interviews" };

export default async function InterviewsPage({ params, searchParams }: PageProps<"/dashboard/recruitment/[drive]/interviews">) {
  const { drive: slug } = await params;
  const me = await requireRoom("recruitment", `/dashboard/recruitment/${slug}/interviews`);
  const drive = await findDrive(slug);
  const search = await searchParams;
  const top = isTop(me.access), at = base(drive), domain = domainFrom(drive, oneParam(search.domain));
  if (notTheirs(drive, me)) return <><DriveHead drive={drive} me={me} /><Empty title="Your domain isn’t in this drive">So there’s nobody for you to interview.</Empty></>;
  const [slots, people] = await Promise.all([listSlots(drive.id, domain), everyone(drive.id, domain)]);

  const days = [...new Set(slots.map((x) => x.day))];
  // Opens on today, or the next day that has any.
  const first = slots.find((x) => x.state !== "past")?.day ?? days.at(-1) ?? "";
  const day = days.includes(oneParam(search.day)) ? oneParam(search.day) : first;
  const here = slots.filter((x) => x.day === day);
  const booked = here.reduce((n, x) => n + x.people.length, 0);
  const unpicked = people.filter((a) => a.stage === "interview" && !a.startsAt);
  const items = days.map((d) => ({ value: d === first ? "" : d, label: showDay(`${d}T12:00:00+05:30`).replace(/ \d{4}$/, "") }));
  const live = drive.state !== "released";
  return (
    <>
      <DriveHead drive={drive} me={me} actions={live && <ButtonLink look={slots.length ? "clear" : "solid"} href={`${at}/interviews/add${domain ? `?domain=${domain}` : ""}`}>Add times</ButtonLink>}>
        <DomainFilter drive={drive} me={me} />
      </DriveHead>
      {!slots.length ? <Empty title="No interview times yet">{live ? "Add a run of times and the people you invite pick one themselves." : "This drive had none."}</Empty> : (
        <>
          {days.length > 5
            ? <div><FilterSelect label="Day" param="day" all={items.find((i) => !i.value)!.label} options={items.filter((i) => i.value)} /></div>
            : days.length > 1 && <LinkTabs label="Day" param="day" items={items} />}
          <section aria-label={showDay(`${day}T12:00:00+05:30`)}>
            <p className="mb-3">{showDay(`${day}T12:00:00+05:30`)}: {booked} booked, {here.filter((x) => !x.people.length).length} free.</p>
            <ol className={s.day}>
              {here.map((x) => {
                const time = showTime(x.startsAt), where = [x.place, top && !domain && nameOfDomain(x.domain), `${x.minutes} min`].filter(Boolean).join(", ");
                return (
                  <li key={x.id} data-state={x.state}>
                    <time dateTime={x.startsAt.toISOString()}>{time}</time>
                    <div>
                      {x.people.map((p, i) => p.id
                        ? <Link key={p.id} href={`${at}/read/${p.id}`}>{nameOf(p)}</Link>
                        : <span key={i} className={s.free}>Your own interview</span>)}
                      {!x.people.length && <span className={s.free}>Free</span>}
                      <p>{x.state === "now" && "Now. "}{where}{x.roomFor > 1 && `, ${x.people.length} of ${x.roomFor} places taken`}</p>
                    </div>
                    {live && x.state === "next" && (x.people.length
                      ? <ConfirmButton small look="quiet" action={removeSlot} fields={{ id: x.id, booked: "yes" }} label="Remove" about={`${time}, ${x.place}`} title={`Remove ${time}?`} what={`${x.people.map((p) => p.id ? nameOf(p) : "You").join(", ")} will have to pick another time. The site doesn’t tell them, so let them know yourself.`} confirm="Remove the time" keep="Keep it" />
                      : <InlineAction action={removeSlot} fields={{ id: x.id }} look="quiet" bad about={`${time}, ${x.place}`} sending="Removing">Remove</InlineAction>)}
                  </li>
                );
              })}
            </ol>
          </section>
        </>
      )}
      {live && unpicked.length > 0 && (
        <Panel title="Invited, no time picked" line="They see the invitation on their own page. If the interviews are close, ask them.">
          <div className={s.names}>{unpicked.map((a) => <Link key={a.id} href={`${at}/read/${a.id}`}>{nameOf(a)}</Link>)}</div>
        </Panel>
      )}
    </>
  );
}

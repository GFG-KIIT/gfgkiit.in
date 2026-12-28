import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import s from "@/components/account/account.module.css";
import { PhotoField } from "@/components/account/PhotoField";
import { ProfileFields } from "@/components/account/ProfileFields";
import { Qr } from "@/components/account/Qr";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/dash/forms";
import { showDay, showTime, showWhen } from "@/components/dash/helpers";
import { Notices } from "@/components/dash/notices";
import { Pass } from "@/components/members/Pass";
import { MetalSlot } from "@/components/metal/MetalSlot";
import { NoScript } from "@/components/site/NoScript";
import { ButtonLink } from "@/components/site/ui";
import { atLeast } from "@/lib/access";
import { firstName, isFixed, onWall, type Profile, startValues, wasIn, yearName } from "@/lib/account";
import { domains, formatWhen, site } from "@/lib/content";
import { siteUrl, wired } from "@/lib/env";
import { asMe, getMe, type Me } from "@/lib/session";
import { canStore } from "@/lib/storage";
import { deleteAccount, saveProfile } from "./actions";

export const metadata: Metadata = { title: "My pass", robots: { index: false } };

type Rsvp = { code: string; status: "going" | "waitlist"; here: boolean; title: string; slug: string; startsAt: Date; endsAt: Date; precision: "start" | "day" | "month" | null; venue: string | null; over: boolean; today: boolean; off: boolean };
type Certificate = { code: string; title: string; kind: string; detail: string | null };
type Application = { id: string; title: string; slug: string; domain: string; stage: "applied" | "interview" | "withdrawn"; result: string; slotAt: Date | null; place: string | null };
type Task = { id: string; title: string; dueOn: string | null; late: boolean };

export default function MePage() {
  return (
    <main id="main" tabIndex={-1} className={s.main}>
      <Suspense fallback={<div className={s.blank} role="status"><span className="sr-only">Getting your pass</span><NoScript what="Your pass" /></div>}><Mine /></Suspense>
      <Notices />
    </main>
  );
}

/** Row level security also shows leads other people's rows, so every query says "mine" itself. */
const load = () => asMe(async (tx) => {
  const [person] = await tx<(Profile & { role: string; mayApply: boolean })[]>`select name, domain, year, linkedin, github, instagram, role_title as role, app.may_apply() as "mayApply" from people where id = app.me()`;
  const rsvps = await tx<Rsvp[]>`
    select r.code, r.status, r.checked_in_at is not null as here, e.title, e.slug, e.starts_at as "startsAt", e.ends_at as "endsAt", e.precision, e.venue, e.ends_at <= now() as over,
      e.precision is distinct from 'month' and (e.starts_at at time zone 'Asia/Kolkata')::date <= (now() at time zone 'Asia/Kolkata')::date as today, e.state = 'cancelled' as off
    from rsvps r join events e on e.id = r.event_id
    where r.person_id = app.me() and r.status <> 'cancelled' order by e.starts_at`;
  const certificates = await tx<Certificate[]>`
    select c.code, e.title, c.kind, c.detail from certificates c join events e on e.id = c.event_id
    where c.person_id = app.me() and c.revoked_at is null order by c.issued_at desc`;
  const applications = await tx<Application[]>`
    select a.id, d.title, d.slug, a.domain, a.stage, app.my_result(a.id) as result, t.starts_at as "slotAt", t.place
    from applications a join drives d on d.id = a.drive_id left join slots t on t.id = a.slot_id
    where a.person_id = app.me() order by a.created_at desc`;
  const tasks = await tx<Task[]>`
    select id, title, due_on::text as "dueOn", due_on < (now() at time zone 'Asia/Kolkata')::date as late from tasks
    where owner_id = app.me() and state <> 'done' order by due_on nulls last, created_at limit 20`;
  return { person, rsvps, certificates, applications, tasks };
});

async function Mine() {
  const me = await getMe();
  if (!me) redirect("/sign-in?next=/me");
  if (me.status === "new") redirect("/welcome");
  const { person, rsvps, certificates, applications, tasks } = await load();
  const domain = domains.find((d) => d.slug === me.domain);
  const next = rsvps.filter((r) => !r.over);
  const past = rsvps.filter((r) => r.over && !r.off && r.status === "going").reverse();
  const door = next.find((r) => r.today && !r.off && !r.here && r.status === "going");
  const insider = atLeast(me.access, "member"), asks = me.status === "waiting" || person.mayApply;
  return (
    <>
      <section className={`studio ${s.top}`}>
        <div className={`wrap ${s.topGrid}`}>
          <Pass name={firstName(me.name)} line={wasIn(me) ? (domain?.name ?? site.name) : "KIIT student"} note={[me.name, yearName(person.year)].filter(Boolean).join(", ")} label={`Your ${site.name} pass: ${me.name}${wasIn(me) && domain ? `, ${domain.name}` : ""}`} />
          <div className={s.status}>
            <Standing me={me} role={person.role} domain={domain?.name} mayApply={person.mayApply} />
            <div className={s.row}>
              {door && <ButtonLink href={`/pass/${door.code}`} prefetch={false}>Open today’s pass</ButtonLink>}
              <ButtonLink look={door ? "clear" : "solid"} href={insider ? "/dashboard" : "/events"}>{insider ? "Open the dashboard" : "See the events"}</ButtonLink>
              {asks && <ButtonLink look="clear" href="/join">{me.status === "waiting" ? "See your application" : "Apply to be a member"}</ButtonLink>}
              <form action="/auth/sign-out" method="post"><button className={s.textButton}>Sign out</button></form>
            </div>
            <MetalSlot shape={(wasIn(me) && domain?.slug) || "mark"} className={s.topMetal} />
          </div>
        </div>
      </section>

      <section className={`on-paper ${s.body}`}>
        <div className={`wrap ${s.stack}`}>
          <div>
            <h2 className="t-title">{next.length ? "Where you’re going" : "Nothing booked yet"}</h2>
            {next.length ? (
              <ul className={s.tickets}>{next.map((r) => <Ticket key={r.code} r={r} name={me.name} />)}</ul>
            ) : (
              <p className={s.none}>When you RSVP to an event, its pass and QR code show up here. <Link href="/events">See what’s on</Link></p>
            )}
          </div>

          <div className={s.lists}>
            {tasks.length > 0 && (
              <List title="Yours to do">
                {tasks.map((t) => <li key={t.id}><Link href="/dashboard/tasks">{t.title}</Link>{t.dueOn && <span data-late={t.late || undefined}>{t.late ? "Was due" : "Due"} {showDay(t.dueOn)}</span>}</li>)}
              </List>
            )}
            {applications.length > 0 && (
              <List title="Applications">
                {applications.map((a) => <li key={a.id}><Link href={`/join/${a.slug}`}>{a.title}, {domains.find((d) => d.slug === a.domain)?.name ?? a.domain}</Link><span>{applied(a)}</span></li>)}
              </List>
            )}
            {certificates.length > 0 && (
              <List title="Certificates">
                {certificates.map((c) => <li key={c.code}><Link href={`/certificates/${c.code}`}>{c.title}</Link><span>{c.detail ?? certificateKind[c.kind]}</span></li>)}
              </List>
            )}
            {past.length > 0 && (
              <List title="Where you’ve been">
                {past.map((r) => <li key={r.code}><Link href={`/events/${r.slug}`}>{r.title}</Link><span>{formatWhen({ startsAt: r.startsAt.toISOString(), endsAt: r.endsAt.toISOString(), precision: r.precision ?? undefined })}{r.here ? "" : ", not checked in"}</span></li>)}
              </List>
            )}
          </div>

          <Edit me={me} person={person} role={person.role} />
          <Goodbye me={me.personId} />
        </div>
      </section>
    </>
  );
}

function Standing({ me, role, domain, mayApply }: { me: Me; role: string; domain?: string; mayApply: boolean }) {
  const name = firstName(me.name);
  const [title, line] = {
    new: ["", ""],
    student: [`Hello, ${name}`, mayApply ? "This is your account. RSVP to anything, and your passes land here. You can also apply to be a member." : "This is your account. RSVP to anything, and your passes and certificates land here."],
    waiting: [`We have it, ${name}`, `You’ve asked to be a member${domain ? ` of ${domain}` : ""}, and its lead or the president decides. Everything else on your account works as before.`],
    approved: [`You’re in, ${name}`, `${role === "Member" ? `Member${domain ? ` of ${domain}` : ""}` : role}. You’re approved${role === "Chapter account" ? "" : ", and on the members wall"}.`],
    declined: [`Hello, ${name}`, `You’re not a member right now. Your account stays yours, and so do your RSVPs and certificates.${mayApply ? " You can apply again." : ""}`],
    alumni: [`Still one of us, ${name}`, "You’re down as alumni now. Your pass, your certificates and your RSVPs stay yours."],
  }[me.status];
  return <><h1 className={s.hello}>{title}</h1><p className="t-lead">{line}</p></>;
}

function Ticket({ r, name }: { r: Rsvp; name: string }) {
  const pass = `/pass/${r.code}`;
  return (
    <li className={s.ticket} data-off={r.off || undefined}>
      <div>
        <h3 className="t-item"><Link href={`/events/${r.slug}`}>{r.title}</Link></h3>
        <p>{r.precision === "month" || r.precision === "day" ? formatWhen({ startsAt: r.startsAt.toISOString(), endsAt: r.endsAt.toISOString(), precision: r.precision }) : showWhen(r.startsAt)}{r.precision ? "" : ` to ${showDay(r.startsAt) === showDay(r.endsAt) ? showTime(r.endsAt) : showWhen(r.endsAt)}`}</p>
        {r.venue && <p>{r.venue}</p>}
        <p className={s.place}>
          {r.off ? "This event was cancelled. There’s nothing you need to do."
            : r.status === "waitlist" ? "You’re on the waitlist. If a seat opens up it’s yours, and the QR code shows up here."
            : r.here ? "You’re checked in."
            : `One seat, for ${name}. Show the code at the door.`}
        </p>
        {!r.off && <ButtonLink href={pass} look="clear">{r.status === "waitlist" ? "Open or give up your spot" : "Open the pass"}</ButtonLink>}
      </div>
      <div className={s.stub}>
        {r.status === "going" && !r.off ? <Qr text={siteUrl() + pass} label={`QR code for your pass to ${r.title}`} /> : <p>{r.off ? "Cancelled" : "Waitlist"}</p>}
      </div>
    </li>
  );
}

const List = ({ title, children }: { title: string; children: ReactNode }) => <div className={s.list}><h2 className="t-item">{title}</h2><ul>{children}</ul></div>;
const certificateKind: Record<string, string> = { attended: "Attended", won: "Won", spoke: "Spoke", organised: "Organised", volunteered: "Volunteered" };
function applied({ stage, result, slotAt, place }: Application) {
  if (stage === "withdrawn") return "Withdrawn";
  if (result === "yes") return "You got in";
  if (result !== "waiting") return "Not this time";
  if (stage === "applied") return wired.mailsPeople() ? "Sent. You’ll hear here and by mail." : "Sent. The result shows up here.";
  return slotAt ? `Interview ${showWhen(slotAt)}${place ? `, ${place}` : ""}` : "You have an interview. Pick a time.";
}

function Edit({ me, person, role }: { me: Me; person: Profile; role: string }) {
  const fixed = isFixed(me), member = onWall(me);
  return (
    <div className={s.edit}>
      <div>
        <h2 className="t-title">{member ? "What people see" : "Your details"}</h2>
        <p className="t-lead">{role === "Chapter account" ? "This is the chapter’s shared account, so it isn’t on the members wall." : member ? "This is you on the members wall. Changes show there straight away." : "Your name goes on your passes and certificates. Nothing here is on the site for others to see."}</p>
        <p className={s.private}>You’re signed in as <b>{me.email}</b>. That address never shows on the site. The president and vice president can see it, and so can the team of an event you RSVP to.</p>
      </div>
      <div className={s.sheet}>
        {/* Whoever left the team can still take their old photo down. */}
        {(member || me.avatar) && <PhotoField me={me.personId} name={me.name} avatar={me.avatar} on={canStore()} wall={member} />}
        <ActionForm action={saveProfile} fields={{ me: me.personId }} defaults={startValues(person, true)} buttons={<SubmitButton className={s.glass}>Save changes</SubmitButton>}>
          <ProfileFields
            nameFixed={fixed ? "Fixed once you’re approved, so nobody turns into someone else. The president can change it for you." : undefined}
            wall={member ? { domains: domains.map(({ slug, name }) => ({ slug, name })), fixed: fixed ? { name: domains.find((d) => d.slug === me.domain)?.name ?? "None", why: "The president can move you." } : undefined } : undefined}
          />
        </ActionForm>
      </div>
    </div>
  );
}

const Goodbye = ({ me }: { me: string }) => (
  <div className={s.goodbye}>
    <div>
      <h2 className="t-item">Delete your account</h2>
      <p>You don’t have to ask us. We show you what goes first, because it can’t be undone.</p>
    </div>
    <ConfirmButton
      action={deleteAccount}
      fields={{ me }}
      label="Delete my account"
      title="Delete your account for good?"
      what={
        <div className={s.what}>
          <p>This goes, right now:</p>
          <ul>
            <li>your pass, name, photo, links and place on the members wall</li>
            <li>your RSVPs. Seats you’re holding go to the next person waiting</li>
            <li>your name on events you’ve been to. We only keep the count</li>
            <li>your applications, with everything you wrote in them</li>
            <li>your access to the dashboard, if you have it</li>
          </ul>
          <p>This stays: certificates you were given, with your name on them, so their links keep working. So do messages you sent us, bills you paid for the chapter with their receipts, and your medal if you’re on the alumni page. Write to {site.email} to have those removed. Our backups also keep a copy for about a month.</p>
          <p>It can’t be undone.</p>
        </div>
      }
      confirm="Delete my account"
      sending="Deleting"
      keep="Keep it"
    />
  </div>
);

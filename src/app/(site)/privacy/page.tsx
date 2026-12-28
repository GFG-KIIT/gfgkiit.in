import type { Metadata } from "next";
import Link from "next/link";
import { MetalSlot } from "@/components/metal/MetalSlot";
import { ButtonLink } from "@/components/site/ui";
import { formatLongDate, site } from "@/lib/content";
import { wired } from "@/lib/env";
import s from "./privacy.module.css";

export const metadata: Metadata = {
  title: "Privacy",
  description: `What ${site.name} keeps about you, why, who sees it and when it's deleted.`,
};

/** Change this with the words. */
const CHANGED = "2026-12-28T12:00:00+05:30";

/**
 * Every line here describes something in the code. If you change what is stored, who may read it or when it goes, change it here too:
 * supabase/migrations (tables, rules, app.nightly, app.forget_person) and src/app/api/cron/nightly.
 */
const kept = [
  {
    until: "2 days", drop: 13, what: "A scrambled version of your network address, email or account",
    why: "It counts how often the same one sends a form, so bots can’t flood us. We never store the network address itself.",
    who: "Nobody. Only the site uses it.",
  },
  {
    until: "30 days", drop: 26, what: "Mail the site sends, and nightly backups",
    why: "A mail waits in a queue with the address and what it says. Most of our mail to you isn’t sent by the site: the team writes it. The backup is a copy of everything on this page, in case we break something. So a thing you delete is still in the old copies until they run out. Once a month a copy also goes into the chapter’s private Google Drive, where it stays until the next one replaces it.",
    who: "Nobody opens either one in normal use. The few people who hold the site’s keys could.",
  },
  {
    until: "6 months after the event", drop: 48, what: "Your RSVP",
    why: "Your name and email, your year, branch and team if you gave them, and whether you came. It gets you a seat and gets you through the door. After six months we wipe all of it and keep only the count.",
    who: "The team running the event: the lead of its domain, the core team, the president and the vice president. They see your email too. They can download the list, for the door and to write to you about the event. Some events also have a Google Sheet with the same list, and it’s wiped with it.",
  },
  {
    until: "Until you delete it", drop: 78, what: "Your account",
    why: "Your name, KIIT email and year. If you ask to be a member or apply in a recruitment drive: the domain you picked, your answers and what reviewers thought of them. If you become a member: a photo and links too, if you add them. The president or vice president can also add you with your KIIT email before you’ve ever signed in, and then you’re a member and on the members wall from that moment.",
    who: "With just an account, only you, the president and the vice president. Once you’re approved as a member, the members wall shows everyone your name, role, domain, year, photo and links. Your email is never on it, because it usually has your roll number in it. Only the president, the vice president and the team of an event you RSVP to can see it. Applications are read by them and by the lead of that domain. The president and vice president can download the list of accounts, to write to you about the chapter. The site can’t clear a downloaded list, so they delete it when they’re done.",
  },
  {
    until: "Until somebody asks", drop: 104, what: "Messages, photos and certificates",
    why: "A message from the contact page stays until we delete it. Photos from events stay in the albums. A certificate stays even after you delete your account, with your name on it, so its link keeps working. None of these has a timer. Ask, and yours goes.",
    who: "The core team reads messages, on the site and in the chapter’s inbox. Albums are public. A certificate opens for anyone who has its link.",
  },
  {
    until: "Until we delete it", drop: 104, what: "The team’s own records",
    why: "If you’re on the team: the meetings you came to, what the minutes say about them, your tasks, and the years you served. If you paid for something: the bill, its receipt and your name. If you talk to us for a sponsor: your name, your email and our notes. Your account takes your meetings and years with it when it goes. Bills and sponsor contacts stay until somebody deletes them.",
    who: "Members see the meetings, minutes and tasks of their own domain and of the whole chapter. The people in Administration see those of the domains they look after too, and only numbers about the rest. A file attached to minutes is for the same people as the minutes. Bills and sponsors are for the president and vice president only, and past teams for the president alone.",
  },
];

const helpers = [
  { on: Boolean(process.env.VERCEL), name: "Vercel", does: "Runs the site. Like any host, it sees your network address and the pages you open." },
  { on: wired.google() || wired.storage(), name: "Supabase", does: "Keeps the database, the accounts and the photos." },
  { on: wired.google(), name: "Google sign-in", does: "Sends us your name, KIIT email and picture when you sign in. We use the first two." },
  { on: wired.sheets(), name: "Google Sheets", does: "Holds the RSVP list of an event, if its team asked for one." },
  { on: wired.mail(), name: "Brevo", does: wired.mailsPeople() ? "Delivers our mail, so it sees your address and what the mail says." : "Tells the chapter when you write to us, so it sees that message and your address." },
  { on: wired.turnstile(), name: "Cloudflare Turnstile", does: "Checks that a person is sending the form. It looks at your browser and your network address." },
].filter((h) => h.on);

export default function PrivacyPage() {
  return (
    <main id="main">
      <header className={`studio wrap ${s.top}`}>
        <div>
          <h1 className="t-hero">What we keep, and when it goes</h1>
          <p className="t-lead">We ask for what an event or an account needs and nothing else. There are no ads here and nothing that follows you around the internet.</p>
          <p className={s.changed}>Last changed {formatLongDate(CHANGED)}. Students wrote this, so if a line isn’t clear, that’s our fault. Tell us.</p>
        </div>
        <MetalSlot shape="cyber-security" className={s.metal} />
      </header>

      <section className={`on-paper ${s.kept}`} aria-labelledby="kept">
        <div className="wrap">
          <h2 id="kept" className="t-title">The bigger the drop, the longer we have it</h2>
          {!wired.database() && <p className={`t-lead ${s.off}`}>Right now nothing is stored at all: this copy of the site has no database. This is what will happen once it does.</p>}
          <ul>
            {kept.map((k) => (
              <li key={k.what}>
                <span className={s.drop} aria-hidden="true"><i style={{ width: k.drop, height: k.drop }} /></span>
                <div>
                  <h3>{k.what}</h3>
                  <p className={s.until}>{k.until}</p>
                </div>
                <div className={s.words}>
                  <p>{k.why}</p>
                  <p><b>Who sees it?</b> {k.who}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className={s.small}>
            <p><b>Cookies.</b> Signing in sets a few that keep you signed in. One more remembers, for half an hour, where you were going. If you turn on light mode, one remembers that, for a year or until you turn it off. None of them are for ads or for counting visitors. If you start an application to join the team, your browser keeps what you typed until you send it, sign out or delete your account.</p>
            <p><b>Changes.</b> When you change something on your account or in the dashboard, we note who did it, whose or which thing it was, what kind of change it was and when. If somebody’s place here changed, we also note to what, like member or alumni. Never what it said before. The list has no end date, but your name comes off it when you delete your account. Only the president and vice president can read it.</p>
          </div>
        </div>
      </section>

      <section className={`on-ink ${s.helpers}`} aria-labelledby="helpers">
        <div className="wrap">
          <h2 id="helpers" className="t-title">Who handles it for us</h2>
          {helpers.length ? (
            <>
              <p className="t-lead">We don’t own servers, so these companies do the work. Some of them keep data outside India.</p>
              <dl>{helpers.map((h) => <div key={h.name}><dt className="t-item">{h.name}</dt><dd>{h.does}</dd></div>)}</dl>
            </>
          ) : (
            <p className="t-lead">Nobody yet. No outside service is connected to this copy of the site.</p>
          )}
        </div>
      </section>

      <section className={`studio ${s.back}`} aria-labelledby="back">
        <div className="wrap">
          <h2 id="back" className="t-title">Take it back</h2>
          <div className={s.ways}>
            <div>
              <h3 className="t-item">Your account</h3>
              <p>Delete it yourself, at the bottom of your pass. Your profile, photo and applications go straight away, seats you booked are freed, and your name comes off past RSVPs. A small copy of your photo can hang on for a few hours at its own address.</p>
              <ButtonLink href="/me">Go to my pass</ButtonLink>
            </div>
            <div>
              <h3 className="t-item">A photo you’re in</h3>
              <p>Tell us which one and we’ll take it down. You don’t have to say why.</p>
              <ButtonLink href="/contact?about=photo" look="clear">Take a photo down</ButtonLink>
            </div>
            <div>
              <h3 className="t-item">Anything else</h3>
              <p>Ask what we have on you, fix something that’s wrong, or have a message, an RSVP, a certificate or an alumni medal removed. Write to <a href={`mailto:${site.email}`}>{site.email}</a>, or use <Link href="/contact">the form</Link>.</p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

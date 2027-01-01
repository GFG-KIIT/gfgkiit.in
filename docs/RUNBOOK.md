# Running the site

One page for whoever has the site now. Setting it up is in [SETUP.md](SETUP.md), changing the code is in [the README](../README.md).

**The two rules.** Every account belongs to the chapter, never to a person. And lists of names stay in the dashboard: if you download one, delete it after the event, because we promise people that on `/privacy`.

## Every week (10 minutes)

| Who | What |
|---|---|
| Core team | **Messages:** every new one gets an owner. Photo takedowns first, the same day. |
| Domain leads | **People:** answer whoever applied to your domain. The president and vice president catch what's left. |
| Events head | **Events:** next event ready and live, dates and room right. **Photos:** last event's album is up. |
| Tech | In Vercel under **Observability > Schedules > Cron Jobs**, last night's run is green. |

## Every month (tech)

- Save a backup outside Supabase: `node --env-file=.env.supabase scripts/backup.mjs`. Check it with `scripts/restore-check.mjs`. Put it in the chapter's private Drive and **delete last month's**. It holds everybody's details.
- Run `BASE=https://gfgkiit.in node scripts/check-links.mjs`.
- Look at the usage pages of Supabase and Vercel. The free limits to watch are 1 GB of files, 5 GB of downloads, and 300 mails a day.

## Event day

1. **The day before:** in **Scan passes**, check that the event is there and the phone's camera opens. Charge two phones. Test the hall's internet, because scanning needs it.
2. **At the door:** scan the code. Green is in. "Already" means that pass was used, so ask for a name. If someone has no code, find them by name on the event's RSVP list.
3. **No internet:** write names on paper and check them in later from the list.
4. **After:** photos within two days, certificates from the dashboard, and delete any list you downloaded.

## Mailing people

The site writes to **the chapter only**: a mail for each message from the contact page, and one summary in the morning when something happened. It doesn't mail students, because 300 mails a day is less than one full hall. So you do that:

- **An event:** open it in the dashboard and pick a tab, such as Going. The addresses under it are ready for Bcc.
- **Certificates:** the event under **Certificates** has a download with each person's own link.
- **Everything else:** **Downloads**, for the president and vice president. One Excel file with every list, or each list by itself. The First name column is there for a mail merge.
- **Always tell people yourself** when an event moves or is cancelled, when you invite them to an interview, and when results are out. The dashboard reminds you each time. It doesn't when a cancelled seat goes to the next person on the waitlist, so look at the event's Going tab before you send a reminder.

Delete a downloaded file when you're done. The site can't.

If the chapter ever pays for more mail, set `MAIL_PEOPLE=1` and a higher `MAIL_DAILY_LIMIT` in Vercel. Then the site sends passes, reminders, results and certificates by itself.

## Putting an event on the site

A new event is **hidden**: only the team sees it, and **Preview its page** shows it as visitors will. The **Live** switch in **Events**, in the list or on the event's own page, puts it on the site and opens its RSVPs at once.

- **An event for the whole chapter** goes live by the president's switch only. Nobody else has it.
- **A domain's own event** is switched by whoever runs that domain's events.
- **Switched off again**, it disappears from the site. That works until somebody books. After that, cancel it if it isn't happening.

**A seat is final.** Whoever books, comes: nobody can give a seat back on the site, and the form says so before they book. If someone writes to you with a good reason, free their seat on the event's page: **More > Cancel RSVP**. People on the waitlist can leave it themselves, and deleting an account still frees its seats.

## When something is wrong

**Mail stopped.** Nothing is lost: mail waits in a queue, and everyone sees their own pass on the site under `/me`. In Brevo look for:
- today's 300 are used up. It carries on tomorrow. If the site mails students too (`MAIL_PEOPLE=1`): reminders, certificates and the like stop at 200, so passes still get out, and the last 45 are kept for cancelled and moved events. If you cancel an event and some people can't be mailed in time, its page in the dashboard says how many and gives you their addresses
- a blocked address. **Security > Authorized IPs**, turn blocking off again
- the domain isn't authenticated any more. Someone changed the DNS. Compare it with step 5 of SETUP.md
- the key was deleted. Make a new one, put it in Vercel, redeploy

After 40 contact messages in a day, the team stops getting a mail for each. They're all in the dashboard's inbox.

After five refusals a mail isn't tried again. The nightly job's answer in the Vercel logs counts those as `gaveUp`.

**The site is slow, or every page has an error.** Open the Supabase dashboard. **If the project is paused**, press **Resume project** and wait a few minutes. The data is still there. Free projects pause after about a week with no activity, and Supabase sends a mail before it does. The nightly job normally prevents this, so find out why it stopped. A paused project can be brought back for a year, not longer.

**A page says "We tied ourselves in a knot" with a code.** Search the Vercel logs for that code. The free plan only keeps logs for an hour, so look soon. If it started with a new version, use Instant Rollback.

**Nobody can sign in.** Check that Supabase isn't paused, and that the address people use is in Supabase's Redirect URLs. If Google shows the error, look at the client in Google Cloud.

**A key leaked** (in a chat, a screenshot, on GitHub). Act within the hour. Deleting the message doesn't help.
1. Make a new key **before** you delete the old one. Put it in Vercel, redeploy, check that the site works, then delete the old key.
2. Where: Supabase secret key under **Settings > API Keys**. Database password under **Database settings** (the site is down until you've redeployed). Brevo under **SMTP & API**. Turnstile in the widget's settings. Google service account under **Keys**. `CRON_SECRET` is any new random text.
3. If it was the Supabase secret key or the database password, assume somebody could have read names and emails. Tell the president and the faculty coordinator the same day, and decide together who has to be told.

**Somebody asks what we have on them, or wants to be deleted.** With an account they delete it themselves at `/me`. If they only wrote to us, or can't sign in any more, somebody on the core team does it within a week and tells them it's done: delete their message in **Messages**, press **Remove details** beside their name on each event they booked, and **Delete** beside their name under **Certificates**. Do the event before the certificate, or the next Issue makes them a new one. The president or vice president removes their bills under **Money** and sponsor contacts under **Sponsors**.

**A photo has to be gone now.** Delete it in **Photos**. It leaves the album at once, but anyone who kept the picture's own address can open it for some hours more, because small copies are kept to make the site fast. If that's too long, also purge the project's CDN cache, images included, in Vercel. On a server of your own, delete the folder `.next/cache/images` and restart.

## Someone leaves

1. In **People**, mark them as alumni. That closes the dashboard for them straight away. If they're only stepping down, make them a member: they keep tasks and meetings and lose the rest.
2. If they had the chapter's Google password, or a login at Supabase, Vercel, Brevo, Cloudflare, GitHub or the domain: remove them there, change the password and check the recovery details.
3. If they had the keys on their laptop, make new ones, as if they had leaked.
4. Give their messages, tasks and sponsors to somebody else.

## Taking new members

An account isn't a membership. Any KIIT student can sign in and RSVP, and nothing else opens for them.

- **A few people you know:** in **People > Just accounts**, press **Let them apply**, and tell them to open `/join`. Or press **Add people** and they're members at once.
- **Anyone who wants to:** press **Open them to everyone** in **People**. Close it again when you have enough.
- **A proper round, with questions and interviews:** plan a drive in **Recruitment**. Leads read and score, and the president or vice president releases the results.

Whoever applies outside a drive is answered by the lead of the domain they picked, in **People**. The president and vice president can answer too. A lead can press **Undo** on their own answer for an hour.

## Who can open what

Every role has its own dashboard. In short: leads run their own domain, the core team runs events, messages and the site's words, Administration looks after the domains, and **sponsors, money, access and recruitment drives are for the president and vice president only**. Somebody who paid for something gives the bill to one of those two.

| Role | Rooms | Doesn't get |
|---|---|---|
| Member | Tasks, Meetings | Everything else |
| Admin | Tasks, Meetings, the Domains they're assigned | Events, people's applications, RSVPs, messages, money |
| Admin lead | Tasks, Meetings, every Domain. People and Recruitment, for whoever applies to Administration | Events, scanning, photos, certificates, messages, money |
| Domain lead | Events, Scan, Photos, Certificates, Tasks, Meetings, Domain, People, Recruitment, all for their own domain only | Other domains, messages, sponsors, money |
| Core team | Events, Scan, Photos, Certificates, Messages, Site content. Tasks and Meetings of the whole chapter | Applications, students' email addresses except on the RSVP lists of events, members' details, recruitment, domains, sponsors, money |
| Vice president | Everything but the handover | Changing a president, making a president or vice president |
| President | Everything | |

If you change who gets a room, change `src/lib/access.ts`, the rule in a new migration, and the expected list in `scripts/check-roles.mjs`. Then run that script: it opens every room as every role.

## Administration

Administration is the domain that looks after the other domains.

1. The president gives one person in it **Domain lead** access. That makes them the admin lead.
2. The admin lead opens **Domains**, picks a domain and presses **Assign them**, for one or two people from Administration.
3. An admin runs the tasks and meetings of the domains they were given, and sees in numbers how each one is doing. They don't see applications, RSVP lists, messages or money.
4. After a meeting, it shows up under **Meetings > Minutes to write**. Write them there, or attach one file: PDF or Word up to 2 MB, plain text up to 200 KB. **Save a draft** keeps it between the people who run that domain. **Add to the history** shows it to everyone the meeting was for.

A handover clears every assignment, so the new admin lead does step 2 again.

## The yearly handover

Do it with both presidents in the same room. It takes an hour.

1. The next president signs in once with their KIIT account and is a member. The site won't hand over to someone who hasn't.
2. Save a backup first. It replaces the one in Drive, so delete that one.
3. In **Handover**, pick the new president and tick who's leaving. Everyone who stays becomes a member again, and the new president hands out the roles, starting with the vice president and the admin lead.
4. Move the chapter's Google account: new password, new 2-step phone, new recovery people. Everything else hangs on this one.
5. Check that you can still get into: Supabase, Vercel, Brevo, Cloudflare, Google Cloud, GitHub and the domain. See when the domain runs out and who pays for it.
6. Make new keys if the old team had them on their own computers.
7. The new tech lead puts a small change live and rolls it back, while the old one watches.
8. Read this page together, and fix whatever has gone stale.

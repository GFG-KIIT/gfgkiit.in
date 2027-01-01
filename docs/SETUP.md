# Setting it up, step by step

**Before launch, ask a faculty member or someone in law to read the privacy page** (`/privacy`). It says what the site keeps and for how long, and India's data protection rules start applying to notice and consent around mid-May 2027. The page was written from the code by people who aren't lawyers. If they change a promise, somebody has to change the code to match.

This gets you from nothing to a test site at `new.gfgkiit.in`, then to the real address. Do it in order, because later steps need values from earlier ones. Set aside an afternoon. Waiting for DNS can add a day.

If you only want to see it online, do steps 1, 2, 3, 7 and 8, and come back for the rest. Steps 4, 5 and 6 can wait: until you do them, that part is simply off, and the site says so. Step 3 can't, because without it the sign-in button leads nowhere and nobody gets into the dashboard.

Checked against each company's own guide on 27 December 2026. They move buttons around, so every step links to the guide. Brevo's help pages couldn't be opened automatically, so step 5 comes from search results and Brevo's developer site: trust what's on your screen over what's written here.

**Keep a note of these as you go**, in the chapter's password manager and nowhere else. Not in WhatsApp, not in a shared doc.

| Name | Comes from step |
|---|---|
| `DATABASE_URL` | 2 |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | 2 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | 4 |
| `BREVO_API_KEY`, `MAIL_FROM` | 5 |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_KEY` | 6 |
| `CRON_SECRET`, `SITE_URL` | 7 |

## 1. One Google account that belongs to the chapter

Student sites usually die when the person with the password graduates. So nothing below is made with your own account.

1. Use the chapter's existing Google account, or make one. Don't use a KIIT student account, because those can be closed when someone leaves.
2. At [myaccount.google.com](https://myaccount.google.com) open **Security** and turn on **2-Step Verification**. Save the backup codes in the password manager.
3. Add recovery details that belong to two different people: you, and someone who stays longer than you.

**It worked if** the second person can get into the account without asking you for a code.

## 2. Supabase: the database, accounts and photos

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and sign up with the chapter account. Make an organization on the free plan.
2. **New project.** Name it `gfg-kiit`. For the region pick **South Asia (Mumbai)**. For the database password, generate a long one made of **letters and digits only**, because symbols break the address you'll build in a minute. Save it now. You can't see it again, only reset it.
3. Wait until the project is ready.

**The database address.** Click **Connect** at the top and find the **Transaction pooler** string ([guide](https://supabase.com/docs/guides/database/connecting-to-postgres)). It has port `6543` and looks like this:

```
postgresql://postgres.abcdefgh:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
```

Take that one and not "Direct connection", which doesn't work from most home and campus networks, or from Vercel. Put your password where it says so, square brackets included, and add `?sslmode=require` at the very end.

**Fill the database.** For this you need the code on your computer, and [Node](https://nodejs.org) 22 or newer. Open a terminal in the project folder and run `npm install` once.

Then, in the project folder, make a file called `.env.supabase` with one line. Git already ignores it.

```
DATABASE_URL="postgresql://postgres.abcdefgh:yourpassword@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require"
```

Then run these, one at a time:

```bash
node --env-file=.env.supabase scripts/db.mjs migrate
node --env-file=.env.supabase scripts/db.mjs seed
node --env-file=.env.supabase scripts/db.mjs president you@kiit.ac.in "Your Name"
node --env-file=.env.supabase scripts/db.mjs president gfg.cse@kiit.ac.in "GFG KIIT" "Chapter account"
```

- `migrate` builds the tables and the rules.
- `seed` copies in the real past events, albums, goals and company logos. Never the sample people.
- `president` makes you the first president. Use the KIIT address you'll sign in with.

These are the same as `npm run db migrate`, `npm run db seed` and `npm run db president`. Written the short way they talk to the test database on your own computer, so the `--env-file` part is what points them at Supabase.

**It worked if** `migrate` prints `applied` with the name of each file in `supabase/migrations`, `seed` prints `seeded` and a number of events, and in Supabase under **Table Editor** the `events` table has rows. If it hangs or says `ENOTFOUND`, you copied the wrong connection string. If it says the password is wrong, the brackets are probably still there. `Cannot find package` means `npm install` hasn't been run in this folder.

**The keys.** Open **Settings > API Keys** ([guide](https://supabase.com/docs/guides/api/api-keys)).

- The project address (`https://abcdefgh.supabase.co`) is `NEXT_PUBLIC_SUPABASE_URL`. It's also in the **Connect** window.
- The **publishable** key (`sb_publishable_…`) is `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Fine for anyone to see.
- A **secret** key (`sb_secret_…`) is `SUPABASE_SECRET_KEY`. It walks past every rule in the database. Treat it like the password.

**The four buckets.** Open **Storage** and press **New bucket** four times ([guide](https://supabase.com/docs/guides/storage/buckets/creating-buckets)). The names must match exactly.

| Name | Public? |
|---|---|
| `photos` | Public |
| `avatars` | Public |
| `bills` | **Private** |
| `minutes` | **Private** |

You don't need to add any policies. The nightly job makes a fifth one, `backups`, by itself. It must stay private.

**It worked if** the list shows `photos` and `avatars` marked public and `bills` and `minutes` not.

**One thing to leave alone:** in the API settings there's a list of "exposed schemas". Never add `app` to it.

## 3. Google sign-in

Google needs to know about the site, and Supabase needs to know about Google ([guide](https://supabase.com/docs/guides/auth/social-login/auth-google)).

**In Supabase first:** open **Authentication**, then **Providers** (it may be called **Sign In / Providers**), then **Google**. Copy the **Callback URL** it shows, which ends in `/auth/v1/callback`. Leave the tab open.

**In Google Cloud:**

1. Go to [console.cloud.google.com](https://console.cloud.google.com) with the chapter account. Make a project called `gfg-kiit`.
2. Search for **Google Auth Platform** and open it. Fill in **Branding**: app name `GFG KIIT`, and a support email.
3. **Audience:** choose **Internal**. The chapter account sits inside KIIT's own Google organization, so Google itself only lets KIIT accounts in, and nothing has to be published or reviewed. If you ever have to use a plain Gmail account instead, only External is offered: choose that, and press **Publish app** at the end. Our server turns away everything that isn't `kiit.ac.in` either way.
4. **Data Access:** you need `openid`, `userinfo.email` and `userinfo.profile`. Add nothing else. More would mean a long review by Google.
5. **Clients > Create client.** Type: **Web application**. Under **Authorized redirect URIs** paste the Callback URL from Supabase. This is Supabase's address, not gfgkiit.in, and it doesn't change when the site moves.
6. Copy the **Client ID** and **Client secret**.
7. Google may show the secret only once, so keep that window open until it's saved in Supabase.

**Back in Supabase:**

8. Paste the Client ID and secret into the Google provider, turn it on and save.
9. Still under providers, open **Email** and turn it **off**. Google is then the only way to make an account.
10. Open **Authentication > URL Configuration** ([guide](https://supabase.com/docs/guides/auth/redirect-urls)). Set **Site URL** to `https://new.gfgkiit.in`. Under **Redirect URLs** add `https://new.gfgkiit.in/auth/callback` and `https://gfgkiit.in/auth/callback`. For trying it on your own computer, also add `http://localhost:3000/auth/callback`.

**It worked if** the Google provider shows as enabled. You'll try it for real in step 8.

If KIIT accounts later get a message like "Access blocked: your institution's admin needs to review", KIIT's IT team has to allow the app. KIITKatalog already has KIIT sign-in, so ask whoever set that up what they did.

## 4. Turnstile: keeping bots out

1. Make a Cloudflare account at [dash.cloudflare.com](https://dash.cloudflare.com) with the chapter account. You don't have to move the domain there.
2. Open **Turnstile** and press **Add widget** ([guide](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/)).
3. Name it `gfg-kiit`. Under hostnames add `gfgkiit.in` and `new.gfgkiit.in`. Mode: **Managed**. If it asks for a region, pick **Rest of World**. Press **Create**.
4. Copy the site key (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`) and the secret key (`TURNSTILE_SECRET_KEY`).

Set both or neither. With only one, the check stays off.

**It worked if**, once the site is up, the contact page shows a small Cloudflare box above the send button.

## 5. Brevo: mail

You need to be able to edit the DNS records of `gfgkiit.in`. Find out who has that login before you start.

1. Make an account at [brevo.com](https://www.brevo.com) with the chapter account. The free plan sends 300 mails a day.
2. In the account menu open **Senders, Domains & Dedicated IPs > Domains** and add `gfgkiit.in` ([guide](https://help.brevo.com/hc/en-us/articles/12163873383186)).
3. Choose to add the records yourself. Brevo shows you a few. Copy each one exactly into the domain's DNS settings:
   - a **Brevo code** (TXT), which proves the domain is ours
   - the **DKIM** records, which sign our mail so it doesn't look forged
   - a **DMARC** record (TXT, named `_dmarc`). A domain may only have **one**. If there's one already, keep it and don't add a second.
4. **SPF:** Brevo doesn't ask for it on the free plan's shared servers, because DKIM does the job. If its screen does show you an SPF record, remember that a domain may only have one of those too. Add Brevo's `include:` to the existing `v=spf1 …` line instead of making a second line.
5. Press the button to check the records. DNS can take from a few minutes to a day.
6. Add a sender, such as `hello@gfgkiit.in`. Then `MAIL_FROM` is `GFG KIIT <hello@gfgkiit.in>`. Replies go to the chapter's KIIT address, so this mailbox doesn't have to exist.
7. In the account menu open **SMTP & API > API keys** and make a key. Choose **Restricted**, set **Transactional email** to **All** and leave the rest on **None**: that is all the site uses. It's `BREVO_API_KEY`. You see it once. **The key runs out after a year, and also after 90 days without a single mail**, which a summer break can do. If mails stop, make a new one and put it in Vercel.
8. **Don't skip this:** in the account menu open **Security > Authorized IPs** and turn off blocking of unknown addresses for API keys ([guide](https://developers.brevo.com/docs/ip-security)). Vercel sends from a different address each time. With blocking on, mail works for a few weeks and then stops by itself.

The site uses this to write to the chapter only. Leave `MAIL_PEOPLE` empty: RUNBOOK.md says why, and how you mail students yourselves.

`MAIL_TEAM` says where contact messages go. Leave it out to use the address on the site.

**It worked if** the domain shows as authenticated in Brevo.

## 6. Google Sheets: a copy of the RSVPs

Skip this if nobody wants the sheet. The dashboard has the same list and a download button.

1. In Google Cloud, in the same `gfg-kiit` project, open **APIs & Services > Library**, find **Google Sheets API** and press **Enable**.
2. Open **IAM & Admin > Service Accounts > Create service account** ([guide](https://developers.google.com/workspace/guides/create-credentials)). Call it `sheets`. Skip the roles, it doesn't need any.
3. Open it, then **Keys > Add key > Create new key > JSON**. A file downloads. If Google says keys are disabled by a policy, the project sits inside an organization that forbids them. Make the project outside it.
4. From that file, `client_email` is `GOOGLE_SERVICE_ACCOUNT_EMAIL`, and `private_key` is `GOOGLE_SERVICE_ACCOUNT_KEY`. Copy the whole key, from `-----BEGIN` to `-----END PRIVATE KEY-----` with the `\n` bits in it. Then delete the file.

**For each event that wants a sheet:** make an empty Google Sheet, **Share** it with the service account's address as **Editor**, and paste the sheet's address into the event in the dashboard. Share it only with people who need it: it's a list of names and emails. The site fills a tab called `RSVPs`. Anything typed in that tab gets written over, so keep your own notes in another tab.

**It worked if** an RSVP shows up in the `RSVPs` tab within a minute.

## 7. Vercel: putting it online

**Ask first.** Vercel's free plan is for [personal, non-commercial use](https://vercel.com/docs/plans/hobby). A student chapter with sponsors may not count. Write to Vercel from the account and keep the answer. If it's a no, a paid seat is $20 a month, or the site moves to a host whose free plan allows it.

1. Put the code in a private GitHub repository the chapter owns.
2. At [vercel.com/new](https://vercel.com/new), signed in with the chapter account, import it. If the repository isn't listed, give the Vercel app access to it on GitHub ([why that happens](https://vercel.com/docs/git/vercel-for-github#missing-git-repository)). If Vercel says the free plan can't use a private repository that belongs to an organization, move the repository to the chapter's own GitHub account. **Make this a new project.** Don't touch the one that runs the current gfgkiit.in.
3. Before you press Deploy, open **Environment Variables**. You can paste many lines at once into the **Key** box ([guide](https://vercel.com/docs/environment-variables)). For **Production** add:

```
SITE_URL=https://new.gfgkiit.in
DATABASE_URL=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=
BREVO_API_KEY=
MAIL_FROM=
GOOGLE_SERVICE_ACCOUNT_EMAIL=
GOOGLE_SERVICE_ACCOUNT_KEY=
CRON_SECRET=
```

   - `CRON_SECRET` is any long random text, letters and digits only. This makes one: `openssl rand -hex 32`
   - Mark the secrets as **Secret**: `DATABASE_URL`, `SUPABASE_SECRET_KEY`, `TURNSTILE_SECRET_KEY`, `BREVO_API_KEY`, `GOOGLE_SERVICE_ACCOUNT_KEY` and `CRON_SECRET`.
   - Don't add `DEV_SIGN_IN`. Don't add `SITE_LIVE` yet.
   - Add them to **Production** only. Preview copies would otherwise use the real database.
   - Optional: `ERROR_WEBHOOK_URL`, a Discord or Slack webhook address. You then get a short message when something breaks on the server, at most one a minute for the same error.
4. Press **Deploy**.
5. In **Settings > Functions > Function Regions** pick **Mumbai (bom1)**, next to the database ([guide](https://vercel.com/docs/functions/configuring-functions/region)). Otherwise every page asks Mumbai a question from America. Then redeploy: **Deployments > ⋯ > Redeploy**.

**Whenever you change one of these values, redeploy.** Until then nothing changes.

**The nightly job** is already in `vercel.json`. It sends waiting mail and reminders, clears old RSVPs, fills the sheets, saves a backup, and keeps Supabase awake. On the free plan it runs once a day, some time between 9 and 10 in the morning our time. You'll find it under **Observability > Schedules > Cron Jobs** ([guide](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs)).

**It worked if** the `.vercel.app` address opens the site, and running this in a terminal gives back a line of JSON without the word `failed` in it:

```bash
curl -H "Authorization: Bearer YOUR_CRON_SECRET" https://YOUR-PROJECT.vercel.app/api/cron/nightly
```

`{"error":"Not allowed"}` means the secret doesn't match. After it has run once, Supabase storage has a `backups` bucket with a file in it.

## 8. The test address, new.gfgkiit.in

1. In the new Vercel project open **Settings > Domains > Add Existing** and enter `new.gfgkiit.in` ([guide](https://vercel.com/docs/domains/working-with-domains/add-a-domain)).
2. Vercel shows a **CNAME** record. Add it where the domain's DNS is managed. If it also shows a **TXT** record called `_vercel`, add that too: it proves the domain is ours, because gfgkiit.in is already used by the old project.
3. Wait until Vercel shows the domain as ready.

Now go through it like a stranger. All of these should be true before anybody else gets the link.

- [ ] `https://new.gfgkiit.in` opens with a padlock, on your phone too.
- [ ] **Sign in** with your KIIT account lands you on your pass. Once you are president, signing in opens the dashboard instead. If you land on the wrong address, look at the Redirect URLs in step 3.
- [ ] Signing in with a normal Gmail account is refused.
- [ ] A message from the contact page shows up under **Messages** in the dashboard, and arrives as mail. Check spam as well.
- [ ] Make an event called "Test" with 1 seat, and switch it live. RSVP from two accounts. The first gets a seat and the second the waitlist.
- [ ] Open the pass on one phone and scan it at `/dashboard/scan` with another.
- [ ] Upload a photo to an album, and take it down again.
- [ ] Cancel the test event.
- [ ] `/robots.txt` says `Disallow: /`. Search engines stay out while you test.
- [ ] `BASE=https://new.gfgkiit.in node scripts/check-links.mjs` ends with `0 broken`.

Let the core team use it for a week.

## 9. The switch to gfgkiit.in

Pick a quiet evening, not the week of an event.

**Before:**

- [ ] Real people are in, and the footer no longer mentions samples.
- [ ] The president has read the first month and the answers on `/about` (`src/content/about.ts`). The timetable is gone, because there isn't one.
- [ ] Somebody has read the privacy page (see the top of this file).
- [ ] Vercel has answered about the free plan.
- [ ] You wrote down the old project's `.vercel.app` address and checked that it still opens. That's your way back.
- [ ] You took a photo of the domain's DNS records as they are now.

**Then:**

1. In the **old** Vercel project, open **Settings > Domains** and remove `gfgkiit.in` and `www.gfgkiit.in`. Don't delete the project. From here until step 3 the address is down.
2. In the **new** project add both, and let `www` redirect to `gfgkiit.in`.
3. Compare the DNS records with what Vercel shows, and change only the ones it asks for. **Don't touch the Brevo records or anything called MX.**
4. In the new project change `SITE_URL` to `https://gfgkiit.in` and add `SITE_LIVE=1`. **Redeploy.** `SITE_LIVE` lets search engines in and takes the "still being built" note away.
5. In Supabase, change **Site URL** to `https://gfgkiit.in`.
6. Leave `new.gfgkiit.in` in place, but set it to redirect to `gfgkiit.in`. Bot checks and sign-in only work on the address in `SITE_URL`.

**It worked if:**

- [ ] Signing in, and sending a message, still work on `gfgkiit.in`.
- [ ] `gfgkiit.in/team` goes to members, `/gallery` to memories and `/alumni` to the medals.
- [ ] `/robots.txt` now names a sitemap.
- [ ] A link sent on WhatsApp shows the picture with the metal logo.
- [ ] `BASE=https://gfgkiit.in node scripts/check-links.mjs` ends with `0 broken`.

Afterwards add the site to [Google Search Console](https://search.google.com/search-console) and give it `https://gfgkiit.in/sitemap.xml`.

## Going back

**A new version broke something, and the one before was fine.** In Vercel open the project and press **Instant Rollback** ([guide](https://vercel.com/docs/instant-rollback)). It takes seconds. The free plan can only go back one version. Afterwards new versions stop going live by themselves, until you press **Manage** on the same tile and promote one.

**The whole new site has to go.** Remove `gfgkiit.in` from the new project and add it to the old one again. DNS stays as it is if both show the same records. What people sent through the new site stays safe in Supabase. Keep the old project for at least a month after the switch.

**Data was deleted by mistake.** Don't try things out on the live database. The last 30 nightly backups are in the `backups` bucket. Download the newest good one and check that it opens with `node scripts/restore-check.mjs file.json.gz --keep`. That loads it into a separate database on your own computer (set that up first, it's the Docker line in [the README](../README.md)), where you can look things up and put back what's missing.

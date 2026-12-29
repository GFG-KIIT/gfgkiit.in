# GFG KIIT

The website and dashboard of the GeeksforGeeks student chapter at KIIT, Bhubaneswar. Next.js 16, React 19, Postgres on Supabase.

| If you want to | Read |
|---|---|
| Put it online, or connect mail, sign-in and so on | [docs/SETUP.md](docs/SETUP.md) |
| Look after it once it's online | [docs/RUNBOOK.md](docs/RUNBOOK.md) |
| Know how it should look and sound | [DESIGN.md](DESIGN.md) |
| Build a dashboard screen | [src/components/dash/README.md](src/components/dash/README.md) |

## Run it on your computer

You need Node 22 or newer. Docker is for the database.

```bash
npm install
cp .env.example .env.local
docker run -d --name gfgkiit-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=gfgkiit -p 127.0.0.1:54329:5432 postgres:17-alpine
npm run db migrate
npm run db seed
npm run db test-people
npm run dev
```

Open [localhost:3000](http://localhost:3000). To sign in, go to `/sign-in` and type one of the test addresses that `test-people` printed, such as `test-president-web@kiit.ac.in`. That shortcut needs `DEV_SIGN_IN=1` and a database on the same computer, and works under `npm run dev`. To try a production build with it, on your own computer only, run `DEV_SIGN_IN=even-in-production npx next start -H 127.0.0.1`. Because it believes any address, the dev server answers only this computer. To open it on your phone, on a wifi you trust, run `npx next dev`. Mail isn't sent: it lands in `.local-files/mail`. Next time, `docker start gfgkiit-db` and `npm run dev` are enough.

Without a database the public pages still work, from the files in `src/content`, and the forms say that nothing is saved.

## Where things are

| | |
|---|---|
| `src/app/(site)` | The public pages |
| `src/app/dashboard` | The dashboard |
| `src/content` | Everything that is in the code and not the database: domains, texts, the seed for events and albums, sample people |
| `src/lib/content-db.ts`, `src/lib/content.ts` | How pages read content. Nothing else reads `src/content` |
| `supabase/migrations` | The tables, and **who may do what**. The database decides that, not the screens |
| `src/lib/env.ts` | Which services are connected |
| `src/lib/headers.ts` | What a page may load, and from where. A new outside service has to be added here or the browser blocks it |

## Changing things

- **Events, albums, people, goals, alumni:** in the dashboard. No code.
- **Domains:** `src/content/domains.ts`. Each has its own metal shape in `src/components/metal/shapes.ts`.
- **The database:** add a new file to `supabase/migrations`. Never edit one that has already run.
- **What we store about people:** change `src/app/(site)/privacy/page.tsx` in the same commit.
- **Never** put invented events, numbers, quotes or people on the site as if they were real.

## Checks

```bash
npm run typecheck && npm run lint
node scripts/check-db.mjs                 # tries to break the database rules
BASE=http://localhost:3000 CRON_SECRET=x node scripts/check-lists.mjs  # downloads every list and reads the morning mail
BASE=http://localhost:3000 node scripts/check-roles.mjs  # opens every room as every role, after any change to who may do what
node scripts/check-links.mjs              # broken links and missing anchors, with the site running
BASE=http://localhost:3000 node scripts/check-site.mjs   # every page: layout, keyboard, no JavaScript, no WebGL
BASE=http://localhost:3000 node scripts/phone.mjs plain /    # scrolls like a thumb on a slow phone, next to a bare page: lost frames, jumps, work per frame
BASE=http://localhost:3000 node scripts/first.mjs /          # how soon a page shows on a slow phone and line
BASE=http://localhost:3000 node scripts/check-flows.mjs  # joins, books, cancels, scans, certifies and leaves, in a real browser
```

After changing a metal shape, a domain or the history figure, film them again for phones: `node scripts/stills.mjs` (a name such as `film-mark`, `wheel` or `story` films only that; several can run side by side).

`SITE_LIVE=1` opens the site to search engines. Until then every page asks them to stay out.

Fonts, logos and photos that came from somewhere else are listed in [THIRD_PARTY.md](THIRD_PARTY.md).

# ourkhatm

**Complete the Qur’an, together.** Share one link with your family or friends, split the 30 juz between you, and finish a khatm as a group, in Ramadan or any time of year. No sign-up, nothing to install.

Built for the BuildGood Ramadan Buildathon (December 2026).

![ourkhatm home screen](teaser/1-home.png)

## What it does

- **Start a circle** with a name and a finish date: the 27th night, Eid, a week, a month, or any day on a calendar that shows the Hijri date under each day.
- **Share one link.** Add your people and the juz are split between them automatically, or let everyone pick their own. If someone hasn’t joined by the deadline, their juz go to the readers who have.
- **Read in the app**, verse by verse with an English translation or page by page in the 15-line Madinah mushaf layout, set in the KFGQPC Hafs font. Light, sepia and night themes, an immersive mode, and a progress line with pages left.
- **Follow along live:** a 30-tile grid, milestone medals at a quarter, half and three quarters, an activity feed, and gentle nudges.
- **Finish together:** the last juz opens a celebration with a closing dua and a shareable khatm card image.
- **No accounts.** Each device gets an anonymous identity; a recovery code moves your circles to a new phone.
- **Installable** to the home screen as a web app.

## Stack

- [Next.js 16](https://nextjs.org) (App Router, React 19, TypeScript) and Tailwind CSS v4
- [Supabase](https://supabase.com): Postgres with row-level security, anonymous auth, realtime updates, and RPC functions for claiming and completing juz without double claims (`supabase/migrations`)
- [Quran Foundation API](https://api-docs.quran.foundation) for all Qur’an text, word layout and translation, fetched server-side so the client secret never reaches the browser
- [Motion](https://motion.dev) for animation
- Deployed on Cloudflare Workers with [OpenNext](https://opennext.js.org/cloudflare)

## Running it locally

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

You need a Supabase project (apply the SQL in `supabase/migrations`, and enable anonymous sign-ins) and Quran Foundation API credentials. `SUPABASE_SERVICE_ROLE_KEY` and `QF_CLIENT_SECRET` are server-only.

Other scripts: `npm run typecheck`, `npm run lint`, `npm run build`, and `npm run cf:deploy` to deploy to Cloudflare.

## Sources and credits

- Qur’an text, word-by-word page layout and the Sahih International translation come from the Quran Foundation API. The app never generates or alters Qur’an text.
- The Qur’an is set in **KFGQPC Hafs** from the King Fahd Glorious Qur’an Printing Complex, served unmodified as its licence requires.
- The closing dua on the celebration screen is awaiting review by a scholar before launch.

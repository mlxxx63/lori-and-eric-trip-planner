# Lori & Eric’s trip

![The skylines of Budapest and Vienna printed in white on indigo cloth](src/app/opengraph-image.jpg)

A trip planner for one trip: Budapest, Vienna and Prague, from Halifax, around early March or early July 2027. Pick the day you leave and the whole trip unrolls as a line of days. Then fill in each day from what is really on, or with ideas of your own.

It is made to be easy on a laptop and a phone: large type that can go larger, plain words, big buttons, and an undo for everything.

- **Our days**: a timeline of every day, with concerts, markets, sights, food and day trips that suit that date and city
- **Flights**: real tickets for two that we priced, and a link to today’s prices for your dates
- **Stays**: which neighbourhoods suit, what they cost, and searches for apartments and hotels with your dates filled in
- **Good to know**: trains, airports, the border, money, tipping, a few words of each language, and a checklist
- **Ask a question**: a helper that knows the plan and can add its suggestions to it
- **Take it with you**: a link or a code for another phone, a calendar file, and a version to print. It also opens without a signal.

## Before you give it away

Open [`src/config.ts`](src/config.ts) and sign the card.

Photos for the card go in `public/photos/` as `together.webp`, `times-square.webp` and `lunch.webp`. That folder is not in the repo, so deploy with `vercel deploy --prod` from a computer that has it. A build without the photos simply shows the card without them.

## Run it

You need Node 22 or newer.

```sh
npm install
npm run dev
```

Everything works from here except the two parts below. Copy `.env.example` to `.env.local` to switch them on.

### The helper

It answers with a DeepSeek model through [OpenRouter](https://openrouter.ai). Make a new key only for this site, give that key a **$10 credit limit** on OpenRouter, and set it as `OPENROUTER_API_KEY`. The site also stops by itself once the key has spent `CHAT_BUDGET_USD`. A typical answer costs a small fraction of a cent.

To try it without a key, run `node scripts/mock-openrouter.mjs`. The two settings it needs are at the top of that file.

### The same trip on more than one phone

Without a database, a trip lives in the browser that made it, and sharing sends a copy. With one, both phones show the same trip and changes turn up within seconds, even if both of you were editing without a signal.

1. In your Supabase project, open the SQL editor and run [`supabase/migrations/20261224000000_trip_planner.sql`](supabase/migrations/20261224000000_trip_planner.sql). It only adds things named `trip_planner_`, so it can share a project with something else.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, then build again.

Nobody signs in. A trip opens with its own long random code, so the link is the key: only send it to people you trust.

## Put it online

It is a standard Next.js app, so [Vercel](https://vercel.com) runs it as is. Add the settings above under Settings, Environment Variables, and deploy again.

## Where the facts come from

Events, places, prices, flights and travel advice were looked up on 23 December 2026 and live as plain JSON in [`src/data`](src/data), each with its source. Prices are estimates for two people in Canadian dollars. Anything the organisers had not announced yet is marked “Date not confirmed yet”. Weather is a ten-year average from [Open-Meteo](https://open-meteo.com), rebuilt with `node scripts/build-climate.mjs`.

Photos come from Wikimedia Commons under free licences. Each one is credited on the site’s “Photos and sources” page.

## Checks

```sh
npm run typecheck
npm test
```

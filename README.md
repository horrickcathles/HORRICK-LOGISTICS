# Horrick Logistics

Fleet management for trucking companies — Tanzania first. Track trucks, drivers, trips, fuel and expenses, and see the profit of every truck and every trip.

**Stack:** Next.js 15 · TypeScript · Tailwind CSS · Supabase (database + login) · Vercel (hosting)

## What's in it

- **Executive Overview:** revenue, operating expenses, operating profit and margin, fuel, six-month trend, fleet status and utilisation, per-km economics, profit by truck and route, alerts and recent activity, for any period (today → custom range), filterable by truck
- **Fleet** with full vehicle profiles (VIN, ownership, odometer, insurance / road licence / inspection expiry), archive instead of delete
- **Trips** with HL-2026-0001 references, customers, expected arrival, cargo weight and an 8-stage status workflow
- **Customers**, **Invoices & Payments** (invoice from trips, partial payments, overdue tracking, printable invoices, foreign currency with exchange rate)
- **Maintenance & Repairs** with reminders; each record's cost flows into expenses once, automatically
- **Drivers, Fuel & Expenses** with 13 cost categories and station/vendor
- **Team & roles** (owner, admin, finance, operations, driver, viewer), invitations, and a database-level **activity log**
- Company sign-up and login; each company only ever sees its own data (Row Level Security)
- **Dispatch board**: assign trucks and drivers with suggestions that show their reasons; see who's on the road and what drivers report
- **Driver app** (`/driver`, English and Kiswahili): today's trip, Start → Arrived → Delivered with photo, fuel and costs with receipt photos, problem reports, works offline; drivers never see prices or other drivers
- **Horrick AI**: speak or type; it reads your real data and prepares changes that you confirm (logged for review); drivers can report by voice
- **Daily briefing** on the overview, **alerts** (bell + page), **driver cost approvals**, and **customer tracking links** (no login, no prices)
- **Horrick Global Intelligence** (`/intelligence`): logistics news from named publishers and East African sites (source, date and link on every item), industry leader profiles, exchange rates, weather on your routes, and a learning centre with "Explain this to me". Free public sources, fetched once for all users and cached; no keys needed except Horrick AI's
- Light and dark themes, ⌘K command palette, mobile layout

Every figure is calculated by one engine (`src/lib/metrics.ts`) with written definitions and tests. See **[docs/ROADMAP.md](docs/ROADMAP.md)** for what's next.

## Develop

```
npm run dev        # local app
npm test           # metrics & period tests
npm run test:db    # runs the SQL migrations on an in-memory Postgres and checks security & money rules
npm run typecheck && npm run lint && npm run build
```

## Set up

1. **Database:** in Supabase, open **SQL Editor → New query**, paste everything from `supabase/schema.sql`, click **Run**.
   Then do the same with each file in `supabase/migrations/`, in order (`002_…`, `003_…`). Each is safe to re-run.
   Migration 003 also creates the private `field-photos` storage bucket for delivery and receipt photos.
2. **Keys:** in Supabase, open **Project Settings → API**. Copy the Project URL and the `anon` `public` key.
3. **Hosting:** in Vercel, import this repository, add the two keys as environment variables
   (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`), and deploy.
4. **Login redirects:** in Supabase, open **Authentication → URL Configuration** and set the Site URL to your Vercel address.
5. **Horrick AI (optional):** add `ANTHROPIC_API_KEY` in Vercel (server-only, never `NEXT_PUBLIC_`), then redeploy. Without it, everything else works and the AI button says it isn't switched on.
6. **Drivers:** on Drivers & Staff, add the driver's email and tap **Invite to app**, then send them the message (WhatsApp button). When they create an account with that email they land in the driver app with their trips.

To run it on your own computer instead: copy `.env.example` to `.env.local`, fill in the keys, then `npm install` and `npm run dev`.

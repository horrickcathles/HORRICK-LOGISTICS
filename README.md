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
   Then do the same with each file in `supabase/migrations/`, in order (`002_…`). Each is safe to re-run.
2. **Keys:** in Supabase, open **Project Settings → API**. Copy the Project URL and the `anon` `public` key.
3. **Hosting:** in Vercel, import this repository, add the two keys as environment variables
   (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`), and deploy.
4. **Login redirects:** in Supabase, open **Authentication → URL Configuration** and set the Site URL to your Vercel address.

To run it on your own computer instead: copy `.env.example` to `.env.local`, fill in the keys, then `npm install` and `npm run dev`.

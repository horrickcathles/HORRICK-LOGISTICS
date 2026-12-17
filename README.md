# Horrick Logistics

Fleet management for trucking companies — Tanzania first. Track trucks, drivers, trips, fuel and expenses, and see the profit of every truck and every trip.

**Stack:** Next.js 15 · TypeScript · Tailwind CSS · Supabase (database + login) · Vercel (hosting)

## What's in version 1

- Company sign-up and login (each company only ever sees its own data)
- Dashboard: this month's earnings, costs, profit, trucks on the road, profit by truck, licence renewal alerts
- Trucks: fleet list with revenue, costs and profit per truck
- Drivers: contacts, licence expiry warnings, who is on the road
- Trips: route, truck, driver, client, cargo, price, costs and profit per trip
- Fuel & expenses: fuel (with litres), tolls, repairs, salary, permits — linked to trucks and trips

## Coming next

Maintenance schedules · reports and exports · team members and roles · AI insights · driver mobile app

## Set up

1. **Database:** in Supabase, open **SQL Editor → New query**, paste everything from `supabase/schema.sql`, click **Run**.
2. **Keys:** in Supabase, open **Project Settings → API**. Copy the Project URL and the `anon` `public` key.
3. **Hosting:** in Vercel, import this repository, add the two keys as environment variables
   (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`), and deploy.
4. **Login redirects:** in Supabase, open **Authentication → URL Configuration** and set the Site URL to your Vercel address.

To run it on your own computer instead: copy `.env.example` to `.env.local`, fill in the keys, then `npm install` and `npm run dev`.

# Horrick Logistics: development roadmap

The plan for turning Horrick Logistics into an AI-powered logistics operating system and global logistics intelligence platform, starting in Tanzania and East Africa. It follows the six phases of the master product brief.

Ground rules: no fake data, no fake integrations, no destructive database changes without approval, every metric has a written definition and a test, and a feature is only "done" when its real workflow works.

## Audit against the master brief (19 Dec 2026)

**Working before this round:** company sign-up and login, roles and invitations, Row Level Security per company and role, audit log, fleet with vehicle profiles, trips with references and an 8-stage workflow, drivers, customers, fuel and expenses, maintenance (cost flows into expenses once), invoices and payments with foreign currency, Executive Overview with a tested metrics engine, ⌘K palette, light/dark themes, 6 interface languages (partly translated), and Horrick AI (text and voice) merged on 18 Dec.

**New problems found:**

| # | Problem | Impact | Fixed in |
|---|---------|--------|----------|
| 9 | Users with the driver role could read every money table: trip prices, expenses, invoices, customers and other drivers' details | Broke the brief's driver-privacy rule | Phase 3 ✅ (migration 003) |
| 10 | Drivers had no way to use the app (read-only) | Updates only by phone calls; no proof of delivery | Phase 3 ✅ driver app |
| 11 | Horrick AI saved changes the moment it understood them, with no record | A misheard voice command could save a wrong amount or plate | Phase 3 ✅ prepare → confirm, AI action log |
| 12 | No dispatch board, no alerts, no way for customers to follow a shipment | Dispatch done by memory and phone | Phase 3 ✅ |

Earlier fixes (1–8: row limits, monthly totals, time zone, truck profit attribution, role self-promotion, cross-company links, invitations, permanent deletes) are recorded in git history and the Phase 1 and 2 notes below.

## Phase 1: Foundation ✅

Design system, app shell with all modules (unfinished ones marked *Soon* / *Setup*), command palette, metrics engine with written definitions and cent-exact money, period engine in East Africa Time, Executive Overview, data-integrity fixes.

## Phase 2: Core operations

- [x] Roles `owner / admin / finance / operations / driver / viewer`, invitations, audit log, archive instead of delete (migration 002)
- [x] Fleet profiles, trips with references and statuses, customers, maintenance, invoices and payments
- [x] **Dispatch board** (`/dispatch`): trips that need a truck or driver, with suggestions that show their reasons (free on the dates, capacity, where the last trip ended, route experience, usual driver of the truck, papers and licence valid); trips on the road with the driver's last update; trucks and drivers free now
- [x] **Driver app** (`/driver`), see Phase 3 table below
- [x] **Driver cost approvals** on Fuel & Expenses: fuel and other costs drivers send wait for approval, then become one expense with the receipt photo
- [ ] Financial intelligence: P&L statement, cash flow (invoiced vs collected vs spent), year-over-year
- [ ] Fuel intelligence: km/litre from odometer readings (drivers now send them), anomaly alerts that show the underlying records
- [ ] Driver performance page (Horrick AI can already answer it), documents and compliance uploads with expiry alerts
- [ ] Reports centre: CSV, PDF, printable

## Phase 3: AI intelligence and the driver app

| Done | What |
|---|---|
| ✅ | **Driver app**: mobile-first, English and Kiswahili. Today's trip with route, truck, cargo and office instructions (never prices); Start → I've arrived → Delivered with signed-note photo and receiver; fuel and costs with receipt photo and odometer; problem reports (breakdown, tyre, accident, police, border, weather, fuel, medical); location updates and delays; call or WhatsApp the office; works offline and sends when the connection returns (each update has an id so a retry is saved once); photos shrunk to ~300 KB |
| ✅ | **Horrick AI v2**: every change it prepares is stored in `ai_actions`, shown with Confirm / Cancel, and only carried out after the person confirms (by tap or by saying "yes" / "ndiyo"); what runs is exactly what was logged and can't be edited; role re-checked at confirm time; owners and admins can review all AI actions |
| ✅ | Horrick AI tools for managers: business summary for any period, daily briefing, trucks, drivers, trips, unpaid invoices, driver performance, pending driver costs, open a page; prepare: log expense, create trip, assign truck/driver, change status, approve/reject a driver cost |
| ✅ | Horrick AI for drivers: speak ("Nimefika Morogoro, gari linahitaji tairi") → location update + tyre problem, prepared for one-tap confirmation |
| ✅ | **Daily briefing** on the Executive Overview: today's numbers, "Do these first" (driver problems, trips leaving without a truck or driver, delays, expired papers, overdue invoices, costs to approve), each with the reason; Listen button reads it aloud; with an API key, a 2–3 sentence Horrick AI summary written only from those facts (cached, so refreshing costs nothing) |
| ✅ | **Alerts**: bell with unread count and `/notifications`; drivers' starts, deliveries, problems and costs alert the right roles |
| ✅ | **Customer tracking links** (`/track/…`): route, status, dates and the driver's last checkpoint; no prices, no login; share by copy or WhatsApp from Trips |
| ⬜ | Read receipts and delivery notes from photos with Horrick AI (needs the API key) |
| ⬜ | Predictive insights (maintenance, fuel anomalies, cash-flow forecast): only once there is enough history, labelled as forecasts with their confidence and data |

## Phase 4: Real-time connectivity

- [x] In-app notifications
- [ ] Maps and route planning (Mapbox or Google Maps, after checking Tanzania coverage and cost)
- [ ] Live GPS: only from a real tracker or telematics feed; stale positions will be shown as stale
- [x] Weather forecasts on active routes (Phase 5 → Route weather)
- [ ] Email, SMS and WhatsApp alerts (need accounts, see below)

## Phase 5: Horrick Global Intelligence (`/intelligence`)

- [x] **News** from The Loadstar, Splash247, gCaptain and Supply Chain Dive, plus Tanzanian and East African news sites found through the GDELT Project's open index. Fetched once for everyone and refreshed hourly; every item shows its publisher, date and link; nothing older than 30 days; sources that fail are shown as failing, never filled in. Filters by region (Tanzania, East Africa, Africa, Global) and topic; relevance set by visible keyword rules
- [x] With an API key: "What could matter for your business", where Horrick AI restates up to four headlines and adds a clearly marked interpretation (cached)
- [x] **Industry leaders**: 15 profiles (DHL, Maersk, DP World, MSC, CMA CGM, Kuehne+Nagel, DSV, FedEx, UPS, Amazon, Uber Freight, TPA, KPA, Transnet, TAZARA) with headquarters, activities and official site only; latest developments are dated articles that name them
- [x] **Markets**: exchange rates against the company currency (ExchangeRate-API, once a day, attributed, labelled "not bank rates"). Fuel prices (link to EWURA), freight indices, port congestion and commodities are shown as *not connected* until a real source exists
- [x] **Route weather**: MET Norway forecasts for the cities on trips moving or leaving within 3 days, plus the main hubs; heavy rain, thunderstorm and strong-wind flags worded as forecasts (CC BY 4.0, credited)
- [x] **Learn**: 11 plain-language lessons at three levels, and **Explain this to me** (Horrick AI, cached, needs the key)
- [x] Horrick AI answers industry and currency questions from these dated sources and names the publisher and date; "From the industry" headlines on the daily briefing
- [ ] Follow a company and get an alert when it is in the news
- [ ] Infrastructure map (ports, borders, corridors), opportunity radar (public tenders), more African publishers (each one checked before it is added)

## Phase 6: Commercial expansion

- [x] First step of the customer portal: tracking links
- [ ] Customer logins, subscription plans (Starter / Growth / Enterprise) with plan-based features and usage tracking, onboarding, full translation

## Needs external setup (never shown as working until it really works)

| What | Needed for | What to do |
|---|---|---|
| **Run migration 003** | Driver app, approvals, alerts, AI saving changes, tracking links, photos | Supabase → SQL Editor → paste `supabase/migrations/003_phase3_drivers_dispatch_alerts.sql` → Run. Safe while the app is live |
| **Anthropic API key** | Horrick AI, briefing summary, news reading, Explain this to me | Vercel → Settings → Environment Variables → `ANTHROPIC_API_KEY` (server only), then redeploy. Optional: `ANTHROPIC_MODEL`, `ANTHROPIC_FAST_MODEL` |
| Weather contact (optional) | MET Norway asks apps to identify themselves | Once horricklogistics.com is live, set `WEATHER_CONTACT=https://horricklogistics.com` in Vercel |
| Live tracking | Truck positions | A GPS / telematics provider with an API |
| Email alerts | Alerts by email | A sending service (e.g. Resend) and a verified domain |
| SMS | Alerts by text | An SMS gateway (e.g. Africa's Talking, Beem) |
| WhatsApp | Automatic WhatsApp messages | A WhatsApp Business API account (Meta). Until then, share buttons open WhatsApp with the message ready |
| Mobile money / cards | Subscription and invoice payments | A payment provider (e.g. Selcom, Flutterwave) |

## How work is verified

`npm run typecheck` · `npm run lint` · `npm test` (metrics, periods, dispatch suggestions, briefing, feed reader, news tagging, weather maths) · `npm run test:db` (runs every migration on an in-memory Postgres and checks security, money and driver rules) · `npm run build` · screenshots of new screens on phone and desktop before a phase is called done.

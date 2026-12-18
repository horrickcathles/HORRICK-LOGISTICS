# Horrick Logistics: development roadmap

The plan for turning v1 into an AI-powered logistics operating system for trucking companies, starting in Tanzania and East Africa.
Ground rules: no fake data, no fake integrations, no destructive database changes without approval, and every metric has a written definition and a test.

## Where v1 stood (audit, 18 Dec 2026)

**Working:** company sign-up and login, Row Level Security per company, trucks, drivers, trips, fuel & expenses, profit per truck and per trip.

**Problems found:**

| # | Problem | Impact | Fixed in |
|---|---------|--------|----------|
| 1 | Supabase returns max 1,000 rows per query; totals were summed from truncated lists | Wrong revenue/profit once a company passes 1,000 expenses | Phase 1 ✅ |
| 2 | "Spent this month" on Fuel & expenses only looked at the latest 300 rows | Wrong monthly total for busy fleets | Phase 1 ✅ |
| 3 | "Today" was computed in UTC on the server | Trips delivered after 21:00 EAT dated to the wrong day | Phase 1 ✅ |
| 4 | Expenses linked to a trip but not a truck didn't count toward that truck's profit | Truck profit overstated | Phase 1 ✅ |
| 5 | Profile policy lets a user update their own `role` | Privilege escalation once roles exist | Phase 2 |
| 6 | Foreign keys don't check company: a trip can reference another company's truck/driver id | Cross-tenant data linkage | Phase 2 |
| 7 | Every sign-up creates a new company; no invitations | Owners can't add staff | Phase 2 |
| 8 | Deletes are permanent; no audit log | No recovery, no accountability | Phase 2 |

## Phase 1 — Foundation & Executive Overview ✅ (no database changes)

- [x] Design system: navy/blue tokens, Inter, light + dark themes, cards, tables, pills, badges, buttons, skeletons, empty and error states
- [x] App shell: all 17 modules in grouped navigation, unfinished ones visibly marked *Soon* / *Setup* and not clickable
- [x] ⌘K / Ctrl+K command palette (navigate, create, switch views and theme), mobile drawer
- [x] Metrics engine (`src/lib/metrics.ts`) with written definitions, cent-exact money, 26 unit tests
- [x] Period engine (`src/lib/period.ts`): today, week, month, last month, quarter, year, custom; comparison with previous period; East Africa Time
- [x] Executive Overview: revenue, expenses, operating profit & margin, fuel, 6-month trend chart with hover + table view, fleet status, utilisation, trip counts, average duration, revenue/cost/profit per km, profit by truck, expense breakdown, most profitable routes, on the road, licence alerts, recent activity, truck filter
- [x] Metrics that need data we don't collect yet (on-time %, delayed trips, outstanding payments) are shown as locked with the reason, never estimated
- [x] Fixed audit problems 1–4; Fleet, Trips, Drivers, Fuel & Expenses restyled

## Phase 2 — Data model, security & money (needs your approval: database migration)

One additive migration (`supabase/migrations/002_…sql`), reviewed before it runs. No columns or rows deleted.

- [ ] **Security:** roles `owner / admin / finance / operations / driver`; users can no longer change their own role; composite foreign keys so every link stays inside one company; server-side permission checks in every action
- [ ] **Team:** invite members by email into an existing company; company profile & settings page
- [ ] **Audit log** table + triggers for create / update / archive on business records
- [ ] **Archive instead of delete** for trucks, drivers, trips (with undo)
- [ ] **Customers & contracts** table; trips link to a customer
- [ ] **Trips:** reference numbers (HL-2026-0001), expected arrival, actual departure/arrival, cargo weight, expanded statuses (draft → scheduled → assigned → ready → in transit → delayed → completed / cancelled). Unlocks on-time % and delayed trips
- [ ] **Vehicle profile:** VIN/chassis, engine, acquisition date & cost, odometer, insurance / road licence / inspection expiry
- [ ] **Maintenance:** service records, parts, labour, workshop, reminders by date and km
- [ ] **Invoices & payments:** invoices from trips, partial payments, balances, due dates, overdue. Unlocks outstanding payments
- [ ] **Currency:** amounts stored with currency + exchange rate on the transaction date (TZS first; USD, AED ready). Rates entered by the user or a named source — never invented
- [ ] Move heavy aggregation into SQL views / RPCs for speed at scale

## Phase 3 — Operations depth

- [ ] Dispatch board (assign truck + driver, readiness checks, status workflow)
- [ ] Proof-of-delivery uploads (Supabase Storage), documents & compliance with expiry alerts
- [ ] Fuel intelligence: km/litre from odometer, per-vehicle efficiency, anomaly alerts that show the underlying records
- [ ] Driver performance (trips, on-time %, km, fuel efficiency, incidents)
- [ ] In-app notification centre + preferences
- [ ] Reports centre: CSV, PDF, printable; filters by date, truck, driver, customer
- [ ] Configurable table columns, pagination, global search across records

## Phase 4 — AI Intelligence (needs an AI API key)

- [ ] Server-side assistant that answers questions ("which truck lost money last month?") by calling the metrics engine with tools, scoped by RLS to the signed-in company
- [ ] Every numeric answer shows its period and data source; forecasts are labelled as forecasts and only offered with enough history
- [ ] Weekly summary and monthly executive report

## Needs external setup (will not be shown as working until it really works)

| Integration | What's needed |
|---|---|
| Live tracking | A GPS/telematics provider with an API (e.g. the trackers already fitted to your trucks) |
| AI assistant | An Anthropic API key stored as a server-only Vercel environment variable |
| Email alerts | A sending service (e.g. Resend) + verified domain |
| SMS | An SMS gateway account (e.g. Africa's Talking, Beem) |
| WhatsApp | A WhatsApp Business API account (Meta) |
| Mobile money / card payments | Payment provider account (e.g. Selcom, Flutterwave) |

## How work is verified

`npm run typecheck` · `npm run lint` · `npm test` (metrics & periods) · `npm run build` · rendered screenshots in light, dark and mobile before each phase is called done.

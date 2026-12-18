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
| 5 | Profile policy lets a user update their own `role` | Privilege escalation once roles exist | Phase 2 ✅ |
| 6 | Foreign keys don't check company: a trip can reference another company's truck/driver id | Cross-tenant data linkage | Phase 2 ✅ |
| 7 | Every sign-up creates a new company; no invitations | Owners can't add staff | Phase 2 ✅ |
| 8 | Deletes are permanent; no audit log | No recovery, no accountability | Phase 2 ✅ |

## Phase 1 — Foundation & Executive Overview ✅ (no database changes)

- [x] Design system: navy/blue tokens, Inter, light + dark themes, cards, tables, pills, badges, buttons, skeletons, empty and error states
- [x] App shell: all 17 modules in grouped navigation, unfinished ones visibly marked *Soon* / *Setup* and not clickable
- [x] ⌘K / Ctrl+K command palette (navigate, create, switch views and theme), mobile drawer
- [x] Metrics engine (`src/lib/metrics.ts`) with written definitions, cent-exact money, 26 unit tests
- [x] Period engine (`src/lib/period.ts`): today, week, month, last month, quarter, year, custom; comparison with previous period; East Africa Time
- [x] Executive Overview: revenue, expenses, operating profit & margin, fuel, 6-month trend chart with hover + table view, fleet status, utilisation, trip counts, average duration, revenue/cost/profit per km, profit by truck, expense breakdown, most profitable routes, on the road, licence alerts, recent activity, truck filter
- [x] Metrics that need data we don't collect yet (on-time %, delayed trips, outstanding payments) are shown as locked with the reason, never estimated
- [x] Fixed audit problems 1–4; Fleet, Trips, Drivers, Fuel & Expenses restyled

## Phase 2 — Data model, security & money ✅ (migration `002`)

- [x] **Security:** roles `owner / admin / finance / operations / driver / viewer`; users can't change their own role; only owners grant owner; a company always keeps an owner; links between records can't cross companies; server-side role checks in every action plus Row Level Security per role
- [x] **Team:** invitations by email (they sign up and land in your company); role changes; remove members
- [x] **Audit log:** every create / change / delete recorded by the database, visible to owners & admins
- [x] **Archive instead of delete** for trucks, drivers, customers (restore any time)
- [x] **Customers** with TIN, terms, revenue and amount owed; existing free-text clients converted automatically
- [x] **Trips:** HL-YYYY-NNNN references (existing trips numbered), customer, expected arrival, actual departure, cargo weight, statuses Draft → Scheduled → Assigned → Ready → In transit → Delayed → Completed / Cancelled. Unlocked on-time % and delayed trips
- [x] **Vehicle profiles:** VIN, engine, type, ownership, acquisition, odometer, service interval, insurance / road licence / inspection expiry, lifetime P&L, cost breakdown, service history
- [x] **Maintenance:** services, repairs, breakdowns, tyres; reminders by date and km; cost becomes one expense automatically (never double-counted)
- [x] **Invoices & payments:** invoice from trips + extra lines, INV-YYYY-NNNN numbers, partial payments, overdue, void, printable / PDF, TZS + foreign currency with a user-entered rate. Unlocked outstanding payments
- [x] Expenses: 13 categories (fuel, allowances, repairs, tyres, insurance, licences, tolls, parking, loading, salary, permits, admin, other), station / vendor, odometer
- [x] 36 database tests (`npm run test:db`) + 30 metrics tests

## Phase 3 — Operations depth

- [ ] Financial Intelligence: P&L statement, cash flow (invoiced vs collected vs spent), year-over-year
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

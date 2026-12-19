import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const R = new URL("../", import.meta.url).pathname;
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓", m); } else { fail++; console.log("  ✗", m); } };
async function throws(sql, params, m, match) {
  try { await db.query(sql, params); ok(false, m + " (no error)"); }
  catch (e) { ok(!match || e.message.includes(match), m + " → " + e.message.slice(0, 80)); }
}

// Supabase stand-ins
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  create role authenticated nologin;
  create role anon nologin;
`);
await db.exec(readFileSync(R + "schema.sql", "utf8"));

// v1 data: company A (owner Asha) with a trip using free-text client; company B (owner Ben)
const A = "11111111-1111-1111-1111-111111111111", B = "22222222-2222-2222-2222-222222222222";
await db.query(`insert into auth.users (id,email,raw_user_meta_data) values ($1,'asha@a.tz','{"company_name":"Alpha Haulage","full_name":"Asha"}'),($2,'ben@b.tz','{"company_name":"Beta Freight","full_name":"Ben"}')`, [A, B]);
const as = async (uid) => { await db.exec(`reset role; select set_config('app.uid','${uid}',false); set role authenticated;`); };
const su = async () => { await db.exec(`reset role;`); };
await db.exec(`grant usage on schema public, auth to authenticated; grant all on all tables in schema public to authenticated; grant execute on all functions in schema public, auth to authenticated;`);
const compA = (await db.query(`select company_id from profiles where id=$1`, [A])).rows[0].company_id;

await as(A);
const tA = (await db.query(`insert into trucks (plate_number) values ('T 100 AAA') returning id`)).rows[0].id;
const trip1 = (await db.query(`insert into trips (truck_id, origin, destination, revenue, client_name, start_date) values ($1,'Dar','Mbeya',5000000,'Dangote ','2026-11-02') returning id`, [tA])).rows[0].id;
await db.query(`insert into trips (truck_id, origin, destination, revenue, client_name, start_date) values ($1,'Dar','Tunduma',6000000,'dangote','2026-12-02')`, [tA]);
await as(B);
const tB = (await db.query(`insert into trucks (plate_number) values ('T 900 BBB') returning id`)).rows[0].id;

// ── Run migration (as superuser, like the SQL editor), twice to prove re-runnable
await su();
console.log("migration:");
await db.exec(readFileSync(R + "migrations/002_phase2_operations_money_security.sql", "utf8"));
ok(true, "applies on v1 data");
await db.exec(readFileSync(R + "migrations/002_phase2_operations_money_security.sql", "utf8"));
ok(true, "re-runs without error");
await db.exec(`grant all on all tables in schema public to authenticated; grant execute on all functions in schema public to authenticated;`);

let r = await db.query(`select reference, customer_id from trips order by start_date`);
ok(r.rows[0].reference === "HL-2026-0001" && r.rows[1].reference === "HL-2026-0002", "existing trips got references " + r.rows.map(x => x.reference));
ok(r.rows[0].customer_id && r.rows[0].customer_id === r.rows[1].customer_id, "free-text clients 'Dangote ' / 'dangote' became one customer");
ok((await db.query(`select count(*)::int n from profiles where email is not null`)).rows[0].n === 2, "profile emails backfilled");

console.log("security:");
await as(A);
ok((await db.query(`select * from trucks`)).rows.length === 1, "A sees only its own trucks");
await throws(`insert into trips (truck_id, origin, destination) values ($1,'Dar','Moro')`, [tB], "A cannot link B's truck to a trip", "does not belong");
await throws(`insert into expenses (truck_id, category, amount) values ($1,'fuel',100)`, [tB], "A cannot log an expense on B's truck", "does not belong");
await throws(`insert into trucks (company_id, plate_number) values ($1,'X')`, [(await (async()=>{await su(); const c=(await db.query(`select company_id from profiles where id=$1`,[B])).rows[0].company_id; await as(A); return c;})())], "A cannot insert rows into B's company");

// invite a finance user and an operations user into A
await db.query(`insert into invitations (email, role) values ('Fatma@A.tz','finance'),('omari@a.tz','operations')`);
await su();
const F = "33333333-3333-3333-3333-333333333333", O = "44444444-4444-4444-4444-444444444444", S = "55555555-5555-5555-5555-555555555555";
await db.query(`insert into auth.users (id,email,raw_user_meta_data) values ($1,'fatma@a.tz','{"full_name":"Fatma"}'),($2,'omari@a.tz','{}'),($3,'stranger@x.tz','{"company_name":"Gamma"}')`, [F, O, S]);
r = await db.query(`select id, company_id, role from profiles where id in ($1,$2,$3) order by id`, [F, O, S]);
ok(r.rows[0].company_id === compA && r.rows[0].role === "finance", "invited email joins company A as finance (case-insensitive)");
ok(r.rows[1].company_id === compA && r.rows[1].role === "operations", "second invite joins as operations");
ok(r.rows[2].company_id !== compA && r.rows[2].role === "owner", "uninvited sign-up gets its own company as owner");

await as(F);
await throws(`update profiles set role='owner' where id=$1`, [F], "finance user cannot promote themself", "Only an owner or admin");
ok((await db.query(`update profiles set full_name='Fatma J' where id=$1 returning id`, [F])).rows.length === 1, "user can still edit own name");
await throws(`insert into trucks (plate_number) values ('T 2')`, [], "finance cannot add trucks (RLS)", "row-level security");
await as(O);
ok((await db.query(`insert into trucks (plate_number) values ('T 300 OPS') returning id`)).rows.length === 1, "operations can add trucks");
const custA = (await db.query(`select id from customers limit 1`)).rows[0].id;
await throws(`insert into invoices (customer_id) values ($1)`, [custA], "operations cannot create invoices (RLS)", "row-level security");
await as(A);
ok((await db.query(`update profiles set role='admin' where id=$1 returning role`, [O])).rows[0].role === "admin", "owner can promote operations → admin");
await as(O);
await throws(`update profiles set role='owner' where id=$1`, [F], "admin cannot grant owner", "Only an owner");
await as(A);
await throws(`update profiles set role='admin' where id=$1`, [A], "last owner cannot demote themself", "at least one owner");

console.log("maintenance → expense:");
const m = (await db.query(`insert into maintenance_records (truck_id, kind, description, parts_cost, labour_cost, service_date) values ($1,'service','10k service',300000,120000,'2026-12-05') returning id, expense_id`, [tA])).rows[0];
let e = (await db.query(`select amount::numeric, category, truck_id from expenses where id=$1`, [m.expense_id])).rows[0];
ok(m.expense_id && Number(e.amount) === 420000 && e.category === "repairs", "creates one repairs expense of 420,000");
await db.query(`update maintenance_records set labour_cost=200000, kind='tyres' where id=$1`, [m.id]);
e = (await db.query(`select amount::numeric, category from expenses where id=$1`, [m.expense_id])).rows[0];
ok(Number(e.amount) === 500000 && e.category === "tyres", "editing it updates the same expense (no double count)");
await db.query(`delete from maintenance_records where id=$1`, [m.id]);
ok((await db.query(`select count(*)::int n from expenses where id=$1`, [m.expense_id])).rows[0].n === 0, "deleting it removes its expense");

console.log("invoices & payments:");
const cust = (await db.query(`select id from customers limit 1`)).rows[0].id;
const inv = (await db.query(`insert into invoices (customer_id, issue_date, due_date) values ($1,'2026-11-05','2026-11-30') returning id, number`, [cust])).rows[0];
ok(inv.number === "INV-2026-0001", "invoice numbered " + inv.number);
await db.query(`insert into invoice_items (invoice_id, trip_id, description, amount) values ($1,$2,'Dar–Mbeya',5000000),($1,null,'Offloading',250000)`, [inv.id, trip1]);
await db.query(`insert into payments (invoice_id, amount, paid_on, method) values ($1,2000000,'2026-11-20','bank')`, [inv.id]);
let s = (await db.query(`select total::numeric, paid::numeric, balance::numeric, state from invoice_summary where id=$1`, [inv.id])).rows[0];
ok(Number(s.total) === 5250000 && Number(s.paid) === 2000000 && Number(s.balance) === 3250000, "total 5,250,000 · paid 2,000,000 · balance 3,250,000");
ok(s.state === "overdue", "past due date with balance → overdue");
await db.query(`insert into payments (invoice_id, amount) values ($1,3250000)`, [inv.id]);
ok((await db.query(`select state from invoice_summary where id=$1`, [inv.id])).rows[0].state === "paid", "fully paid → paid");
await throws(`insert into invoices (customer_id, currency) values ($1,'USD')`, [cust], "USD invoice without exchange rate is refused", "exchange rate");
ok((await db.query(`insert into invoices (customer_id, currency, fx_rate) values ($1,'USD',2650) returning number`, [cust])).rows[0].number === "INV-2026-0002", "USD invoice with a rate is accepted");
await as(B);
ok((await db.query(`select * from invoice_summary`)).rows.length === 0, "company B cannot see A's invoices through the view");

await as(A);
r = (await db.query(`select create_invoice($1,'2026-12-01','2026-12-31','TZS',null,null,$2::jsonb) id`, [cust, JSON.stringify([{trip_id: trip1, description: "Trip", amount: 100}, {description: "Extra", amount: 50}])])).rows[0];
ok((await db.query(`select total::numeric t from invoice_summary where id=$1`, [r.id])).rows[0].t == 150, "create_invoice saves invoice + lines together");
const before = (await db.query(`select count(*)::int n from invoices`)).rows[0].n;
await throws(`select create_invoice($1,'2026-12-01','2026-12-31','TZS',null,null,$2::jsonb)`, [cust, JSON.stringify([{description: "Bad", amount: -5}])], "a bad line rolls back the whole invoice", "");
ok((await db.query(`select count(*)::int n from invoices`)).rows[0].n === before, "no half-saved invoice left behind");

console.log("audit:");
await as(A);
r = await db.query(`select action, table_name, summary from audit_log order by id`);
ok(r.rows.some(x => x.table_name === "maintenance_records" && x.action === "delete"), "deletes are logged");
ok(r.rows.some(x => x.table_name === "profiles" && x.action === "update"), "role changes are logged");
await as(F);
ok((await db.query(`select * from audit_log`)).rows.length === 0, "finance user cannot read the audit log");


// ════════════════════════ Migration 003: driver app, approvals, alerts, AI log, tracking ════════════════════════
await su();
console.log("migration 003:");
const M3 = readFileSync(R + "migrations/003_phase3_drivers_dispatch_alerts.sql", "utf8");
await db.exec(M3);
ok(true, "applies on phase-2 data");
// Supabase grants new tables to the app roles when they're created; the re-run then applies the migration's own revokes.
await db.exec(`grant all on all tables in schema public to authenticated; grant execute on all functions in schema public to authenticated; grant usage on schema public to anon;`);
await db.exec(M3);
ok(true, "re-runs without error");
ok((await db.query(`select count(*)::int n from trips where tracking_token is null or length(tracking_token) < 32`)).rows[0].n === 0, "every existing trip got a tracking token");
ok((await db.query(`select private.company_today($1) d`, [compA])).rows[0].d instanceof Date, "company_today works in the company's time zone");

// Owner A sets up two drivers (one with the email the driver will sign up with) and trips for them
await as(A);
const dJuma = (await db.query(`insert into drivers (full_name, email, phone) values ('Juma','Juma@A.tz','+255700000001') returning id`)).rows[0].id;
const dAli = (await db.query(`insert into drivers (full_name) values ('Ali') returning id`)).rows[0].id;
const cust3 = (await db.query(`select id from customers limit 1`)).rows[0].id;
const tripJ = (await db.query(`insert into trips (truck_id, driver_id, customer_id, origin, destination, revenue, status, start_date, driver_instructions) values ($1,$2,$3,'Dar es Salaam','Mwanza',9000000,'assigned',current_date,'Call Mr Said at the gate') returning id, tracking_token`, [tA, dJuma, cust3])).rows[0];
const tripAli = (await db.query(`insert into trips (truck_id, driver_id, origin, destination, revenue, status) values ($1,$2,'Dar es Salaam','Arusha',7000000,'assigned') returning id`, [tA, dAli])).rows[0].id;
await db.query(`insert into invitations (email, role) values ('juma@a.tz','driver')`);

await su();
const J = "66666666-6666-6666-6666-666666666666", J2 = "77777777-7777-7777-7777-777777777777";
await db.query(`insert into auth.users (id,email,raw_user_meta_data) values ($1,'juma@a.tz','{"full_name":"Juma"}')`, [J]);
ok((await db.query(`select user_id from drivers where id=$1`, [dJuma])).rows[0].user_id === J, "driver who signs up with the invited email is linked to their driver record");

console.log("driver privacy:");
await as(J);
ok((await db.query(`select my_driver_id() id`)).rows[0].id === dJuma, "my_driver_id() finds the driver");
for (const t of ["trips", "expenses", "customers", "invoices", "invoice_items", "payments", "trucks", "maintenance_records", "invoice_summary", "trip_events", "expense_submissions"]) {
  ok((await db.query(`select * from ${t}`)).rows.length === 0, `driver cannot read ${t}`);
}
r = await db.query(`select id from drivers`);
ok(r.rows.length === 1 && r.rows[0].id === dJuma, "driver sees only their own driver record");
ok((await db.query(`select id from profiles`)).rows.length === 1, "driver sees only their own profile");
r = await db.query(`select * from driver_trips()`);
ok(r.rows.length === 1 && r.rows[0].id === tripJ.id, "driver_trips() returns only their own trip");
ok(!("revenue" in r.rows[0]) && r.rows[0].instructions === "Call Mr Said at the gate" && r.rows[0].plate_number === "T 100 AAA", "…with instructions and plate, without the price");
await throws(`select driver_trip_action($1,'start')`, [tripAli], "driver cannot act on someone else's trip", "not assigned to you");
ok((await db.query(`update trips set status='delivered' where id=$1 returning id`, [tripJ.id])).rows.length === 0, "driver cannot update trips directly (0 rows changed)");

console.log("driver actions:");
const c1 = "aaaaaaaa-0000-0000-0000-000000000001";
ok((await db.query(`select driver_trip_action($1,'start',null,null,120500,null,$2) s`, [tripJ.id, c1])).rows[0].s === "in_transit", "start → in transit");
ok((await db.query(`select driver_trip_action($1,'start',null,null,120500,null,$2) s`, [tripJ.id, c1])).rows[0].s === "in_transit", "same offline retry is accepted once (no error, no duplicate)");
await throws(`select driver_trip_action($1,'start')`, [tripJ.id], "a trip can't be started twice", "already started");
await throws(`select driver_trip_action($1,'deliver',null,null,null,'other-company/x/y.jpg')`, [tripJ.id], "photo from outside the driver's folder is refused", "does not belong");
await db.query(`select driver_trip_action($1,'location','Waiting at weighbridge','Morogoro')`, [tripJ.id]);
await db.query(`select driver_report_problem($1,'tyre','Rear tyre needs replacement','Morogoro')`, [tripJ.id]);
await throws(`select driver_report_problem($1,'aliens','x')`, [tripJ.id], "unknown problem type is refused", "Unknown problem");
const sub1 = (await db.query(`select driver_submit_expense($1,'fuel',450000,150,120900,'Puma Morogoro','Full tank',$2::text,$3) id`, [tripJ.id, `${compA}/${J}/receipt1.jpg`, "aaaaaaaa-0000-0000-0000-000000000002"])).rows[0].id;
ok(!!sub1, "driver submits fuel with a receipt photo");
ok((await db.query(`select driver_submit_expense($1,'fuel',450000,150,null,null,null,null,$2) id`, [tripJ.id, "aaaaaaaa-0000-0000-0000-000000000002"])).rows[0].id === sub1, "resending the same offline submission returns the same record");
const sub2 = (await db.query(`select driver_submit_expense(null,'parking',5000) id`)).rows[0].id;
await throws(`select driver_submit_expense(null,'fuel',0)`, [], "zero amount is refused", "amount");
ok((await db.query(`select driver_trip_action($1,'deliver','Received by Said',null,121300,$2::text) s`, [tripJ.id, `${compA}/${J}/pod1.jpg`])).rows[0].s === "delivered", "deliver with photo → completed");
r = (await db.query(`select * from driver_my_submissions()`)).rows;
ok(r.length === 2 && r.every((x) => x.status === "pending"), "driver sees their own submissions as pending");
ok((await db.query(`select * from driver_my_events()`)).rows.length === 4, "driver sees their own updates");
await throws(`select review_expense_submission($1,true)`, [sub1], "driver cannot approve their own expense", "can't approve");
await throws(`select private.add_notification($1,'x','info','spam',null,null,null)`, [compA], "the notification helper can't be called from the app", "");

await su();
r = (await db.query(`select status, end_date, actual_departure, pod_received from trips where id=$1`, [tripJ.id])).rows[0];
ok(r.status === "delivered" && r.end_date && r.actual_departure && r.pod_received === true, "trip now delivered with dates and proof of delivery");
ok(Number((await db.query(`select odometer_km from trucks where id=$1`, [tA])).rows[0].odometer_km) === 121300, "truck odometer follows the driver's readings");
ok((await db.query(`select count(*)::int n from expenses where amount = 450000`)).rows[0].n === 0, "submitted fuel does not count until approved");

console.log("approvals & alerts:");
await as(F);
r = (await db.query(`select title, kind from notifications order by created_at`)).rows;
ok(r.length === 2 && r.every((x) => x.kind === "expense_submitted"), "finance sees only expense submissions (" + r.length + ")");
const exp1 = (await db.query(`select review_expense_submission($1,true,'OK') id`, [sub1])).rows[0].id;
e = (await db.query(`select amount::numeric, litres::numeric, category, trip_id, truck_id, receipt_path, notes from expenses where id=$1`, [exp1])).rows[0];
ok(Number(e.amount) === 450000 && e.trip_id === tripJ.id && e.truck_id === tA && e.receipt_path && e.notes.includes("Juma"), "approval creates one real expense on the right trip and truck, with the receipt");
await throws(`select review_expense_submission($1,true)`, [sub1], "it can't be approved twice", "already approved");
ok((await db.query(`select review_expense_submission($1,false,'No receipt') id`, [sub2])).rows[0].id === null, "rejecting creates no expense");
await as(A);
r = (await db.query(`select kind, severity from notifications`)).rows;
ok(r.some((x) => x.kind === "trip_started") && r.some((x) => x.kind === "problem_tyre" && x.severity === "warning") && r.some((x) => x.kind === "expense_submitted"), "owner sees trip, problem and expense alerts");
const nid = (await db.query(`select id from notifications limit 1`)).rows[0].id;
await db.query(`insert into notification_reads (notification_id) values ($1)`, [nid]);
ok((await db.query(`select count(*)::int n from notification_reads`)).rows[0].n === 1, "a user can mark an alert as read");
ok((await db.query(`select count(*)::int n from trip_events where trip_id=$1`, [tripJ.id])).rows[0].n === 4, "owner sees the trip's timeline");
const probId = (await db.query(`select id from trip_events where kind='problem'`)).rows[0].id;
await db.query(`select resolve_trip_event($1)`, [probId]);
ok((await db.query(`select resolved_at from trip_events where id=$1`, [probId])).rows[0].resolved_at !== null, "manager can mark a problem resolved");
await as(J);
ok((await db.query(`select * from notifications`)).rows.length === 0, "drivers don't receive the company's alerts");
await as(B);
ok((await db.query(`select * from notifications`)).rows.length === 0 && (await db.query(`select * from trip_events`)).rows.length === 0, "company B sees none of A's alerts or events");

console.log("driver linked after sign-up:");
await su();
await db.query(`insert into invitations (company_id, email, role) values ($1,'neema@a.tz','driver')`, [compA]);
await db.query(`insert into auth.users (id,email,raw_user_meta_data) values ($1,'neema@a.tz','{}')`, [J2]);
await as(A);
const dNeema = (await db.query(`insert into drivers (full_name, email) values ('Neema','neema@a.tz') returning id, user_id`)).rows[0];
ok(dNeema.user_id === J2, "a driver record added after the login exists is linked straight away");

console.log("Horrick AI action log:");
await as(O);
const act = (await db.query(`insert into ai_actions (request, tool, input, summary) values ('log fuel','log_expense','{"amount":1}','Log fuel') returning id`)).rows[0].id;
await throws(`insert into ai_actions (tool, status) values ('x','done')`, [], "an action can't be logged as already done", "row-level security");
await throws(`update ai_actions set input='{"amount":999999}' where id=$1`, [act], "a proposed change can't be edited before confirming", "permission denied");
ok((await db.query(`update ai_actions set status='cancelled' where id=$1 returning status`, [act])).rows[0].status === "cancelled", "…but it can be confirmed or cancelled");
await as(F);
ok((await db.query(`select * from ai_actions`)).rows.length === 0, "other members can't see someone's AI actions");
await as(A);
ok((await db.query(`select * from ai_actions where id=$1`, [act])).rows.length === 1, "owner can review AI actions");

console.log("customer tracking link:");
await db.exec(`reset role; select set_config('app.uid','',false); set role anon;`);
r = (await db.query(`select * from public_trip_status($1)`, [tripJ.tracking_token])).rows;
ok(r.length === 1 && r[0].status === "delivered" && r[0].destination === "Mwanza" && !("revenue" in r[0]) && r[0].last_kind === "delivered", "anyone with the link sees status and route, not money");
ok((await db.query(`select * from public_trip_status('not-a-real-token-at-all-123')`)).rows.length === 0, "a wrong token shows nothing");
ok((await db.query(`select * from public_trip_status('')`)).rows.length === 0, "an empty token shows nothing");
await throws(`select * from trips`, [], "the public role cannot read trips", "");
await su();

console.log("migration 004 (documents):");
const M4 = readFileSync(R + "migrations/004_documents_and_cargo.sql", "utf8");
await db.exec(M4);
await db.exec(`grant all on all tables in schema public to authenticated;`);
await db.exec(M4);
ok(true, "applies and re-runs without error");
await as(A);
await db.query(`update trucks set insurance_expiry='2026-06-30' where id=$1`, [tA]);
await db.query(`insert into documents (subject, truck_id, kind, number, expires_on) values ('truck',$1,'insurance','POL-1','2027-06-30')`, [tA]);
ok(String((await db.query(`select insurance_expiry::text d from trucks where id=$1`, [tA])).rows[0].d) === "2027-06-30", "a newer insurance moves the truck's insurance date forward");
await db.query(`insert into documents (subject, truck_id, kind, expires_on) values ('truck',$1,'insurance','2025-01-01')`, [tA]);
ok(String((await db.query(`select insurance_expiry::text d from trucks where id=$1`, [tA])).rows[0].d) === "2027-06-30", "an older document never moves the date back");
await db.query(`insert into documents (subject, driver_id, kind, expires_on) values ('driver',$1,'driving_licence','2030-01-01')`, [dAli]);
ok(String((await db.query(`select license_expiry::text d from drivers where id=$1`, [dAli])).rows[0].d) === "2030-01-01", "a driving licence document updates the driver's licence date");
await throws(`insert into documents (subject, truck_id, kind) values ('truck',$1,'permit')`, [tB], "a document can't point at another company's truck", "does not belong");
await throws(`insert into documents (subject, kind) values ('truck','permit')`, [], "a truck document needs a truck", "check");
await throws(`insert into documents (subject, kind, issued_on, expires_on) values ('company','permit','2026-05-01','2026-01-01')`, [], "expiry can't be before issue", "check");
await as(B);
ok((await db.query(`select * from documents`)).rows.length === 0, "another company sees none of the documents");
await as(J);
ok((await db.query(`select * from documents`)).rows.length === 0, "drivers cannot read documents");
await throws(`insert into documents (subject, kind) values ('company','contract')`, [], "drivers cannot add documents", "row-level security");
await su();

console.log("tanker cargo checks:");
await as(A);
await db.query(`insert into cargo_measurements (trip_id, stage, product, litres, document_no) values ($1,'loaded','diesel',30000,'LN-1')`, [tripJ.id]);
await as(J);
const cc = "cccccccc-0000-0000-0000-000000000001";
ok((await db.query(`select driver_cargo_record($1,'delivered',29700,null,null,null,'S1,S2',true,'DN-9',null,'diesel',$2) r`, [tripJ.id, cc])).rows[0].r === "saved", "driver records litres delivered");
ok((await db.query(`select driver_cargo_record($1,'delivered',29700,null,null,null,'S1,S2',true,'DN-9',null,'diesel',$2) r`, [tripJ.id, cc])).rows[0].r === "saved", "…an offline retry is saved once");
await throws(`select driver_cargo_record($1,'loaded',30000)`, [tripAli], "a driver can't record litres on someone else's trip", "not assigned to you");
await throws(`select driver_cargo_record($1,'loaded',30000)`, [tripJ.id], "litres loaded can't be added after delivery", "already been delivered");
ok((await db.query(`select * from cargo_measurements`)).rows.length === 0, "drivers can't read the measurements table");
ok((await db.query(`select * from driver_my_cargo()`)).rows.length === 2, "…but see what was recorded on their own trip");
await throws(`insert into cargo_measurements (trip_id, stage, litres) values ($1,'delivered',1)`, [tripJ.id], "drivers can't write the table directly", "row-level security");
await as(A);
ok((await db.query(`select count(*)::int n from cargo_measurements where trip_id=$1`, [tripJ.id])).rows[0].n === 2, "the retry did not duplicate the reading");
r = (await db.query(`select severity, body from notifications where kind='cargo_short'`)).rows;
ok(r.length === 1 && r[0].severity === "warning" && r[0].body.includes("300 L short of 30,000 L loaded (1.00%)"), "a delivery 1% short (allowance 0.5%) alerts the office");
await db.query(`update companies set cargo_loss_allowance = 0.02 where id=$1`, [compA]);
await db.query(`insert into cargo_measurements (trip_id, stage, litres) values ($1,'delivered',1)`, [tripJ.id]);
ok((await db.query(`select count(*)::int n from notifications where kind='cargo_short'`)).rows[0].n === 1, "within the company's own allowance there is no alert");
await throws(`update companies set cargo_loss_allowance = 0.5 where id=$1`, [compA], "the allowance can't be set absurdly high", "check");
await as(J);
await db.query(`select driver_cargo_record($1,'delivered',100,null,null,null,'S3',false)`, [tripJ.id]);
await as(A);
ok((await db.query(`select count(*)::int n from notifications where kind='cargo_seals' and severity='critical'`)).rows[0].n === 1, "broken seals alert the office straight away");
await as(B);
ok((await db.query(`select * from cargo_measurements`)).rows.length === 0, "another company sees none of the measurements");
await throws(`insert into cargo_measurements (company_id, trip_id, stage, litres) values ($1,$2,'loaded',5)`, [compA, tripJ.id], "another company can't add readings to this company's trip", "");
await su();

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

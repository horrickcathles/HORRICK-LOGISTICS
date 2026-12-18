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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

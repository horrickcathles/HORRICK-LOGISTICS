-- ════════════════════════════════════════════════════════════════════════════
-- Horrick Logistics — Phase 2 migration
-- Roles & invitations · security fixes · audit log · archive · customers ·
-- trip & vehicle details · maintenance · invoices & payments · currency fields
--
-- HOW TO RUN: Supabase → SQL Editor → New query → paste this whole file → Run.
-- Run it AFTER supabase/schema.sql (already done for your live project).
--
-- SAFE: additive only. No table, column or row is deleted. Existing trips get
-- a reference number (HL-2026-0001…); nothing else in your data changes.
-- Re-runnable: running it twice does no harm.
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- ───────────────────────── 1. Roles ─────────────────────────
-- owner · admin: everything     finance: money (expenses, invoices, payments, customers)
-- operations: fleet, drivers, trips, maintenance, expenses, customers
-- driver · viewer: read-only (driver app comes later)    manager: legacy, same as admin

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('owner', 'admin', 'finance', 'operations', 'driver', 'viewer', 'manager'));

alter table public.profiles add column if not exists email text;
update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email is null;

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.has_role(variadic roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select case when role = 'manager' then 'admin' else role end from public.profiles where id = auth.uid()) = any (roles)
                  or (select role from public.profiles where id = auth.uid()) = 'owner', false)
$$;

-- ───────────────────────── 2. Fix: users could change their own role ─────────────────────────

create or replace function public.protect_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.company_id is distinct from old.company_id then
    raise exception 'A member cannot be moved to another company.';
  end if;
  if new.role is distinct from old.role then
    if not public.has_role('admin') then
      raise exception 'Only an owner or admin can change roles.';
    end if;
    if (new.role = 'owner' or old.role = 'owner') and public.my_role() <> 'owner' then
      raise exception 'Only an owner can grant or remove the owner role.';
    end if;
    if old.role = 'owner' and new.role <> 'owner'
       and (select count(*) from public.profiles where company_id = old.company_id and role = 'owner') <= 1 then
      raise exception 'A company must keep at least one owner.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists protect_profile on public.profiles;
create trigger protect_profile before update on public.profiles
  for each row execute function public.protect_profile();

drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles
  for update using (id = auth.uid()) with check (company_id = public.my_company_id());

drop policy if exists "admins manage members" on public.profiles;
create policy "admins manage members" on public.profiles
  for update using (company_id = public.my_company_id() and public.has_role('admin'))
  with check (company_id = public.my_company_id());

drop policy if exists "admins remove members" on public.profiles;
create policy "admins remove members" on public.profiles
  for delete using (company_id = public.my_company_id() and public.has_role('admin') and id <> auth.uid() and role <> 'owner');

drop policy if exists "owner updates company" on public.companies;
create policy "owner updates company" on public.companies
  for update using (id = public.my_company_id() and public.has_role('admin'));

alter table public.companies add column if not exists time_zone text not null default 'Africa/Dar_es_Salaam';
alter table public.companies add column if not exists phone text;
alter table public.companies add column if not exists email text;
alter table public.companies add column if not exists address text;
alter table public.companies add column if not exists tin text;

-- ───────────────────────── 3. Invitations ─────────────────────────

create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  email text not null,
  role text not null default 'operations' check (role in ('admin', 'finance', 'operations', 'driver', 'viewer')),
  invited_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now()
);
create unique index if not exists invitations_open_email on public.invitations (company_id, lower(email)) where accepted_at is null;
alter table public.invitations enable row level security;

drop policy if exists "admins manage invitations" on public.invitations;
create policy "admins manage invitations" on public.invitations
  for all using (company_id = public.my_company_id() and public.has_role('admin'))
  with check (company_id = public.my_company_id() and public.has_role('admin'));

-- Sign-up: join the inviting company if there is an open invitation for this email, else create a new company.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  inv public.invitations%rowtype;
  new_company_id uuid;
begin
  select * into inv from public.invitations
  where lower(email) = lower(new.email) and accepted_at is null and expires_at > now()
  order by created_at desc limit 1;

  if found then
    insert into public.profiles (id, company_id, full_name, role, email)
    values (new.id, inv.company_id, new.raw_user_meta_data ->> 'full_name', inv.role, new.email);
    update public.invitations set accepted_at = now() where id = inv.id;
  else
    insert into public.companies (name)
    values (coalesce(nullif(new.raw_user_meta_data ->> 'company_name', ''), 'My Company'))
    returning id into new_company_id;
    insert into public.profiles (id, company_id, full_name, role, email)
    values (new.id, new_company_id, new.raw_user_meta_data ->> 'full_name', 'owner', new.email);
  end if;
  return new;
end $$;

-- ───────────────────────── 4. Customers ─────────────────────────

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  name text not null,
  contact_person text,
  phone text,
  email text,
  tin text,
  address text,
  payment_terms_days int not null default 30 check (payment_terms_days between 0 and 365),
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists customers_company_name on public.customers (company_id, lower(name));

-- Turn existing free-text client names on trips into customer records (one per distinct name).
insert into public.customers (company_id, name)
select distinct t.company_id, trim(t.client_name) from public.trips t
where nullif(trim(t.client_name), '') is not null
on conflict do nothing;

-- ───────────────────────── 5. Trips: reference, customer, schedule, cargo, statuses ─────────────────────────

alter table public.trips add column if not exists reference text;
alter table public.trips add column if not exists customer_id uuid references public.customers (id) on delete set null;
alter table public.trips add column if not exists expected_arrival date;
alter table public.trips add column if not exists actual_departure date;
alter table public.trips add column if not exists cargo_weight_tonnes numeric(8, 2) check (cargo_weight_tonnes >= 0);
alter table public.trips add column if not exists pod_received boolean not null default false;

-- Statuses: draft · planned ("Scheduled") · assigned · ready · in_transit · delayed · delivered ("Completed") · cancelled
alter table public.trips drop constraint if exists trips_status_check;
alter table public.trips add constraint trips_status_check
  check (status in ('draft', 'planned', 'assigned', 'ready', 'in_transit', 'delayed', 'delivered', 'cancelled'));

update public.trips t set customer_id = c.id
from public.customers c
where t.customer_id is null and c.company_id = t.company_id and lower(c.name) = lower(trim(t.client_name));

-- Per-company yearly counters for HL-2026-0001 and INV-2026-0001 numbers
create table if not exists public.company_counters (
  company_id uuid not null references public.companies (id) on delete cascade,
  kind text not null,
  year int not null,
  value int not null default 0,
  primary key (company_id, kind, year)
);
alter table public.company_counters enable row level security; -- no policies: only definer functions touch it

create or replace function public.next_number(p_company uuid, p_kind text, p_year int)
returns int language sql security definer set search_path = public as $$
  insert into public.company_counters as c (company_id, kind, year, value) values (p_company, p_kind, p_year, 1)
  on conflict (company_id, kind, year) do update set value = c.value + 1
  returning value
$$;

create or replace function public.set_trip_reference()
returns trigger language plpgsql security definer set search_path = public as $$
declare y int := extract(year from coalesce(new.start_date, current_date));
begin
  if new.reference is null then
    new.reference := 'HL-' || y || '-' || lpad(public.next_number(new.company_id, 'trip', y)::text, 4, '0');
  end if;
  return new;
end $$;
drop trigger if exists set_trip_reference on public.trips;
create trigger set_trip_reference before insert on public.trips
  for each row execute function public.set_trip_reference();

-- Backfill references for existing trips, oldest first
do $$
declare r record; y int;
begin
  for r in select id, company_id, start_date from public.trips where reference is null order by start_date, created_at loop
    y := extract(year from r.start_date);
    update public.trips set reference = 'HL-' || y || '-' || lpad(public.next_number(r.company_id, 'trip', y)::text, 4, '0') where id = r.id;
  end loop;
end $$;
create unique index if not exists trips_company_reference on public.trips (company_id, reference);

-- ───────────────────────── 6. Vehicles & drivers: profile fields, archive ─────────────────────────

alter table public.trucks add column if not exists vehicle_type text;
alter table public.trucks add column if not exists vin text;
alter table public.trucks add column if not exists engine text;
alter table public.trucks add column if not exists acquisition_date date;
alter table public.trucks add column if not exists acquisition_cost numeric(14, 2) check (acquisition_cost >= 0);
alter table public.trucks add column if not exists ownership text check (ownership in ('owned', 'leased', 'financed', 'hired'));
alter table public.trucks add column if not exists odometer_km numeric(10, 0) check (odometer_km >= 0);
alter table public.trucks add column if not exists insurance_expiry date;
alter table public.trucks add column if not exists road_licence_expiry date;
alter table public.trucks add column if not exists inspection_expiry date;
alter table public.trucks add column if not exists service_interval_km int check (service_interval_km > 0);
alter table public.trucks add column if not exists archived_at timestamptz;

alter table public.drivers add column if not exists email text;
alter table public.drivers add column if not exists notes text;
alter table public.drivers add column if not exists archived_at timestamptz;

-- ───────────────────────── 7. Expenses: more categories, vendor, odometer, currency ─────────────────────────

alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check
  check (category in ('fuel', 'allowances', 'repairs', 'tyres', 'insurance', 'licences', 'tolls', 'parking', 'loading', 'salary', 'permits', 'admin', 'other'));
alter table public.expenses add column if not exists vendor text;
alter table public.expenses add column if not exists odometer_km numeric(10, 0) check (odometer_km >= 0);
alter table public.expenses add column if not exists currency text not null default 'TZS';
alter table public.expenses add column if not exists fx_rate numeric(18, 6) check (fx_rate > 0);

-- ───────────────────────── 8. Maintenance (each record creates its expense automatically) ─────────────────────────

create table if not exists public.maintenance_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  truck_id uuid not null references public.trucks (id) on delete cascade,
  kind text not null default 'service' check (kind in ('service', 'repair', 'breakdown', 'tyres', 'inspection')),
  description text not null,
  service_date date not null default current_date,
  odometer_km numeric(10, 0) check (odometer_km >= 0),
  workshop text,
  parts_cost numeric(14, 2) not null default 0 check (parts_cost >= 0),
  labour_cost numeric(14, 2) not null default 0 check (labour_cost >= 0),
  next_service_date date,
  next_service_km numeric(10, 0) check (next_service_km >= 0),
  expense_id uuid references public.expenses (id) on delete set null,
  created_at timestamptz not null default now()
);

-- One source of truth for money: the cost lives in expenses (so it is never counted twice).
create or replace function public.sync_maintenance_expense()
returns trigger language plpgsql security definer set search_path = public as $$
declare total numeric := coalesce(new.parts_cost, 0) + coalesce(new.labour_cost, 0);
declare cat text := case when new.kind = 'tyres' then 'tyres' else 'repairs' end;
begin
  if tg_op = 'INSERT' then
    if total > 0 then
      insert into public.expenses (company_id, truck_id, category, amount, expense_date, vendor, odometer_km, notes)
      values (new.company_id, new.truck_id, cat, total, new.service_date, new.workshop, new.odometer_km, 'Maintenance: ' || new.description)
      returning id into new.expense_id;
    end if;
  else
    if new.expense_id is not null then
      update public.expenses set truck_id = new.truck_id, category = cat, amount = total, expense_date = new.service_date,
        vendor = new.workshop, odometer_km = new.odometer_km, notes = 'Maintenance: ' || new.description
      where id = new.expense_id;
    elsif total > 0 then
      insert into public.expenses (company_id, truck_id, category, amount, expense_date, vendor, odometer_km, notes)
      values (new.company_id, new.truck_id, cat, total, new.service_date, new.workshop, new.odometer_km, 'Maintenance: ' || new.description)
      returning id into new.expense_id;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists sync_maintenance_expense on public.maintenance_records;
create trigger sync_maintenance_expense before insert or update on public.maintenance_records
  for each row execute function public.sync_maintenance_expense();

create or replace function public.delete_maintenance_expense()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.expense_id is not null then delete from public.expenses where id = old.expense_id; end if;
  return old;
end $$;
drop trigger if exists delete_maintenance_expense on public.maintenance_records;
create trigger delete_maintenance_expense after delete on public.maintenance_records
  for each row execute function public.delete_maintenance_expense();

-- ───────────────────────── 9. Invoices & payments ─────────────────────────

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete restrict,
  number text,
  issue_date date not null default current_date,
  due_date date not null default current_date + 30,
  currency text not null default 'TZS',
  fx_rate numeric(18, 6) check (fx_rate > 0), -- 1 unit of invoice currency in the company's currency; required when they differ
  status text not null default 'issued' check (status in ('draft', 'issued', 'void')),
  notes text,
  created_at timestamptz not null default now(),
  check (due_date >= issue_date)
);

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  trip_id uuid references public.trips (id) on delete set null,
  description text not null,
  amount numeric(14, 2) not null check (amount >= 0)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  paid_on date not null default current_date,
  method text not null default 'bank' check (method in ('bank', 'mobile_money', 'cash', 'cheque', 'other')),
  reference text,
  notes text,
  created_at timestamptz not null default now()
);

create or replace function public.set_invoice_number()
returns trigger language plpgsql security definer set search_path = public as $$
declare y int := extract(year from new.issue_date);
begin
  if new.number is null then
    new.number := 'INV-' || y || '-' || lpad(public.next_number(new.company_id, 'invoice', y)::text, 4, '0');
  end if;
  if new.currency <> (select currency from public.companies where id = new.company_id) and new.fx_rate is null then
    raise exception 'An exchange rate is needed for invoices in %.', new.currency;
  end if;
  return new;
end $$;
drop trigger if exists set_invoice_number on public.invoices;
create trigger set_invoice_number before insert or update on public.invoices
  for each row execute function public.set_invoice_number();
create unique index if not exists invoices_company_number on public.invoices (company_id, number);

-- Totals, payments and balance for every invoice. Runs with the caller's permissions (RLS applies).
create or replace view public.invoice_summary with (security_invoker = true) as
select
  i.*,
  coalesce(it.total, 0) as total,
  coalesce(p.paid, 0) as paid,
  coalesce(it.total, 0) - coalesce(p.paid, 0) as balance,
  case
    when i.status = 'void' then 'void'
    when i.status = 'draft' then 'draft'
    when coalesce(it.total, 0) > 0 and coalesce(p.paid, 0) >= coalesce(it.total, 0) then 'paid'
    when i.due_date < current_date then 'overdue'
    when coalesce(p.paid, 0) > 0 then 'partial'
    else 'unpaid'
  end as state
from public.invoices i
left join (select invoice_id, sum(amount) total from public.invoice_items group by invoice_id) it on it.invoice_id = i.id
left join (select invoice_id, sum(amount) paid from public.payments group by invoice_id) p on p.invoice_id = i.id;

-- Create an invoice with its lines in one transaction. Runs with the caller's permissions (RLS applies).
-- p_items: [{"trip_id": uuid|null, "description": text, "amount": number}, ...]
create or replace function public.create_invoice(
  p_customer uuid, p_issue date, p_due date, p_currency text, p_fx numeric, p_notes text, p_items jsonb
) returns uuid language plpgsql security invoker set search_path = public as $$
declare inv_id uuid;
begin
  if jsonb_array_length(coalesce(p_items, '[]')) = 0 then
    raise exception 'Add at least one trip or line to the invoice.';
  end if;
  insert into public.invoices (customer_id, issue_date, due_date, currency, fx_rate, notes)
  values (p_customer, p_issue, p_due, coalesce(p_currency, 'TZS'), p_fx, p_notes)
  returning id into inv_id;
  insert into public.invoice_items (invoice_id, trip_id, description, amount)
  select inv_id, nullif(x ->> 'trip_id', '')::uuid, x ->> 'description', (x ->> 'amount')::numeric
  from jsonb_array_elements(p_items) x;
  return inv_id;
end $$;

-- ───────────────────────── 10. Fix: links must stay inside one company ─────────────────────────
-- e.g. a trip can no longer point at another company's truck, driver or customer.

create or replace function public.enforce_same_company()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  i int := 0;
  ref_id text;
  ref_company uuid;
begin
  while i < tg_nargs loop
    ref_id := to_jsonb(new) ->> tg_argv[i];
    if ref_id is not null then
      execute format('select company_id from public.%I where id = $1', tg_argv[i + 1]) into ref_company using ref_id::uuid;
      if ref_company is distinct from new.company_id then
        raise exception 'The linked % does not belong to this company.', replace(tg_argv[i], '_id', '');
      end if;
    end if;
    i := i + 2;
  end loop;
  return new;
end $$;

drop trigger if exists same_company on public.trips;
create trigger same_company before insert or update on public.trips for each row
  execute function public.enforce_same_company('truck_id', 'trucks', 'driver_id', 'drivers', 'customer_id', 'customers');
drop trigger if exists same_company on public.expenses;
create trigger same_company before insert or update on public.expenses for each row
  execute function public.enforce_same_company('truck_id', 'trucks', 'trip_id', 'trips');
drop trigger if exists same_company on public.maintenance_records;
create trigger same_company before insert or update on public.maintenance_records for each row
  execute function public.enforce_same_company('truck_id', 'trucks');
drop trigger if exists same_company on public.invoices;
create trigger same_company before insert or update on public.invoices for each row
  execute function public.enforce_same_company('customer_id', 'customers');
drop trigger if exists same_company on public.invoice_items;
create trigger same_company before insert or update on public.invoice_items for each row
  execute function public.enforce_same_company('invoice_id', 'invoices', 'trip_id', 'trips');
drop trigger if exists same_company on public.payments;
create trigger same_company before insert or update on public.payments for each row
  execute function public.enforce_same_company('invoice_id', 'invoices');

-- ───────────────────────── 11. Audit log ─────────────────────────

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies (id) on delete cascade,
  actor_id uuid,
  action text not null check (action in ('insert', 'update', 'delete')),
  table_name text not null,
  record_id uuid,
  summary text,
  changes jsonb,
  at timestamptz not null default now()
);
create index if not exists audit_company_at on public.audit_log (company_id, at desc);
alter table public.audit_log enable row level security;
drop policy if exists "admins read audit" on public.audit_log;
create policy "admins read audit" on public.audit_log for select using (company_id = public.my_company_id() and public.has_role('admin'));

create or replace function public.write_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  diff jsonb;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(key, jsonb_build_object('from', o -> key, 'to', value)) into diff
    from jsonb_each(n) where o -> key is distinct from value;
    if diff is null then return new; end if;
  end if;
  insert into public.audit_log (company_id, actor_id, action, table_name, record_id, summary, changes)
  values (
    (r ->> 'company_id')::uuid, auth.uid(), lower(tg_op), tg_table_name, (r ->> 'id')::uuid,
    coalesce(r ->> 'reference', r ->> 'number', r ->> 'plate_number', r ->> 'full_name', r ->> 'name', r ->> 'description',
             case when r ? 'category' then (r ->> 'category') || ' ' || (r ->> 'amount') end,
             case when r ? 'paid_on' then 'payment ' || (r ->> 'amount') end),
    case when tg_op = 'UPDATE' then diff else r end
  );
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['trucks', 'drivers', 'trips', 'expenses', 'customers', 'maintenance_records', 'invoices', 'invoice_items', 'payments', 'profiles', 'invitations'] loop
    execute format('drop trigger if exists audit on public.%I', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.write_audit()', t);
  end loop;
end $$;

-- ───────────────────────── 12. Row Level Security by role ─────────────────────────
-- Everyone in a company can read its records; writing depends on role.

do $$
declare
  spec text[];
  specs text[][] := array[
    array['trucks', 'operations'],
    array['drivers', 'operations'],
    array['trips', 'operations'],
    array['maintenance_records', 'operations'],
    array['expenses', 'operations,finance'],
    array['customers', 'operations,finance'],
    array['invoices', 'finance'],
    array['invoice_items', 'finance'],
    array['payments', 'finance']
  ];
  roles text;
begin
  foreach spec slice 1 in array specs loop
    roles := (select string_agg(quote_literal(x), ', ') from unnest(string_to_array(spec[2] || ',admin', ',')) x);
    execute format('alter table public.%I enable row level security', spec[1]);
    execute format('drop policy if exists "company rows" on public.%I', spec[1]);
    execute format('drop policy if exists "company reads" on public.%I', spec[1]);
    execute format('drop policy if exists "role writes" on public.%I', spec[1]);
    execute format('create policy "company reads" on public.%I for select using (company_id = public.my_company_id())', spec[1]);
    execute format(
      'create policy "role writes" on public.%I for all using (company_id = public.my_company_id() and public.has_role(%s)) with check (company_id = public.my_company_id() and public.has_role(%s))',
      spec[1], roles, roles);
  end loop;
end $$;

-- ───────────────────────── 13. Indexes ─────────────────────────

create index if not exists trips_customer_idx on public.trips (customer_id);
create index if not exists trips_truck_idx on public.trips (truck_id);
create index if not exists trips_status_idx on public.trips (company_id, status);
create index if not exists expenses_trip_idx on public.expenses (trip_id);
create index if not exists expenses_truck_idx on public.expenses (truck_id);
create index if not exists maintenance_truck_idx on public.maintenance_records (company_id, truck_id, service_date desc);
create index if not exists invoices_customer_idx on public.invoices (company_id, customer_id, due_date);
create index if not exists invoice_items_invoice_idx on public.invoice_items (invoice_id);
create index if not exists payments_invoice_idx on public.payments (invoice_id);

commit;

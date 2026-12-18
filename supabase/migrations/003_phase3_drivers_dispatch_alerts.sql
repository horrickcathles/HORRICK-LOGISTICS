-- ════════════════════════════════════════════════════════════════════════════
-- Horrick Logistics — Phase 3 migration
-- Driver app · driver privacy · trip events · driver expense approvals ·
-- notifications · Horrick AI action log · customer tracking links · photos
--
-- HOW TO RUN: Supabase → SQL Editor → New query → paste this whole file → Run.
-- Run it AFTER 002. It is safe to run while the current app is live: the
-- current app keeps working, it just doesn't use the new parts yet.
--
-- SAFE: additive only. No table, column or row is deleted. The only rules
-- that change make drivers see LESS (no money, no other drivers' records).
-- Re-runnable: running it twice does no harm.
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- Internal helpers live in their own schema, which the public API can't call.
create schema if not exists private;
revoke all on schema private from public;

-- ───────────────────────── 1. Who is a driver, and which driver ─────────────────────────

create or replace function public.is_driver()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'driver' from public.profiles where id = auth.uid()), false)
$$;

alter table public.drivers add column if not exists user_id uuid references auth.users (id) on delete set null;
create unique index if not exists drivers_user_id on public.drivers (user_id) where user_id is not null;

create or replace function public.my_driver_id()
returns uuid language sql stable security definer set search_path = public as $$
  select d.id from public.drivers d
  where d.user_id = auth.uid() and d.company_id = public.my_company_id() and d.archived_at is null
  limit 1
$$;

-- A driver's login is linked to their driver record by email, whichever is created first.
create or replace function public.link_driver_from_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'driver' and new.email is not null
     and not exists (select 1 from public.drivers x where x.user_id = new.id) then
    update public.drivers set user_id = new.id
    where id = (
      select d.id from public.drivers d
      where d.company_id = new.company_id and d.user_id is null and lower(d.email) = lower(new.email)
      order by d.archived_at nulls first, d.created_at limit 1
    );
  end if;
  return new;
end $$;
drop trigger if exists link_driver on public.profiles;
create trigger link_driver after insert or update of role, email on public.profiles
  for each row execute function public.link_driver_from_profile();

create or replace function public.link_driver_from_driver()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is null and new.email is not null then
    select p.id into new.user_id from public.profiles p
    where p.company_id = new.company_id and p.role = 'driver' and lower(p.email) = lower(new.email)
      and not exists (select 1 from public.drivers x where x.user_id = p.id and x.id <> new.id)
    limit 1;
  end if;
  return new;
end $$;
drop trigger if exists link_driver on public.drivers;
create trigger link_driver before insert or update of email on public.drivers
  for each row execute function public.link_driver_from_driver();

-- Link drivers who already have a login (one login per driver record).
with pairs as (
  select distinct on (p.id) p.id as user_id, d.id as driver_id
  from public.profiles p
  join public.drivers d on d.company_id = p.company_id and lower(d.email) = lower(p.email) and d.user_id is null
  where p.role = 'driver' and not exists (select 1 from public.drivers x where x.user_id = p.id)
  order by p.id, d.created_at
)
update public.drivers d set user_id = pairs.user_id
from pairs where d.id = pairs.driver_id;

-- ───────────────────────── 2. Fix: drivers could read the company's money ─────────────────────────
-- Drivers now only see their own driver record and their own profile. Their
-- trips come through driver_trips(), which leaves out prices and customer data.

do $$
declare t text;
begin
  foreach t in array array['trucks', 'trips', 'expenses', 'customers', 'maintenance_records', 'invoices', 'invoice_items', 'payments'] loop
    execute format('drop policy if exists "company reads" on public.%I', t);
    execute format('create policy "company reads" on public.%I for select using (company_id = public.my_company_id() and not public.is_driver())', t);
  end loop;
end $$;

drop policy if exists "company reads" on public.drivers;
create policy "company reads" on public.drivers for select
  using (company_id = public.my_company_id() and (not public.is_driver() or user_id = auth.uid()));

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select
  using (company_id = public.my_company_id() and (not public.is_driver() or id = auth.uid()));

-- ───────────────────────── 3. Trips: driver instructions, tracking links ─────────────────────────

alter table public.trips add column if not exists driver_instructions text;
alter table public.trips add column if not exists tracking_token text;
alter table public.trips alter column tracking_token set default replace(gen_random_uuid()::text, '-', '');
alter table public.trips disable trigger audit;
update public.trips set tracking_token = replace(gen_random_uuid()::text, '-', '') where tracking_token is null;
alter table public.trips enable trigger audit;
create unique index if not exists trips_tracking_token on public.trips (tracking_token);
create index if not exists trips_driver_idx on public.trips (driver_id, status);

alter table public.expenses add column if not exists receipt_path text;

-- The company's own calendar date (a delivery at 23:30 in Dar es Salaam is today, not tomorrow).
create or replace function private.company_today(p_company uuid)
returns date language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select time_zone from public.companies where id = p_company), 'Africa/Dar_es_Salaam'))::date
$$;

-- ───────────────────────── 4. Trip events (the driver's updates from the road) ─────────────────────────

create table if not exists public.trip_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  trip_id uuid references public.trips (id) on delete cascade,
  truck_id uuid references public.trucks (id) on delete set null,
  driver_id uuid references public.drivers (id) on delete set null,
  kind text not null check (kind in ('started', 'arrived', 'delivered', 'delayed', 'resumed', 'location', 'problem', 'note')),
  problem text check (problem in ('breakdown', 'tyre', 'accident', 'police', 'border', 'weather', 'fuel', 'medical', 'other')),
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  detail text,
  location text,
  odometer_km numeric(10, 0) check (odometer_km >= 0),
  photo_path text,
  client_id uuid,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid
);
create unique index if not exists trip_events_client on public.trip_events (client_id) where client_id is not null;
create index if not exists trip_events_company_at on public.trip_events (company_id, created_at desc);
create index if not exists trip_events_trip_at on public.trip_events (trip_id, created_at desc);
alter table public.trip_events enable row level security;

drop policy if exists "company reads" on public.trip_events;
create policy "company reads" on public.trip_events for select using (company_id = public.my_company_id() and not public.is_driver());
drop policy if exists "role writes" on public.trip_events;
create policy "role writes" on public.trip_events for all
  using (company_id = public.my_company_id() and public.has_role('operations', 'admin'))
  with check (company_id = public.my_company_id() and public.has_role('operations', 'admin'));

-- ───────────────────────── 5. Expenses drivers submit (approved before they count) ─────────────────────────

create table if not exists public.expense_submissions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  driver_id uuid references public.drivers (id) on delete set null,
  trip_id uuid references public.trips (id) on delete set null,
  truck_id uuid references public.trucks (id) on delete set null,
  category text not null check (category in ('fuel', 'allowances', 'repairs', 'tyres', 'insurance', 'licences', 'tolls', 'parking', 'loading', 'salary', 'permits', 'admin', 'other')),
  amount numeric(14, 2) not null check (amount > 0),
  litres numeric(10, 2) check (litres > 0),
  odometer_km numeric(10, 0) check (odometer_km >= 0),
  vendor text,
  note text,
  spent_on date not null,
  receipt_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  expense_id uuid references public.expenses (id) on delete set null,
  client_id uuid,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index if not exists expense_submissions_client on public.expense_submissions (client_id) where client_id is not null;
create index if not exists expense_submissions_company on public.expense_submissions (company_id, status, created_at desc);
alter table public.expense_submissions enable row level security;
drop policy if exists "company reads" on public.expense_submissions;
create policy "company reads" on public.expense_submissions for select using (company_id = public.my_company_id() and not public.is_driver());
-- No write policy: drivers submit and managers review through the functions below.

-- ───────────────────────── 6. Notifications ─────────────────────────

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  kind text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  title text not null,
  body text,
  link text,
  audience text[] not null default '{operations}', -- roles that see it; owners and admins always do
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists notifications_company_at on public.notifications (company_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists "audience reads" on public.notifications;
create policy "audience reads" on public.notifications for select
  using (company_id = public.my_company_id() and (public.has_role('admin') or public.my_role() = any (audience)));

create table if not exists public.notification_reads (
  notification_id uuid not null references public.notifications (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, user_id)
);
alter table public.notification_reads enable row level security;
drop policy if exists "own reads" on public.notification_reads;
create policy "own reads" on public.notification_reads for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.notifications n where n.id = notification_id and n.company_id = public.my_company_id()));

create or replace function private.add_notification(p_company uuid, p_kind text, p_severity text, p_title text, p_body text, p_link text, p_audience text[])
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (company_id, kind, severity, title, body, link, audience)
  values (p_company, p_kind, p_severity, p_title, p_body, p_link, coalesce(p_audience, '{operations}'))
$$;

-- ───────────────────────── 7. Horrick AI action log ─────────────────────────
-- Every change Horrick AI prepares is stored here first, shown to the person,
-- and only carried out after they confirm. Owners and admins can review them.

create table if not exists public.ai_actions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  request text,
  tool text not null,
  input jsonb not null default '{}',
  summary text,
  status text not null default 'proposed' check (status in ('proposed', 'cancelled', 'done', 'failed')),
  result jsonb,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists ai_actions_company_at on public.ai_actions (company_id, created_at desc);
alter table public.ai_actions enable row level security;
drop policy if exists "own or admin reads" on public.ai_actions;
create policy "own or admin reads" on public.ai_actions for select
  using (company_id = public.my_company_id() and (user_id = auth.uid() or public.has_role('admin')));
drop policy if exists "own inserts" on public.ai_actions;
create policy "own inserts" on public.ai_actions for insert
  with check (company_id = public.my_company_id() and user_id = auth.uid() and status = 'proposed');
drop policy if exists "own decides" on public.ai_actions;
create policy "own decides" on public.ai_actions for update
  using (company_id = public.my_company_id() and user_id = auth.uid())
  with check (company_id = public.my_company_id() and user_id = auth.uid());
-- What was proposed can't be edited afterwards: only the decision columns can change.
revoke update on public.ai_actions from public, anon, authenticated;
grant update (status, decided_at, result) on public.ai_actions to authenticated;

-- ───────────────────────── 8. The driver app's functions ─────────────────────────

-- The signed-in driver's trips: no prices, no customer contacts, no other drivers.
create or replace function public.driver_trips()
returns table (
  id uuid, reference text, origin text, destination text, status text, start_date date, expected_arrival date,
  actual_departure date, end_date date, cargo text, cargo_weight_tonnes numeric, distance_km numeric,
  plate_number text, customer_name text, instructions text, last_event text, last_event_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select t.id, t.reference, t.origin, t.destination, t.status, t.start_date, t.expected_arrival, t.actual_departure, t.end_date,
         t.cargo, t.cargo_weight_tonnes, t.distance_km, tr.plate_number, coalesce(c.name, t.client_name), t.driver_instructions,
         e.kind, e.created_at
  from public.trips t
  left join public.trucks tr on tr.id = t.truck_id
  left join public.customers c on c.id = t.customer_id
  left join lateral (select ev.kind, ev.created_at from public.trip_events ev where ev.trip_id = t.id order by ev.created_at desc limit 1) e on true
  where public.my_driver_id() is not null and t.driver_id = public.my_driver_id()
    and t.status not in ('cancelled', 'draft')
    and (t.status <> 'delivered' or coalesce(t.end_date, t.start_date) >= current_date - 30)
  order by case when t.status in ('in_transit', 'delayed') then 0 when t.status = 'delivered' then 2 else 1 end,
           case when t.status = 'delivered' then null else t.start_date end,
           t.end_date desc nulls last
$$;

-- Start · arrived · delivered · delayed · resumed · location · note
create or replace function public.driver_trip_action(
  p_trip uuid, p_action text, p_detail text default null, p_location text default null,
  p_odometer numeric default null, p_photo text default null, p_client_id uuid default null
) returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.my_driver_id();
  t public.trips%rowtype;
  today date;
  who text;
  kind text;
  sev text := 'info';
  next_status text;
begin
  if me is null then raise exception 'This login is not linked to a driver yet. Ask your manager to add your email to your driver profile.'; end if;
  if p_client_id is not null and exists (select 1 from public.trip_events where client_id = p_client_id) then
    return (select status from public.trips where id = p_trip);
  end if;
  select * into t from public.trips where id = p_trip and driver_id = me for update;
  if not found then raise exception 'This trip is not assigned to you.'; end if;
  if p_photo is not null and p_photo not like t.company_id::text || '/' || auth.uid()::text || '/%' then
    raise exception 'That photo does not belong to you.';
  end if;

  today := private.company_today(t.company_id);
  select full_name into who from public.drivers where id = me;
  next_status := t.status;

  if p_action = 'start' then
    if t.status not in ('planned', 'assigned', 'ready') then raise exception 'This trip has already started or finished.'; end if;
    next_status := 'in_transit';
    update public.trips set status = next_status, actual_departure = coalesce(actual_departure, today) where id = t.id;
    kind := 'started';
  elsif p_action = 'arrive' then
    if t.status not in ('in_transit', 'delayed') then raise exception 'Start the trip first.'; end if;
    kind := 'arrived';
  elsif p_action = 'deliver' then
    if t.status not in ('in_transit', 'delayed') then raise exception 'Start the trip first.'; end if;
    next_status := 'delivered';
    update public.trips set status = next_status, end_date = coalesce(end_date, today),
      pod_received = pod_received or p_photo is not null where id = t.id;
    kind := 'delivered';
  elsif p_action = 'delay' then
    if t.status <> 'in_transit' then raise exception 'Only a trip on the road can be marked delayed.'; end if;
    next_status := 'delayed';
    update public.trips set status = next_status where id = t.id;
    kind := 'delayed';
    sev := 'warning';
  elsif p_action = 'resume' then
    if t.status <> 'delayed' then raise exception 'This trip is not delayed.'; end if;
    next_status := 'in_transit';
    update public.trips set status = next_status where id = t.id;
    kind := 'resumed';
  elsif p_action in ('location', 'note') then
    if p_action = 'location' and t.status not in ('in_transit', 'delayed') then raise exception 'Start the trip first.'; end if;
    kind := p_action;
  else
    raise exception 'Unknown action.';
  end if;

  insert into public.trip_events (company_id, trip_id, truck_id, driver_id, kind, severity, detail, location, odometer_km, photo_path, client_id)
  values (t.company_id, t.id, t.truck_id, me, kind, sev, nullif(trim(p_detail), ''), nullif(trim(p_location), ''), p_odometer, p_photo, p_client_id);

  if p_odometer is not null and t.truck_id is not null then
    update public.trucks set odometer_km = greatest(coalesce(odometer_km, 0), p_odometer) where id = t.truck_id;
  end if;

  perform private.add_notification(
    t.company_id, 'trip_' || kind, sev,
    coalesce(who, 'Driver') || ' · ' || case kind
      when 'started' then 'started ' when 'arrived' then 'arrived on ' when 'delivered' then 'delivered '
      when 'delayed' then 'is delayed on ' when 'resumed' then 'is moving again on ' when 'location' then 'update on '
      else 'note on ' end || coalesce(t.reference, 'a trip'),
    concat_ws(' · ', t.origin || ' → ' || t.destination, nullif(trim(p_location), ''), nullif(trim(p_detail), '')),
    '/dispatch', '{operations}'
  );
  return next_status;
end $$;

-- Breakdown, tyre, accident … The trip is optional (a problem can happen at the yard).
create or replace function public.driver_report_problem(
  p_trip uuid, p_problem text, p_detail text, p_location text default null,
  p_photo text default null, p_client_id uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.my_driver_id();
  comp uuid := public.my_company_id();
  t public.trips%rowtype;
  who text;
  sev text;
  new_id uuid;
begin
  if me is null then raise exception 'This login is not linked to a driver yet. Ask your manager to add your email to your driver profile.'; end if;
  if p_client_id is not null then
    select id into new_id from public.trip_events where client_id = p_client_id;
    if found then return new_id; end if;
  end if;
  if p_problem not in ('breakdown', 'tyre', 'accident', 'police', 'border', 'weather', 'fuel', 'medical', 'other') then
    raise exception 'Unknown problem type.';
  end if;
  if p_trip is not null then
    select * into t from public.trips where id = p_trip and driver_id = me;
    if not found then raise exception 'This trip is not assigned to you.'; end if;
  end if;
  if p_photo is not null and p_photo not like comp::text || '/' || auth.uid()::text || '/%' then
    raise exception 'That photo does not belong to you.';
  end if;
  sev := case when p_problem in ('accident', 'medical') then 'critical' else 'warning' end;
  select full_name into who from public.drivers where id = me;

  insert into public.trip_events (company_id, trip_id, truck_id, driver_id, kind, problem, severity, detail, location, photo_path, client_id)
  values (comp, t.id, t.truck_id, me, 'problem', p_problem, sev, nullif(trim(p_detail), ''), nullif(trim(p_location), ''), p_photo, p_client_id)
  returning id into new_id;

  perform private.add_notification(
    comp, 'problem_' || p_problem, sev,
    coalesce(who, 'Driver') || ' reported: ' || replace(p_problem, '_', ' ') || coalesce(' · ' || t.reference, ''),
    concat_ws(' · ', nullif(trim(p_location), ''), nullif(trim(p_detail), '')),
    '/dispatch', '{operations}'
  );
  return new_id;
end $$;

-- Fuel or any cost paid on the road. It waits for approval before it counts in the books.
create or replace function public.driver_submit_expense(
  p_trip uuid, p_category text, p_amount numeric, p_litres numeric default null, p_odometer numeric default null,
  p_vendor text default null, p_note text default null, p_receipt text default null, p_client_id uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.my_driver_id();
  comp uuid := public.my_company_id();
  t public.trips%rowtype;
  who text;
  cur text;
  new_id uuid;
begin
  if me is null then raise exception 'This login is not linked to a driver yet. Ask your manager to add your email to your driver profile.'; end if;
  if p_client_id is not null then
    select id into new_id from public.expense_submissions where client_id = p_client_id;
    if found then return new_id; end if;
  end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter the amount paid.'; end if;
  if p_category not in ('fuel', 'allowances', 'repairs', 'tyres', 'insurance', 'licences', 'tolls', 'parking', 'loading', 'salary', 'permits', 'admin', 'other') then
    raise exception 'Unknown expense type.';
  end if;
  if p_trip is not null then
    select * into t from public.trips where id = p_trip and driver_id = me;
    if not found then raise exception 'This trip is not assigned to you.'; end if;
  end if;
  if p_receipt is not null and p_receipt not like comp::text || '/' || auth.uid()::text || '/%' then
    raise exception 'That photo does not belong to you.';
  end if;
  select full_name into who from public.drivers where id = me;
  select currency into cur from public.companies where id = comp;

  insert into public.expense_submissions (company_id, driver_id, trip_id, truck_id, category, amount, litres, odometer_km, vendor, note, spent_on, receipt_path, client_id)
  values (comp, me, t.id, t.truck_id, p_category, p_amount, p_litres, p_odometer, nullif(trim(p_vendor), ''), nullif(trim(p_note), ''),
          private.company_today(comp), p_receipt, p_client_id)
  returning id into new_id;

  if p_odometer is not null and t.truck_id is not null then
    update public.trucks set odometer_km = greatest(coalesce(odometer_km, 0), p_odometer) where id = t.truck_id;
  end if;

  perform private.add_notification(
    comp, 'expense_submitted', 'info',
    coalesce(who, 'Driver') || ' submitted ' || replace(p_category, '_', ' ') || ' · ' || cur || ' ' || to_char(p_amount, 'FM999,999,999,990'),
    concat_ws(' · ', t.reference, case when p_litres is not null then to_char(p_litres, 'FM999,990.0') || ' L' end, nullif(trim(p_vendor), '')),
    '/expenses#approvals', '{finance,operations}'
  );
  return new_id;
end $$;

create or replace function public.driver_my_submissions()
returns table (id uuid, category text, amount numeric, litres numeric, status text, spent_on date, review_note text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.category, s.amount, s.litres, s.status, s.spent_on, s.review_note, s.created_at
  from public.expense_submissions s
  where public.my_driver_id() is not null and s.driver_id = public.my_driver_id()
  order by s.created_at desc limit 20
$$;

create or replace function public.driver_my_events()
returns table (id uuid, trip_id uuid, kind text, problem text, detail text, location text, created_at timestamptz, resolved_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.id, e.trip_id, e.kind, e.problem, e.detail, e.location, e.created_at, e.resolved_at
  from public.trip_events e
  where public.my_driver_id() is not null and e.driver_id = public.my_driver_id()
  order by e.created_at desc limit 30
$$;

-- Approve (it becomes a real expense, counted once) or reject.
create or replace function public.review_expense_submission(p_id uuid, p_approve boolean, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s public.expense_submissions%rowtype;
  who text;
  new_expense uuid;
begin
  if public.is_driver() or not public.has_role('finance', 'operations', 'admin') then
    raise exception 'Your role can''t approve expenses.';
  end if;
  select * into s from public.expense_submissions where id = p_id and company_id = public.my_company_id() for update;
  if not found then raise exception 'Submission not found.'; end if;
  if s.status <> 'pending' then raise exception 'This was already %.', s.status; end if;
  if p_approve then
    select full_name into who from public.drivers where id = s.driver_id;
    insert into public.expenses (company_id, truck_id, trip_id, category, amount, litres, expense_date, vendor, odometer_km, receipt_path, currency, notes)
    values (s.company_id, s.truck_id, s.trip_id, s.category, s.amount, s.litres, s.spent_on, s.vendor, s.odometer_km, s.receipt_path,
            (select currency from public.companies where id = s.company_id),
            concat_ws(' · ', 'Submitted by ' || coalesce(who, 'a driver'), s.note))
    returning id into new_expense;
  end if;
  update public.expense_submissions
  set status = case when p_approve then 'approved' else 'rejected' end,
      review_note = nullif(trim(p_note), ''), reviewed_by = auth.uid(), reviewed_at = now(), expense_id = new_expense
  where id = s.id;
  return new_expense;
end $$;

-- A manager marks a reported problem as dealt with.
create or replace function public.resolve_trip_event(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.is_driver() or not public.has_role('operations', 'admin') then raise exception 'Your role can''t do this.'; end if;
  update public.trip_events set resolved_at = now(), resolved_by = auth.uid()
  where id = p_id and company_id = public.my_company_id() and resolved_at is null;
end $$;

-- ───────────────────────── 9. Customer tracking link (no login) ─────────────────────────
-- Shows only: reference, route, status, dates, last update and the company's name and phone.

create or replace function public.public_trip_status(p_token text)
returns table (
  reference text, origin text, destination text, status text, departed date, expected_arrival date, delivered date,
  company_name text, company_phone text, last_kind text, last_location text, last_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select t.reference, t.origin, t.destination, t.status, t.actual_departure, t.expected_arrival,
         case when t.status = 'delivered' then t.end_date end, c.name, c.phone, e.kind, e.location, e.created_at
  from public.trips t
  join public.companies c on c.id = t.company_id
  left join lateral (
    select ev.kind, ev.location, ev.created_at from public.trip_events ev
    where ev.trip_id = t.id and ev.kind in ('started', 'arrived', 'delivered', 'delayed', 'resumed', 'location')
    order by ev.created_at desc limit 1
  ) e on true
  where length(coalesce(p_token, '')) >= 24 and t.tracking_token = p_token and t.status not in ('draft', 'cancelled')
$$;

-- ───────────────────────── 10. Grants ─────────────────────────

revoke all on all functions in schema private from public;
grant execute on function public.public_trip_status(text) to anon, authenticated;

-- ───────────────────────── 11. Audit the new tables ─────────────────────────

do $$
declare t text;
begin
  foreach t in array array['trip_events', 'expense_submissions'] loop
    execute format('drop trigger if exists audit on public.%I', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.write_audit()', t);
  end loop;
end $$;

-- ───────────────────────── 12. Photo storage (delivery photos, receipts) ─────────────────────────
-- Files live at <company id>/<user id>/<file>. Everyone uploads only into their
-- own folder; managers can see their company's photos; drivers only their own.

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public) values ('field-photos', 'field-photos', false) on conflict (id) do nothing;
    begin
      execute $u$ update storage.buckets set file_size_limit = 8388608, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'field-photos' $u$;
    exception when undefined_column then null;
    end;
    execute 'drop policy if exists "field photos upload" on storage.objects';
    execute $p$
      create policy "field photos upload" on storage.objects for insert to authenticated
      with check (bucket_id = 'field-photos'
                  and (storage.foldername(name))[1] = public.my_company_id()::text
                  and (storage.foldername(name))[2] = auth.uid()::text)
    $p$;
    execute 'drop policy if exists "field photos read" on storage.objects';
    execute $p$
      create policy "field photos read" on storage.objects for select to authenticated
      using (bucket_id = 'field-photos'
             and (storage.foldername(name))[1] = public.my_company_id()::text
             and (not public.is_driver() or (storage.foldername(name))[2] = auth.uid()::text))
    $p$;
  end if;
end $$;

commit;

-- ════════════════════════════════════════════════════════════════════════════
-- Horrick Logistics — migration 004: documents & compliance · tanker cargo checks
-- 1–3: insurance, road licences, inspections, permits, driving licences and
--      contracts in one place, with their files and expiry dates.
-- 4–6: for liquid cargo such as fuel: litres loaded at the depot against litres
--      delivered, with temperature, seals and the loading / delivery notes.
--
-- HOW TO RUN: Supabase → SQL Editor → New query → paste this whole file → Run.
-- Run it AFTER 003. Safe while the app is live.
--
-- SAFE: additive only. Nothing is deleted. Re-runnable: running it twice does no harm.
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- ───────────────────────── 1. Documents ─────────────────────────

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  subject text not null check (subject in ('truck', 'driver', 'company')),
  truck_id uuid references public.trucks (id) on delete cascade,
  driver_id uuid references public.drivers (id) on delete cascade,
  kind text not null check (kind in ('insurance', 'road_licence', 'inspection', 'registration', 'permit', 'driving_licence', 'medical', 'contract', 'tax', 'other')),
  title text,
  number text,
  issued_on date,
  expires_on date,
  file_path text,
  file_name text,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  check ((subject = 'truck') = (truck_id is not null)),
  check ((subject = 'driver') = (driver_id is not null)),
  check (expires_on is null or issued_on is null or expires_on >= issued_on)
);
create index if not exists documents_company_expiry on public.documents (company_id, expires_on) where archived_at is null;
alter table public.documents enable row level security;

-- Everyone in the company except drivers can read; operations and admins write.
drop policy if exists "company reads" on public.documents;
create policy "company reads" on public.documents for select using (company_id = public.my_company_id() and not public.is_driver());
drop policy if exists "role writes" on public.documents;
create policy "role writes" on public.documents for all
  using (company_id = public.my_company_id() and public.has_role('operations', 'admin'))
  with check (company_id = public.my_company_id() and public.has_role('operations', 'admin'));

-- A document can only point at this company's own truck or driver.
drop trigger if exists same_company on public.documents;
create trigger same_company before insert or update on public.documents for each row
  execute function public.enforce_same_company('truck_id', 'trucks', 'driver_id', 'drivers');

drop trigger if exists audit on public.documents;
create trigger audit after insert or update or delete on public.documents for each row execute function public.write_audit();

-- ───────────────────────── 2. Keep the truck and driver expiry dates in step ─────────────────────────
-- Saving a newer insurance, road licence, inspection or driving licence moves the
-- date on the truck or driver forward, so every existing reminder keeps working.
-- An older document never moves a date back.

create or replace function private.sync_document_expiry()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.archived_at is not null or new.expires_on is null then
    return new;
  end if;
  if new.subject = 'truck' then
    if new.kind = 'insurance' then
      update public.trucks set insurance_expiry = new.expires_on where id = new.truck_id and company_id = new.company_id and (insurance_expiry is null or insurance_expiry < new.expires_on);
    elsif new.kind = 'road_licence' then
      update public.trucks set road_licence_expiry = new.expires_on where id = new.truck_id and company_id = new.company_id and (road_licence_expiry is null or road_licence_expiry < new.expires_on);
    elsif new.kind = 'inspection' then
      update public.trucks set inspection_expiry = new.expires_on where id = new.truck_id and company_id = new.company_id and (inspection_expiry is null or inspection_expiry < new.expires_on);
    end if;
  elsif new.subject = 'driver' and new.kind = 'driving_licence' then
    update public.drivers set license_expiry = new.expires_on where id = new.driver_id and company_id = new.company_id and (license_expiry is null or license_expiry < new.expires_on);
  end if;
  return new;
end $$;
revoke all on function private.sync_document_expiry() from public;

drop trigger if exists sync_expiry on public.documents;
create trigger sync_expiry after insert or update of expires_on, archived_at on public.documents for each row execute function private.sync_document_expiry();

-- ───────────────────────── 3. File storage ─────────────────────────
-- Files live at <company id>/<random>/<file name>. Only the company's office
-- staff can see them; operations and admins can add or remove them.

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public) values ('documents', 'documents', false) on conflict (id) do nothing;
    begin
      execute $u$ update storage.buckets set file_size_limit = 15728640, allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] where id = 'documents' $u$;
    exception when undefined_column then null;
    end;
    execute 'drop policy if exists "documents read" on storage.objects';
    execute $p$
      create policy "documents read" on storage.objects for select to authenticated
      using (bucket_id = 'documents' and (storage.foldername(name))[1] = public.my_company_id()::text and not public.is_driver())
    $p$;
    execute 'drop policy if exists "documents upload" on storage.objects';
    execute $p$
      create policy "documents upload" on storage.objects for insert to authenticated
      with check (bucket_id = 'documents' and (storage.foldername(name))[1] = public.my_company_id()::text and public.has_role('operations', 'admin'))
    $p$;
    execute 'drop policy if exists "documents delete" on storage.objects';
    execute $p$
      create policy "documents delete" on storage.objects for delete to authenticated
      using (bucket_id = 'documents' and (storage.foldername(name))[1] = public.my_company_id()::text and public.has_role('operations', 'admin'))
    $p$;
  end if;
end $$;

-- ───────────────────────── 4. Liquid cargo: litres loaded against litres delivered ─────────────────────────

-- The share of the load a company accepts as normal transit loss (0.005 = 0.5%),
-- and the price per litre it is charged for any shortage beyond that.
alter table public.companies add column if not exists cargo_loss_allowance numeric(6, 4) not null default 0.005;
alter table public.companies add column if not exists cargo_shortage_rate numeric(14, 2);
do $$ begin
  alter table public.companies add constraint companies_cargo_allowance check (cargo_loss_allowance >= 0 and cargo_loss_allowance < 0.1);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.companies add constraint companies_cargo_rate check (cargo_shortage_rate is null or cargo_shortage_rate >= 0);
exception when duplicate_object then null; end $$;

create table if not exists public.cargo_measurements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  trip_id uuid not null references public.trips (id) on delete cascade,
  stage text not null check (stage in ('loaded', 'delivered')),
  product text check (product in ('diesel', 'petrol', 'kerosene', 'jet_fuel', 'lpg', 'crude', 'edible_oil', 'water', 'other')),
  compartment text,
  litres numeric(12, 2) not null check (litres > 0 and litres < 200000),
  temperature_c numeric(5, 2) check (temperature_c between -20 and 80),
  litres_15c numeric(12, 2) check (litres_15c > 0 and litres_15c < 200000), -- from the depot or receiver's note, when printed there
  seals text,
  seals_intact boolean,
  document_no text,
  photo_path text,
  source text not null default 'office' check (source in ('office', 'driver')),
  driver_id uuid references public.drivers (id) on delete set null,
  client_id uuid,
  recorded_by uuid default auth.uid(),
  recorded_at timestamptz not null default now(),
  voided_at timestamptz
);
create unique index if not exists cargo_measurements_client on public.cargo_measurements (client_id) where client_id is not null;
create index if not exists cargo_measurements_trip on public.cargo_measurements (trip_id) where voided_at is null;
create index if not exists cargo_measurements_company_at on public.cargo_measurements (company_id, recorded_at desc);
alter table public.cargo_measurements enable row level security;

-- Office staff read; operations and admins record. Drivers record through driver_cargo_record() below.
drop policy if exists "company reads" on public.cargo_measurements;
create policy "company reads" on public.cargo_measurements for select using (company_id = public.my_company_id() and not public.is_driver());
drop policy if exists "role writes" on public.cargo_measurements;
create policy "role writes" on public.cargo_measurements for all
  using (company_id = public.my_company_id() and public.has_role('operations', 'admin'))
  with check (company_id = public.my_company_id() and public.has_role('operations', 'admin'));

drop trigger if exists same_company on public.cargo_measurements;
create trigger same_company before insert or update on public.cargo_measurements for each row
  execute function public.enforce_same_company('trip_id', 'trips', 'driver_id', 'drivers');
drop trigger if exists audit on public.cargo_measurements;
create trigger audit after insert or update or delete on public.cargo_measurements for each row execute function public.write_audit();

-- ───────────────────────── 5. Alerts when a delivery comes up short ─────────────────────────

create or replace function private.cargo_check(p_trip uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  t public.trips%rowtype;
  loaded numeric;
  delivered numeric;
  allowance numeric;
  short numeric;
begin
  select * into t from public.trips where id = p_trip;
  select coalesce(sum(litres) filter (where stage = 'loaded'), 0), coalesce(sum(litres) filter (where stage = 'delivered'), 0)
    into loaded, delivered from public.cargo_measurements where trip_id = p_trip and voided_at is null;
  select cargo_loss_allowance into allowance from public.companies where id = t.company_id;
  if loaded <= 0 or delivered <= 0 then return; end if;
  short := loaded - delivered;
  if short > loaded * coalesce(allowance, 0.005) then
    perform private.add_notification(
      t.company_id, 'cargo_short', case when short > loaded * 0.02 then 'critical' else 'warning' end,
      'Delivery short: ' || coalesce(t.reference, t.origin || ' → ' || t.destination),
      to_char(short, 'FM999,999,990') || ' L short of ' || to_char(loaded, 'FM999,999,990') || ' L loaded (' || to_char(short / loaded * 100, 'FM990.00') || '%), above the ' || to_char(coalesce(allowance, 0.005) * 100, 'FM990.0#') || '% allowance.',
      '/cargo?trip=' || t.id, array['operations', 'finance']);
  end if;
end $$;
revoke all on function private.cargo_check(uuid) from public;

-- ───────────────────────── 6. Drivers record litres from the road ─────────────────────────

create or replace function public.driver_cargo_record(
  p_trip uuid, p_stage text, p_litres numeric, p_temperature numeric default null, p_litres_15c numeric default null,
  p_compartment text default null, p_seals text default null, p_seals_intact boolean default null,
  p_document text default null, p_photo text default null, p_product text default null, p_client_id uuid default null
) returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.my_driver_id();
  t public.trips%rowtype;
begin
  if me is null then raise exception 'This login is not linked to a driver yet.'; end if;
  if p_client_id is not null and exists (select 1 from public.cargo_measurements where client_id = p_client_id) then
    return 'saved';
  end if;
  select * into t from public.trips where id = p_trip and driver_id = me;
  if not found then raise exception 'This trip is not assigned to you.'; end if;
  if p_stage not in ('loaded', 'delivered') then raise exception 'Unknown stage.'; end if;
  if p_stage = 'loaded' and t.status not in ('planned', 'assigned', 'ready', 'in_transit', 'delayed') then raise exception 'This trip has already been delivered.'; end if;
  if p_stage = 'delivered' and t.status not in ('in_transit', 'delayed', 'delivered') then raise exception 'Start the trip first.'; end if;
  if p_photo is not null and p_photo not like t.company_id::text || '/' || auth.uid()::text || '/%' then
    raise exception 'That photo does not belong to you.';
  end if;

  insert into public.cargo_measurements (company_id, trip_id, stage, product, compartment, litres, temperature_c, litres_15c, seals, seals_intact, document_no, photo_path, source, driver_id, client_id)
  values (t.company_id, t.id, p_stage, p_product, nullif(trim(p_compartment), ''), p_litres, p_temperature, p_litres_15c, nullif(trim(p_seals), ''), p_seals_intact,
          nullif(trim(p_document), ''), p_photo, 'driver', me, p_client_id);

  if p_seals_intact is false then
    perform private.add_notification(t.company_id, 'cargo_seals', 'critical',
      'Seals not intact: ' || coalesce(t.reference, t.origin || ' → ' || t.destination),
      (select full_name from public.drivers where id = me) || ' reported broken or missing seals at ' || case when p_stage = 'loaded' then 'loading' else 'delivery' end || '.',
      '/cargo?trip=' || t.id, array['operations']);
  end if;
  if p_stage = 'delivered' then perform private.cargo_check(t.id); end if;
  return 'saved';
end $$;
revoke all on function public.driver_cargo_record(uuid, text, numeric, numeric, numeric, text, text, boolean, text, text, text, uuid) from public, anon;
grant execute on function public.driver_cargo_record(uuid, text, numeric, numeric, numeric, text, text, boolean, text, text, text, uuid) to authenticated;

-- What the driver has recorded on their own trips (drivers can't read the table itself).
create or replace function public.driver_my_cargo()
returns table (trip_id uuid, stage text, litres numeric, compartment text, seals_intact boolean, recorded_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.trip_id, c.stage, c.litres, c.compartment, c.seals_intact, c.recorded_at
  from public.cargo_measurements c join public.trips t on t.id = c.trip_id
  where t.driver_id = public.my_driver_id() and public.my_driver_id() is not null and c.voided_at is null
  order by c.recorded_at desc limit 50
$$;
revoke all on function public.driver_my_cargo() from public, anon;
grant execute on function public.driver_my_cargo() to authenticated;

-- Office entries trigger the same shortage check.
create or replace function private.cargo_after_write()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.source = 'office' and new.stage = 'delivered' and new.voided_at is null then
    perform private.cargo_check(new.trip_id);
  end if;
  return new;
end $$;
revoke all on function private.cargo_after_write() from public;
drop trigger if exists cargo_after_write on public.cargo_measurements;
create trigger cargo_after_write after insert on public.cargo_measurements for each row execute function private.cargo_after_write();

commit;

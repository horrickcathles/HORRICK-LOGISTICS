-- Horrick Logistics — database schema
-- Run this once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to re-run: it only creates what is missing.

-- ───────────────────────── Companies & users ─────────────────────────

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country text not null default 'Tanzania',
  currency text not null default 'TZS',
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  full_name text,
  role text not null default 'owner' check (role in ('owner', 'manager', 'viewer')),
  created_at timestamptz not null default now()
);

-- The company of the signed-in user. Used by every security rule below.
create or replace function public.my_company_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select company_id from public.profiles where id = auth.uid()
$$;

-- When someone signs up, create their company and profile automatically.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_company_id uuid;
begin
  insert into public.companies (name)
  values (coalesce(nullif(new.raw_user_meta_data ->> 'company_name', ''), 'My Company'))
  returning id into new_company_id;

  insert into public.profiles (id, company_id, full_name)
  values (new.id, new_company_id, new.raw_user_meta_data ->> 'full_name');

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── Fleet ─────────────────────────

create table if not exists public.trucks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  plate_number text not null,
  make text,
  model text,
  year int,
  capacity_tonnes numeric(8, 2),
  status text not null default 'active' check (status in ('active', 'maintenance', 'inactive')),
  notes text,
  created_at timestamptz not null default now(),
  unique (company_id, plate_number)
);

create table if not exists public.drivers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  full_name text not null,
  phone text,
  license_number text,
  license_expiry date,
  status text not null default 'active' check (status in ('active', 'on_leave', 'inactive')),
  created_at timestamptz not null default now()
);

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  truck_id uuid references public.trucks (id) on delete set null,
  driver_id uuid references public.drivers (id) on delete set null,
  client_name text,
  cargo text,
  origin text not null,
  destination text not null,
  distance_km numeric(10, 1),
  start_date date not null default current_date,
  end_date date,
  status text not null default 'planned' check (status in ('planned', 'in_transit', 'delivered', 'cancelled')),
  revenue numeric(14, 2) not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.my_company_id() references public.companies (id) on delete cascade,
  truck_id uuid references public.trucks (id) on delete set null,
  trip_id uuid references public.trips (id) on delete set null,
  category text not null check (category in ('fuel', 'tolls', 'repairs', 'salary', 'permits', 'other')),
  amount numeric(14, 2) not null check (amount >= 0),
  litres numeric(10, 2),
  expense_date date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists trucks_company_idx on public.trucks (company_id);
create index if not exists drivers_company_idx on public.drivers (company_id);
create index if not exists trips_company_idx on public.trips (company_id, start_date desc);
create index if not exists expenses_company_idx on public.expenses (company_id, expense_date desc);

-- ───────────────────────── Security (each company sees only its own data) ─────────────────────────

alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.trucks enable row level security;
alter table public.drivers enable row level security;
alter table public.trips enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "own company" on public.companies;
create policy "own company" on public.companies
  for select using (id = public.my_company_id());

drop policy if exists "owner updates company" on public.companies;
create policy "owner updates company" on public.companies
  for update using (id = public.my_company_id());

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for select using (company_id = public.my_company_id());

drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles
  for update using (id = auth.uid()) with check (company_id = public.my_company_id());

do $$
declare
  t text;
begin
  foreach t in array array['trucks', 'drivers', 'trips', 'expenses'] loop
    execute format('drop policy if exists "company rows" on public.%I', t);
    execute format(
      'create policy "company rows" on public.%I for all using (company_id = public.my_company_id()) with check (company_id = public.my_company_id())',
      t
    );
  end loop;
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- Horrick Logistics — migration 004: documents & compliance
-- Insurance, road licences, inspections, permits, driving licences, contracts:
-- one place for the papers, their files and their expiry dates.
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

commit;

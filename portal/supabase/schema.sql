-- ============================================================
-- MADARIS & MASAJID JOB & SERVICES PORTAL — Supabase schema
-- Run once in Supabase SQL Editor. Safe to re-run.
-- Public anon key is used by the static portal.
-- ============================================================

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null default '',
  org text not null default '',
  department text not null default 'hifz',
  country text not null default 'NP',
  city text not null default '',
  salary text not null default '',
  facilities jsonb not null default '[]'::jsonb,
  phone text not null default '',
  description text not null default '',
  status text not null default 'active',
  image_url text not null default ''
);

create table if not exists public.candidates (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null default '',
  department text not null default 'hifz',
  country text not null default 'NP',
  city text not null default '',
  degree text not null default '',
  experience text not null default '',
  desired_salary text not null default '',
  phone text not null default '',
  bio text not null default '',
  status text not null default 'active',
  image_url text not null default ''
);

create table if not exists public.visitor_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  country text not null default '',
  city text not null default '',
  region text not null default '',
  device text not null default '',
  os text not null default '',
  path text not null default '',
  lang text not null default 'ur'
);

create index if not exists jobs_created_at_idx on public.jobs (created_at desc);
create index if not exists jobs_department_idx on public.jobs (department);
create index if not exists candidates_created_at_idx on public.candidates (created_at desc);
create index if not exists visitor_logs_created_at_idx on public.visitor_logs (created_at desc);

alter table public.jobs enable row level security;
alter table public.candidates enable row level security;
alter table public.visitor_logs enable row level security;

drop policy if exists "public_jobs_all" on public.jobs;
create policy "public_jobs_all" on public.jobs
  for all to anon using (true) with check (true);

drop policy if exists "public_candidates_all" on public.candidates;
create policy "public_candidates_all" on public.candidates
  for all to anon using (true) with check (true);

drop policy if exists "public_visitor_logs_all" on public.visitor_logs;
create policy "public_visitor_logs_all" on public.visitor_logs
  for all to anon using (true) with check (true);

grant usage on schema public to anon;
grant select, insert, update, delete on public.jobs to anon;
grant select, insert, update, delete on public.candidates to anon;
grant select, insert, update, delete on public.visitor_logs to anon;

-- NOTE: admin edit/delete is gated client-side by a device-local PIN.
-- For a truly secure production admin, move those writes behind a
-- server-side function/service-role endpoint. Never ship the secret key.

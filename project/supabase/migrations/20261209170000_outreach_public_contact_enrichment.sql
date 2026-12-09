begin;

alter table public.outreach_partners
  add column if not exists contact_checked_at timestamptz;

alter table public.outreach_discovery_runs
  add column if not exists pages_checked integer not null default 0,
  add column if not exists contacts_found integer not null default 0;

commit;

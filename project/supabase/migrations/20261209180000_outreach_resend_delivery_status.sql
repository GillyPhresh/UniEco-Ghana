begin;

alter table public.outreach_partners
  add column if not exists email_last_event text,
  add column if not exists email_checked_at timestamptz;

commit;

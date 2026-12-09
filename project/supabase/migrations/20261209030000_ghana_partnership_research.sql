begin;
create table public.outreach_partners(url text primary key, organisation text not null, notice text not null, channel text, found_at timestamptz not null default now(), reviewed_at timestamptz);
alter table public.outreach_partners enable row level security;
revoke all on public.outreach_partners from public,anon,authenticated;
create policy outreach_partner_management on public.outreach_partners for all to authenticated using (
 public.is_super_admin() and exists(select from public.profiles where id=auth.uid() and is_active and status='active')
);
grant select,update(reviewed_at) on public.outreach_partners to authenticated;
insert into public.outreach_partners(url,organisation,notice,channel) values
 ('https://openlabs.edu.gh/partner/','OpenLabs Ghana','Education and technology partnerships','partnerus@openlabs.edu.gh');
create function public.discover_ghana_partnerships() returns void language sql security definer set search_path=pg_catalog,public as $$
 insert into public.outreach_partners(url,organisation,notice)
 select canonical_url,source_label,title from public.campus_feed_public_items
 where published_at>now()-interval '14 days' and canonical_url ~* '^https://([a-z0-9-]+\.)+gh/'
 and concat_ws(' ',title,excerpt) ~* '(partner with us|call for (partners|exhibitors|sponsors)|inviting (partners|exhibitors)|partnership proposals)'
 and length(trim(source_label))>0 and length(trim(title))>0
 order by published_at desc limit 100 on conflict do nothing;
$$;
revoke all on function public.discover_ghana_partnerships() from public,anon,authenticated;
select public.discover_ghana_partnerships();
select cron.schedule('unieco-ghana-partnership-discovery','15 7 * * *','select public.discover_ghana_partnerships()');
commit;

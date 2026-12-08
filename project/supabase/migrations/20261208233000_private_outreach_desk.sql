begin;
create table public.outreach_desk_drafts(id uuid primary key default gen_random_uuid(), address text not null, channel text not null, evidence text not null, body text not null, state text not null default 'pending', created_at timestamptz not null default now(), unique(address,channel,evidence));
create table public.outreach_desk_stops(address text primary key);
create table public.outreach_desk_history(id bigint generated always as identity primary key, actor uuid not null, action text not null, subject text not null, created_at timestamptz not null default now());
alter table public.outreach_desk_drafts enable row level security;
alter table public.outreach_desk_stops enable row level security;
alter table public.outreach_desk_history enable row level security;
revoke all on public.outreach_desk_drafts,public.outreach_desk_stops,public.outreach_desk_history from public,anon,authenticated;
create function public.manage_outreach_desk(op text, address_input text default '', channel_input text default '', evidence_input text default '', target uuid default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare addr text:=lower(trim(address_input)); item public.outreach_desk_drafts; result jsonb;
begin
if auth.uid() is null or not coalesce(public.is_super_admin(),false) or not exists(select from public.profiles where id=auth.uid() and is_active and status='active') then raise insufficient_privilege; end if;
if op='list' then
return jsonb_build_object('drafts',coalesce((select jsonb_agg(d order by d.created_at desc) from (select * from public.outreach_desk_drafts order by created_at desc limit 100)d),'[]'::jsonb),'audit',coalesce((select jsonb_agg(h order by h.id desc) from (select id,action,created_at from public.outreach_desk_history order by id desc limit 20)h),'[]'::jsonb));
end if;
if op in ('approve','reject','simulate') then select address into strict addr from public.outreach_desk_drafts where id=target; end if;
if addr is null or length(addr) not between 2 and 254 then raise exception 'Enter a valid contact address'; end if;
perform pg_advisory_xact_lock(hashtextextended(addr,0));
if op='stop' then
insert into public.outreach_desk_stops values(addr) on conflict do nothing;
update public.outreach_desk_drafts set state='blocked' where address=addr and state in ('approved','pending');
elsif exists(select from public.outreach_desk_stops where address=addr) then raise exception 'Contact has opted out';
elsif op='create' then
if channel_input is null or channel_input not in ('Email','Social reply') or evidence_input is null or length(trim(evidence_input)) not between 5 and 500 then raise exception 'Record the channel and permission evidence'; end if;
insert into public.outreach_desk_drafts(address,channel,evidence,body) values(addr,channel_input,trim(evidence_input),'Thank you for your interest in UniEco Ghana. Discover businesses, services and opportunities at https://uniecoghana.com/. Reply STOP to unsubscribe.') returning id into target;
elsif op in ('approve','reject','simulate') then
update public.outreach_desk_drafts set state=case op when 'approve' then 'approved' when 'reject' then 'rejected' else 'simulated' end where id=target and state=case op when 'simulate' then 'approved' else 'pending' end returning * into item;
if not found then raise exception 'Draft status has changed'; end if;
else raise exception 'Unknown action'; end if;
insert into public.outreach_desk_history(actor,action,subject) values(auth.uid(),op,coalesce(target::text,addr));
return '{}'::jsonb;
end $$;
revoke all on function public.manage_outreach_desk(text,text,text,text,uuid) from public,anon;
grant execute on function public.manage_outreach_desk(text,text,text,text,uuid) to authenticated;
commit;

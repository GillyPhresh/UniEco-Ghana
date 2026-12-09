begin;
alter table public.outreach_invites add column if not exists marketing_opt_in boolean not null default false, add column if not exists marketing_confirmed_at timestamptz, add column if not exists marketing_unsubscribed_at timestamptz;
create or replace function public.invitation_transition(op text, val text, h text, s text, actor_id uuid, opt_in boolean) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare x public.outreach_invites; d public.outreach_desk_drafts; addr text; msg text:='Thank you for requesting a UniEco Ghana invitation. Join at https://uniecoghana.com/signup to discover campus businesses, events and opportunities. You can reply to this email if you need help.';
begin
perform pg_advisory_xact_lock(912045871);
if op='request' then
addr:=lower(trim(val));
if length(addr)>254 or addr!~'^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or h!~'^[a-f0-9]{64}$' or s!~'^[a-f0-9]{64}$' then raise exception 'Invalid request'; end if;
if exists(select from public.outreach_desk_stops where address=addr) or exists(select from public.profiles where lower(email)=addr) or (select count(*) from public.outreach_invites where requested>now()-interval '1 day')>=20 then return '{}'; end if;
insert into public.outreach_invites(address,confirm_hash,stop_hash,marketing_opt_in) values(addr,h,s,opt_in) on conflict(address) do update set requested=now(),confirm_hash=h,stop_hash=s,marketing_opt_in=opt_in where outreach_invites.confirmed is null and outreach_invites.requested<now()-interval '1 day' returning * into x;
if not found then return '{}'; end if;
return jsonb_build_object('address',addr);
end if;
if op in ('stop','confirm') then select * into x from public.outreach_invites where (op='stop' and val in (stop_hash,delivery_stop_hash)) or (op='confirm' and confirm_hash=val);
else select * into x from public.outreach_invites where draft=val::uuid; end if;
if not found then raise exception 'Invitation unavailable'; end if;
perform pg_advisory_xact_lock(hashtextextended(x.address,0));
if op='stop' then insert into public.outreach_desk_stops values(x.address) on conflict do nothing;
update public.outreach_invites set marketing_unsubscribed_at=now() where address=x.address and marketing_opt_in;
update public.outreach_desk_drafts set state='blocked' where address=x.address and state in ('approved','pending');return '{}';end if;
if exists(select from public.outreach_desk_stops where address=x.address) then raise exception 'Contact opted out'; end if;
if op='confirm' then
msg:=case mod(get_byte(decode(md5(x.address),'hex'),0),3) when 0 then 'Looking for an opportunity after class? Join UniEco Ghana to explore scholarships, events and campus news: https://uniecoghana.com/signup.' when 1 then 'Need a service near your campus? Discover businesses serving tertiary communities across Ghana. Start here: https://uniecoghana.com/signup.' else 'Your invitation to UniEco Ghana is ready. Explore campus conversations, local businesses and opportunities at https://uniecoghana.com/signup.' end;
if x.confirmed is not null then return '{}'; end if;
if now()>x.requested+interval '24 hours' then raise exception 'Confirmation expired'; end if;
insert into public.outreach_desk_drafts(address,channel,evidence,body) values(x.address,'Email','Confirmed website invitation request · '||now()::text,msg) returning * into d;
update public.outreach_invites set confirmed=now(),draft=d.id,marketing_confirmed_at=case when marketing_opt_in then now() end where address=x.address;
elsif op in ('claim','accepted','uncertain') then
if not exists(select from public.profiles p join public.user_roles r on r.id=p.role_id where p.id=actor_id and p.is_active and p.status='active' and r.name='super_admin') then raise insufficient_privilege; end if;
if op='claim' then
update public.outreach_desk_drafts set state='sending' where id=x.draft and state='approved' and address=x.address and x.confirmed is not null returning * into d;
if not found then raise exception 'Invitation is not ready';end if;
update public.outreach_invites set delivery_stop_hash=s where address=x.address;
else update public.outreach_desk_drafts set state=op where id=x.draft and state='sending';if not found then raise exception 'Not sending';end if;
update public.outreach_invites set receipt=h where address=x.address;end if;
insert into public.outreach_desk_history(actor,action,subject) values(actor_id,op,x.draft::text);
else raise exception 'Unknown transition';end if;
return case when op='claim' then jsonb_build_object('address',x.address,'body',d.body) else '{}'::jsonb end;
end $$;

revoke all on function public.invitation_transition(text,text,text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.invitation_transition(text,text,text,text,uuid,boolean) to service_role;
commit;

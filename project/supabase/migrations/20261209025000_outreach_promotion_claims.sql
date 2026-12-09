begin;
create table public.outreach_promotions (
 id uuid primary key default gen_random_uuid(), actor uuid not null, address text not null,
 subject text not null, body text not null, unsubscribe_hash text unique not null,
 state text not null default 'claimed', receipt text, created_at timestamptz not null default now()
);
alter table public.outreach_promotions enable row level security;
revoke all on public.outreach_promotions from public, anon, authenticated;
create index outreach_promotions_recent on public.outreach_promotions(address,created_at desc);
create function public.claim_outreach_promotion(admin_id uuid,recipient text,title text,message text,stop_hash text)
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare delivery uuid;
begin
 if not exists(select from public.profiles p join public.user_roles r on r.id=p.role_id
 where p.id=admin_id and p.is_active and p.status='active' and r.name='super_admin') then raise insufficient_privilege;end if;
 if length(title) not between 4 and 120 or title ~ '[[:cntrl:]]' or length(message) not between 20 and 2000 or stop_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid message';end if;
 perform pg_advisory_xact_lock(912045871);
 perform pg_advisory_xact_lock(hashtextextended(recipient,0));
 if not exists(select from public.outreach_invites i where i.address=recipient and i.confirmed is not null
 and i.marketing_opt_in and i.marketing_confirmed_at is not null and i.marketing_unsubscribed_at is null)
 or exists(select from public.outreach_desk_stops where address=recipient)
 or exists(select from public.outreach_promotions where address=recipient and (created_at>now()-interval '7 days' or (subject=title and body=message)))
 or (select count(*) from public.outreach_promotions where created_at>now()-interval '1 day')>=100 then return null;end if;
 insert into public.outreach_promotions(actor,address,subject,body,unsubscribe_hash) values(admin_id,recipient,title,message,stop_hash) returning id into delivery;
 return delivery;
end $$;
revoke all on function public.claim_outreach_promotion(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.claim_outreach_promotion(uuid,text,text,text,text) to service_role;
grant select,update on public.outreach_promotions to service_role;
commit;

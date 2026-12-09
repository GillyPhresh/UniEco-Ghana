begin;

alter table public.outreach_partners
  add column if not exists lead_type text not null default 'partnership',
  add column if not exists last_seen_at timestamptz not null default now(),
  add column if not exists email_unsubscribe_hash text unique;

create table if not exists public.outreach_discovery_runs (
  id bigint generated always as identity primary key,
  discovered_count integer not null default 0,
  ready_count integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.outreach_discovery_runs enable row level security;
revoke all on public.outreach_discovery_runs from public,anon,authenticated;
create policy outreach_discovery_admin_read on public.outreach_discovery_runs
  for select to authenticated using (
    public.is_super_admin() and exists(
      select from public.profiles where id=auth.uid() and is_active and status='active'
    )
  );
grant select on public.outreach_discovery_runs to authenticated;

create or replace function public.discover_ghana_partnerships() returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  item record;
  address_match text[];
  public_address text;
  draft_subject text;
  draft_body text;
  lead_kind text;
  found_count integer:=0;
  ready_count integer:=0;
begin
  for item in
    select canonical_url,source_label,title,excerpt,category,published_at
    from public.campus_feed_public_items
    where published_at>now()-interval '45 days'
      and category in ('opportunities','events','notices')
      and concat_ws(' ',title,excerpt) ~* '(scholarship|internship|training|workshop|career|job|grant|funding|entrepreneur|startup|business|enterprise|exhibitor|partner|sponsor|application|competition|innovation|conference|forum|event|call for)'
      and canonical_url ~ '^https://'
      and length(trim(source_label)) between 2 and 120
      and length(trim(title)) between 8 and 220
    order by published_at desc nulls last
    limit 250
  loop
    address_match:=regexp_match(
      coalesce(item.excerpt,''),
      '(?i)([[:alnum:]_.%+-]*(partnership|partners?|collab(orations?)?|media|press|contact|info|business|communications|office)[[:alnum:]_.%+-]*@[[:alnum:].-]+\.[a-z]{2,})'
    );
    public_address:=case when address_match is null then null else lower(address_match[1]) end;
    lead_kind:=case when item.category='events' then 'event' when item.category='notices' then 'notice' else 'opportunity' end;
    draft_subject:=left('Could UniEco share: '||item.title||'?',118);
    draft_body:=format(
      E'Hello %s team,\n\nI’m Gilbert Asare Marfo, Managing Director of UniEco Ghana. I came across your public %s notice, “%s”.\n\nUniEco helps people across Ghana’s tertiary communities discover relevant opportunities, events and organisations. Would you welcome us sharing this notice with our community and linking readers directly to your official information? We would use your published details and application instructions without implying an endorsement or changing your terms.\n\nOriginal notice: %s\n\nIf this is of interest, please let me know the preferred contact or any conditions for sharing it. If I have reached the wrong inbox, please point me to the appropriate public contact.\n\nKind regards,\nGilbert Asare Marfo\nManaging Director, UniEco Ghana\ninfo@uniecoghana.com',
      item.source_label,lead_kind,item.title,item.canonical_url
    );
    insert into public.outreach_partners(url,organisation,notice,channel,lead_type,email_subject,email_body,last_seen_at)
    values(item.canonical_url,item.source_label,item.title,public_address,lead_kind,
      case when public_address is null then null else draft_subject end,
      case when public_address is null then null else draft_body end,now())
    on conflict(url) do update set
      organisation=excluded.organisation,
      notice=excluded.notice,
      lead_type=excluded.lead_type,
      channel=case when public.outreach_partners.email_state is null and public.outreach_partners.reviewed_at is null
        then coalesce(excluded.channel,public.outreach_partners.channel) else public.outreach_partners.channel end,
      email_subject=case when public.outreach_partners.email_state is null and public.outreach_partners.reviewed_at is null
        then coalesce(excluded.email_subject,public.outreach_partners.email_subject) else public.outreach_partners.email_subject end,
      email_body=case when public.outreach_partners.email_state is null and public.outreach_partners.reviewed_at is null
        then coalesce(excluded.email_body,public.outreach_partners.email_body) else public.outreach_partners.email_body end,
      last_seen_at=now();
    found_count:=found_count+1;
    if public_address is not null then ready_count:=ready_count+1; end if;
  end loop;
  insert into public.outreach_discovery_runs(discovered_count,ready_count) values(found_count,ready_count);
end;
$$;

create or replace function public.refresh_ghana_partnerships() returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare latest public.outreach_discovery_runs;
begin
  if auth.uid() is null or not coalesce(public.is_super_admin(),false)
     or not exists(select from public.profiles where id=auth.uid() and is_active and status='active') then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('unieco-outreach-discovery',0));
  select * into latest from public.outreach_discovery_runs order by id desc limit 1;
  if found and latest.created_at>now()-interval '5 minutes' then
    return jsonb_build_object('status','recent','discovered',latest.discovered_count,'ready',latest.ready_count,'checked_at',latest.created_at);
  end if;
  perform public.discover_ghana_partnerships();
  select * into latest from public.outreach_discovery_runs order by id desc limit 1;
  return jsonb_build_object('status','refreshed','discovered',latest.discovered_count,'ready',latest.ready_count,'checked_at',latest.created_at);
end;
$$;
revoke all on function public.refresh_ghana_partnerships() from public,anon;
grant execute on function public.refresh_ghana_partnerships() to authenticated;

drop function public.claim_partner_email(uuid,text,text,text,text);
create function public.claim_partner_email(actor uuid, listing text, expected_address text, expected_subject text, expected_body text, stop_hash text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare r public.outreach_partners;
begin
 if not exists(select from public.profiles p join public.user_roles u on u.id=p.role_id where p.id=actor and p.is_active and p.status='active' and u.name='super_admin') then raise insufficient_privilege; end if;
 if stop_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid unsubscribe token'; end if;
 perform pg_advisory_xact_lock(hashtextextended(lower(expected_address),0));
 update public.outreach_partners set email_state='Pending confirmation',email_actor=actor,email_unsubscribe_hash=stop_hash
 where url=listing and email_state is null and reviewed_at is null and channel=expected_address
 and email_subject=expected_subject and email_body=expected_body and channel ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
 and lead_type in ('partnership','opportunity','event','notice')
 and not exists(select from public.outreach_desk_stops s where s.address=lower(expected_address))
 and not exists(select from public.outreach_partners p where lower(p.channel)=lower(expected_address) and (p.reviewed_at is not null or p.email_state is not null))
 returning * into r;
 if not found then return null; end if;
 return jsonb_build_object('address',r.channel,'subject',r.email_subject,'body',r.email_body);
end $$;
revoke all on function public.claim_partner_email(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.claim_partner_email(uuid,text,text,text,text,text) to service_role;

commit;

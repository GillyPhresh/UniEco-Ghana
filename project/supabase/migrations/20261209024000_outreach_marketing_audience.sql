begin;
create function public.outreach_marketing_audience() returns table(address text, confirmed_at timestamptz)
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
  if auth.uid() is null or not coalesce(public.is_super_admin(),false)
    or not exists(select from public.profiles where id=auth.uid() and is_active and status='active')
  then raise insufficient_privilege; end if;
  return query select i.address,i.marketing_confirmed_at from public.outreach_invites i
    where i.marketing_opt_in and i.confirmed is not null and i.marketing_confirmed_at is not null
      and i.marketing_unsubscribed_at is null
      and not exists(select from public.outreach_desk_stops s where s.address=i.address)
    order by i.marketing_confirmed_at desc, i.address limit 100;
end $$;
revoke all on function public.outreach_marketing_audience() from public,anon;
grant execute on function public.outreach_marketing_audience() to authenticated;
commit;

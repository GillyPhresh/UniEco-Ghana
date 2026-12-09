create function public.activity_section(n public.notifications) returns text
language sql immutable security invoker set search_path='' as $$
 select case
 when n.category='messages' or n.type in ('message','new_message') then 'messages'
 when coalesce(nullif(n.action_url,''),n.link,'') ~ '^((https://(www\.)?uniecoghana\.com)?/campus-mate)(/|[?#]|$)' then 'mate'
 when n.type in ('daily_ghana_brief','weekly_student_digest','campus_update') or n.category='events'
   or coalesce(nullif(n.action_url,''),n.link,'') ~ '^((https://(www\.)?uniecoghana\.com)?/(updates|events))(/|[?#]|$)' then 'updates'
 when n.type like 'community\_%' then 'home'
 when n.type like '%referral%' or n.category in ('payments','verification','subscriptions') or n.type in ('profile_complete_nudge','registration_welcome','student_welcome','vendor_welcome') then 'account'
 when n.type='seller_discovery' or n.category in ('businesses','orders','reviews') then 'shop'
 else 'bell' end
$$;
create function public.my_activity_counts(include_reminders boolean) returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_object_agg(section,qty),'{}'::jsonb) from (
 select public.activity_section(n) section,count(*) qty from public.notifications n
 where n.user_id=(select auth.uid()) and not n.is_read
 and (include_reminders or n.type is distinct from 'registration_payment_required') group by 1) totals
$$;
create function public.read_my_activity_section(section text,filter_category text,include_reminders boolean) returns void
language sql security definer set search_path='' as $$
 update public.notifications n set is_read=true where n.user_id=(select auth.uid()) and not n.is_read
 and section in ('home','updates','account','shop','mate','bell') and public.activity_section(n)=section
 and (filter_category is null or n.category=filter_category)
 and (include_reminders or n.type is distinct from 'registration_payment_required')
$$;
revoke all on function public.my_activity_counts(boolean),public.read_my_activity_section(text,text,boolean) from public,anon;
grant execute on function public.my_activity_counts(boolean),public.read_my_activity_section(text,text,boolean) to authenticated;

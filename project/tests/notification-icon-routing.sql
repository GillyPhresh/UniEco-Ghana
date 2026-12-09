-- Run after the routing migration. No fixture accounts or persisted alerts.
do $$
declare bad integer;
begin
 select count(*) into bad from (values
 ('announcements','daily_ghana_brief','updates'),('announcements','seller_discovery','shop'),
 ('businesses','referral_link_ready','account'),('general','community_new_follower','home'),
 ('verification','student_verification_approved','account'),('orders','order_placed','shop'),
 ('messages','new_message','messages'),('general','support_ticket_update','bell'),
 ('announcements','broadcast','bell'),('general',null,'bell')) t(category,kind,expected)
 where public.activity_section(jsonb_populate_record(null::public.notifications,jsonb_build_object('category',category,'type',kind)))<>expected;
 if bad>0 then raise exception 'Incorrect notification destinations'; end if;
 if has_function_privilege('anon','public.read_my_activity_section(text,text,boolean)','execute') then raise exception 'Public read-state mutation'; end if;
end $$;

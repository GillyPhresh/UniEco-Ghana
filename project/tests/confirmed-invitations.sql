-- Local only; wrap migrations and this fixture in a rolled-back transaction.
do $$
declare uid uuid:=gen_random_uuid(); d uuid; r jsonb;
begin
insert into auth.users(id,email,raw_user_meta_data) values(uid,uid::text||'@example.invalid','{}');
update public.profiles set role_id=6,status='active',is_active=true where id=uid;
r:=public.invitation_transition('request','test-invite@example.invalid',repeat('1',64),repeat('2',64));
if r->>'address' is null then raise exception 'Missing request';end if;
if public.invitation_transition('request','test-invite@example.invalid',repeat('3',64),repeat('4',64))<>'{}'::jsonb then raise exception 'Duplicate request';end if;
perform public.invitation_transition('confirm',repeat('1',64));
perform public.invitation_transition('confirm',repeat('1',64));
select draft into strict d from public.outreach_invites where address='test-invite@example.invalid';
update public.outreach_desk_drafts set state='approved' where id=d;
perform public.invitation_transition('claim',d::text,'',repeat('5',64),uid);
begin perform public.invitation_transition('claim',d::text,'',repeat('5',64),uid);raise exception 'Duplicate allowed';
exception when raise_exception then if sqlerrm<>'Invitation is not ready' then raise;end if;end;
perform public.invitation_transition('accepted',d::text,'mock-provider-id','',uid);
perform public.invitation_transition('stop',repeat('2',64));
if not exists(select from public.outreach_desk_stops where address='test-invite@example.invalid') then raise exception 'Stop failed';end if;
end $$;

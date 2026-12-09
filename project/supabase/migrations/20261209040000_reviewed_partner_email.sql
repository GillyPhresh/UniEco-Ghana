begin;
alter table public.outreach_partners add column email_subject text, add column email_body text,
 add column email_state text, add column email_actor uuid, add column email_receipt text;
update public.outreach_partners set email_subject='Could UniEco share an OpenLabs opportunity with Ghanaian students?',
 email_body=E'Hello OpenLabs team,\n\nI’m Gilbert Asare Marfo, founder of UniEco Ghana. We help students across Ghana’s tertiary institutions find training, events and local businesses.\n\nDoes OpenLabs have an upcoming workshop or training programme you would like us to feature? If so, please send the dates, eligibility requirements and official application link so we can direct interested students to you.\n\nBest regards,\nGilbert Asare Marfo\nManaging Director, UniEco Ghana\ninfo@uniecoghana.com'
 where url='https://openlabs.edu.gh/partner/' and channel='partnerus@openlabs.edu.gh';
create function public.claim_partner_email(actor uuid, listing text, expected_address text, expected_subject text, expected_body text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare r public.outreach_partners;
begin
 if not exists(select from public.profiles p join public.user_roles u on u.id=p.role_id where p.id=actor and p.is_active and p.status='active' and u.name='super_admin') then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(lower(expected_address),0));
 update public.outreach_partners set email_state='Pending confirmation',email_actor=actor
 where url=listing and email_state is null and reviewed_at is null and channel=expected_address
 and email_subject=expected_subject and email_body=expected_body and channel ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
 and not exists(select from public.outreach_desk_stops s where s.address=lower(expected_address))
 and not exists(select from public.outreach_partners p where lower(p.channel)=lower(expected_address) and (p.reviewed_at is not null or p.email_state is not null))
 returning * into r;
 if not found then return null; end if;
 return jsonb_build_object('address',r.channel,'subject',r.email_subject,'body',r.email_body);
end $$;
revoke all on function public.claim_partner_email(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.claim_partner_email(uuid,text,text,text,text) to service_role;
grant select,update on public.outreach_partners to service_role;
commit;

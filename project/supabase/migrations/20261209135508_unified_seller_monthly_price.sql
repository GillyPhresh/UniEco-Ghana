CREATE OR REPLACE FUNCTION public.create_subscription_payment_intent(
  p_vendor_id uuid,
  p_provider text,
  p_mobile_number text DEFAULT NULL,
  p_mobile_network text DEFAULT NULL,
  p_auto_renew boolean DEFAULT false,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  vendor_row record;
  payment_row public.payments%ROWTYPE;
  amount_due numeric(12,2);
  plan_name text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  IF p_provider IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.payment_providers WHERE name = p_provider AND is_enabled
  ) THEN RAISE EXCEPTION 'Selected payment provider is not enabled' USING ERRCODE = '22023'; END IF;

  SELECT vendor.id, vendor.is_student_business, vendor.owner_id
  INTO vendor_row FROM public.vendors vendor WHERE vendor.id = p_vendor_id FOR UPDATE;
  IF NOT FOUND OR vendor_row.owner_id <> auth.uid() THEN RAISE EXCEPTION 'Vendor not owned by caller' USING ERRCODE = '42501'; END IF;

  IF vendor_row.is_student_business
    AND public.current_app_role() = 'student_vendor'
    AND EXISTS (SELECT 1 FROM public.student_profiles sp WHERE sp.user_id = auth.uid() AND sp.is_verified_student)
  THEN amount_due := 10; plan_name := 'student_vendor';
  ELSE amount_due := 10; plan_name := 'external_vendor';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO payment_row FROM public.payments
    WHERE user_id = auth.uid() AND idempotency_key = p_idempotency_key
    FOR UPDATE;
    IF FOUND THEN RETURN to_jsonb(payment_row); END IF;
  END IF;
  PERFORM public.enforce_financial_rate_limit('subscription_payment_intent');

  INSERT INTO public.payments (
    payment_reference, provider, user_id, vendor_id, payment_type, entity_id,
    amount, currency, mobile_number, mobile_network, status, idempotency_key, webhook_data
  ) VALUES (
    public.financial_reference('PAY'), p_provider, auth.uid(), p_vendor_id, 'subscription', p_vendor_id,
    amount_due, 'GHS', p_mobile_number, p_mobile_network,
    CASE WHEN p_provider = 'manual' THEN 'pending' ELSE 'initiated' END,
    p_idempotency_key, jsonb_build_object('subscription_plan', plan_name, 'auto_renew', false)
  ) RETURNING * INTO payment_row;

  INSERT INTO public.transaction_audit_log (payment_id, new_status, changed_by, reason, metadata)
  VALUES (payment_row.id, payment_row.status, auth.uid(), 'subscription_payment_intent_created',
    jsonb_build_object('plan', plan_name, 'amount', amount_due));
  INSERT INTO public.payment_status_history (payment_id, status, event_type, description, actor_type)
  VALUES (payment_row.id, payment_row.status, 'intent_created', 'Subscription payment intent created', 'user');
  RETURN to_jsonb(payment_row);
END
$$;

-- Only the badge decision is public; never expose subscription or payment rows.
create schema if not exists seller_private;
revoke all on schema seller_private from public;
grant usage on schema seller_private to anon, authenticated;
create function seller_private.has_paid_badge(seller uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists (
   select 1 from public.vendors v
   join public.subscriptions s on s.vendor_id=v.id
   join public.payments p on p.id=s.last_payment_id and p.vendor_id=v.id
   where v.id=seller and v.is_active and v.is_verified
     and (not v.is_student_business or exists(select 1 from public.student_profiles sp
          where sp.user_id=v.owner_id and sp.is_verified_student))
     and s.status='active' and s.started_at<=now() and s.ends_at>now()
     and p.payment_type='subscription' and p.status='success' and p.amount>0
 );
$$;
revoke all on function seller_private.has_paid_badge(uuid) from public;
grant execute on function seller_private.has_paid_badge(uuid) to anon,authenticated;
create function public.seller_plan_badge(public.vendors) returns boolean
language sql stable security invoker set search_path='' as $$
 select seller_private.has_paid_badge($1.id);
$$;
grant execute on function public.seller_plan_badge(public.vendors) to anon,authenticated;

create table public.seller_digest_preferences (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 category text check(length(category) between 1 and 100),
 campus uuid references public.universities(id) on delete cascade
);
alter table public.seller_digest_preferences enable row level security;
revoke all on public.seller_digest_preferences from public,anon,authenticated;
grant select,insert,update,delete on public.seller_digest_preferences to authenticated;
create policy own_seller_digest on public.seller_digest_preferences for all to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

create function seller_private.queue_digest() returns void language plpgsql security invoker set search_path='' as $$
declare day_start timestamptz := date_trunc('day',now() at time zone 'Africa/Accra') at time zone 'Africa/Accra';
begin
 if not pg_try_advisory_xact_lock(hashtext('seller_digest')) then return; end if;
 with eligible as materialized (
   select v.id,v.business_slug,v.business_name,v.university_id,b.category
   from public.vendors v join public.businesses b on b.vendor_id=v.id and b.is_active
   where not v.is_temporarily_closed and seller_private.has_paid_badge(v.id)
 ), picks as materialized (
   select pref.user_id,shop.* from public.seller_digest_preferences pref
   join public.profiles u on u.id=pref.user_id and u.is_active
   cross join lateral (select e.* from eligible e where
       (pref.campus is null or e.university_id=pref.campus)
       and (pref.category is null or e.category=pref.category)
       order by md5(e.id::text||day_start::text),e.category limit 1) shop
   where public.communication_category_channel_enabled(pref.user_id,'announcements','in_app')
     and not exists(select 1 from public.communication_campaign_log l where l.user_id=pref.user_id
         and l.campaign_key='seller_discovery' and l.period_start=day_start)
   order by pref.user_id limit 500
 ), claimed as (
   insert into public.communication_campaign_log(user_id,campaign_key,period_start)
   select user_id,'seller_discovery',day_start from picks on conflict do nothing returning user_id
 )
 insert into public.notifications(user_id,type,title,body,action_url,category,icon)
 select user_id,'seller_discovery','Promoted seller · '||left(business_name,100),
 'Explore '||coalesce(nullif(category,''),'products and services')||' from this seller on UniEco Ghana.',
 '/business/'||business_slug,'announcements','Store' from picks join claimed using(user_id);
end $$;
revoke all on function seller_private.queue_digest() from public,anon,authenticated;
-- Validate the query inside the migration transaction, before anyone can opt in.
select seller_private.queue_digest();
select cron.schedule('unieco-seller-discovery','*/10 10-17 * * *','select seller_private.queue_digest()');

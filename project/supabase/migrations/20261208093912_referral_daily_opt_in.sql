BEGIN;
-- First recorded referral owns the registration, not the campus. A unique
-- row serializes competing link claims, even in different database sessions.
LOCK TABLE public.student_referral_attributions, public.vendor_referral_attributions, public.university_admin_referrals IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE public.registration_referral_channels (
  referred_user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK(channel IN ('student_referral_attributions','vendor_referral_attributions','university_admin_referrals'))
);
ALTER TABLE public.registration_referral_channels ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registration_referral_channels FROM PUBLIC,anon,authenticated,service_role;
-- If historical claims overlap, stop before changing anything for manual review.
INSERT INTO public.registration_referral_channels
  SELECT referred_user_id,'student_referral_attributions' FROM public.student_referral_attributions UNION ALL
  SELECT referred_user_id,'vendor_referral_attributions' FROM public.vendor_referral_attributions UNION ALL
  SELECT referred_user_id,'university_admin_referrals' FROM public.university_admin_referrals;
CREATE FUNCTION public.reserve_registration_referral_channel() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
  INSERT INTO public.registration_referral_channels VALUES(NEW.referred_user_id,TG_TABLE_NAME)
  ON CONFLICT(referred_user_id) DO NOTHING;
  IF NOT FOUND AND NOT EXISTS(SELECT FROM public.registration_referral_channels WHERE referred_user_id=NEW.referred_user_id AND channel=TG_TABLE_NAME) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.reserve_registration_referral_channel() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER reserve_registration_referral_channel BEFORE INSERT ON public.student_referral_attributions FOR EACH ROW EXECUTE FUNCTION public.reserve_registration_referral_channel();
CREATE TRIGGER reserve_registration_referral_channel BEFORE INSERT ON public.vendor_referral_attributions FOR EACH ROW EXECUTE FUNCTION public.reserve_registration_referral_channel();
CREATE TRIGGER reserve_registration_referral_channel BEFORE INSERT ON public.university_admin_referrals FOR EACH ROW EXECUTE FUNCTION public.reserve_registration_referral_channel();
CREATE TABLE public.referral_reminder_subscribers (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE
);
ALTER TABLE public.referral_reminder_subscribers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.referral_reminder_subscribers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.referral_reminder_subscribers TO authenticated;
CREATE POLICY own_referral_reminders ON public.referral_reminder_subscribers FOR ALL TO authenticated
  USING ((SELECT auth.uid())=user_id) WITH CHECK ((SELECT auth.uid())=user_id);

CREATE FUNCTION public.queue_daily_referral_reminder() RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE
  period timestamptz := ((now() AT TIME ZONE 'Africa/Accra')::date + time '18:00') AT TIME ZONE 'Africa/Accra';
  member record; sent integer := 0;
  message text := 'Know someone who would benefit from UniEco? Share your personal referral link. You can check qualifying registrations and earnings in your account.';
BEGIN
  IF now()<period OR now()>=period+interval '2 hours' OR NOT pg_try_advisory_xact_lock(hashtext('daily_referral_reminder')) THEN RETURN 0; END IF;
  FOR member IN SELECT s.user_id FROM public.referral_reminder_subscribers s
    JOIN public.profiles p ON p.id=s.user_id AND p.is_active AND p.status='active'
    WHERE (EXISTS (SELECT FROM public.student_referral_codes c WHERE c.user_id=s.user_id AND c.revoked_at IS NULL)
      OR EXISTS (SELECT FROM public.vendor_referral_codes c WHERE c.user_id=s.user_id AND c.revoked_at IS NULL)
      OR EXISTS (SELECT FROM public.university_admin_assignments a JOIN public.university_admin_tokens t ON t.assignment_id=a.id
        WHERE a.user_id=s.user_id AND a.status='active' AND t.revoked_at IS NULL AND (t.expires_at IS NULL OR t.expires_at>now())))
    AND NOT EXISTS (SELECT FROM public.communication_campaign_log l WHERE l.user_id=s.user_id
      AND l.period_start=period AND l.campaign_key IN ('daily_referral_reminder','volunteer_referral_updates'))
    ORDER BY s.user_id LIMIT 500 LOOP
    INSERT INTO public.communication_campaign_log(user_id,campaign_key,period_start)
      VALUES(member.user_id,'daily_referral_reminder',period) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN CONTINUE; END IF;
    IF public.communication_category_channel_enabled(member.user_id,'announcements','in_app') THEN
      INSERT INTO public.notifications(user_id,type,title,body,action_url,category,icon)
        VALUES(member.user_id,'daily_referral_reminder','Your referral invitation',message,'/profile','announcements','Gift');
    END IF;
    IF public.communication_category_channel_enabled(member.user_id,'announcements','push') AND EXISTS
      (SELECT FROM public.push_subscriptions WHERE user_id=member.user_id AND is_active) THEN
      PERFORM public.enqueue_trusted_communication_event('daily_referral_reminder',member.user_id,NULL,NULL,
        'Your referral invitation',ARRAY['push'],jsonb_build_object('body',message,'action_url','https://www.uniecoghana.com/profile','category','announcements'));
    END IF;
    sent := sent+1;
  END LOOP;
  RETURN sent;
END $$;
REVOKE ALL ON FUNCTION public.queue_daily_referral_reminder() FROM PUBLIC,anon,authenticated,service_role;
SELECT cron.schedule('unieco-daily-referral-reminder','*/5 19 * * *','SELECT public.queue_daily_referral_reminder();');
-- Existing student settlement checks auth.role(); cron sessions have no JWT.
-- Supply the transaction-local claim only inside this owner-only cron command.
CREATE FUNCTION public.settle_due_business_referrals() RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE changed integer;
BEGIN
  WITH due AS (
    SELECT r.id FROM public.vendor_referral_rewards r
    JOIN public.vendor_referral_attributions a ON a.id=r.attribution_id AND a.status='qualified'
      AND a.referrer_user_id=r.referrer_user_id AND a.referred_user_id=r.referred_user_id
    JOIN public.payments p ON p.id=r.payment_id AND p.user_id=r.referred_user_id
      AND p.status='success' AND p.payment_type='vendor_registration' AND p.currency='GHS' AND p.amount>0
    JOIN public.vendor_registration_payment_states s ON s.payment_id=p.id AND s.owner_id=p.user_id AND s.state='paid'
    JOIN public.vendors v ON v.id=s.vendor_id AND v.owner_id=p.user_id
    WHERE r.status='pending' AND r.available_at<=now() AND r.referrer_user_id<>r.referred_user_id
    ORDER BY r.available_at,r.id LIMIT 250 FOR UPDATE OF r SKIP LOCKED
  ) UPDATE public.vendor_referral_rewards r SET status='available',updated_at=now() FROM due WHERE r.id=due.id;
  GET DIAGNOSTICS changed=ROW_COUNT;
  RETURN changed;
END $$;
REVOKE ALL ON FUNCTION public.settle_due_business_referrals() FROM PUBLIC,anon,authenticated,service_role;
SELECT cron.schedule('settle-student-referral-rewards-every-15-minutes','*/15 * * * *',
  $job$SELECT set_config('request.jwt.claim.role','service_role',true); SELECT public.settle_due_student_referral_rewards(250); SELECT public.settle_due_business_referrals();$job$);
COMMIT;

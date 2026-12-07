BEGIN;
-- Internal scheduled API. No recipient, token or message can be supplied by callers.
CREATE FUNCTION public.queue_volunteer_referral_updates() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  cutoff timestamptz := ((now() AT TIME ZONE 'Africa/Accra')::date + time '18:00') AT TIME ZONE 'Africa/Accra';
  r record; title_text text; body_text text; processed integer := 0;
  destination constant text := 'https://www.uniecoghana.com/university-admin';
BEGIN
  IF now()<cutoff OR now()>=cutoff+interval '1 hour'
     OR NOT pg_try_advisory_xact_lock(hashtext('volunteer_referral_updates')) THEN RETURN 0; END IF;
  FOR r IN
    WITH active AS (
      SELECT a.id,a.user_id,a.appointed_at FROM public.university_admin_assignments a
      JOIN public.profiles p ON p.id=a.user_id AND p.is_active AND p.status='active'
      WHERE a.status='active'
    )
    SELECT a.user_id,
      count(*) FILTER(WHERE f.status='qualified' AND f.qualified_at>=cutoff-interval '1 day' AND f.qualified_at<cutoff AND f.registration_type='student') AS students,
      count(*) FILTER(WHERE f.status='qualified' AND f.qualified_at>=cutoff-interval '1 day' AND f.qualified_at<cutoff AND f.registration_type IN ('vendor','student_vendor')) AS businesses,
      bool_or(a.appointed_at<=cutoff-interval '7 days' AND EXISTS(SELECT FROM public.university_admin_tokens t
        WHERE t.assignment_id=a.id AND t.revoked_at IS NULL AND t.issued_at<=cutoff-interval '7 days'
        AND (t.expires_at IS NULL OR t.expires_at>now()))) AS can_nudge,
      count(f.id) FILTER(WHERE f.status IN ('pending','qualified') AND greatest(f.qualified_at,f.captured_at)>=cutoff-interval '7 days') AS recent
    FROM active a LEFT JOIN public.university_admin_referrals f ON f.assignment_id=a.id
    WHERE NOT EXISTS (SELECT FROM public.communication_campaign_log l WHERE l.user_id=a.user_id
      AND l.campaign_key='volunteer_referral_updates' AND l.period_start=cutoff)
    GROUP BY a.user_id
  LOOP
    IF r.students+r.businesses>0 THEN
      title_text := 'Your outreach made a difference';
      body_text := format('New verified registrations through your link: %s student, %s business. Thank you for helping people join UniEco Ghana. See your scorecard for details.',r.students,r.businesses);
    ELSIF extract(isodow FROM cutoff AT TIME ZONE 'Africa/Accra')=1 AND r.can_nudge AND r.recent=0 THEN
      title_text := 'A small outreach idea for this week';
      body_text := 'No new registrations were recorded through your link this week. Try sharing one useful campus update with your link and inviting a student or local business to join.';
    ELSE CONTINUE;
    END IF;
    INSERT INTO public.communication_campaign_log(user_id,campaign_key,period_start)
      VALUES(r.user_id,'volunteer_referral_updates',cutoff) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN CONTINUE; END IF;
    IF public.communication_category_channel_enabled(r.user_id,'announcements','in_app') THEN
      INSERT INTO public.notifications(user_id,type,title,body,action_url,category,icon)
        VALUES(r.user_id,'volunteer_referral_updates',title_text,body_text,destination,'announcements','Award');
    END IF;
    IF public.communication_category_channel_enabled(r.user_id,'announcements','push') AND EXISTS
      (SELECT FROM public.push_subscriptions WHERE user_id=r.user_id AND is_active) THEN
      PERFORM public.enqueue_trusted_communication_event('volunteer_referral_updates',r.user_id,NULL,NULL,title_text,
        ARRAY['push'],jsonb_build_object('body',body_text,'action_url',destination,'category','announcements'));
    END IF;
    processed := processed+1;
  END LOOP;
  RETURN processed;
END $$;
REVOKE ALL ON FUNCTION public.queue_volunteer_referral_updates() FROM PUBLIC,anon,authenticated,service_role;
SELECT cron.schedule('unieco-volunteer-referral-updates','*/15 18 * * *','SELECT public.queue_volunteer_referral_updates();');
COMMIT;

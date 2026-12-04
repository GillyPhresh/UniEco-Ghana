BEGIN;
-- Joining the network or granting device push permission alone does not subscribe a member.
CREATE TABLE public.daily_brief_subscribers (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE
);
ALTER TABLE public.daily_brief_subscribers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.daily_brief_subscribers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.daily_brief_subscribers TO authenticated;
CREATE POLICY manage_own_daily_brief ON public.daily_brief_subscribers
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE FUNCTION public.queue_daily_ghana_brief() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  day_start timestamptz := date_trunc('day', now() AT TIME ZONE 'Africa/Accra') AT TIME ZONE 'Africa/Accra';
  reader record;
  body_text text;
  destination text := 'https://www.uniecoghana.com/updates/daily';
  inserted integer := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('unieco_daily_ghana_brief')) THEN RETURN 0; END IF;
  SELECT left(title,150) INTO body_text FROM public.campus_feed_public_items
    WHERE published_at BETWEEN day_start - interval '1 day' AND now()
    ORDER BY published_at DESC, id LIMIT 1;
  body_text := coalesce(body_text,(ARRAY[
    'Discover shops and services around your campus.',
    'Find campus events and invite a friend to join you.',
    'Explore student opportunities and scholarship updates.',
    'Meet campus businesses and see what students are selling.',
    'Discover your university community on UniEco Ghana.',
    'Explore Campus Mate to find places near you.',
    'Catch up with student posts from across Ghana.'
  ])[1+extract(dow FROM day_start AT TIME ZONE 'Africa/Accra')::integer]);
  FOR reader IN SELECT s.user_id FROM public.daily_brief_subscribers s JOIN public.profiles p ON p.id=s.user_id
    WHERE p.is_active AND NOT EXISTS (SELECT 1 FROM public.communication_campaign_log l
      WHERE l.user_id=s.user_id AND l.campaign_key='daily_ghana_brief' AND l.period_start=day_start)
    ORDER BY s.user_id LIMIT 500 LOOP
    INSERT INTO public.communication_campaign_log(user_id,campaign_key,period_start)
      VALUES(reader.user_id,'daily_ghana_brief',day_start) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN CONTINUE; END IF;
    IF public.communication_category_channel_enabled(reader.user_id,'announcements','in_app') THEN
      INSERT INTO public.notifications(user_id,type,title,body,action_url,category,icon)
      VALUES(reader.user_id,'daily_ghana_brief','Your UniEco Ghana daily brief',body_text,destination,'announcements','Newspaper');
    END IF;
    IF public.communication_category_channel_enabled(reader.user_id,'announcements','push')
      AND EXISTS(SELECT 1 FROM public.push_subscriptions WHERE user_id=reader.user_id AND is_active) THEN
      PERFORM public.enqueue_trusted_communication_event('daily_ghana_brief',reader.user_id,NULL,NULL,
        'Your UniEco Ghana daily brief',ARRAY['push'],jsonb_build_object('body',body_text,'action_url',destination,'category','announcements'));
    END IF;
    inserted := inserted + 1;
  END LOOP;
  RETURN inserted;
END $$;
REVOKE ALL ON FUNCTION public.queue_daily_ghana_brief() FROM PUBLIC,anon,authenticated,service_role;
-- Drain batches during daytime only. Re-runs skip members already processed today.
SELECT cron.schedule('unieco-daily-ghana-brief','*/5 9-18 * * *','SELECT public.queue_daily_ghana_brief();');
COMMIT;

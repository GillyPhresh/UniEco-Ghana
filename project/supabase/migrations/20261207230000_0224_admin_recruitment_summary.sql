BEGIN;
CREATE FUNCTION public.admin_recruitment_summary() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF auth.uid() IS NULL OR public.current_app_role() IS DISTINCT FROM 'super_admin'
    OR NOT EXISTS (SELECT FROM public.profiles WHERE id=auth.uid() AND is_active AND status='active')
 THEN RAISE EXCEPTION 'Super administrator required' USING ERRCODE='42501'; END IF;
 RETURN (SELECT jsonb_build_object('total',count(*),'open',count(o.id),
   'deadline',CASE WHEN count(o.closes_at)=count(o.id) AND min(o.closes_at)=max(o.closes_at) THEN min(o.closes_at) END)
 FROM public.universities u LEFT JOIN public.university_admin_openings o ON o.university_id=u.id
 AND o.status='open' AND o.opens_at<=now() AND (o.closes_at IS NULL OR o.closes_at>now())
 WHERE u.is_enabled AND lower(trim(u.country))='ghana');
END $$;
REVOKE ALL ON FUNCTION public.admin_recruitment_summary() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_recruitment_summary() TO authenticated;
COMMIT;

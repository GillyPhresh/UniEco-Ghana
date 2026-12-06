-- Read-only, private registration projection for one visible admin page.
BEGIN;
CREATE FUNCTION public.admin_registration_details(p_ids uuid[], p_alert_ids boolean DEFAULT false)
RETURNS TABLE(record_id uuid, signup_type text, signup_at timestamptz, email_verified boolean,
  campus text, programme text, faculty text, department text, study_level text,
  student_verification text, business_name text, business_type text, business_phone text, business_email text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.current_app_role() IS DISTINCT FROM 'super_admin' OR NOT EXISTS
    (SELECT 1 FROM public.profiles me WHERE me.id=auth.uid() AND me.is_active AND me.status='active') THEN
    RAISE EXCEPTION 'Super Admin access required' USING ERRCODE='42501';
  END IF;
  IF p_ids IS NULL OR cardinality(p_ids)>51 OR p_alert_ids IS NULL THEN
    RAISE EXCEPTION 'Invalid registration detail page' USING ERRCODE='22023';
  END IF;
  RETURN QUERY
  WITH owners AS (
    SELECT DISTINCT i.id, i.id AS owner FROM unnest(p_ids) AS i(id) WHERE NOT p_alert_ids
    UNION ALL
    SELECT a.id,a.user_id FROM public.admin_registration_alerts a
    WHERE p_alert_ids AND a.id=ANY(p_ids) AND a.alert_type IN ('student_completed','vendor_completed')
  )
  SELECT o.id, CASE WHEN p.preferences->>'registration_intent' IN ('buyer','student','external_vendor')
                    THEN p.preferences->>'registration_intent' END,
    u.created_at, u.email_confirmed_at IS NOT NULL, uni.name::text, s.program_of_study,
    s.faculty, s.department, s.level, s.verification_status, v.business_name, v.business_type,
    v.contact_phone, v.contact_email
  FROM owners o JOIN public.profiles p ON p.id=o.owner JOIN auth.users u ON u.id=p.id
  LEFT JOIN public.student_profiles s ON s.user_id=p.id
  LEFT JOIN public.universities uni ON uni.id=coalesce(s.university_id,p.university_id)
  LEFT JOIN LATERAL (SELECT b.business_name,b.business_type,b.contact_phone,b.contact_email
    FROM public.vendors b WHERE b.owner_id=p.id ORDER BY b.created_at DESC,b.id DESC LIMIT 1) v ON true;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_registration_details(uuid[],boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_registration_details(uuid[],boolean) TO authenticated;
COMMIT;

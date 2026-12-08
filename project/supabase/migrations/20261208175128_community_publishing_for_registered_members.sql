BEGIN;
-- Social publishing is a member capability, not permission to trade or moderate.
-- The same predicate backs the create buttons, post RPCs and story/media checks.
CREATE OR REPLACE FUNCTION public.registration_can_publish(p_user_id uuid, access_state jsonb)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT public.can_use_campus_community(p_user_id) AND EXISTS (
   SELECT FROM public.profiles p JOIN public.user_roles r ON r.id=p.role_id
   WHERE p.id=p_user_id AND CASE
     WHEN r.name='university_admin' THEN EXISTS (SELECT FROM public.university_admin_assignments a
        WHERE a.user_id=p.id AND a.status='active')
     WHEN access_state->>'allowed' IS DISTINCT FROM 'true' OR access_state->>'buyer_restricted' IS DISTINCT FROM 'false' THEN false
     WHEN r.name IN ('external_vendor','student_vendor') THEN true
     WHEN r.name='student' THEN access_state->>'status'='fee_waived'
       OR access_state->>'student_registration_paid'='true'
       OR (access_state->>'status'='cash_verified' AND EXISTS (SELECT FROM public.student_profiles s
         WHERE s.user_id=p.id AND s.is_verified_student AND s.verification_status='verified'))
     ELSE false END
 )
$$;
REVOKE ALL ON FUNCTION public.registration_can_publish(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;

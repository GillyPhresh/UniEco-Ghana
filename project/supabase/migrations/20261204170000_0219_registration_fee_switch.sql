BEGIN;
SET LOCAL lock_timeout='5s';
INSERT INTO public.platform_settings(setting_key,label,description,value_type,value)
VALUES ('registration_fees_enabled','Charge registration fees','On: normal student seller and business fees. Off: new accounts register free without referral rewards. Existing accounts keep their original terms.','boolean','true');
CREATE TABLE public.registration_fee_waivers(user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), completed_lane text CHECK(completed_lane IN ('student','vendor')));
ALTER TABLE public.registration_fee_waivers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registration_fee_waivers FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.capture_registration_fee_policy() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF (SELECT value FROM public.platform_settings WHERE setting_key='registration_fees_enabled' FOR SHARE)='false'::jsonb THEN
   INSERT INTO public.registration_fee_waivers(user_id) VALUES(NEW.id);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.capture_registration_fee_policy() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER capture_registration_fee_policy AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.capture_registration_fee_policy();
CREATE OR REPLACE FUNCTION public.registration_account_state(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  waived boolean;
  finished text;
  member public.profiles%ROWTYPE;
  role_name text;
  intent text;
  lane text;
  result_status text := 'registration_required';
  allowed boolean := false;
  buyer_enrolled boolean := false;
  restricted_buyer boolean := false;
  upgrade_started boolean := false;
  student_history boolean := false;
  vendor_role boolean := false;
  student_paid boolean := false;
  vendor_paid boolean := false;
  student_cash boolean := false;
  vendor_cash boolean := false;
  covered_business boolean := false;
  student_fee numeric;
  vendor_fee numeric;
BEGIN
  SELECT profile.* INTO member FROM public.profiles profile WHERE id = p_user_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('allowed', false, 'role', NULL, 'status', 'profile_unavailable', 'buyer_restricted', false);
  END IF;
  SELECT name INTO role_name FROM public.user_roles WHERE id = member.role_id;
  IF NOT member.is_active OR member.status NOT IN ('active', 'pending_payment', 'pending', 'pending_approval') THEN
    RETURN jsonb_build_object('allowed', false, 'role', role_name, 'status', 'account_unavailable', 'buyer_restricted', false);
  END IF;
  IF role_name IN ('moderator', 'super_admin', 'university_admin') THEN
    RETURN jsonb_build_object('allowed', true, 'role', role_name, 'status', 'staff_exempt',
      'buyer_restricted', false, 'can_paystack', true, 'required_amount', 0);
  END IF;

  intent := member.preferences ->> 'registration_intent';
  vendor_role := COALESCE(role_name IN ('student_vendor', 'external_vendor'), false);
  SELECT true, buyer.seller_upgrade_started_at IS NOT NULL INTO buyer_enrolled, upgrade_started
    FROM public.buyer_registrations buyer WHERE buyer.user_id = p_user_id;
  buyer_enrolled := COALESCE(buyer_enrolled, false);
  upgrade_started := COALESCE(upgrade_started, false);
  student_history := EXISTS (SELECT 1 FROM public.student_registration_payments WHERE user_id = p_user_id)
    OR EXISTS (SELECT 1 FROM public.payments WHERE user_id = p_user_id AND payment_type = 'student_registration'
      AND status NOT IN ('failed', 'cancelled'));
  student_paid := public.has_verified_student_registration_payment(p_user_id);
  IF vendor_role THEN vendor_paid := public.has_verified_vendor_registration_payment(p_user_id); END IF;
  SELECT
    COALESCE(bool_or(audience = 'student'), false),
    COALESCE(bool_or(audience = 'vendor'), false)
  INTO student_cash, vendor_cash
  FROM public.registration_access_invites
  WHERE redeemed_by = p_user_id AND redeemed_at IS NOT NULL AND payment_method = 'cash';
  restricted_buyer := NOT (student_paid OR vendor_paid OR (vendor_role AND vendor_cash)
    OR (student_cash AND NOT buyer_enrolled))
    AND (buyer_enrolled OR (role_name = 'student' AND intent IS NOT DISTINCT FROM 'buyer'));

  -- A student seller's verified registration covers their student business.
  -- Leave independently initiated vendor checkouts to their existing lane.
  covered_business := student_paid AND role_name IN ('student', 'student_vendor')
    AND NOT EXISTS (
      SELECT 1 FROM public.payments
      WHERE user_id = p_user_id AND payment_type = 'vendor_registration'
        AND status NOT IN ('failed', 'cancelled')
    );

  SELECT registration_fee, vendor_registration_fee INTO student_fee, vendor_fee
  FROM public.student_financial_settings WHERE singleton;
  SELECT COALESCE((
    SELECT attempt.expected_amount
    FROM public.student_registration_payment_attempts attempt
    JOIN public.payments payment ON payment.id = attempt.payment_id
    WHERE attempt.user_id = p_user_id AND payment.status IN ('initiated', 'pending')
    ORDER BY attempt.created_at DESC LIMIT 1
  ), student_fee) INTO student_fee;
  IF vendor_role THEN
    SELECT COALESCE((
      SELECT state.amount FROM public.vendor_registration_payment_states state
      WHERE state.owner_id = p_user_id AND state.state IN ('payment_pending', 'paid')
      ORDER BY state.updated_at DESC LIMIT 1
    ), vendor_fee) INTO vendor_fee;
  END IF;

  SELECT completed_lane INTO finished FROM public.registration_fee_waivers WHERE user_id=p_user_id;
  waived := FOUND;
  IF restricted_buyer THEN
    allowed := buyer_enrolled;
    result_status := CASE WHEN allowed THEN 'free_buyer' ELSE 'buyer_setup_required' END;
    lane := CASE WHEN NOT allowed THEN '/onboarding/buyer'
      WHEN upgrade_started THEN CASE WHEN vendor_role THEN '/onboarding/vendor' ELSE '/onboarding/student' END
      ELSE NULL END;
  ELSIF vendor_role OR (role_name = 'student' AND intent = 'external_vendor' AND NOT student_paid AND NOT student_cash) THEN
    lane := '/onboarding/vendor';
    allowed := vendor_role AND (vendor_paid OR vendor_cash OR (role_name = 'student_vendor' AND covered_business));
    IF allowed THEN result_status := CASE WHEN vendor_cash THEN 'cash_verified' ELSE 'paid' END; END IF;
  ELSIF role_name = 'student' AND (intent = 'student' OR student_history OR student_cash) THEN
    lane := '/onboarding/student';
    allowed := student_paid OR student_cash;
    IF allowed THEN result_status := CASE WHEN student_cash AND NOT student_paid THEN 'cash_verified' ELSE 'paid' END; END IF;
  ELSIF role_name = 'student' THEN
    result_status := 'choice_required';
  END IF;

  IF waived AND finished IS NOT NULL THEN
    allowed := true; restricted_buyer := false; result_status := 'fee_waived';
    covered_business := finished='student' AND role_name IN ('student','student_vendor');
    lane := CASE WHEN vendor_role THEN '/onboarding/vendor' ELSE '/onboarding/student' END;
  END IF;
  RETURN jsonb_build_object(
    'registration_fee_waived', waived,
    'free_student_setup', waived AND finished IS NULL AND lane='/onboarding/student',
    'free_vendor_setup', waived AND finished IS NULL AND lane='/onboarding/vendor',
    'allowed', allowed, 'role', role_name, 'status', result_status, 'registration_path', lane,
    'registration_intent', CASE WHEN restricted_buyer THEN 'buyer' WHEN lane = '/onboarding/vendor' THEN 'external_vendor'
      WHEN lane = '/onboarding/student' THEN 'student' END,
    'buyer_restricted', restricted_buyer, 'seller_upgrade_started', upgrade_started AND restricted_buyer,
    'can_paystack', allowed AND NOT restricted_buyer,
    'can_pay_student_registration', COALESCE(NOT waived AND lane = '/onboarding/student' AND NOT student_paid AND NOT student_cash
      AND (NOT restricted_buyer OR (buyer_enrolled AND upgrade_started)), false),
    'can_pay_vendor_registration', COALESCE(NOT waived AND lane = '/onboarding/vendor' AND NOT vendor_paid AND NOT vendor_cash AND NOT covered_business
      AND (NOT restricted_buyer OR (buyer_enrolled AND upgrade_started AND vendor_role)), false),
    'can_student_referral', NOT waived AND NOT restricted_buyer AND member.status = 'active' AND student_paid AND role_name IN ('student', 'student_vendor')
      AND NOT EXISTS (SELECT 1 FROM public.student_referral_codes WHERE user_id = p_user_id AND revoked_at IS NOT NULL),
    'can_vendor_referral', NOT waived AND NOT restricted_buyer AND member.status = 'active' AND vendor_role AND vendor_paid,
    'student_registration_paid', student_paid,
    'student_business_covered', covered_business,
    'required_amount', CASE WHEN waived OR restricted_buyer THEN 0 WHEN lane = '/onboarding/vendor' THEN vendor_fee
      WHEN lane = '/onboarding/student' THEN student_fee END,
    'student_fee', student_fee, 'vendor_fee', vendor_fee, 'currency', 'GHS', 'cash_authorized', student_cash OR vendor_cash
  );
END;
$$;
CREATE OR REPLACE FUNCTION public.registration_can_publish(p_user_id uuid, access_state jsonb)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id AND is_active AND status = 'active')
     OR EXISTS (SELECT 1 FROM public.account_restrictions
       WHERE user_id = p_user_id AND is_active AND (ends_at IS NULL OR ends_at > now())) THEN
    RETURN false;
  END IF;
  IF (access_state ->> 'buyer_restricted')::boolean OR NOT (access_state ->> 'allowed')::boolean THEN
    RETURN false;
  END IF;
  IF access_state ->> 'role' = 'university_admin' THEN
    -- Older staging lacks the community/assignment rollout. An absent
    -- assignment table can never authorize a university administrator.
    IF to_regclass('public.university_admin_assignments') IS NULL THEN RETURN false; END IF;
    RETURN EXISTS (SELECT 1 FROM public.university_admin_assignments
      WHERE user_id = p_user_id AND status = 'active');
  END IF;
  IF access_state ->> 'role' IN ('student', 'student_vendor')
     AND (access_state->>'status' = 'fee_waived' OR (access_state ->> 'student_registration_paid')::boolean
          OR (access_state ->> 'status' = 'cash_verified' AND EXISTS (
            SELECT 1 FROM public.student_profiles WHERE user_id = p_user_id
              AND is_verified_student AND verification_status = 'verified'
          ))) THEN
    RETURN true;
  END IF;
  RETURN COALESCE(access_state ->> 'role' IN ('student_vendor', 'external_vendor'), false) AND EXISTS (
    SELECT 1 FROM public.vendor_profiles vendor_profile
    JOIN public.vendors vendor ON vendor.owner_id = vendor_profile.profile_id
    WHERE vendor_profile.profile_id = p_user_id AND vendor_profile.verification_status IN ('active', 'verified')
      AND vendor.is_verified AND vendor.is_active
  );
END;
$$;
CREATE OR REPLACE FUNCTION public.save_my_registration_contact_step(p_lane text, p_phone text, p_business_email text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  uid uuid := auth.uid();
  access_state jsonb := public.registration_account_state(uid);
  address text := nullif(btrim(p_business_email), '');
BEGIN
  IF uid IS NULL OR (CASE p_lane
    WHEN 'student' THEN CASE WHEN access_state->>'free_student_setup'='true' THEN 'true' ELSE access_state->>'can_pay_student_registration' END
    WHEN 'external_vendor' THEN CASE WHEN access_state->>'free_vendor_setup'='true' THEN 'true' ELSE access_state->>'can_pay_vendor_registration' END
    ELSE NULL END) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Registration step unavailable' USING ERRCODE='42501';
  END IF;
  IF p_phone IS NULL OR p_phone !~ '^0[0-9]{9}$' OR
    (address IS NOT NULL AND (p_lane <> 'external_vendor' OR length(address)>160 OR
      address !~ '^[^@[:space:][:cntrl:]]+@[^@[:space:][:cntrl:]]+[.][^@[:space:][:cntrl:]]+$')) THEN
    RAISE EXCEPTION 'Invalid registration contact' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.registration_contact_steps(user_id,lane,phone,business_email)
    VALUES (uid,p_lane,p_phone,address)
    ON CONFLICT(user_id) DO UPDATE SET lane=excluded.lane, phone=excluded.phone,
      business_email=excluded.business_email, submitted_at=now();
END;
$$;
CREATE OR REPLACE FUNCTION public.complete_waived_student_registration(
  p_university_id uuid, p_phone text, p_student_id_number text,
  p_program text, p_faculty text, p_department text, p_level text,
  p_admission_year integer, p_graduation_year integer DEFAULT NULL,
  p_student_document_path text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE uid uuid:=auth.uid(); profile_row public.profiles%ROWTYPE;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
  SELECT * INTO profile_row FROM public.profiles WHERE id=uid FOR UPDATE;
  IF NOT FOUND OR public.current_app_role() NOT IN ('student','student_vendor') OR NOT profile_row.is_active THEN RAISE EXCEPTION 'Student registration is unavailable' USING ERRCODE='42501'; END IF;
  IF p_phone IS NULL OR p_phone !~ '^\+?[0-9 ()-]{9,20}$'
     OR (NULLIF(trim(p_student_id_number),'') IS NOT NULL AND length(trim(p_student_id_number)) NOT BETWEEN 2 AND 80)
     OR (NULLIF(trim(p_program),'') IS NOT NULL AND length(trim(p_program)) NOT BETWEEN 2 AND 120)
     OR (NULLIF(trim(p_faculty),'') IS NOT NULL AND length(trim(p_faculty)) NOT BETWEEN 2 AND 120)
     OR (NULLIF(trim(p_department),'') IS NOT NULL AND length(trim(p_department)) NOT BETWEEN 2 AND 120)
     OR length(trim(p_level)) NOT BETWEEN 1 AND 30
     OR p_admission_year NOT BETWEEN 1950 AND extract(year FROM now())::integer+1
     OR NOT EXISTS (SELECT 1 FROM public.universities WHERE id=p_university_id AND is_enabled)
     OR (p_student_document_path IS NOT NULL AND p_student_document_path NOT LIKE uid::text||'/%') THEN RAISE EXCEPTION 'Student information is invalid' USING ERRCODE='22023'; END IF;
  IF (public.registration_account_state(uid)->>'free_student_setup') IS DISTINCT FROM 'true' OR p_level IS NULL OR p_admission_year IS NULL THEN RAISE EXCEPTION 'Free student registration unavailable'; END IF;
  UPDATE public.profiles SET phone=trim(p_phone),university_id=p_university_id,status='active',is_active=true,updated_at=now() WHERE id=uid;
  INSERT INTO public.student_profiles(user_id,profile_id,university_id,student_id_number,program_of_study,faculty,department,level,admission_year,graduation_year,student_id_document_url,verification_status)
  VALUES(uid,uid,p_university_id,NULLIF(trim(p_student_id_number),''),NULLIF(trim(p_program),''),NULLIF(trim(p_faculty),''),NULLIF(trim(p_department),''),trim(p_level),p_admission_year,p_graduation_year,p_student_document_path,'pending')
  ON CONFLICT(user_id) DO UPDATE SET university_id=excluded.university_id,student_id_number=excluded.student_id_number,program_of_study=excluded.program_of_study,faculty=excluded.faculty,department=excluded.department,level=excluded.level,admission_year=excluded.admission_year,graduation_year=excluded.graduation_year,student_id_document_url=excluded.student_id_document_url,updated_at=now();
  UPDATE public.registration_fee_waivers SET completed_lane='student' WHERE user_id=uid;
  RETURN jsonb_build_object('status','fee_waived');
END $$;
CREATE FUNCTION public.complete_waived_vendor_registration(p_vendor_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE uid uuid:=auth.uid();
BEGIN
 PERFORM 1 FROM public.profiles WHERE id=uid FOR UPDATE;
 IF public.current_app_role() NOT IN ('student_vendor','external_vendor') OR (public.registration_account_state(uid)->>'free_vendor_setup') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Free business registration unavailable'; END IF;
 UPDATE public.vendor_registration_payment_states SET state='awaiting_verification',payment_requirement='not_required',amount=NULL,updated_at=now() WHERE owner_id=uid AND vendor_id=p_vendor_id AND payment_id IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Application unavailable'; END IF;
 UPDATE public.profiles SET status='active',updated_at=now() WHERE id=uid;
 UPDATE public.registration_fee_waivers SET completed_lane='vendor' WHERE user_id=uid;
END $$;
REVOKE ALL ON FUNCTION public.complete_waived_vendor_registration(uuid), public.complete_waived_student_registration(uuid,text,text,text,text,text,text,integer,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.complete_waived_vendor_registration(uuid), public.complete_waived_student_registration(uuid,text,text,text,text,text,text,integer,integer,text) TO authenticated;
COMMIT;

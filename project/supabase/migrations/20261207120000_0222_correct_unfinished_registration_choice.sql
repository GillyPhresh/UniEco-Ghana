BEGIN;
-- A choice is editable only before enrolment, payment, or business setup.
CREATE OR REPLACE FUNCTION public.set_my_registration_intent(p_intent text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE uid uuid := auth.uid(); member public.profiles%ROWTYPE; access_state jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
  IF p_intent IS NULL OR p_intent NOT IN ('buyer','student','external_vendor') THEN
    RAISE EXCEPTION 'Invalid registration choice' USING ERRCODE='22023';
  END IF;
  SELECT * INTO member FROM public.profiles WHERE id=uid FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF member.preferences->>'registration_intent'=p_intent THEN RETURN true; END IF;
  access_state := public.registration_account_state(uid);
  IF access_state->>'role' IS DISTINCT FROM 'student' OR access_state->>'allowed' IS DISTINCT FROM 'false'
     OR coalesce(access_state->>'status','') NOT IN ('choice_required','buyer_setup_required','registration_required')
     OR EXISTS (SELECT FROM public.buyer_registrations WHERE user_id=uid)
     OR EXISTS (SELECT FROM public.student_registration_payments WHERE user_id=uid)
     OR EXISTS (SELECT FROM public.payments WHERE user_id=uid AND payment_type IN ('student_registration','vendor_registration'))
     OR EXISTS (SELECT FROM public.vendor_registration_payment_states WHERE owner_id=uid)
     OR EXISTS (SELECT FROM public.registration_access_invites WHERE redeemed_by=uid)
     OR EXISTS (SELECT FROM public.registration_fee_waivers WHERE user_id=uid AND completed_lane IS NOT NULL)
     OR EXISTS (SELECT FROM public.vendors WHERE owner_id=uid)
     OR EXISTS (SELECT FROM public.student_profiles WHERE user_id=uid AND is_verified_student)
     THEN RETURN false; END IF;
  UPDATE public.profiles SET preferences=coalesce(preferences,'{}'::jsonb)||jsonb_build_object('registration_intent',p_intent),
    updated_at=now() WHERE id=uid;
  RETURN true;
END;
$$;
COMMIT;

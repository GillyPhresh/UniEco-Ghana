-- Disposable local rehearsal ONLY. Run after the migration in the same
-- uncommitted transaction and roll back. No real accounts or deliveries.
CREATE TEMP TABLE student_referral_attributions(referred_user_id uuid PRIMARY KEY);
CREATE TEMP TABLE vendor_referral_attributions(referred_user_id uuid PRIMARY KEY);
CREATE TEMP TABLE university_admin_referrals(referred_user_id uuid PRIMARY KEY);
CREATE TRIGGER test_claim BEFORE INSERT ON pg_temp.student_referral_attributions FOR EACH ROW EXECUTE FUNCTION public.reserve_registration_referral_channel();
CREATE TRIGGER test_claim BEFORE INSERT ON pg_temp.vendor_referral_attributions FOR EACH ROW EXECUTE FUNCTION public.reserve_registration_referral_channel();
CREATE TRIGGER test_claim BEFORE INSERT ON pg_temp.university_admin_referrals FOR EACH ROW EXECUTE FUNCTION public.reserve_registration_referral_channel();
-- Synthetic IDs are intentionally not accounts.
ALTER TABLE public.registration_referral_channels DROP CONSTRAINT registration_referral_channels_referred_user_id_fkey;
DO $$
DECLARE a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
BEGIN
  INSERT INTO pg_temp.student_referral_attributions VALUES(a);
  INSERT INTO pg_temp.vendor_referral_attributions VALUES(b),(a);
  INSERT INTO pg_temp.university_admin_referrals VALUES(c),(a),(b);
  INSERT INTO pg_temp.student_referral_attributions VALUES(c) ON CONFLICT DO NOTHING;
  IF (SELECT count(*) FROM pg_temp.student_referral_attributions)<>1 OR
     (SELECT count(*) FROM pg_temp.vendor_referral_attributions)<>1 OR
     (SELECT count(*) FROM pg_temp.university_admin_referrals)<>1 THEN
    RAISE EXCEPTION 'Duplicate or missing referral credit';
  END IF;
  IF has_function_privilege('authenticated','public.queue_daily_referral_reminder()','execute') OR
     has_function_privilege('authenticated','public.settle_due_business_referrals()','execute') THEN
    RAISE EXCEPTION 'Worker executable by ordinary account';
  END IF;
END $$;

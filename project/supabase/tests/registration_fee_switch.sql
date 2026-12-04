-- Isolated database only, after migration 0219. All fixtures roll back.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path=public,extensions,pg_catalog;
SELECT no_plan();
INSERT INTO universities(id,name,short_name,official_name,slug,is_enabled)
VALUES ('02190000-0000-4000-8000-000000000001','Waiver test','QA','Waiver test','waiver-test',true);
UPDATE platform_settings SET value='false' WHERE setting_key='registration_fees_enabled';
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
('02190000-0000-4000-8000-000000000002','waived-seller@example.test',now(),'{"registration_intent":"student"}'),
('02190000-0000-4000-8000-000000000003','waived-business@example.test',now(),'{"registration_intent":"external_vendor"}');
UPDATE platform_settings SET value='true' WHERE setting_key='registration_fees_enabled';
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
('02190000-0000-4000-8000-000000000004','paying-seller@example.test',now(),'{"registration_intent":"student"}');
SELECT set_config('request.jwt.claim.sub','02190000-0000-4000-8000-000000000004',true);
SELECT is(get_my_registration_access()->>'can_pay_student_registration','true','new seller pays after fees resume');
SELECT set_config('request.jwt.claim.sub','02190000-0000-4000-8000-000000000002',true);
SELECT is(get_my_registration_access()->>'can_pay_student_registration','false','waiver survives fee resumption');
SELECT complete_waived_student_registration('02190000-0000-4000-8000-000000000001','0240000000',NULL,NULL,NULL,NULL,'100',2026,NULL,NULL);
SELECT is(get_my_registration_access()->>'can_publish','true','waived seller has posting access');
SELECT is(get_my_registration_access()->>'can_student_referral','false','waived seller cannot earn');
SELECT set_config('request.jwt.claim.sub','02190000-0000-4000-8000-000000000003',true);
SELECT set_config('unieco.test.vendor',create_vendor_registration_application('Waiver shop','retail','Waiver test shop','123 test road','Accra','Greater Accra','Goods','0240000000',NULL,'external_vendor')->>'vendor_id',true);
SELECT complete_waived_vendor_registration(current_setting('unieco.test.vendor')::uuid);
SELECT is(get_my_registration_access()->>'status','fee_waived','business has fee-free access');
SELECT is(get_my_registration_access()->>'can_vendor_referral','false','waived business cannot earn');
SELECT is((SELECT state::text FROM vendor_registration_payment_states WHERE vendor_id=current_setting('unieco.test.vendor')::uuid),'awaiting_verification','business review still required');
SELECT ok(NOT EXISTS(SELECT 1 FROM payments WHERE user_id IN ('02190000-0000-4000-8000-000000000002','02190000-0000-4000-8000-000000000003')),'waivers never create payment transactions');
SELECT * FROM finish();
ROLLBACK;

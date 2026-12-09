import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('referral dashboard supports direct growth sharing', () => {
  const page = read('app/dashboard/referrals/page.tsx');
  assert.match(page, /Share and grow/);
  assert.match(page, /Copy code/);
  assert.match(page, /Your referral code/);
  assert.match(page, /wa\.me/);
  assert.match(page, /Your UniEco impact is growing/);
  assert.match(page, /Available rewards are tracked separately from payouts already made/);
});

test('referral delivery repairs paid accounts and retries email safely', () => {
  const migration = read('supabase/migrations/20261021120000_0134_repair_referral_code_delivery.sql');
  const paidRegistrationTrigger = read('supabase/migrations/20261021130000_0135_referral_code_paid_registration_trigger.sql');
  const api = read('app/api/student-referrals/me/route.ts');
  const onboarding = read('app/onboarding/student/page.tsx');
  const registrationPayment = read('supabase/migrations/20261109130000_0190_resume_legacy_unpaid_student_registration.sql');
  const email = read('supabase/functions/send-email/index.ts');

  assert.match(migration, /queue_referral_link_message_for_user/);
  assert.match(migration, /ensure_my_student_referral_link/);
  assert.match(migration, /attach_my_referral_code/);
  assert.match(migration, /communication_deliveries/);
  assert.match(migration, /status = 'queued'/);
  assert.match(migration, /registration\.status = 'paid'/);
  assert.match(paidRegistrationTrigger, /AFTER INSERT OR UPDATE OF status ON public\.student_registration_payments/);
  assert.match(paidRegistrationTrigger, /ensure_my_student_referral_link_for_user/);
  assert.match(api, /ensure_my_student_referral_link/);
  assert.match(api, /referralCode/);
  assert.match(api, /signup\?ref=/);
  assert.match(onboarding, /referralCode: referralCode \|\| null/);
  assert.doesNotMatch(onboarding, /rpc\('attach_my_referral_code'/);
  assert.match(registrationPayment, /INSERT INTO public\.student_referral_attributions/);
  assert.match(email, /meta\.referral_code/);
  assert.match(email, /Referral code/);
  assert.match(email, /Referral link/);
});

test('student profile explains verification progress without blocking referrals', () => {
  const page = read('app/profile/page.tsx');
  assert.match(page, /Complete your student verification/);
  assert.match(page, /Your verified status helps you access student opportunities/);
  assert.match(page, /Use the Academic tab below/);
});

test('health endpoint exposes deployment identity and disables caching', () => {
  const route = read('app/api/health/route.ts');
  assert.match(route, /RAILWAY_GIT_COMMIT_SHA/);
  assert.match(route, /Cache-Control/);
  assert.match(route, /no-store/);
});

test('unpaid registration reminders open direct Paystack checkout and preserve verified referral delivery', () => {
  const migration = read('supabase/migrations/20261028210000_0151_daily_payment_reminder_checkout.sql');
  const route = read('app/payments/registration-checkout/route.ts');
  const promptMigration = read('supabase/migrations/20261028193000_0149_paid_registration_checkout_and_prompts.sql');
  const email = read('supabase/functions/send-email/index.ts');

  assert.match(migration, /resume_student_registration_payment/);
  assert.match(migration, /resume_vendor_registration_payment/);
  assert.match(migration, /15 18 \* \* \*/);
  assert.match(migration, /communication_campaign_log/);
  assert.match(migration, /payments\/registration-checkout\?role=student/);
  assert.match(migration, /payments\/registration-checkout\?role=vendor/);
  assert.match(route, /initializePaystackTransaction/);
  assert.match(route, /record_paystack_checkout_initialized/);
  assert.match(route, /payments\/callback/);
  assert.match(promptMigration, /payments\/registration-checkout\?role=student/);
  assert.match(promptMigration, /payments\/registration-checkout\?role=vendor/);
  assert.match(email, /Pay securely with Paystack/);
});

test('admin broadcasts carry one actionable destination across every channel', () => {
  const migration = read('supabase/migrations/20261029090000_0152_notification_destination_links.sql');
  const broadcasts = read('app/admin/broadcasts/page.tsx');
  const notifications = read('components/notifications/activity-inbox.tsx');

  assert.match(migration, /target_filters ->> 'action_url'/);
  assert.match(migration, /enqueue_trusted_communication_event/);
  assert.match(migration, /action_url,\s*'announcements'/);
  assert.match(migration, /jsonb_build_object\(\s*'template', 'admin_broadcast'/);
  assert.match(broadcasts, /Destination link/);
  assert.match(broadcasts, /target_filters: \{ action_url/);
  assert.match(notifications, /Open task/);
  assert.match(notifications, /aria-label=\{`Open notification:/);
});

test('historical notification destinations are normalized to the canonical www host', () => {
  const migration = read('supabase/migrations/20261029100000_normalize_canonical_notification_links.sql');
  assert.match(migration, /public\.notifications/);
  assert.match(migration, /public\.communication_events/);
  assert.match(migration, /https:\/\/uniecoghana\.com/);
  assert.match(migration, /https:\/\/www\.uniecoghana\.com/);
  assert.match(migration, /jsonb_set/);
});

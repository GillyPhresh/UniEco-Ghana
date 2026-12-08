import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { testModules } from './helpers/load-typescript.mjs';

test('registration saves the qualification and its own level within the database limit', () => {
  const {academicStages, studyLevels, studyQualification, completeStudyStage} = testModules()('lib/validation/index.ts');
  for (const qualification of academicStages) {
    assert.equal(studyQualification(qualification), qualification);
    assert.equal(completeStudyStage(qualification), false);
    for (const {value} of studyLevels(qualification)) {
      assert.equal(studyQualification(value), qualification);
      assert.ok(completeStudyStage(value) && value.length <= 30);
    }
  }
  assert.ok(studyLevels('Diploma').some(x => x.label === 'Year 2'));
  assert.ok(!studyLevels('Diploma').some(x => x.label === 'Level 200'));
  assert.equal(completeStudyStage('Diploma · Level 600'), false);
  assert.equal(completeStudyStage('200'), false);
  assert.equal(completeStudyStage('graduate'), true);
  assert.deepEqual(studyLevels('graduate'), []);
});

const root = new URL('..', import.meta.url);
test('a stale business profile cannot bounce a new buyer straight back to onboarding', async () => {
  const buyer = await read('app/onboarding/buyer/page.tsx');
  assert.match(buyer, /rpc\('get_my_registration_access'\)[^]*?if \(!access\) \{ setCheckFailed\(true\); return; \}[^]*?if \(access.status === 'buyer_setup_required'\) \{ setVerifiedBuyer\(true\); return; \}[^]*?router.replace/);
});
test('returning volunteer applicants can authenticate and switch unfinished business setup without signing up twice', async () => {
  const [signup, signin, entry, vendor] = await Promise.all(['app/signup/page.tsx','app/signin/page.tsx','app/onboarding/page.tsx','app/onboarding/vendor/page.tsx'].map(read));
  assert.match(signup, /existingAccount \?[^]*href=\{signInHref\}/);
  assert.match(signup, /const signInHref = withNext\('\/signin', requestedNext\)/);
  assert.match(signin, /withNext\('\/onboarding', next\)/);
  assert.match(vendor, /withNext\('\/onboarding', '\/university-admin\/apply'\)/);
  assert.match(entry, /requestedPath === '\/university-admin\/apply' && !access.allowed[^]*?setState\('volunteer'\)/);
  assert.match(entry, /onClick=\{\(\) => void choose\('buyer'\)\}/);
  assert.match(entry, /rpc\('set_my_registration_intent', \{ p_intent: intent \}\)/);
});
test('Google signup asks for identity and does not continue after a refused type change', async () => {
  const [google,callback,signup,migration] = await Promise.all(['app/auth/google/route.ts','app/auth/callback/route.ts','app/signup/page.tsx','supabase/migrations/20261207120000_0222_correct_unfinished_registration_choice.sql'].map(read));
  assert.match(google,/prompt: 'select_account'/);
  assert.match(callback,/intentError \|\| saved !== true/);
  assert.match(signup,/url.searchParams.set\('intent', value\)/);
  for (const table of ['buyer_registrations','payments','vendors','registration_fee_waivers']) assert.ok(migration.includes('FROM public.'+table));
});
test('expanded qualifications and campus opportunity use existing registration paths', async () => {
  const [schema,student,signup,apply] = await Promise.all(['lib/validation/index.ts','app/onboarding/student/page.tsx','app/signup/page.tsx','app/university-admin/apply/page.tsx'].map(read));
  for (const value of ['Diploma','Higher National Diploma','Bachelor’s degree','Master’s degree','PhD / doctorate','Independent professional','Government institution','Private company']) assert.ok(schema.includes(value));
  assert.match(student,/academicStages.map/);
  assert.match(signup,/intent=buyer&next=%2Funiversity-admin%2Fapply/);
  assert.match(apply,/p_cover_note:.*contribution/);
});
const read = async (path) => (await readFile(new URL(path, root), 'utf8')).replace(/\r\n/g, '\n');

test('email signup is configured for immediate sessions and does not route through confirmation', async () => {
  const [config, auth, signup, verify] = await Promise.all([
    read('supabase/config.toml'),
    read('lib/auth/auth-context.tsx'),
    read('app/signup/page.tsx'),
    read('app/verify-email/page.tsx'),
  ]);
  assert.match(config, /\[auth\.email\][\s\S]*enable_confirmations = false/);
  assert.match(auth, /return \{ error: error\?\.message \?\? null, session: data\.session \}/);
  assert.match(signup, /if \(!session\)/);
  assert.doesNotMatch(signup, /router\.push\(['"]\/verify-email/);
  assert.doesNotMatch(verify, /We sent a verification link/);
});

test('Google registration keeps selected intent and invite through onboarding without putting admin tokens in URLs', async () => {
  const [signup, onboarding, studentOnboarding, callback] = await Promise.all([
    read('app/signup/page.tsx'),
    read('app/onboarding/page.tsx'),
    read('app/onboarding/student/page.tsx'),
    read('app/auth/callback/route.ts'),
  ]);
  assert.match(signup, /unieco_pending_registration_invite/);
  assert.match(signup, /signInWithGoogle\(\{ intent: institutionInvite \|\| volunteer \? undefined : accountType \?\? undefined, next \}\)/);
  assert.match(onboarding, /pendingInvite/);
  assert.match(onboarding, /!access\.buyer_restricted[\s\S]*sessionStorage\.setItem\('unieco_pending_registration_invite', pendingInvite\)/);
  assert.match(signup, /sessionStorage\.setItem\('unieco_pending_referral_code', incomingReferral\)/);
  assert.match(signup, /sessionStorage\.setItem\('unieco_pending_registration_invite', incomingInvite\)/);
  assert.match(signup, /sessionStorage\.setItem\('unieco_pending_university_admin_token', universityAdminToken\)/);
  assert.match(studentOnboarding, /getItem\('unieco_pending_university_admin_token'\)/);
  assert.doesNotMatch(signup, /onboardingParams\.set\('university_admin_token'/);
  assert.match(callback, /rpc\('set_my_registration_intent'[\s\S]*withNext\('\/onboarding', destination\)/);
  assert.doesNotMatch(callback, /destinationUrl\.pathname = intent/);
  assert.match(callback, /function clearOAuthState\(response: NextResponse\)/);
  assert.match(callback, /return clearOAuthState\(response\)/);
});

test('new users are gated through sign-in, secure onboarding, and their original destination', async () => {
  const [middleware, signin, onboarding, callback, paymentCallback, redirects] = await Promise.all([
    read('lib/supabase/middleware.ts'),
    read('app/signin/page.tsx'),
    read('app/onboarding/page.tsx'),
    read('app/auth/callback/route.ts'),
    read('app/payments/callback/page.tsx'),
    read('lib/auth/redirects.ts'),
  ]);
  assert.match(middleware, /const memberRoutePrefixes = \[/);
  assert.match(middleware, /if \(isMemberRoute && !user\)/);
  assert.match(middleware, /pathname === '\/' && Boolean\(user\)/);
  assert.match(signin, /signInDestination = next === COURIER_WORK_PATH \? COURIER_WORK_PATH : withNext\('\/onboarding', next\)/);
  assert.match(signin, /router\.replace\(signInDestination\)/);
  assert.match(onboarding, /get_my_registration_access/);
  assert.match(onboarding, /registrationDestination\(access, requestedNext\)/);
  assert.match(callback, /withNext\('\/onboarding', destination\)/);
  assert.match(paymentCallback, /unieco_registration_next/);
  assert.match(paymentCallback, /onboarding\/complete\?registration=paid/);
  assert.match(redirects, /Preserve the original protected destination through onboarding/);
  assert.match(redirects, /path\.includes\('\?'\) \? '&' : '\?'/);
});

test('cash registration links are a single-use audited exception and bypass Paystack only for valid tokens', async () => {
  const [migration, adminPage, studentPage, vendorPage, accessGate] = await Promise.all([
    read('supabase/migrations/20261020100000_0133_cash_registration_invites.sql'),
    read('app/admin/registration-invites/page.tsx'),
    read('app/onboarding/student/page.tsx'),
    read('app/onboarding/vendor/page.tsx'),
    read('supabase/migrations/20261019150000_0130_strict_paid_registration_access.sql'),
  ]);
  assert.match(migration, /get_registration_access_invite/);
  assert.match(migration, /redeem_cash_student_registration/);
  assert.match(migration, /redeem_cash_vendor_registration/);
  assert.match(migration, /redeemed_at IS NULL AND expires_at > now\(\)/);
  assert.match(migration, /cash_student_registration_redeemed/);
  assert.match(migration, /cash_vendor_registration_redeemed/);
  assert.match(migration, /cash_authorized/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.get_registration_access_invite/);
  assert.match(adminPage, /Cash registration links/);
  assert.match(adminPage, /instead of Paystack Mobile Money/);
  assert.match(studentPage, /redeem_cash_student_registration/);
  assert.match(studentPage, /Complete cash registration/);
  assert.match(vendorPage, /redeem_cash_vendor_registration/);
  assert.match(vendorPage, /Complete cash registration/);
  assert.match(accessGate, /payment_type = 'student_registration'/);
  assert.match(accessGate, /payment_type = 'vendor_registration'/);
});

test('student academic details are optional and selected from the mobile catalogue', async () => {
  const [schema, onboarding, catalogue, migration, paymentClient] = await Promise.all([
    read('lib/validation/index.ts'),
    read('app/onboarding/student/page.tsx'),
    read('lib/registration/academic-catalog.ts'),
    read('supabase/migrations/20261029120000_0159_optional_student_academic_fields.sql'),
    read('lib/data/payment-client.ts'),
  ]);
  const picker = await read('components/registration/registration-option-picker.tsx');
  assert.match(schema, /programme: z\.string\(\)\.max\(120[\s\S]*optional\(\)/);
  assert.match(schema, /index_number: z\.string\(\)\.max\(80[\s\S]*optional\(\)/);
  assert.match(onboarding, /ACADEMIC_PROGRAMMES/);
  assert.match(onboarding, /RegistrationOptionPicker/);
  assert.match(picker, /CommandInput/);
  assert.match(onboarding, /Search and choose your school/);
  assert.doesNotMatch(onboarding, /id="index_number"|Index \/ Student number|Student ID card photo/);
  assert.doesNotMatch(onboarding, /student_id_number, program_of_study|student_id_document_url/);
  assert.match(onboarding, /p_student_id_number: null/);
  assert.match(onboarding, /p_student_document_path: null/);
  assert.match(onboarding, /studentIdNumber: null/);
  assert.match(onboarding, /studentDocumentPath: null/);
  assert.match(picker, /max-w-\[calc\(100vw-2rem\)\]/);
  assert.match(catalogue, /Other \/ not listed yet/);
  assert.match(onboarding, /ACADEMIC_FACULTIES/);
  assert.match(onboarding, /ACADEMIC_DEPARTMENTS/);
  assert.match(onboarding, /Choose year/);
  assert.match(migration, /NULLIF\(trim\(p_student_id_number\),''\)/);
  assert.match(migration, /NULLIF\(trim\(p_program\),''\)/);
  assert.match(migration, /NULLIF\(trim\(p_faculty\),''\)/);
  assert.match(migration, /NULLIF\(trim\(p_department\),''\)/);
  assert.match(paymentClient, /studentIdNumber\?: string \| null/);
});

test('academic profile data is selected from the same searchable catalogue with saved values preserved', async () => {
  const [profile, picker] = await Promise.all([
    read('app/profile/page.tsx'),
    read('components/registration/registration-option-picker.tsx'),
  ]);
  assert.match(profile, /RegistrationOptionPicker/);
  assert.match(profile, /ACADEMIC_PROGRAMMES/);
  assert.match(profile, /ACADEMIC_FACULTIES/);
  assert.match(profile, /ACADEMIC_DEPARTMENTS/);
  assert.match(profile, /Choose year/);
  assert.match(picker, /currentValue && !options.some/);
});

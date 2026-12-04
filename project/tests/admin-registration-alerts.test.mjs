import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { testModules } from './helpers/load-typescript.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const root = new URL('..', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('follow-up chooser offers distinct submitted phones, or email when neither is usable', () => {
  const { FollowupActions } = testModules()('components/admin/registration-followup-actions.tsx');
  const render = (props) => renderToStaticMarkup(createElement(FollowupActions, props));
  const both = render({ accountPhone: '0240000000', businessPhone: '+233550000000' });
  for (const digits of ['233240000000', '233550000000']) {
    assert.ok(both.includes('href="https://wa.me/' + digits + '"'));
    assert.ok(both.includes('href="tel:+' + digits + '"'));
  }
  assert.equal(render({ accountPhone: '0240000000', businessPhone: '+233240000000' }).match(/wa\.me/g).length, 1);
  assert.match(render({ businessPhone: '0550000000' }), /wa\.me\/233550000000/);
  const fallback = render({ accountPhone: 'invalid', email: 'mailto:demo@example.test' });
  assert.match(fallback, /href="mailto:demo@example.test"/);
  assert.doesNotMatch(fallback, /wa\.me|tel:/);
  assert.match(render({}), /No contact method on file/);
});

test('registration phone actions use international digits and never dial malformed input', () => {
  const { followupPhoneDigits } = testModules()('lib/registration/phone.ts');
  for (const input of ['024 000 0000', '(024) 000-0000', '+233240000000', '233240000000', '00233240000000', '240000000']) {
    assert.equal(followupPhoneDigits(input), '233240000000');
  }
  assert.equal(followupPhoneDigits('+1 (202) 555-0100'), '12025550100');
  for (const input of [null, '', 'abc', '1234', '+23312', '+2330240000000', '0240000000;ext=12', '+++1234567890']) {
    assert.equal(followupPhoneDigits(input), null);
  }
});

test('registration alerts are private, deduplicated, and include completed and stalled follow-ups', async () => {
  const migration = await read('supabase/migrations/20261109150000_0192_super_admin_registration_followups.sql');
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /REVOKE ALL ON public\.admin_registration_alerts FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /UNIQUE \(user_id, alert_type\)/);
  assert.match(migration, /role\.name = 'super_admin'/);
  assert.match(migration, /current_app_role\(\) <> 'super_admin'/);
  assert.match(migration, /ARRAY\['push'\]::text\[\]/);
  assert.match(migration, /at least 30 minutes/);
  assert.match(migration, /'\*\/15 \* \* \* \*'/);
  assert.match(migration, /student_completed/);
  assert.match(migration, /vendor_completed/);
  assert.match(migration, /notify_admin_of_cash_registration_completion/);
  assert.match(migration, /profile\.status IN \('active','pending','pending_payment'\)/);
});

test('Super Admin dashboard exposes follow-up contacts without putting them in push previews', async () => {
  const [migration, page, nav] = await Promise.all([
    read('supabase/migrations/20261109150000_0192_super_admin_registration_followups.sql'),
    read('app/admin/registration-alerts/page.tsx'),
    read('lib/types/admin.ts'),
  ]);
  assert.match(migration, /profile\.full_name, profile\.email, profile\.phone/);
  assert.match(migration, /Open Registration Follow-ups to view available contact details/);
  assert.doesNotMatch(migration, /jsonb_build_object\('body',\s*recipient\.(email|phone)/);
  assert.match(page, /mailto:/);
  assert.match(page, /tel:/);
  assert.match(page, /Super Admin/);
  assert.match(nav, /Registration Follow-ups.*\/admin\/registration-alerts/);
});

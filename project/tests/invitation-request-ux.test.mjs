import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const page=fs.readFileSync(new URL('../app/invite/page.tsx',import.meta.url),'utf8');

test('invitation page explains existing accounts and gives actionable delivery feedback',()=>{
  assert.match(page,/Already have a UniEco account\?/);
  assert.match(page,/href="\/signin"/);
  assert.match(page,/existing members are not sent another invitation/);
  assert.match(page,/temporarily unavailable/);
  assert.match(page,/aria-live="polite"/);
});

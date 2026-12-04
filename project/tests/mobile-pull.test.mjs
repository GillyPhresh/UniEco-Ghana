import test from 'node:test';
import assert from 'node:assert/strict';
import {testModules} from './helpers/load-typescript.mjs';
const {pullDistance,releaseDistance,isBrowsePath}=testModules()('lib/mobile-pull.ts');
test('vertical pulls arm only beyond threshold; ignore jitter, upward scroll and sideways swipes',()=>{
  assert.equal(pullDistance(1,3),0);
  assert.equal(pullDistance(10,75)<releaseDistance,true);
  assert.equal(pullDistance(15,76)>=releaseDistance,true);
  assert.equal(pullDistance(50,25),null);
  assert.equal(pullDistance(0,-20),null);
});
test('document reload is limited to browsing; home has its own in-place refresh',()=>{
  for(const url of ['/updates','/updates/example','/marketplace','/about','/campus-mate'])assert.ok(isBrowsePath(url));
  for(const url of ['/','/signup','/checkout','/admin','/dashboard/messages','/onboarding/student'])assert.ok(!isBrowsePath(url));
});

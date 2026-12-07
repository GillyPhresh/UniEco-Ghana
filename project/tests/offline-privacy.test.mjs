import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const script = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
function worker({ fetch, caches }) {
  const listeners = {};
  const location = new URL('https://unieco.example');
  runInNewContext(script, { URL, Response, fetch, caches, self: {
    location, clients: { claim() {} }, addEventListener(name, fn) { listeners[name] = fn; },
  } });
  return { activate() {
    let work;
    listeners.activate({ waitUntil(p) { work = p; } });
    return work;
  }, request(path, options = {}) {
    let work;
    listeners.fetch({ request: { url: new URL(path, location).href, method: 'GET', headers: new Headers(), ...options },
      waitUntil() {}, respondWith(p) { work = p; } });
    return work;
  } };
}

test('navigation and private media never use shared offline storage', async () => {
  let online = true;
  const app = worker({ caches: {}, fetch: async () => {
    if (!online) throw Error('offline');
    return new Response('current session', { headers: { 'Cache-Control': 'private, no-store' } });
  } });
  assert.equal(await (await app.request('/', { mode: 'navigate' })).text(), 'current session');
  online = false;
  const notice = await app.request('/', { mode: 'navigate' });
  assert.equal(notice.status, 503);
  assert.match(await notice.text(), /Reconnect/);
  for (const path of ['/api/media', '/messages', '/_next/image?url=photo', '/admin']) {
    assert.equal(app.request(path, { destination: 'image' }), undefined);
  }
});

test('a slow device-cache write does not delay a fresh JavaScript chunk', async () => {
  let finishWrite;
  const app = worker({ fetch: async () => new Response('chunk', { headers: { 'Cache-Control': 'public, immutable' } }),
    caches: { open: async () => ({ match: async () => undefined, put: () => new Promise(resolve => { finishWrite = resolve; }) }) } });
  const result = await app.request('/_next/static/chunks/home.js');
  assert.equal(await result.text(), 'chunk');
  finishWrite();
});

test('worker stores only successful public immutable assets; cleanup leaves unrelated caches alone', async () => {
  let writes = 0;
  const deleted = [];
  let policy = 'private, no-store';
  const app = worker({ fetch: async () => new Response('asset', { headers: { 'Cache-Control': policy } }),
    caches: { keys: async () => ['unieco-content-v5','unieco-shell-v5','unieco-shell-v6','other-app'],
      delete: async k => deleted.push(k), open: async () => ({match: async () => undefined, put: async () => writes++}) } });
  const path = '/_next/static/chunks/app.js';
  await app.request(path);
  assert.equal(writes, 0);
  policy = 'public, max-age=31536000, immutable';
  await app.request(path);
  assert.equal(writes, 1);
  assert.equal(app.request(path, {cache: 'no-store'}), undefined);
  assert.equal(app.request(path + '?token=test'), undefined);
  await app.activate();
  assert.deepEqual(deleted.sort(), ['unieco-content-v5','unieco-shell-v5']);
});

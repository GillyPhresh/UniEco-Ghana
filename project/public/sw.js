/*
  UniEco Ghana — Service Worker
  Cache only public immutable build assets. Navigation always goes to the
  network or a generic offline notice; no user HTML or API data is stored.
*/

// Bump both caches when the client shell changes so installed mobile PWAs do
// not keep serving a stale bundle after a production deployment.
const SHELL_CACHE = 'unieco-shell-v6';

// Paths that must NEVER be cached — sensitive or user-specific data
const NEVER_CACHE_PATTERNS = [
  '/auth',
  '/signin',
  '/signup',
  '/checkout',
  '/orders',
  '/delivery/work',
  '/cart',
  '/admin',
  '/vendor-dashboard',
  '/dashboard',
  '/profile',
  '/wishlist',
  '/payment',
  '/forgot-password',
  '/verify-email',
  '/onboarding',
];

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => /^unieco-(shell|content)-v\d+$/.test(k) && k !== SHELL_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data?.text?.() || '' };
  }

  const title = payload.title || 'UniEco Ghana';
  const options = {
    body: payload.body || 'You have a new UniEco notification.',
    icon: payload.icon || '/UniEco%20Ghana%20Logo%20(No%20Background)paystack.png',
    badge: payload.badge || '/UniEco%20Ghana%20Logo%20(No%20Background)paystack.png',
    tag: payload.tag || 'unieco-notification',
    data: { url: payload.url || '/dashboard/notifications' },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(syncRenewedPushSubscription());
});

async function syncRenewedPushSubscription() {
  try {
    const configResponse = await fetch('/api/notifications/push-config', {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!configResponse.ok) return;
    const config = await configResponse.json();
    if (!config.publicKey) return;

    const subscription = await self.registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeBase64Url(config.publicKey),
    });
    const subscriptionJson = subscription.toJSON();
    if (!subscriptionJson.endpoint || !subscriptionJson.keys?.p256dh || !subscriptionJson.keys?.auth) return;

    await fetch('/api/notifications/push-subscription', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: subscriptionJson.endpoint,
        p256dh: subscriptionJson.keys.p256dh,
        auth: subscriptionJson.keys.auth,
        expirationTime: subscriptionJson.expirationTime,
      }),
    });
  } catch {
    // The next visit will retry synchronization through the app UI.
  }
}

function decodeBase64Url(value) {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = resolveNotificationUrl(event.notification.data?.url);
  const targetHref = new URL(targetUrl, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      // Keep the click inside the UniEco app even when a notification was
      // created with the canonical www URL while the PWA is open on no-www.
      const existing = clients.find(
        (client) => new URL(client.url).origin === self.location.origin && 'focus' in client
      );
      if (existing) {
        if ('navigate' in existing) await existing.navigate(targetHref);
        return existing.focus();
      }
      return self.clients.openWindow(targetHref);
    })
  );
});

function resolveNotificationUrl(rawUrl) {
  const fallback = '/dashboard/notifications';

  try {
    const parsed = new URL(rawUrl || fallback, self.location.origin);
    if (!['http:', 'https:'].includes(parsed.protocol)) return fallback;

    const trustedHosts = new Set([
      self.location.hostname,
      'uniecoghana.com',
      'www.uniecoghana.com',
    ]);
    if (!trustedHosts.has(parsed.hostname)) return fallback;
    if (parsed.pathname.startsWith('//')) return fallback;

    return `${parsed.pathname || '/'}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

function shouldNeverCache(url) {
  return NEVER_CACHE_PATTERNS.some((p) => url.pathname.startsWith(p));
}

function offlineResponse() {
  return new Response('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>UniEco Ghana · Offline</title><main><h1>You’re offline</h1><p>Reconnect to load this page.</p><a href="">Try again</a></main></html>', {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Never queue or replay mutations offline. In particular, an order handoff,
  // payment, delivery confirmation, message, or document action must be made
  // against the live server so it cannot falsely finalize a transaction.
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Sensitive/private paths — always network only, never cached
  if (shouldNeverCache(url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(offlineResponse));
    return;
  }

  if (!url.pathname.startsWith('/_next/static/') || url.search ||
      request.headers.has('authorization') || request.headers.has('range') ||
      request.cache === 'no-store') return;

  event.respondWith((async () => {
    let cache;
    try {
      cache = await caches.open(SHELL_CACHE);
      const hit = await cache.match(request);
      if (hit) return hit;
    } catch { /* Storage unavailable: still serve the network response. */ }
    const response = await fetch(request);
    const control = response.headers.get('cache-control') || '';
    if (cache && response.status === 200 && !response.redirected && /\bpublic\b/i.test(control) &&
        /\bimmutable\b/i.test(control) && !/\b(private|no-store|no-cache)\b/i.test(control)) {
      // Stream the response to the page immediately; keep the worker alive for the copy.
      event.waitUntil(cache.put(request, response.clone()).catch(() => { /* e.g. device storage full */ }));
    }
    return response;
  })());
});

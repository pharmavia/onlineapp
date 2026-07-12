/* PharmaVia Service Worker — handles offline caching + push notifications */
// Bump this version whenever you deploy a breaking JS/CSS change.
// Changing it forces all installed PWAs (iOS + Android) to discard old caches
// and download fresh assets on next open.
const CACHE = 'pharmavia-v5';
const OFFLINE_SHELL = '/';

// ── Install: cache the app shell ─────────────────────────────────────────────
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll([OFFLINE_SHELL, '/manifest.json']))
      .catch(() => {}) // non-fatal if shell isn't cacheable yet
  );
});

// ── Activate: claim clients and prune old caches ─────────────────────────────
self.addEventListener('activate', e => {
  e.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then(keys =>
        Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
      )
    ])
  );
});

// ── Fetch: network-first for API, cache-first for assets ─────────────────────
self.addEventListener('fetch', e => {
  const { request } = e;
  // Don't intercept non-GET or cross-origin requests
  if (request.method !== 'GET') return;
  if (!request.url.startsWith(self.location.origin)) return;
  // Skip Supabase/API calls — always go to network
  if (request.url.includes('/rest/v1/') || request.url.includes('/auth/v1/') || request.url.includes('/functions/v1/')) return;

  if (request.mode === 'navigate') {
    // Navigation: network-first, fall back to cached shell
    e.respondWith(
      fetch(request)
        .then(res => { caches.open(CACHE).then(c => c.put(request, res.clone())); return res; })
        .catch(() => caches.match(OFFLINE_SHELL))
    );
    return;
  }

  // Assets: cache-first
  e.respondWith(
    caches.match(request).then(cached => cached || fetch(request).then(res => {
      if (res.ok) caches.open(CACHE).then(c => c.put(request, res.clone()));
      return res;
    }))
  );
});

// ── Push: display notification + update app badge ─────────────────────────────
self.addEventListener('push', e => {
  if (!e.data) return;
  let data = { title: 'PharmaVia', body: '', url: '/', badge: 0 };
  try { data = { ...data, ...e.data.json() }; } catch { data.body = e.data.text(); }

  // Update the app icon badge (works on iOS 16.4+ and Android Chrome/Samsung)
  if ('setAppBadge' in self.registration) {
    self.registration.setAppBadge(data.badge > 0 ? data.badge : 1).catch(() => {});
  }

  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      // If the app window is already visible (foreground), suppress the OS
      // notification — the in-app Realtime listener will surface it as a toast
      // and bell-badge update instead, avoiding a duplicate alert.
      if (clients.some(c => c.visibilityState === 'visible')) return;

      // Use a content-based tag so that if two pushes with identical text arrive
      // in quick succession (e.g. direct push + DB-webhook push), the OS shows
      // only one notification instead of stacking duplicates.
      const notifTag = data.tag ||
        ('pharmavia-' + (data.body || data.title).replace(/\s/g, '-').slice(0, 48));
      return self.registration.showNotification(data.title, {
        body: data.body,
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-72.png',
        tag: notifTag,
        renotify: false,
        data: { url: data.url },
        vibrate: [100, 50, 100, 50, 100],
        requireInteraction: false,
      });
    })
  );
});

// ── Notification click: focus/open the app + clear badge ─────────────────────
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const targetUrl = e.notification.data?.url || '/';
  // Clear the app badge — the foreground app will re-set it to the exact
  // unread count once it loads and the store hydrates.
  if ('clearAppBadge' in self.registration) {
    self.registration.clearAppBadge().catch(() => {});
  }
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
      // If a window is already open, navigate it to the URL
      for (const c of cs) {
        if ('navigate' in c) return c.focus().then(wc => wc.navigate(targetUrl));
      }
      // Otherwise open a new window
      return self.clients.openWindow(targetUrl);
    })
  );
});

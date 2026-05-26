const SW_VERSION = 'zephyr-v2';
const STATIC_CACHE = SW_VERSION + '-static';
const DYNAMIC_CACHE = SW_VERSION + '-dynamic';
const API_CACHE = SW_VERSION + '-api';

const PRECACHE_LIST = [
  '/',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/favicon-32x32.png',
  '/favicon-16x16.png',
  '/apple-touch-icon.png',
];

// ─── Install ─────────────────────────────────────────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_LIST))
      .then(() => self.skipWaiting())
  );
});

// ─── Activate ─────────────────────────────────────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) =>
            k !== STATIC_CACHE && k !== DYNAMIC_CACHE && k !== API_CACHE
          )
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// ─── Fetch ─────────────────────────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Always pass through non-GET requests
  if (request.method !== 'GET') return;

  // API routes — network only, don't cache
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(() => {
        return new Response(
          JSON.stringify({ error: 'offline', cached: false }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        );
      })
    );
    return;
  }

  // Navigation requests — network-first with offline fallback to cached home
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const clone = res.clone();
          caches.open(DYNAMIC_CACHE).then((c) => c.put(request, clone));
          return res;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Static assets (JS, CSS, fonts, images) — cache-first, fall back to network
  if (
    url.pathname.match(/\.(js|css|woff2?|png|jpg|jpeg|svg|ico|webp|avif)$/)
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          const clone = res.clone();
          caches.open(STATIC_CACHE).then((c) => c.put(request, clone));
          return res;
        });
      })
    );
    return;
  }

  // Everything else — stale-while-revalidate
  event.respondWith(
    caches.open(DYNAMIC_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const networkFetch = fetch(request).then((res) => {
        cache.put(request, res.clone());
        return res;
      }).catch(() => null);

      return cached || networkFetch || new Response('Offline', { status: 503 });
    })
  );
});

// ─── Push event — show notification + forward audioUrl to client ────────────
self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'Hermes', body: event.data.text() };
  }

  const { title = 'Hermes', body = 'New message', tag = 'hermes', audioUrl } = payload;

  const showNotification = async () => {
    // Request notification permission if not already granted
    let notifPermission = Notification.permission;
    if (notifPermission !== 'granted') {
      // Can't request from SW on most browsers — just show the notification if pre-granted
    }

    if (notifPermission === 'granted') {
      const opts = {
        body,
        tag,
        icon: '/icon-192.png',
        badge: '/favicon-16x16.png',
        data: { audioUrl },
        // Play the sound associated with the notification
        // Renotify so even if tag is deduped, the user sees the update
        renotify: true,
        // Vibration pattern
        vibrate: [200, 100, 200],
        // Don't auto-close — let user dismiss
        requireInteraction: false,
      };

      try {
        const registration = self.registration;
        // Use getNotifications to avoid duplicate notifications for same tag
        const existing = await registration.getNotifications({ tag });
        if (existing.length > 0) {
          // Update existing notification instead of creating new one
          existing[0].close();
        }
        await registration.showNotification(title, opts);
      } catch (e) {
        // Notification failed — still try to message the client
        console.warn('SW notification failed:', e);
      }
    }

    // Message ALL clients to play audio (even if notification permission denied)
    // This way the in-app audio plays regardless of OS notification settings
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const client of clients) {
      if (audioUrl) {
        client.postMessage({ type: 'PLAY_AUDIO', audioUrl, title });
      } else {
        // No audio URL — just bring the app to front
        client.postMessage({ type: 'FOCUS_APP' });
      }
    }
  };

  event.waitUntil(showNotification());
});

// ─── Notification click — bring app to front ────────────────────────────────
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const { audioUrl } = event.notification.data ?? {};
  const clients = self.clients.matchAll({ type: 'window', includeUncontrolled: true });

  event.waitUntil(
    clients.then((list) => {
      // Focus existing window if available
      for (const client of list) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.focus();
          if (audioUrl) client.postMessage({ type: 'PLAY_AUDIO', audioUrl });
          return;
        }
      }
      // No window open — open a new one
      return self.clients.openWindow('/').then((newClient) => {
        if (newClient && audioUrl) {
          // Wait for window to load before posting audio message
          newClient.addEventListener('load', () => {
            newClient.postMessage({ type: 'PLAY_AUDIO', audioUrl });
          });
        }
      });
    })
  );
});

// ─── Message handler — precache extra URLs on demand ───────────────────────────
self.addEventListener('message', (event) => {
  const { type, urls } = event.data ?? {};
  if (type === 'CACHE_URLS' && Array.isArray(urls)) {
    event.waitUntil(
      self.caches.open(STATIC_CACHE).then((cache) => cache.addAll(urls))
    );
  }
});
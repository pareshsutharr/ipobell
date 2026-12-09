// Service worker for the Be IPO Ready web app (app.beipoready.com).
// - Pages: network first, so a new release shows on the next open; the saved copy is used when offline.
// - Built files under /_expo/ and /assets/ have the content hash in their names: cached once, kept.
// - Data (Supabase, the website's API, other sites) is never touched here; the app keeps its own copy.
// - Push: alerts sent through Firebase Cloud Messaging (the same sender as the Android app) are shown here,
//   and a tap opens the right screen (the app reads ?push=… or the posted message; see src/lib/notifications/webPush.web.ts).
const VERSION = "v2";
const SHELL = `shell-${VERSION}`;
const STATIC = `static-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(["/", "/manifest.webmanifest", "/icons/icon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// FCM delivers {"notification": {title, body, image}, "data": {...}} (see supabase/functions/_shared/fcm.ts).
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { notification: { body: event.data ? event.data.text() : "" } };
  }
  const n = payload.notification || {};
  const data = payload.data || {};
  const title = n.title || data.title || "Be IPO Ready";
  const options = {
    body: n.body || data.message || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    data,
    // One notification per IPO and kind: a newer one replaces the older instead of stacking.
    tag: data.type && data.slug ? `${data.type}:${data.slug}` : undefined,
  };
  if (n.image || data.image) options.image = n.image || data.image;
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      const open = wins.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        open.postMessage({ type: "push-open", data });
        return open.focus();
      }
      return self.clients.openWindow(`/?push=${encodeURIComponent(JSON.stringify(data))}`);
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Every route of the app is the same page (index.html).
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(SHELL).then((c) => c.put("/", res.clone()));
          return res;
        })
        .catch(() => caches.match("/")),
    );
    return;
  }

  if (url.pathname.startsWith("/_expo/") || url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});

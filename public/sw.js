// Service Worker for Web Push Notifications

self.addEventListener("push", (event) => {
  let data = { title: "📢 নতুন নোটিশ", body: "সমিতি থেকে নতুন বার্তা এসেছে", url: "/notifications" };

  try {
    if (event.data) {
      data = { ...data, ...event.data.json() };
    }
  } catch (e) {
    console.warn("Push data parse error:", e);
  }

  const options = {
    body: data.body,
    icon: data.icon || "/pwa-192x192.png",
    badge: data.icon || "/pwa-192x192.png",
    tag: data.tag || "samiti-push",
    vibrate: [200, 100, 200],
    data: { url: data.url || "/notifications" },
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/notifications";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(url) && "focus" in client) {
          return client.focus();
        }
      }
      return clients.openWindow(url);
    })
  );
});

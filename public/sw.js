// Sem cache de sessões, respostas da API ou fichas dos pets.
self.addEventListener('push', (event) => {
  const { title, body, url, tag } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/marca/petfeito-192.png',
      tag,
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = event.notification.data?.url;
  if (!/^\/[a-z0-9][a-z0-9-]{1,39}(?:#comunicados)?$/.test(path)) return;
  const url = self.location.origin + path;
  event.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const tab = tabs.find((client) => client.url === url);
      return tab ? tab.focus() : self.clients.openWindow(url);
    })(),
  );
});

// Shows the daily reminder (src/reminders.js) and opens today's room when it's
// tapped. It caches nothing and never touches the game's own requests.
// The push carries no text, so the words are here.
self.addEventListener('push', (e) => {
  e.waitUntil(self.registration.showNotification('Amos Kito', {
    body: 'Oga don sleep. Today’s room dey wait.',
    icon: '/icon-192.png',
    tag: 'daily-room', // a new one replaces yesterday's
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    // Already open: just bring it forward, so a round in progress is safe.
    const open = await self.clients.matchAll({ type: 'window' });
    if (open.length) return open[0].focus();
    return self.clients.openWindow('/?daily=&from=reminder');
  })());
});

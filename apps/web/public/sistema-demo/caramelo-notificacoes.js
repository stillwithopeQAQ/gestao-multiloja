'use strict';

self.addEventListener('notificationclick', event => {
    event.notification.close();
    event.waitUntil((async () => {
        const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        const sistema = janelas.find(janela => new URL(janela.url).pathname === '/sistema');
        if (sistema) await sistema.focus();
        else await self.clients.openWindow('/sistema');
    })());
});

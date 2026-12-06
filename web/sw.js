// Pequeno Dom — service worker
// Guarda só a "casca" do app (página, ícones, manifest) para abrir rápido e funcionar como app instalado.
// Os dados NUNCA ficam em cache: toda leitura e gravação vai direto ao servidor (Apps Script).
const CACHE = 'pequeno-dom-v__VERSAO__';
const CASCA = ['./', './index.html', './config.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CASCA)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // API e fontes: sempre pela rede
  // Rede primeiro (para receber atualizações); cache só se estiver sem internet.
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      const copia = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copia));
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});

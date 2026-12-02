/* Service worker do Arranjo Fácil: deixa o site instalável e faz o app abrir e tocar sem internet.
 * - Na instalação, baixa o app inteiro (todas as páginas, não só as já abertas). A lista vem do build.
 * - Arquivos do app (/assets/*): cache primeiro (têm hash no nome, nunca mudam).
 * - Páginas: rede primeiro, mas com prazo curto; com internet ruim ou sem internet, abre a cópia guardada.
 * - Ícones, manifesto e scripts fixos: cópia guardada na hora, atualizada por trás.
 * Os dados (playlists e cifras) ficam no localStorage do app, não aqui. API e fontes vão direto pela rede. */

// Preenchidos pelo build (vite.config.ts). Em desenvolvimento ficam vazios.
const PRECACHE = self.__PRECACHE__ || [];
const VERSION = self.__VERSION__ || 'dev';
const APP_CACHE = `af-app-${VERSION}`;
const SHELL = ['/index.html', '/manifest.webmanifest', '/theme-init.js', '/icon.svg', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'];
const NAV_TIMEOUT_MS = 4000;

async function precache() {
  const cache = await caches.open(APP_CACHE);
  // Um arquivo que falhe não impede os outros (allSettled em vez de addAll)
  await Promise.allSettled([...SHELL, ...PRECACHE].map((url) => cache.add(new Request(url, { cache: 'reload' }))));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('af-') && k !== APP_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// O cache só tem arquivos do app (nada pessoal). Ao sair da conta, refaz do zero.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'clear-data') event.waitUntil(caches.delete(APP_CACHE).then(precache));
});

// Busca só pelo endereço: o servidor pode responder com "Vary: Origin" e os scripts de módulo mandam Origin,
// o que fazia o arquivo guardado não ser encontrado sem internet (app em branco).
const fromCache = (req) => caches.open(APP_CACHE).then((c) => c.match(typeof req === 'string' ? req : req.url, { ignoreVary: true }));
const put = (req, res) => { if (res && res.ok) { const copy = res.clone(); caches.open(APP_CACHE).then((c) => c.put(req, copy)); } return res; };

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // Sem esperar para sempre por uma rede ruim (palco, igreja com sinal fraco)
    event.respondWith((async () => {
      const network = fetch(req).then((res) => put('/index.html', res));
      network.catch(() => { /* tratado abaixo */ });
      const timeout = new Promise((resolve) => setTimeout(resolve, NAV_TIMEOUT_MS));
      try {
        const res = await Promise.race([network, timeout]);
        if (res) return res;
      } catch { /* sem rede: usa a cópia */ }
      const cached = await fromCache('/index.html');
      return cached || network.catch(() => Response.error());
    })());
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(fromCache(req).then((hit) => hit || fetch(req).then((res) => put(req, res))));
    return;
  }

  if (SHELL.includes(url.pathname)) {
    event.respondWith(fromCache(req).then((hit) => {
      const network = fetch(req).then((res) => put(req, res)).catch(() => hit);
      return hit || network;
    }));
  }
});

// 2回目からの読み込みを速くする（Service Worker）。公開のたびに版の印（VERSION）が変わり、古い控えは捨てる。
//   ページ（HTML）：まずネットから。つながらないときだけ控え
//   プログラム・模型・声・音・画像・フォント：控えがあれば控えから（同じ版の中では中身が変わらない）
const VERSION = '__VERSION__', CACHE = 'ir-' + VERSION;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin || url.pathname.startsWith('/progress/') || url.pathname === '/sw.js') return;
  const asset = /^\/(assets|static)\//.test(url.pathname);
  if (req.headers.has('range')) return;   // 動画・音の一部だけの読み込みは、そのままネットへ
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (asset) {
      const hit = await cache.match(req); if (hit) return hit;
      const res = await fetch(req); if (res.ok && res.status === 200) cache.put(req, res.clone()).catch(() => {}); return res;
    }
    try { const res = await fetch(req); if (res.ok) cache.put(req, res.clone()).catch(() => {}); return res; }
    catch (err) { const hit = await cache.match(req); if (hit) return hit; throw err; }
  })());
});

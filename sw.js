// 電波がなくても開けるようにする。つながる時は新しいファイルを使い、だめなら保存分を返す。曲ファイルには手を出さない。
importScripts('bg/files.js'); // 背景の絵の一覧 BG。詰め込みの道具が書き出す
const CACHE = 'shikisha-v21';
const FILES = ['./', 'index.html', 'manifest.json', 'icon.svg', 'icon.png', 'src/main.js', 'src/song.js', 'src/judge.js', 'src/audio.js', 'src/stage.js', 'src/world.js', 'src/store.js', 'src/rank.js', 'three/three.module.js', 'three/three.core.js', ...BG];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('shikisha-v') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url); if (e.request.method !== 'GET' || !FILES.some(f => new URL(f, self.registration.scope).pathname === url.pathname)) return;
  e.respondWith(caches.open(CACHE).then(async c => { try { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) { await c.put(url.origin + url.pathname, r.clone()); return r; } throw 0; } catch { return (await c.match(url.origin + url.pathname)) || Response.error(); } }));
});

/* HighEQ PWA Service Worker (零 fetch 拦截版本：避免 iOS PWA 冷启动拉起 SW 进程导致启动缓慢) */
const CACHE_NAME = "higheq-pwa-shell-v3";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

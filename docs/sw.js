const CACHE_NAME = "pipiname-pwa-v5";

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./styles.css?v=5",
  "./manifest.webmanifest",
  "./js/app.js?v=5",
  "./js/bazi.js?v=5",
  "./js/corpus.js?v=5",
  "./js/deepseek.js?v=5",
  "./js/xhs.js?v=5",
  "./js/card.js?v=5",
  "./assets/apple-touch-icon.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/favicon.png",
  "./assets/canva_bg.png",
  "./assets/seal_youxianzeming.png",
  "./assets/corpus_bundle.json?v=5"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((url) =>
            fetch(new Request(url, { cache: "reload" })).then((res) => {
              if (!res.ok) throw new Error(`Precache failed: ${url}`);
              return cache.put(url, res);
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

function fetchWithTimeout(req, timeoutMs = 3500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    fetch(req, { cache: "no-cache" }).then(
      (res) => {
        clearTimeout(timer);
        resolve(res);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // HTML 导航：联网时优先协商最新入口（3.5 秒超时回退本地缓存），确保发版后打开即最新
  if (req.mode === "navigate") {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const netRes = await fetchWithTimeout(req, 3500);
          if (netRes && netRes.ok) {
            cache.put("./index.html", netRes.clone());
            cache.put(req, netRes.clone());
            return netRes;
          }
        } catch {
          // 离线或弱网超时回退本地缓存
        }
        const cached = (await cache.match(req)) || (await cache.match("./index.html"));
        if (cached) return cached;
        throw new Error("Offline and uncached");
      })
    );
    return;
  }

  // 词库与水墨素材体积较大（已通过 ?v=N 控制版本）：优先读本地离线缓存
  if (url.pathname.includes("/assets/")) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req, { cache: "no-cache" }).then((res) => {
            if (res.ok) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
            }
            return res;
          })
      )
    );
    return;
  }

  // 脚本与样式：缓存秒开 + 绕过 HTTP 强缓存后台校验更新
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);

      const networkFetch = fetch(req, { cache: "no-cache" })
        .then((res) => {
          if (res.ok) {
            cache.put(req, res.clone());
          }
          return res;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }

      const netRes = await networkFetch;
      if (netRes) return netRes;
      throw new Error("Offline and uncached");
    })
  );
});

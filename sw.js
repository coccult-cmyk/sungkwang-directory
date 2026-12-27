/* 성광교회 모바일 교인수첩 — 서비스 워커 (v3 · 2026-12-27 v18 로그인 유지)
 *  · 설치 페이지(index.html)와 앱 화면(app.html)의 오프라인 대비 캐시만 담당합니다.
 *  · POST 요청(doPost JSON API)과 script.google.com / script.googleusercontent.com 요청은 절대 가로채거나 캐시하지 않고 그대로 통과시킵니다.
 *  · 같은 출처(GET)는 네트워크 우선(cache: 'no-cache' 재검증) — 새 버전의 app.html 이 바로 뜨고, 오프라인일 때만 캐시로 버팁니다.
 *  · 캐시 버전 v3 — v2 캐시는 활성화 때 지우고 app.html·index.html 을 새로 받습니다. */
var CACHE = 'sungkwang-directory-v3';
var ASSETS = ['./', './index.html', './app.html', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(ASSETS).catch(function () {});
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  // POST 등 GET 이 아닌 요청(교인수첩 doPost API)은 캐시하지 않고 통과
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  // 다른 출처(script.google.com · script.googleusercontent.com · NAS 사진 등)는 절대 캐시하지 않고 통과
  if (url.origin !== self.location.origin) return;
  // API 성격의 쿼리(예: ?launch=1)는 캐시 대상에서 제외
  if (url.search) return;
  event.respondWith(
    fetch(req, { cache: 'no-cache' }).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.put(req, copy); }).catch(function () {}));
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        return hit || Response.error();
      });
    })
  );
});

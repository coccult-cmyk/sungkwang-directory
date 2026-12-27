/* 성광교회 모바일 교인수첩 — 서비스 워커 (v4 · 2026-12-27 v20 FCM 푸시 수신)
 *  · 설치 페이지(index.html)와 앱 화면(app.html)의 오프라인 대비 캐시 + 웹 푸시 수신을 함께 담당합니다.
 *  · 푸시: FCM 이 보내는 Web Push 페이로드(JSON: notification · data · fcmOptions)를 읽어 알림을 띄웁니다.
 *    (sw 안에서 Firebase SDK 를 불러오지 않습니다 — gstatic 이 늦거나 막히면 서비스 워커 설치 자체가 실패해
 *     기존 PWA 캐시까지 깨질 수 있어서입니다. 페이지 쪽 SDK 가 getToken 만 담당합니다.)
 *  · 알림 클릭: 이미 열린 앱 창이 있으면 포커스 + postMessage, 없으면 app.html 을 새 창으로 엽니다. 같은 출처만 엽니다.
 *  · POST 요청(doPost JSON API)과 script.google.com / script.googleusercontent.com 요청은 절대 가로채거나 캐시하지 않고 그대로 통과시킵니다.
 *  · 같은 출처(GET)는 네트워크 우선(cache: 'no-cache' 재검증) — 새 버전의 app.html 이 바로 뜨고, 오프라인일 때만 캐시로 버팁니다.
 *  · 캐시 버전 v4 — v3 캐시는 활성화 때 지웁니다. */
var CACHE = 'sungkwang-directory-v4';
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
  // API 성격의 쿼리(예: ?launch=1 · ?push=notice)는 캐시 대상에서 제외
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

/* ---------- v20 — 웹 푸시 수신 (FCM Web Push payload) ---------- */
self.addEventListener('push', function (event) {
  var payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (e) { payload = {}; }
  var n = payload.notification || {};
  var d = payload.data || {};
  var fcm = payload.fcmOptions || {};
  var title = n.title || d.title || '성광교회 모바일 교인수첩';
  var body = n.body || d.body || '';
  var link = fcm.link || n.click_action || d.link || './app.html';

  // 같은 출처만 허용 (외부 주소로 열지 않는다)
  var abs = null;
  try {
    abs = new URL(link, self.registration.scope);
    if (abs.origin !== self.location.origin) abs = new URL('./app.html', self.registration.scope);
  } catch (e) { abs = new URL('./app.html', self.registration.scope); }

  var opts = {
    body: body,
    icon: n.icon || './icon-192.png',
    badge: n.badge || './icon-192.png',
    tag: n.tag || d.tag || ('smd-' + (d.kind || 'push')),
    lang: 'ko',
    data: { link: abs.href, kind: d.kind || '', id: d.id || '' }
  };
  // Safari 는 알림을 띄우지 않는 푸시를 허용하지 않으므로(권한 회수) 앱이 열려 있어도 항상 띄운다.
  event.waitUntil(self.registration.showNotification(title, opts).then(function () {
    // 열려 있는 앱에 새 소식을 알려 조용히 새로고침하게 (실패해도 무시)
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        try { list[i].postMessage({ type: 'smd-push', kind: d.kind || '' }); } catch (e) {}
      }
    });
  }));
});

/* ---------- v20 — 알림 클릭 ---------- */
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var data = event.notification.data || {};
  var link = data.link || './app.html';
  var abs = null;
  try {
    abs = new URL(link, self.registration.scope);
    if (abs.origin !== self.location.origin) abs = new URL('./app.html', self.registration.scope);
  } catch (e) { abs = new URL('./app.html', self.registration.scope); }

  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url && c.url.indexOf(self.registration.scope) === 0) {
        try { c.postMessage({ type: 'smd-push-click', link: abs.href }); } catch (e) {}
        return c.focus();
      }
    }
    return self.clients.openWindow(abs.href);
  }));
});

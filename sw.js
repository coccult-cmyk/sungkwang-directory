/* 성광교회 모바일 교인수첩 — 서비스 워커 (v5 · 2026-12-28 · v20 FCM 푸시 수신 + 홈 화면 아이콘 배지)
 *  · 설치 페이지(index.html)와 앱 화면(app.html)의 오프라인 대비 캐시 + 웹 푸시 수신을 함께 담당합니다.
 *  · 푸시: FCM 이 보내는 Web Push 페이로드(JSON: notification · data · fcmOptions)를 읽어 알림을 띄웁니다.
 *    (sw 안에서 Firebase SDK 를 불러오지 않습니다 — gstatic 이 늦거나 막히면 서비스 워커 설치 자체가 실패해
 *     기존 PWA 캐시까지 깨질 수 있어서입니다. 페이지 쪽 SDK 가 getToken 만 담당합니다.)
 *  · 알림 클릭: 이미 열린 앱 창이 있으면 포커스 + postMessage, 없으면 app.html 을 새 창으로 엽니다. 같은 출처만 엽니다.
 *  · 아이콘 배지(v5): 푸시를 받을 때마다 읽지 않은 알림 수를 IndexedDB(DB smd-badge · 키 unread)에 +1 저장하고
 *    Badging API(WorkerNavigator.setAppBadge — sw 문맥의 navigator.setAppBadge)로 홈 화면 아이콘에 빨간 숫자를 띄웁니다.
 *    알림 클릭 · 앱에서 보내는 { type: 'SMD_CLEAR_BADGE' } 메시지 · 앱을 다시 여는 순간에 카운터를 0으로 되돌리고 clearAppBadge().
 *    Badging API 가 없는 브라우저는 조용히 무시하며, 알림 표시 자체는 절대 실패하지 않습니다.
 *  · POST 요청(doPost JSON API)과 script.google.com / script.googleusercontent.com 요청은 절대 가로채거나 캐시하지 않고 그대로 통과시킵니다.
 *  · 같은 출처(GET)는 네트워크 우선(cache: 'no-cache' 재검증) — 새 버전의 app.html 이 바로 뜨고, 오프라인일 때만 캐시로 버팁니다.
 *  · 캐시 버전 v5 — v4·v3 캐시는 활성화 때 지웁니다. */
var CACHE = 'sungkwang-directory-v5';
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

/* ---------- v5 — 홈 화면 아이콘 배지 (W3C Badging API) ----------
 *  · 읽지 않은 알림 수(푸시 +1 · 클릭/앱 열기/메시지 시 0)를 IndexedDB 에 저장합니다.
 *  · IndexedDB·Badging API 는 일부 브라우저(구형·비설치 환경)에 없을 수 있어 전부 try/catch +
 *    .catch 로 감쌉니다 — 배지 때문에 알림 표시나 앱 동작이 실패하면 안 됩니다. */
var BADGE_DB = 'smd-badge';
var BADGE_STORE = 'kv';
var BADGE_KEY = 'unread';
var badgeQueue_ = Promise.resolve();

function badgeDbOpen_() {
  return new Promise(function (resolve, reject) {
    try {
      if (typeof indexedDB === 'undefined') { reject(new Error('NO_IDB')); return; }
      var req = indexedDB.open(BADGE_DB, 1);
      req.onupgradeneeded = function () {
        try {
          var db = req.result;
          if (!db.objectStoreNames.contains(BADGE_STORE)) db.createObjectStore(BADGE_STORE);
        } catch (e) {}
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('BADGE_DB')); };
      req.onblocked = function () { reject(new Error('BADGE_DB_BLOCKED')); };
    } catch (e) { reject(e); }
  });
}

function badgeGet_() {
  return badgeDbOpen_().then(function (db) {
    return new Promise(function (resolve) {
      var done = false;
      function finish(v) { if (done) return; done = true; try { db.close(); } catch (e) {} resolve(v); }
      try {
        var tx = db.transaction(BADGE_STORE, 'readonly');
        var g = tx.objectStore(BADGE_STORE).get(BADGE_KEY);
        g.onsuccess = function () { finish(Number(g.result) || 0); };
        g.onerror = function () { finish(0); };
        tx.onabort = function () { finish(0); };
        tx.onerror = function () { finish(0); };
      } catch (e) { finish(0); }
    });
  }).catch(function () { return 0; });
}

function badgeSet_(value) {
  var n = Math.max(0, Math.floor(Number(value) || 0));
  return badgeDbOpen_().then(function (db) {
    return new Promise(function (resolve) {
      var done = false;
      function finish() { if (done) return; done = true; try { db.close(); } catch (e) {} resolve(n); }
      try {
        var tx = db.transaction(BADGE_STORE, 'readwrite');
        tx.objectStore(BADGE_STORE).put(n, BADGE_KEY);
        tx.oncomplete = finish;
        tx.onerror = finish;
        tx.onabort = finish;
      } catch (e) { finish(); }
    });
  }).catch(function () { return n; });
}

/** Badging API 대상 — 표준은 서비스 워커 문맥의 self.navigator(WorkerNavigator.setAppBadge).
 *  구현에 따라 self.registration 에 붙은 경우도 있어 둘 다 확인합니다. */
function badgeApi_() {
  try {
    if (self.navigator && 'setAppBadge' in self.navigator && typeof self.navigator.setAppBadge === 'function') return self.navigator;
  } catch (e) {}
  try {
    if (self.registration && 'setAppBadge' in self.registration && typeof self.registration.setAppBadge === 'function') return self.registration;
  } catch (e) {}
  return null;
}

/** 아이콘에 숫자 배지 표시 (0 이면 지움). 지원하지 않으면 조용히 무시. */
function badgeShow_(n) {
  try {
    var api = badgeApi_();
    if (!api) return;
    var p = null;
    if (n > 0) p = api.setAppBadge(n);
    else if (typeof api.clearAppBadge === 'function') p = api.clearAppBadge();
    else p = api.setAppBadge(0);
    if (p && typeof p.catch === 'function') p.catch(function () {});
  } catch (e) {}
}

/** 아이콘 배지 지움 — 'clearAppBadge' 가 있으면 그것을, 없으면 setAppBadge(0). */
function badgeClearIcon_() {
  try {
    var api = badgeApi_();
    if (!api) return;
    var p = null;
    if (typeof api.clearAppBadge === 'function') p = api.clearAppBadge();
    else p = api.setAppBadge(0);
    if (p && typeof p.catch === 'function') p.catch(function () {});
  } catch (e) {}
}

/** 배지 작업을 한 줄로 세워 읽기→쓰기가 겹치지 않게 (절대 reject 하지 않음) */
function badgeChain_(fn) {
  badgeQueue_ = badgeQueue_.then(fn).catch(function () {});
  return badgeQueue_;
}

/** 푸시 한 건 도착 → 읽지 않은 알림 +1 저장 후 배지 표시 */
function badgeAdd_() {
  return badgeChain_(function () {
    return badgeGet_().then(function (n) {
      var next = Math.min(n + 1, 999);
      return badgeSet_(next).then(function () { badgeShow_(next); });
    });
  });
}

/** 읽지 않은 알림 0으로 되돌리고 아이콘 배지 지움 */
function badgeReset_() {
  return badgeChain_(function () {
    return badgeSet_(0).then(function () { badgeClearIcon_(); });
  });
}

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
  // v5 — 배지(+1)를 먼저 반영한 뒤 열린 앱에 smd-push 를 보내, 앱이 앞에 떠 있을 때 바로 지울 수 있게 합니다.
  event.waitUntil(self.registration.showNotification(title, opts).then(function () {
    return badgeAdd_();
  }).then(function () {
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

  // v5 — 알림을 누르면 읽은 것으로 보고 배지 카운터 0 · 아이콘 배지 지움
  var cleared = badgeReset_();
  var opened = self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url && c.url.indexOf(self.registration.scope) === 0) {
        try { c.postMessage({ type: 'smd-push-click', link: abs.href }); } catch (e) {}
        return c.focus();
      }
    }
    return self.clients.openWindow(abs.href);
  });
  event.waitUntil(Promise.all([cleared, opened]));
});

/* ---------- v5 — 앱에서 보내는 배지 지우기 메시지 (SMD_CLEAR_BADGE) ---------- */
self.addEventListener('message', function (event) {
  try {
    var data = event && event.data;
    if (data && data.type === 'SMD_CLEAR_BADGE') {
      var p = badgeReset_();
      if (event.waitUntil) event.waitUntil(p);
    }
  } catch (e) {}
});

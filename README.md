# 성광교회 모바일 교인수첩 — 설치 페이지 · 앱 화면 (GitHub Pages)

영도 성광교회 모바일 교인수첩을 아이폰·안드로이드 홈 화면에 앱처럼 설치하는 페이지와,
Apps Script `/exec` 임시 iframe 대신 **GitHub Pages 고정 도메인**에서 바로 여는 앱 화면(`app.html`)입니다.

- 설치 페이지(QR코드 주소, 그대로 유지): https://coccult-cmyk.github.io/sungkwang-directory/
- 앱 화면(고정 도메인): https://coccult-cmyk.github.io/sungkwang-directory/app.html
- 교인수첩 서버(Apps Script · v16부터 `doPost` JSON API 겸용): https://script.google.com/macros/s/AKfycbxNrn5A8knvs63Lspax356cYaTitPUHSOcbFgDHGihHJ5rAixTJzkbDIEHR2Kaml4DI/exec

## 왜 고정 도메인인가 (v16, 2026-12-26)
- Apps Script `/exec`는 화면을 `script.googleusercontent.com` 임시 샌드박스 iframe에 띄우므로, 아이폰 Safari(홈 화면 웹앱)에서 `localStorage`가 막히거나 초기화되어 90일 로그인 유지 토큰이 자꾸 풀렸습니다.
- 앱 화면을 이 저장소의 `app.html`로 옮겨 `coccult-cmyk.github.io` 고정 출처에서 실행합니다. 상단 Google Apps Script 회색 경고 띠도 사라집니다.
- `app.html`은 `window.google && google.script && google.script.run` 이 있으면 기존처럼 `google.script.run`을 쓰고(`/exec` 안에서는 그대로 호환), 없으면 같은 Apps Script 웹앱의 `doPost`에 `fetch(..., { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, args }) })`로 요청합니다.
- `doPost`는 성도용 13개 `api*` 함수(`apiLogin` `apiLogout` `apiMe` `apiGetPhotoSsoToken` `apiGetAppData` `apiChangePassword` `apiGetMyProfile` `apiUpdateMyProfile` `apiUpdateMyPhoto` + v20 `apiSavePushToken` `apiRemovePushToken` `apiGetPushPrefs` `apiSendTestPush`)만 정확히 일치할 때 실행하고, 관리자용 `apiAdminSendPush`는 화이트리스트 밖의 `ADMIN_POST_ACTIONS` 분기에서 공유 비밀키(`SMD_PUSH_ADMIN_KEY`, 스크립트 속성)를 검증해 따로 처리하며, 그 밖의 이름은 `FORBIDDEN`으로 차단합니다.
- **`app.html`에는 성도 데이터·사진·전화번호·비밀키가 들어 있지 않습니다** (화면 코드만 있는 정적 파일, 데이터는 로그인 뒤 API에서만 내려옵니다). 공개 저장소이므로 앞으로도 개인정보를 넣으면 안 됩니다.

## 파일
- `index.html` — 설치 안내(기기 자동 판별). `성광 교인수첩 열기`·`웹으로 바로 보기` 버튼과 홈 화면 아이콘 실행(`?launch=1` 또는 standalone)은 모두 `./app.html`로 이동.
- `app.html` — 교인수첩 앱 화면 (v23 빌드 산출물 · 절기 예배(성탄·송구영신 등) 주보 구분 표시 + v22 홈 첫 화면 푸시 알림 허용 공지 카드 + v21 버튼 실행 중 스피너(돌아가는 원형 로딩 · 중복 클릭 방지) + v20 FCM 웹 푸시 알림(내 정보 알림 설정) + v19 로그인 기록·v18 로그인 유지 보강·장소명 `예루살렘성전`. `church-member-directory/app.html`과 같은 파일)
- `manifest.json` — PWA 매니페스트 (`start_url: ./app.html`)
- `sw.js` — 서비스 워커. GET·같은 출처만 캐시하고 `POST`와 `script.google.com` 요청은 통과(캐시 버전 v5 · `no-cache` 재검증 · `push`/`notificationclick` 푸시 수신 + `message`(`SMD_CLEAR_BADGE`) · **아이콘 배지(Badging API)** — 푸시 +1 `setAppBadge`, 클릭/앱 열기 0 `clearAppBadge`)
- `icon-180.png` `icon-192.png` `icon-512.png` `qr-sungkwang-directory.png`
- `sungkwang-directory.mobileconfig` — 2026-12-23부터 페이지에서 쓰지 않는 이전 프로파일 파일

## 설치 방법
- **아이폰**: 「성광 교인수첩 열기」 → Safari 아래쪽 공유 버튼(□↑) → 「홈 화면에 추가」 → 「추가」 → 바탕화면 「성광교인수첩」 아이콘
- **안드로이드**: 설치 페이지의 「안드로이드 앱 설치하기」 → Chrome 「설치」 (manifest + sw.js PWA)
- **QR코드**: `qr-sungkwang-directory.png` → https://coccult-cmyk.github.io/sungkwang-directory/

## 앱 화면 갱신 기록
- v17 (2026-12-27 09:00) — 주일예배 1·2부 `기도 → 성경봉독 → 본문 → 설교`
- v18 (2026-12-27) — 로그인 계속 풀림 수정(세션 확인 중·일시 오류 때 저장 토큰 보존, 자동 재시도 3회 + [다시 시도] 안내, 서버 `AUTH` 일 때만 토큰 삭제, 요청 타임아웃 45초, 읽기 계열 1회 자동 재시도) · 장소명 `예루살렘성전` · `sw.js` 캐시 v3
- **v20 (2026-12-27)** — 🔔 **FCM 웹 푸시 알림**: 로그인 직후 1회 안내 카드([🔔 알림 받기]·[나중에], 아이폰 Safari 일반 탭에는 홈 화면 추가 안내) · `내 정보 → 🔔 알림 설정`(켜기/끄기·유형별 공지·주보·긴급 토글·[테스트 알림 보내기]) · `sw.js` 단일 통합(v5, `push`·`notificationclick`·`message` 핸들러 — 별도 `firebase-messaging-sw.js` 없음) · 공개 설정 `window.__SMD_PUSH__`(Firebase 프로젝트 `sungkwang-directory`, 비밀키 없음)
- **v20 배지 (2026-12-28)** — 🔴 **홈 화면 아이콘 빨간 숫자 배지(Badging API)**: `sw.js` v5 가 푸시마다 읽지 않은 알림 수(IndexedDB `smd-badge`)를 +1 해 `self.navigator.setAppBadge(count)` 로 표시하고, 알림 클릭·앱 열기·다시 앞으로(`visibilitychange`='visible')·`SMD_CLEAR_BADGE` 메시지에서 `clearAppBadge()` 로 지웁니다. (Apps Script 재배포 없음 · `Code.gs` 변경 없음)
- **v21 (2026-12-28)** — ⏳ **버튼 실행 중 스피너**: 서버·비동기 버튼을 누르면 버튼 안에 회전하는 원형 스피너(`.btn-spin` · `@keyframes smd-spin`)가 돌고 `data-busy="1"`·`aria-busy="true"`·`disabled` 로 중복 클릭을 막으며, 성공·실패 관계없이 끝나면 원래대로 되돌립니다 — 로그인·빠른 로그인·세션 확인 다시 시도·비밀번호 변경·본인 정보 저장·사진 저장·로그아웃·행사 사진 새로고침/다시 시도/새 창·알림 받기·이 기기 알림 끄기·테스트 알림 보내기. (Apps Script 재배포 없음 · `Code.gs` 변경 없음 · `sw.js` v5 그대로)
- **v22 (2026-12-28)** — 🔔 **홈 첫 화면 알림 허용 공지 카드**: 로그인한 성도가 홈(첫 화면)에 들어올 때마다(이미 로그인해 둔 성도·다시 접속한 성도 포함) 아직 알림이 켜져 있지 않으면(granted + 활성 아님) 홈 맨 위(hero 위)에 남색·금색 카드 `#pushBanner` 를 보여 줍니다 — 「알림으로 받아 보세요 · 새 공지·주보·긴급 소식을 알림으로 받아보세요.」 + `[🔔 알림 받기]`(기존 스피너 · 누르면 시스템 허용 창 → 토큰 등록) + `[닫기]`(그 성도·그 날짜 `smd_pushBanner_<성도ID>_<오늘>` 로 오늘 하루만 숨김 · 내일 다시 보임 · `내 정보 → 🔔 알림 설정` 에서 언제든 변경). 알림 허용·등록 완료(`granted` + 활성)이거나 푸시 미지원 환경이면 숨기고, **아이폰 Safari 일반 탭**(홈 화면 추가 전)에는 「홈 화면에 추가하시면 알림을 받을 수 있어요」 + `📲 홈 화면에 추가하는 방법` 을, **차단(denied)** 기기에는 버튼 없이 「기기 설정에서 알림을 허용해 주세요」 를 보여 줍니다. v20 로그인 직후 알림 안내 모달(`pushIntroOverlay`)은 이 카드로 옮겨 두 개가 겹치지 않습니다. (Apps Script 재배포 없음 · `Code.gs` 변경 없음 · `sw.js` v5 그대로)

- **v23 (2026-12-30)** — 🎄 **절기 예배 주보 구분**: 정규 주일 예배가 아닌 절기 예배(성탄절 감사예배, 송구영신예배 등)를 주일 1부·2부로 표시하던 문제를 고쳐, 주보 목록(지난 주보 모달)·이번 주 주보·상세 화면에서 금색 **`절기 예배`** 배지와 실제 예배명(예: `송구영신예배`, `성탄절 감사예배`)으로 보여 줍니다. 절기 예배 상세는 1부·2부 카드 대신 **단일 절기 예배 카드**(기도·성경봉독·본문·설교제목 — 빈 칸은 숨김)로 깔끔하게 표시하고, 주보 화면 위에는 전후 2~3주 안의 절기 예배를 한눈에 여는 **절기 예배 띠**(`#specialStrip` · 예: `12.31(목) 송구영신예배`)가 추가되어 이번 주 주일 주보와 절기 예배 주보를 둘 다 열람할 수 있습니다. 「이번 주 주보」는 정규 주일 주보를 우선 고르므로 송구영신 주보가 주일 주보를 가리지 않으며, 절기 예배는 지난 예배 보완·주간 일정 자동 계산에서 제외됩니다. 서버(Code.gs)가 `kind: 'special'` · `isSpecial` · `serviceTitle` · `serviceNote` 를 내려주고, 앱은 서버 응답이 없어도 날짜·주차로 같은 판별을 합니다. **Apps Script 버전 21 (2026-12-30 12:20 KST · 같은 `/exec`)** · `sw.js` v5 그대로. (v23은 처음으로 절기 예배 처리를 서버 `Code.gs`에도 넣어 Apps Script 재배포가 있었습니다)

## app.html 갱신 방법 (v17 이후)
1. `python3 work/church-member-directory/build_app.py --today YYYY-MM-DD`
2. `cp church-member-directory/app.html tmp/sungkwang-directory/app.html` 후 커밋·push
3. `sw.js`의 `CACHE` 버전을 올리면 이전 캐시가 정리됩니다 (네트워크 우선이라 파일만 바뀌어도 새 화면이 바로 뜸).

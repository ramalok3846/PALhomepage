# PAL 비례식당 (`/birye-sikdang/`) 반영 안내

폴란드 퀴즈처럼 홈페이지 리포 안의 폴더로 들어가고, **주소 파라미터로** 열립니다. (Vercel 배포 기준)

```
birye-sikdang/          정적 앱 (화면·이미지·영상·글꼴·로고)   ← tools/birye-build/build.py 가 만듦
api/birye/[...path].js  서버리스 함수 진입점                    → /api/birye/*
api/_birye/             백엔드 코드 (원본 프록시 + 자체 Firebase 백엔드)
middleware.js           /birye-sikdang/ 허용 + 슬래시 없는 주소 정리
worker/index.js         (Cloudflare 호스팅용) 같은 규칙
tools/birye-build/      재빌드 도구·개발 서버 (서비스되지 않음)
```

## 백엔드 우선순위 — 원본이 무조건 먼저

1. **원본 백엔드**(`BIRYE_ORIGIN`, 기본 `https://birye-sikdang.kjh0413kjh.workers.dev`)로 모든 `/api/birye/*` 요청을 그대로 전달합니다.
   학급·학생·교사 계정·제초장·랭킹·운영자 현황 등 **원본의 모든 기능과 데이터가 그대로** 쓰입니다.
2. 원본에 **연결이 안 될 때만**(접속 실패·시간 초과·Cloudflare 오류 페이지) 자체 Firebase(pal-inte-db) 백엔드가 이어받습니다.
   원본이 JSON 으로 돌려주는 정상 오류(비밀번호 틀림, D1 한도 안내 등)는 자체 백엔드로 넘기지 않고 그대로 보여 줍니다.
3. 원본이 되살아나면 `BIRYE_FAILOVER_SECONDS`(기본 30초) 뒤부터 다시 원본을 씁니다.

환경변수(Vercel → Settings → Environment Variables, 모두 선택):

| 이름 | 기본값 | 설명 |
|---|---|---|
| `BIRYE_MODE` | `auto` | `auto` 원본 우선+장애 시 자체 / `origin` 원본만 / `firebase` 자체만 |
| `BIRYE_ORIGIN` | 위 workers.dev 주소 | 원본 백엔드 주소 |
| `BIRYE_ORIGIN_TIMEOUT_MS` | `6000` | 원본 응답 대기 시간 |
| `BIRYE_FAILOVER_SECONDS` | `30` | 장애 후 자체 백엔드로 머무는 시간 |
| `BIRYE_TEACHER_ENTRY_PASSWORD` | (없음) | 자체 백엔드의 교사 메뉴 진입 비밀번호 — **자체 백엔드를 쓰려면 필수** |
| `BIRYE_SESSION_SECRET` | (서비스 계정 키에서 생성) | 자체 백엔드 세션 서명 키 |

자체 백엔드는 홈페이지가 이미 쓰는 `FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY` 를 그대로 사용합니다.
응답 헤더 `X-Birye-Backend: origin | firebase` 로 어느 쪽이 처리했는지 확인할 수 있어요.

## 자체(Firebase) 백엔드 — 원본이 안 될 때의 대비책

원본이 죽어 있는 동안에도 수업이 멈추지 않도록, 홈페이지의 Firebase(pal-inte-db) + Vercel 함수로 같은 화면의 기능을 이어서 처리합니다.
화면이 쓰는 **게임 엔진을 서버에서 그대로 재사용**(`api/_birye/fallback/engine.generated.js`, 화면 번들에서 자동 추출)하므로 계산·보상·판매 규칙이 화면과 똑같습니다.

| 기능 | 자체 백엔드 |
|---|---|
| 학생 | 학급 코드+이름+숫자 4자리 로그인, 세션 유지, 비밀번호 변경, 내 정보·개인정보 요청, 게임 저장(주문·계량·판매·의상·집·제초장 …) |
| 교사 | 진입 비밀번호, 교사 계정(가입·로그인·**복구코드**·비밀번호 변경·탈퇴), 학급 생성/삭제·이용 종료일·단계 설정, 학생 등록(1명/엑셀 붙여넣기)·이름/닉네임/비밀번호 변경·처리 중지·삭제, 등록 근거, 개인정보 요청 처리, 공동 교사·소유권 이전, 학습기록 내려받기, 교사 플레이 |
| 랭킹 | 우리 반 랭킹, 전국 개인/학급 랭킹(익명 별명, 학급 공개 별명·참여 설정), 친구 집 구경 |
| 관리자 | "최종 관리자 현황" = **Firebase 관리자 로그인**(`admins/{uid} === true`), 누적/현재 학급·학생·교사 수 |

* 데이터는 Realtime Database `birye/` 아래에만 저장되고, 보안 규칙(`$other` 차단)상 **서버(Admin SDK)만** 읽고 씁니다. 규칙을 바꿀 필요 없어요.
* 새로 필요한 환경변수 **하나**: `BIRYE_TEACHER_ENTRY_PASSWORD` — 자체 백엔드의 "교사 메뉴 진입 비밀번호". 없으면 교사 메뉴가 열리지 않아요(보안 기본값).
  선택: `BIRYE_SESSION_SECRET`(세션 서명 키; 없으면 Firebase 서비스 계정 키에서 만들어 써요).
* 원본 데이터(학급·학생·교사 계정)는 자체 백엔드로 옮겨지지 않아요. 원본이 돌아오면 원본 데이터 그대로 계속 쓰입니다.
* 근사/제외: 전국 랭킹의 "인정된 학습" 점수는 요리 별 수 기준, 과거 정산 도구(도움·구매품·정답 공개 보수 정산)는 자체 백엔드에선 항상 "정산할 기록 없음", "기존 학급 연결"은 지원하지 않아요.

로컬 테스트: `node tools/birye-build/test-fallback.js` (자체 백엔드 54개 검사), `node tools/birye-build/test-failover.js` (원본 우선·장애 전환 11개 검사)

## 열기 (파라미터)

기본: `https://www.ramalok.kr/birye-sikdang/`  (끝의 `/` 포함)

| 주소 | 동작 |
|---|---|
| `?view=teacher` / `?teacher` / `/birye-sikdang/teacher/` | 교사 관리 |
| `?admin` / `/birye-sikdang/admin/` | 교사 메뉴 → 최종 관리자 현황 |
| `?view=weeding` / `?weeding` / `/weeding/` | 쌓기나무 제초장 |
| `?view=house` / `?house` / `/house/` | 내 집 |
| `?view=extra-practice` / `?practice` / `/practice/` | 도전 주문 연습 |
| `?tab=restaurant\|recipes\|wardrobe\|ranking\|weeding\|house` (또는 `/ranking/` 등) | 해당 메뉴 바로 열기 |
| `?code=학급코드` (또는 `?class=`) | 학생 입장 창을 열고 학급 코드 채우기 — 학급 링크 공유용 |
| `?teacherPlay=학급ID` | 교사 셰프로 플레이 (원본 앱 기능) |

## 관리자 로그인

* 원본이 처리 중일 때: 원본의 최종 관리자 비밀번호 방식 그대로.
* 자체 백엔드가 처리 중일 때: 홈페이지와 **같은 Firebase(pal-inte-db) 로그인** 창이 뜨고, `admins/{uid} === true` 인 계정만 들어갑니다.
  (같은 브라우저에서 홈페이지에 이미 로그인했다면 그 로그인 상태를 그대로 사용)

## 색·아이콘 바꾸기 (숫자만 딱)

`birye-sikdang/app/css/birye.css` **맨 위**의 설정 블록만 고치면 됩니다.

```
THEME = 2                       ← 이 숫자만 바꾸세요

1 = original | chef     원래 비례식당 (노랑 + 셰프 모자)
2 = #9C7BD5  | pal      지금 (연보라 + PAL)
3 = #4FA3E0  | pal      예시: 하늘색 + PAL
4 = #E8789A  | chef     예시: 분홍 + 셰프 모자
```
* 색: `original` = 원래 색 그대로, `#색코드` = 그 색 하나로 사이트 전체가 바뀜
* 아이콘: `chef` = 셰프 모자(헤더·탭 아이콘), `pal` = PAL 로고
* 새 색은 목록에 `5 = #색코드 | pal` 한 줄을 추가하고 `THEME = 5` 로 바꾸면 끝. 번호를 잘못 쓰면 2번으로 열려요.
* 저장(푸시) 후 새로고침하면 바로 반영(캐시가 남으면 Ctrl+Shift+R). 정책·이미지출처 페이지도 같은 테마를 따라요.
* 동작: `app/theme.js` 가 이 파일을 읽어 색을 계산해 적용합니다(초록·파랑·금색 포인트는 유지). 별도 빌드 불필요.
* 재빌드(`build.py`)는 `tools/birye-build/original/index.css`(원래 색 CSS)에 이 설정 블록을 붙여 만들어요. 기본 설정 블록은 `templates/theme-header.css`.
* 아직 안 바뀌는 것: 글자 "PAL 비례식당"(푸터·탭 제목)은 테마와 무관하게 그대로예요.

## 다시 빌드

```bash
python3 tools/birye-build/build.py <PAL-birye-sikdang 리포>/public
NODE_USE_ENV_PROXY=1 node tools/birye-build/dev-server.js 8790   # 로컬 확인: http://127.0.0.1:8790/birye-sikdang/
```

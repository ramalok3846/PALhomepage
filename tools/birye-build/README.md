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

자체 백엔드는 홈페이지가 이미 쓰는 `FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY` 를 그대로 사용합니다(새 환경변수 불필요).
응답 헤더 `X-Birye-Backend: origin | firebase` 로 어느 쪽이 처리했는지 확인할 수 있어요.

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

## 다시 빌드

```bash
python3 tools/birye-build/build.py <PAL-birye-sikdang 리포>/public
NODE_USE_ENV_PROXY=1 node tools/birye-build/dev-server.js 8790   # 로컬 확인: http://127.0.0.1:8790/birye-sikdang/
```

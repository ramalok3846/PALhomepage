# PaLhomepage 리포에 반영하는 방법

지금 리포 구조(`index.html` + `admin.html` + `middleware.js`로 호스트 분기)에 맞춰서 파일을 다시 정리했습니다.

```
(리포 루트)
├─ index.html      ← 교체 (메인 홈페이지)
├─ admin.html      ← 교체 (관리자 페이지)
├─ css/
│   ├─ style.css   ← 새 파일
│   └─ admin.css   ← 새 파일
├─ js/
│   ├─ firebase-config.js   ← 새 파일 (index.html, admin.html 공용)
│   ├─ render-sections.js   ← 새 파일 (공용)
│   ├─ main.js               ← 새 파일 (index.html 전용)
│   └─ admin.js               ← 새 파일 (admin.html 전용)
├─ middleware.js   ← 그대로 두세요 (안 건드림)
├─ vercel.json     ← 그대로 두세요 (안 건드림)
├─ 404.html, favicon.png, favicon2.png ← 그대로 두세요
```

`middleware.js`와 `vercel.json`은 지금 이미 `admin.ramalok.kr` → `admin.html`, `www.ramalok.kr` → `index.html`로 잘 라우팅하고 계신 것 같아서 손대지 않았어요. 혹시 지금 admin 쪽이 `admin.html`이 아니라 다른 파일명으로 라우팅되고 있다면 그 부분만 알려주시면 맞춰드릴게요.

## GitHub에 올리는 방법

### 방법 A — GitHub 웹에서 그대로 (git 명령 몰라도 됨)
1. 압축 파일을 풀어주세요.
2. 리포 페이지에서 **Add file → Upload files**를 누릅니다.
3. `index.html`, `admin.html`을 끌어다 놓으면 "같은 이름 파일이 있는데 덮어쓸까요?" 하고 물어봐요 → 덮어쓰기(Replace) 하시면 됩니다.
4. `css`, `js` 폴더도 통째로 끌어다 놓으면 자동으로 `css/style.css`, `css/admin.css`, `js/firebase-config.js` 등 경로로 올라갑니다.
5. 맨 아래 **Commit changes**를 누르면 Vercel이 자동으로 재배포합니다 (깃허브-Vercel 연결이 이미 되어 있으니 몇 초~1분 내로 반영돼요).

### 방법 B — 로컬 git 사용
```bash
git clone <PaLhomepage 리포 주소>
cd PaLhomepage
# 압축 풀어서 나온 index.html, admin.html, css/, js/ 를 여기 덮어쓰기로 복사
git add index.html admin.html css js
git commit -m "홈페이지 리뉴얼: 보라색 소프트 UI + 섹션 관리형 관리자 페이지"
git push origin main
```

## Firebase 쪽에서 할 일

지금 보안 규칙이 전부 `true`라 바로 읽기/쓰기는 됩니다. 다만 그 상태면 **로그인 안 한 아무나 관리자 페이지 URL로 들어가서 섹션을 수정/삭제할 수 있어요.** 지금 당장은 기능 확인이 우선이니 이대로 진행하시고, 정상 작동 확인되면 아래 규칙으로 바꾸시는 걸 권해드려요 (지금 당장 필수는 아님):

```json
{
  "rules": {
    "sections": {
      ".read": true,
      ".write": "auth != null && root.child('admins').child(auth.uid).val() === true"
    },
    "settings": {
      ".read": true,
      ".write": "auth != null && root.child('admins').child(auth.uid).val() === true"
    },
    "admins": {
      ".read": "auth != null",
      ".write": false
    }
  }
}
```

이 규칙을 쓰려면 관리자 페이지에서 Google 로그인 한 번 시도 → 뜨는 본인 uid를 RTDB의 `/admins/{uid}: true`로 등록해야 편집이 가능해집니다. `js/firebase-config.js`의 `apiKey`, `appId` 등도 아직 채워야 로그인이 동작해요 (databaseURL은 이미 채워져 있습니다).

## 확인 순서 (배포 후)
1. `js/firebase-config.js`에 Firebase 콘솔의 실제 웹앱 설정값 채우기
2. GitHub에 커밋 → Vercel 자동 배포 대기
3. `www.ramalok.kr` 접속 → 빈 화면(섹션 없음 안내)이 뜨는지 확인
4. `admin.ramalok.kr` 접속 → Google 로그인 → 왼쪽에서 "히어로" 섹션 추가 → 오른쪽 미리보기에 바로 뜨는지 확인
5. `www.ramalok.kr` 새로고침해서 실시간으로 반영됐는지 확인

---

## 통합 로그인 · 관리자 등급 · 요금/쿠폰 설정 체크리스트

1. **Firebase 규칙 배포(필수)**: `database.rules.all.json` 내용을 Firebase 콘솔 > Realtime Database > 규칙에 붙여넣고 게시.
   - 새 노드: `adminRoles`(관리자 등급), `adminDrafts`(임시저장), `settings/homeState`(숨김/공개), `plans`, `billing`, `billingLedger`, `coupons`, `couponUses`
   - 배포 전에는 임시저장·숨김·요금 기능이 "권한 없음"으로 건너뛰어져요. (기존 게시·편집은 그대로 동작)
2. **Vercel 환경변수(계정 관리·요금·SSO 서버 기능에 필요)**: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
   (Firebase 콘솔 > 프로젝트 설정 > 서비스 계정 > 새 비공개 키 생성 값. `FIREBASE_PRIVATE_KEY`의 줄바꿈은 `\n` 그대로 넣어도 돼요.)
3. **결제(Google Pay)**: 관리자 > 요금·쿠폰 > "결제 (Google Pay)"에서 모드(테스트/실제)와 게이트웨이·판매자 ID를 저장해요. 테스트 결제는 바로 가능(청구 없음). 실제 결제는 결제대행사 선택·Google Pay 판매자 승인(Business Console)·대행사 비밀키(환경변수) 후 `api/billing.js`의 실제 청구 코드를 연결해야 열려요.
4. **관리자 등급**: 기존 관리자(`admins/{uid}: true`, 등급 없음)는 자동으로 "최고관리자"예요. 새로 지정하는 관리자는 "편집 담당"으로 시작하고, 관리자 화면 > 계정 설정 > 계정 선택 > "관리자 등급"에서 바꿔요.

---

## 이번 대형 업데이트 후 해야 할 일 (순서대로)

1. **Firebase 규칙 다시 게시(필수)**: `database.rules.all.json` 전체를 콘솔 규칙 탭에 붙여넣고 게시.
   새로 생긴 노드: `settings/security`, `settings/homeLive`, `homePages`, `consults`, `auditLog`, `paymentConfig`, `orders` 등.
2. **Vercel 환경변수**는 기존 3개(FIREBASE_PROJECT_ID / CLIENT_EMAIL / PRIVATE_KEY)면 충분해요. (Production 환경에 있어야 해요. Preview 배포에서도 쓰려면 Preview에도 추가)
3. **정식 홈페이지 공개**: 관리자 > 사이트 설정 > "홈페이지 관리" > 새 홈페이지 > "PAL 정식 홈페이지" 템플릿으로 시안을 만들고, 다듬은 뒤 "공개로 지정".
4. **법률 문서 검토**: `/terms`, `/privacy`, `/refund` 는 기본 양식이에요. 운영자 정보(상호·연락처·사업자/통신판매업 신고번호 등)와 실제 운영 방식이 맞는지 검토해서 수정하세요.
5. **코드 페이지**: HTML/CSS/JS 홈페이지는 샌드박스에서 실행되지만 화면 위조 같은 위험이 있어 "코드 페이지 작성" 권한(기본 최고관리자만)이 필요해요. 신뢰할 수 있는 사람에게만 부여하세요.

# 서비스 전용 서브도메인 (`drive.ramalok.kr` · `mail.ramalok.kr`)

설정: `config/site.json` 의 `hosts.services` → `npm run sync`. 로그인은 통합 로그인(www)에서 커스텀 토큰으로 이어받아요.
메일 주소는 그대로 `아이디@ramalok.kr` 이에요. MX(메일 받는 설정)는 건드리지 않아요.

## 연결 순서
1. **Vercel** → `pal_homepage` → Settings → Domains → `drive.ramalok.kr`, `mail.ramalok.kr` 추가 (Production).
2. **Cloudflare** → `ramalok.kr` → DNS → Vercel 이 알려 주는 CNAME 을 이름 `drive`, `mail` 로 추가. 인증서가 발급될 때까지는 "DNS only"(회색 구름)가 안전해요.
3. **Firebase** → Authentication → Settings → 승인된 도메인에 두 주소 추가.
4. 두 주소에서 첫 화면·로그인·파일 올리기를 확인.

## 기존 주소 → 새 주소 이동
`PAL Drive 관리` → **주소 이동** 탭 (보안 설정 권한). 코드: `lib/pal-redirects.js`, `js/pal-move.js`.
- 방식: **자동**(기본 — 새 주소가 실제로 열릴 때만 이동) · 항상 · 끄기
- 서비스(드라이브·메일)별로 출발 주소(www·ramalok.kr·m), 옮길 화면, `?` 값과 `#` 값 유지 여부를 정해요.
- 주소 뒤에 `?stay=1` 을 붙이면 이동하지 않아요 (설정을 잘못했을 때 빠져나오는 길).

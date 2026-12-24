# 서비스 전용 서브도메인 (`drive.ramalok.kr` · `mail.ramalok.kr`)

설정: `config/site.json` 의 `hosts.services` → `npm run sync`. 로그인은 통합 로그인(www)에서 커스텀 토큰으로 이어받아요.
메일 주소는 그대로 `아이디@ramalok.kr` 이에요. MX(메일 받는 설정)는 건드리지 않아요.

## 연결 순서
1. **Vercel** → `pal_homepage` → Settings → Domains → `drive.ramalok.kr`, `mail.ramalok.kr` 추가 (Production).
2. **Cloudflare** → `ramalok.kr` → DNS → Vercel 이 알려 주는 CNAME 을 이름 `drive`, `mail` 로 추가. 인증서가 발급될 때까지는 "DNS only"(회색 구름)가 안전해요.
3. **Firebase** → Authentication → Settings → 승인된 도메인에 두 주소 추가.
4. 두 주소에서 첫 화면·로그인·파일 올리기를 확인.
5. `move` 를 `true` 로 바꾸고 `npm run sync` → 기존 `ramalok.kr/paldrive`, `/palmail` 이 새 주소로 넘어가요. (공유 링크의 `#토큰` 은 브라우저가 유지해요)

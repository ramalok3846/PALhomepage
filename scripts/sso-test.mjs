// 서브도메인 로그인 연결 테스트: js/pal-sso.js 를 가짜 브라우저(쿠키·세션 저장소·Firebase)에서 돌려 확인해요. (npm run test:sso)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const code = fs.readFileSync(path.join(root, 'js/pal-sso.js'), 'utf8');
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };

function boot({ host, cookie = '', hash = '', admin = false, user = null, path: p = '/', session = {}, hub = 'blocked' }) {
  const jar = new Map(); cookie.split(';').map((s) => s.trim()).filter(Boolean).forEach((c) => { const [k, ...v] = c.split('='); jar.set(k, v.join('=')); });
  const out = { replaced: [], signedIn: [], signedOut: 0, history: [], sets: [], posted: [], fetched: [] };
  const listeners = [], docListeners = [], intervals = [];
  let authCb = null, cur = user;
  const store = (o) => ({ getItem: (k) => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = String(v); }, removeItem: (k) => { delete o[k]; } });
  const sess = { ...session }, local = {};
  const location = { hostname: host, origin: 'https://' + host, protocol: 'https:', pathname: p, search: '', hash, get href() { return 'https://' + host + p + this.hash; }, replace: (u) => out.replaced.push(u) };
  const msgs = [];
  const hubState = { uid: null, out: false, token: 'ct', ...(typeof hub === 'object' ? hub : {}) };
  const document = {
    body: { appendChild() {} },
    createElement: () => {
      const f = { style: {}, setAttribute() {}, parentNode: null, addEventListener: (ev, fn) => { if (ev === (hub === 'blocked' ? 'error' : 'load')) setTimeout(fn, 0); },
        contentWindow: { postMessage: (m, origin) => { out.posted.push([m, origin]); const r = { ns: 'pal-bridge', id: m.id };
          if (m.t === 'state') Object.assign(r, { uid: hubState.uid, out: hubState.out }); else if (m.t === 'get') Object.assign(r, { uid: hubState.uid, customToken: hubState.token }); else if (m.t === 'put') { r.ok = true; hubState.uid = 'pushed'; }
          setTimeout(() => msgs.forEach((fn) => fn({ origin: 'https://www.ramalok.kr', data: r })), 0); } } };
      return f;
    },
    get cookie() { return [...jar].map(([k, v]) => k + '=' + v).join('; '); },
    set cookie(s) { const [kv, ...attrs] = s.split(';'); const [k, ...v] = kv.split('='); const val = v.join('='); if (/Max-Age=0/i.test(s) || val === '') jar.delete(k.trim()); else jar.set(k.trim(), val); out.sets.push(s); },
    addEventListener: (e, f) => docListeners.push([e, f]), visibilityState: 'visible', hidden: false,
  };
  const win = {
    palAuth: {
      currentUser: () => cur,
      onAuthStateChanged: (cb) => { authCb = cb; setTimeout(() => cb(cur), 0); return () => {}; },
      signInWithCustomToken: async (t) => { out.signedIn.push(t); },
      signOut: async () => { out.signedOut++; cur = null; authCb && authCb(null); },
      getIdToken: async () => 'tok',
    },
    addEventListener: (e, f) => { if (e === 'message') msgs.push(f); else listeners.push([e, f]); }, dispatchEvent: () => {}, PAL_ADMIN: admin, opener: null,
  };
  win.top = win; win.palAuth.getIdToken = async () => 'idt';
  win.top = win; win.location = location; win.document = document;
  const sb = { fetch: async (u, o) => { out.fetched.push(u); return { ok: true, json: async () => ({ customToken: 'EX-' + (cur && cur.uid) }) }; }, window: win, location, document, history: { replaceState: (...a) => out.history.push(a) }, sessionStorage: store(sess), localStorage: store(local), URL, URLSearchParams, encodeURIComponent, decodeURIComponent, setTimeout, clearTimeout, setInterval: (f) => { intervals.push(f); return 1; }, clearInterval() {}, Date, Promise, console, Event: class { constructor(t) { this.type = t; } } };
  vm.runInNewContext(code, sb);
  return { out, jar, win, sess, fire: (e) => { listeners.filter(([n]) => n === e).forEach(([, f]) => f()); }, tick: () => new Promise((r) => setTimeout(r, 20)), intervals, setUser: (u) => { cur = u; authCb && authCb(u); } };
}
const U = { uid: 'u1', email: 'a@b.c' };

// 1) m 주소: 로그인 없음 + 다른 곳에서 로그인됨(1) → 허브에 조용히 확인
let e = boot({ host: 'm.ramalok.kr', cookie: 'pal_sso=1' }); await e.tick();
ok(e.out.replaced.length === 1 && e.out.replaced[0] === 'https://www.ramalok.kr/login?silent=1&handoff=1&redirect=' + encodeURIComponent('https://m.ramalok.kr/'), '1) m. 에 로그인이 없고 표시=1 → 허브로 조용히 확인: ' + e.out.replaced[0]);
// 2) 방금 시도했으면 반복하지 않음 (무한 이동 방지)
e = boot({ host: 'm.ramalok.kr', cookie: 'pal_sso=1', session: { pal_sso_try: String(Date.now()) } }); await e.tick();
ok(e.out.replaced.length === 0, '2) 5분 안에 이미 시도했으면 다시 이동하지 않음');
// 3) 표시 0(로그아웃됨)·없음 → 확인 안 함
for (const ck of ['pal_sso=0', '']) { e = boot({ host: 'm.ramalok.kr', cookie: ck }); await e.tick(); ok(e.out.replaced.length === 0, `3) 표시가 "${ck || '없음'}" 이면 허브 확인 안 함`); }
// 4) 허브(www)는 스스로 확인하지 않음 / 로그인·가입 화면에서도 안 함
e = boot({ host: 'www.ramalok.kr', cookie: 'pal_sso=1' }); await e.tick(); ok(e.out.replaced.length === 0, '4) 허브(www)는 자기 자신에게 확인하지 않음');
e = boot({ host: 'm.ramalok.kr', cookie: 'pal_sso=1', path: '/login' }); await e.tick(); ok(e.out.replaced.length === 0, '4) /login 화면에서는 확인하지 않음');
// 5) 이미 로그인돼 있으면 확인 안 함 + 표시를 1로
e = boot({ host: 'admin.ramalok.kr', cookie: 'pal_sso=1', user: U }); await e.tick();
ok(e.out.replaced.length === 0 && e.jar.get('pal_sso') === '1', '5) 이미 로그인: 이동 없음, 표시 1 유지');
ok(e.out.sets.some((s) => /Domain=\.ramalok\.kr/.test(s)), '5) 표시 쿠키는 .ramalok.kr 전체에서 보여요');
// 6) 로그아웃 → 표시 0 (관리자 화면의 자동 로그아웃은 제외)
e = boot({ host: 'www.ramalok.kr', user: U }); await e.tick(); e.setUser(null); await e.tick();
ok(e.jar.get('pal_sso') === '0', '6) 로그아웃하면 표시 0 → 다른 주소도 따라 로그아웃');
e = boot({ host: 'admin.ramalok.kr', admin: true, user: U }); await e.tick(); e.setUser(null); await e.tick();
ok(e.jar.get('pal_sso') === '1', '6) 관리자 화면의 자동 로그아웃은 회원 로그인을 풀지 않음');
// 7) 다른 곳에서 로그아웃(표시 0)했는데 여기는 로그인 상태 → 창으로 돌아올 때 로그아웃
e = boot({ host: 'm.ramalok.kr', user: U }); await e.tick(); e.jar.set('pal_sso', '0'); e.fire('focus'); await e.tick();
ok(e.out.signedOut === 1, '7) 다른 주소에서 로그아웃하면 이 주소도 로그아웃');
e = boot({ host: 'm.ramalok.kr', user: U }); await e.tick(); e.jar.set('pal_sso', '1'); e.fire('focus'); await e.tick();
ok(e.out.signedOut === 0, '7) 표시가 1이면 로그아웃하지 않음');
// 8) 허브가 돌려준 결과 처리
e = boot({ host: 'm.ramalok.kr', hash: '#pal_sso=none' }); await e.tick();
ok(e.out.signedIn.length === 0 && e.out.history.length === 1 && e.out.replaced.length === 0, '8) 허브에도 로그인이 없다는 결과(none)는 로그인 시도 없이 주소만 정리');
e = boot({ host: 'm.ramalok.kr', hash: '#pal_sso=CUSTOMTOKEN' }); await e.tick();
ok(e.out.signedIn[0] === 'CUSTOMTOKEN' && e.out.history.length === 1, '8) 받은 커스텀 토큰으로 로그인하고 주소창에서 지움');
// 9) 기본 제공 주소(vercel.app): 쿠키를 못 나누므로 처음 한 번 허브에 확인
e = boot({ host: 'mpalhomepage.vercel.app' }); await e.tick();
ok(e.out.replaced[0] === 'https://palhomepage.vercel.app/login?silent=1&handoff=1&redirect=' + encodeURIComponent('https://mpalhomepage.vercel.app/'), '9) mpalhomepage.vercel.app → palhomepage.vercel.app 허브에 확인: ' + e.out.replaced[0]);
e = boot({ host: 'palhomepage.vercel.app' }); await e.tick(); ok(e.out.replaced.length === 0, '9) palhomepage.vercel.app 은 허브라 확인 안 함');
// 11) 숨은 창(허브 /sso-bridge)으로 로그인 연결
e = boot({ host: 'm.ramalok.kr', hub: { uid: 'hubU', token: 'TOK' } }); await e.tick(); await e.tick();
ok(e.out.signedIn[0] === 'TOK' && e.out.replaced.length === 0, '11) 허브에 로그인이 있으면 화면 이동 없이 이어받음');
ok(e.out.posted.every(([, o]) => o === 'https://www.ramalok.kr'), '11) 숨은 창 메시지는 허브 주소로만 보냄');
e = boot({ host: 'admin.ramalok.kr', user: U, hub: { uid: null } }); await e.tick(); await e.tick();
ok(e.out.posted.some(([m]) => m.t === 'put' && m.customToken === 'EX-u1'), '11) 여기만 로그인이면 허브에도 알림(put)');
e = boot({ host: 'm.ramalok.kr', user: U, hub: { uid: null, out: true } }); await e.tick(); await e.tick();
ok(e.out.signedOut === 1 && !e.out.posted.some(([m]) => m.t === 'put'), '11) 허브가 로그아웃 상태(out)면 여기도 로그아웃하고 알리지 않음');
e = boot({ host: 'm.ramalok.kr', user: U, hub: { uid: 'other' } }); await e.tick(); await e.tick();
ok(e.out.signedOut === 0 && e.out.signedIn.length === 0 && !e.out.posted.some(([m]) => m.t === 'put'), '11) 계정이 다르면 건드리지 않음');
e = boot({ host: 'm.ramalok.kr', session: { pal_sso_nopull: '1' }, hub: { uid: 'hubU' } }); await e.tick(); await e.tick();
ok(e.out.signedIn.length === 0, '11) 이 탭에서 직접 로그아웃했으면 허브에서 다시 끌어오지 않음');
e = boot({ host: 'www.ramalok.kr', hub: { uid: 'x' } }); await e.tick(); await e.tick();
ok(e.out.posted.length === 0, '11) 허브(www) 자신은 숨은 창을 열지 않음');
e = boot({ host: 'm.ramalok.kr', path: '/sso-bridge', hub: { uid: 'x' } }); await e.tick(); await e.tick();
ok(e.out.posted.length === 0, '11) /sso-bridge 화면에서는 동작하지 않음');
// 10) 허브 주소 / safeTarget
e = boot({ host: 'ramalok.kr' }); await e.tick();
const api = e.win.PalSSO;
ok(api.hub === 'https://www.ramalok.kr', '10) ramalok.kr 도 허브는 www.ramalok.kr: ' + api.hub);
ok(!!api.safeTarget('https://m.ramalok.kr/x') && !!api.safeTarget('https://admin.ramalok.kr/') && !!api.safeTarget('https://mpalhomepage.vercel.app/') && !api.safeTarget('https://evil.com/') && !api.safeTarget('https://ramalok.kr.evil.com/') && !api.safeTarget('http://m.ramalok.kr/'), '10) 돌아갈 주소는 우리 주소(https)만 허용');

// ---- 서비스 안내(js/pal-services.js): 이름 + ? 앞 주소, 로그인↔가입 요청 정보 이어 가기 ----
{
  const win = {}; vm.runInNewContext(fs.readFileSync(path.join(root, 'js/pal-services.js'), 'utf8'), { window: win, URL, URLSearchParams, Object, Array, document: {} }, {});
  const S = win.PalServices, Q = (o) => new URLSearchParams(o);
  const d1 = S.describe(Q({ service: 'bbald_ai' }), new URL('https://ramalok.kr/bbald_ai/?chat=12&x=1'), false, null, 'https://www.ramalok.kr');
  ok(d1.name === '빨드 AI' && d1.addr === 'ramalok.kr/bbald_ai/' && d1.known, '11) 빨드 AI: 이름 + 주소(? 앞, www 없이): ' + d1.name + ' ' + d1.addr);
  const d2 = S.describe(Q({}), new URL('https://www.ramalok.kr/bbald_ai/?a=1'), false, null, 'https://www.ramalok.kr');
  ok(d2.name === '빨드 AI' && d2.addr === 'ramalok.kr/bbald_ai/', '12) service 파라미터가 없어도 주소로 서비스를 알아봄');
  const d3 = S.describe(Q({ service: 'bbald_ai' }), new URL('https://evil.ramalok.kr/x?y=1'), false, null, 'https://www.ramalok.kr');
  ok(!d3.known && d3.addr === 'evil.ramalok.kr/x' && !/빨드/.test(d3.name), '13) 주소가 맞지 않으면 서비스 이름을 빌려 쓰지 못함');
  const d4 = S.describe(Q({ service: 'palmath', mode: 'popup' }), new URL('https://math.ramalok.kr/home/?z=1'), true, 'https://math.ramalok.kr', 'https://www.ramalok.kr');
  ok(d4.known && /PALMath/.test(d4.name) && d4.addr === 'math.ramalok.kr/home/', '14) 팝업에서도 서비스 이름과 돌아갈 주소 표시');
  const cq = S.ctxQuery(Q({ redirect: 'https://ramalok.kr/bbald_ai/', service: 'bbald_ai', mode: 'popup', origin: 'https://ramalok.kr', handoff: '1', prompt: 'login', junk: 'x' }));
  ok(/redirect=/.test(cq) && /service=bbald_ai/.test(cq) && /mode=popup/.test(cq) && /handoff=1/.test(cq) && !/prompt|junk/.test(cq), '15) 가입 화면으로 넘어갈 때 요청 정보(redirect·service·mode·origin·handoff)만 이어 감');
  ok(S.ctxQuery(Q({})) === '', '16) 요청 정보가 없으면 빈 값');
}
console.log(fail ? `\n${fail}건 실패` : '\n로그인 연결 테스트 모두 통과'); process.exit(fail ? 1 : 0);

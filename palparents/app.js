/* PAL edu 패런츠 — 학부모 앱 (웹 · 홈 화면 앱(PWA) · 안드로이드 · 아이폰 앱이 같은 파일을 써요)
 * 학원 고르기 → 학생 이름 + 학부모 전화번호 뒤 4자리(또는 학생 카드 QR)로 로그인하면 서버(/api/pal-parents)가 60일짜리 토큰을 줘요.
 * 이 기기 localStorage 에는 아이별 토큰 · 이름만 저장해요 (여러 아이 가능). 학원에서 전화번호를 바꾸거나 퇴원 처리하면 바로 로그아웃돼요.
 * 화면: 홈(오늘 등원 · 하원, 오늘 수업, 소식) · 출결 · 숙제 · 포인트 · 메시지(학원과 주고받기)
 */
(function () {
  'use strict';
  const W = window, D = document;
  const NATIVE = !!W.PALPARENTS_NATIVE || location.protocol === 'capacitor:' || location.protocol === 'ionic:' || (location.hostname === 'localhost' && !location.port);
  const API = W.PALPARENTS_API || (NATIVE || location.protocol === 'file:' ? 'https://www.ramalok.kr/api/pal-parents' : '/api/pal-parents');
  const API2 = W.PALPARENTS_API2 || 'https://palhomepage.vercel.app/api/pal-parents';
  const LS = 'palparents:kids', LSCUR = 'palparents:cur', LSSEEN = 'palparents:seen:', LSSET = 'palparents:setup';
  const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
  const ATT = { in: '출석', late: '지각', early: '조퇴', absent: '결석', excused: '사유 결석' };
  const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  const BASE_TABS = [['home', '홈', 'home'], ['attend', '출결', 'cal'], ['hw', '숙제', 'book'], ['points', '포인트', 'star'], ['msgs', '메시지', 'chat']];
  let TABS = BASE_TABS.slice(); // 학원이 설정에서 앱 전화를 켰으면 '전화' 탭이 끼어요 (loadAtt)
  /* 아이폰(iPhone · iPad · 아이폰 앱)은 iOS 모양으로 그려요. ?ui=ios / ?ui=android 로 바꿔 볼 수 있어요 */
  const UIQ = new URLSearchParams(location.search).get('ui');
  const IOS = UIQ ? UIQ === 'ios' : (location.protocol === 'capacitor:' || /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  D.documentElement.classList.add(IOS ? 'ios' : 'md');
  /* 단순한 선 아이콘 (이모티콘 대신) */
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    chat: '<path d="M20.5 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.4A8 8 0 1 1 20.5 12z"/>',
    phone: '<path d="M21 16.5v3a2 2 0 0 1-2.2 2A19 19 0 0 1 2.5 5.2 2 2 0 0 1 4.5 3h3a2 2 0 0 1 2 1.7l.5 3a2 2 0 0 1-.6 1.8L8 10.8a15 15 0 0 0 5.2 5.2l1.3-1.4a2 2 0 0 1 1.8-.6l3 .5a2 2 0 0 1 1.7 2z"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>',
    install: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 20h14"/>',
    share: '<path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/>',
    logout: '<path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
    right: '<path d="m9 5 7 7-7 7"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
  };
  function ic(name, cls) { const sp = D.createElement('span'); sp.className = 'ic' + (cls ? ' ' + cls : ''); sp.setAttribute('aria-hidden', 'true'); sp.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>'; return sp; }

  /* ---------- 작은 도구 ---------- */
  function el(tag, attrs, ...kids) {
    const n = D.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else if (k === 'value') n.value = v;
      else if (k === 'disabled') n.disabled = !!v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    add(n, kids);
    return n;
  }
  function add(n, kids) { for (const k of kids.flat(Infinity)) { if (k === null || k === undefined || k === false) continue; n.appendChild(k instanceof Node ? k : D.createTextNode(String(k))); } }
  const mount = (node, ...kids) => { node.replaceChildren(); add(node, kids); return node; };
  const app = D.getElementById('app');
  let toastT = null;
  function toast(msg, kind) { D.querySelectorAll('.toast').forEach((t) => t.remove()); const t = el('div', { class: 'toast ' + (kind || ''), role: 'status' }, msg); D.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 3200); }
  async function busy(btn, fn) { btn.disabled = true; btn.classList.add('loading'); try { return await fn(); } finally { btn.disabled = false; btn.classList.remove('loading'); } }
  const kd = (t) => new Date(Number(t) + 9 * 3600e3); // 한국 시간 (UTC 메서드로 읽어요)
  const dayKey = (t) => kd(t).toISOString().slice(0, 10);
  const hm = (t) => kd(t).toISOString().slice(11, 16);
  const dowOf = (k) => new Date(k + 'T00:00:00Z').getUTCDay();
  const mdLabel = (k) => `${Number(k.slice(5, 7))}월 ${Number(k.slice(8, 10))}일 (${DAYS[dowOf(k)]})`;
  const short = (k) => `${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))}`;
  const whenOf = (t, now) => { const k = dayKey(t); if (k === dayKey(now)) return hm(t); if (k === dayKey(now - 864e5)) return '어제 ' + hm(t); return short(k); };
  const initials = (n) => { n = String(n || '?'); return n.length >= 3 ? n.slice(1, 3) : n; };
  const safeImg = (s) => (typeof s === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(s) ? s : '');

  /* ---------- 아이(로그인) 저장 ---------- */
  const tokenId = (tok) => { try { const p = JSON.parse(atob(String(tok).split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))); return p.a + ':' + p.s; } catch (e) { return String(tok).slice(0, 24); } };
  const loadKids = () => { try { const a = JSON.parse(localStorage.getItem(LS) || '[]'); return Array.isArray(a) ? a.filter((k) => k && k.token && k.id && Number(k.exp) > Date.now()) : []; } catch (e) { return []; } };
  let kids = loadKids();
  const saveKids = () => { try { localStorage.setItem(LS, JSON.stringify(kids)); } catch (e) {} try { if (W.Lab && Lab.syncNotifyService) Lab.syncNotifyService(kids); } catch (e) {} }; // 안드로이드: 앱이 꺼져 있어도 알림 받기
  let cur = kids.find((k) => k.id === localStorage.getItem(LSCUR)) || kids[0] || null;
  let data = null, view = 'home', tRefresh = null, tChat = null, tAtt = null, lastRefresh = 0, installEvt = null, att = null, curCall = null;

  /* ---------- 서버 ---------- */
  async function call(body) {
    const opt = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    let r = null;
    try { r = await fetch(API, opt); } catch (e) { if (/^https:/.test(API) && API !== API2) { try { r = await fetch(API2, opt); } catch (e2) {} } }
    if (!r) throw Object.assign(new Error('인터넷에 연결하지 못했어요. 연결을 확인해 주세요.'), { code: 'offline' });
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j || j.ok !== true) throw Object.assign(new Error((j && j.message) || `잠시 뒤 다시 해 주세요 (${(j && j.error) || r.status})`), { code: (j && j.error) || 'http_' + r.status, status: r.status });
    return j;
  }
  async function authed(action, extra) {
    const me = cur;
    try { return await call(Object.assign({ action, token: me.token }, extra || {})); }
    catch (e) { if (e.status === 401 && me === cur) dropKid(me, e.message); throw e; }
  }
  function saveLogin(j) {
    const k = { id: tokenId(j.token), token: j.token, exp: j.exp, name: j.child.name, grade: j.child.grade, academy: j.academy.name, at: Date.now() };
    kids = kids.filter((x) => x.id !== k.id).concat(k); saveKids();
    try { localStorage.setItem(LSCUR, k.id); } catch (e) {}
    return k;
  }
  const login = async (code) => saveLogin(await call({ action: 'login', code })); // 학생 카드 QR
  const loginPhone = async (aid, name, tail) => saveLogin(await call({ action: 'login2', aid, name, tail }));
  function dropKid(k, msg) {
    kids = kids.filter((x) => x.id !== k.id); saveKids();
    if (cur && cur.id === k.id) { cur = kids[0] || null; data = null; stopTimers(); if (cur) { toast(msg || '로그아웃했어요'); start(); } else loginView(msg); }
  }
  function stopTimers() { clearInterval(tRefresh); clearInterval(tChat); clearInterval(tAtt); tRefresh = tChat = tAtt = null; }

  /* ---------- 로그인 화면: 학원 고르기 → 학생 이름 + 학부모 전화번호 뒤 4자리 (또는 학생 카드 QR) ---------- */
  const LSAC = 'palparents:academy';
  const loadAc = () => { try { const a = JSON.parse(localStorage.getItem(LSAC) || 'null'); return a && a.id ? a : null; } catch (e) { return null; } };
  function loginView(msg, qrCode, presetAid) {
    stopTimers();
    let ac = loadAc();
    const box = el('div', { class: 'login-box' });
    const entered = async (fn) => { cur = await fn(); data = null; view = 'home'; if (location.hash !== '#/home') history.replaceState(null, '', location.pathname + '#/home'); start(); };
    const savedList = () => kids.length ? el('div', { class: 'saved' }, el('div', { class: 'faint' }, '최근 로그인'), kids.map((k) => el('button', { type: 'button', onclick: () => { cur = k; try { localStorage.setItem(LSCUR, k.id); } catch (e) {} data = null; start(); } }, el('span', { class: 'ava' }, initials(k.name)), el('div', { class: 'grow' }, el('b', {}, k.name), el('div', { class: 'faint' }, k.academy || '')), ic('right', 'sm faint')))) : null;
    const head = (sub) => [el('img', { class: 'app-ic', src: 'img/icon-192.png', alt: '' }), el('h1', {}, 'PAL edu 패런츠'), sub ? el('p', { class: 'muted' }, sub) : null];
    /* 학생 카드 QR 찍기: 학생 카드의 QR(학생 번호)을 읽으면 학원 · 학생 정보를 알아서 찾아 바로 들어와요. 학원 QR(?aid=)을 찍으면 학원만 골라 줘요 */
    const qrResult = async (txt, fail) => {
      const s0 = String(txt || ''), m = /[?&#]code=([A-Za-z0-9-]{8,9})/.exec(s0), raw = s0.toUpperCase().replace(/[\s-]+/g, ''); const code = (m ? m[1] : raw).toUpperCase().replace(/-/g, '');
      if (CODE_RE.test(code)) { mount(box, head('들어가는 중…'), el('div', { class: 'spin', style: 'margin:16px auto' })); try { await entered(() => login(code)); } catch (e) { (ac ? who : pickAcademy)(e.message); } return true; }
      const a = /[?&]aid=([A-Za-z0-9]+)/.exec(s0);
      if (a) { try { const j = await call({ action: 'academies', id: a[1] }); const x = j.academies[0]; if (x) { ac = x; try { localStorage.setItem(LSAC, JSON.stringify(x)); } catch (e) {} who(); return true; } } catch (e) {} }
      fail('PAL 학생 카드 QR이 아니에요. 학원에서 받은 학생 카드의 QR을 찍어 주세요.'); return false;
    };
    const qrBtn = (wide) => el('button', { type: 'button', class: 'btn qr-btn' + (wide ? ' wide' : ''), onclick: () => { if (W.Lab && Lab.scanQr) Lab.scanQr({ title: '학생 카드 QR 찍기', hint: '학원에서 받은 학생 카드의 QR 코드를 네모 안에 맞춰 주세요.', onText: qrResult }); else toast('QR 읽기를 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.'); } }, (() => { const sp = ic('qr'); try { sp.innerHTML = W.Lab && Lab.icon ? Lab.icon('qr', 18) : ''; } catch (e) {} return sp; })(), ' 학생 카드 QR 찍기');
    // 1) 학원 고르기
    function pickAcademy(m) {
      const err = el('p', { class: 'err', role: 'alert' }, m || '');
      const q = el('input', { class: 'f-in', type: 'search', placeholder: '학원 이름', 'aria-label': '학원 이름', autocomplete: 'off', enterkeyhint: 'search' });
      const list = el('div', { class: 'ac-list' });
      let t = null, seq = 0;
      const find = async () => {
        const v = q.value.trim(); const my = ++seq;
        if (v.length < 2) { mount(list); return; }
        try { const j = await call({ action: 'academies', q: v }); if (my !== seq) return; err.textContent = '';
          mount(list, j.academies.length ? j.academies.map((a) => el('button', { type: 'button', class: 'ac-item', onclick: () => { ac = a; try { localStorage.setItem(LSAC, JSON.stringify(a)); } catch (e) {} who(); } }, el('div', { class: 'grow' }, el('b', {}, a.name), a.area ? el('div', { class: 'faint' }, a.area) : null), ic('right', 'sm faint'))) : el('p', { class: 'empty' }, '찾는 학원이 없어요.'));
        } catch (e) { if (my === seq) err.textContent = e.message; }
      };
      q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(find, 250); });
      q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(t); find(); } });
      mount(box, head('다니는 학원을 찾아 주세요.'), q, list, err, el('div', { class: 'qr-or' }, '또는'), qrBtn(true), savedList(), el('p', { class: 'login-help' }, '학생 카드의 QR 코드를 찍으면 학원과 학생을 알아서 찾아 바로 들어와요. (휴대폰 기본 카메라로 찍어도 돼요)'));
      if (!('ontouchstart' in W)) setTimeout(() => q.focus(), 60);
    }
    // 2) 학생 이름 + 전화번호 뒤 4자리
    function who(m) {
      const err = el('p', { class: 'err', role: 'alert' }, m || '');
      const nm = el('input', { class: 'f-in', type: 'text', placeholder: '학생 이름', 'aria-label': '학생 이름', autocomplete: 'off', maxlength: 30 });
      const tl = el('input', { class: 'f-in tail', type: 'tel', inputmode: 'numeric', placeholder: '0000', 'aria-label': '학부모 전화번호 뒤 4자리', maxlength: 4, autocomplete: 'off' });
      tl.addEventListener('input', () => { tl.value = tl.value.replace(/\D/g, '').slice(0, 4); });
      const go = el('button', { class: 'btn pri wide', type: 'button', onclick: async () => {
        if (!nm.value.trim()) { err.textContent = '학생 이름을 넣어 주세요.'; nm.focus(); return; }
        if (tl.value.length !== 4) { err.textContent = '전화번호 뒤 4자리를 넣어 주세요.'; tl.focus(); return; }
        err.textContent = '';
        await busy(go, async () => { try { await entered(() => loginPhone(ac.id, nm.value.trim(), tl.value)); } catch (e) { err.textContent = e.message; } });
      } }, '들어가기');
      [nm, tl].forEach((x) => x.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); }));
      mount(box, head(),
        el('button', { type: 'button', class: 'ac-chosen', onclick: () => pickAcademy() }, el('div', { class: 'grow' }, el('small', {}, '학원'), el('b', {}, ac.name)), el('span', { class: 'link' }, '바꾸기')),
        el('label', { class: 'f-lb' }, '학생 이름'), nm,
        el('label', { class: 'f-lb' }, '학부모 전화번호 뒤 4자리'), tl,
        err, go, el('div', { class: 'qr-or' }, '또는'), qrBtn(true), savedList(),
        el('p', { class: 'login-help' }, '학원에 등록된 학부모(또는 학생) 전화번호로 들어와요. 들어가지지 않으면 학원에 번호를 확인해 주세요.'));
      if (!('ontouchstart' in W)) setTimeout(() => nm.focus(), 60);
    }
    mount(app, el('div', { class: 'login' }, box));
    if (qrCode) { // 학생 카드 QR
      mount(box, head('들어가는 중…'), el('div', { class: 'spin', style: 'margin:16px auto' }));
      entered(() => login(qrCode)).catch((e) => { ac ? who(e.message) : pickAcademy(e.message); });
      return;
    }
    if (presetAid && (!ac || ac.id !== presetAid)) { // 학원 QR
      mount(box, head(), el('div', { class: 'spin', style: 'margin:16px auto' }));
      call({ action: 'academies', id: presetAid }).then((j) => { const a = j.academies[0]; if (a) { ac = a; try { localStorage.setItem(LSAC, JSON.stringify(a)); } catch (e) {} who(msg); } else pickAcademy(msg); }).catch(() => pickAcademy(msg));
      return;
    }
    ac ? who(msg) : pickAcademy(msg);
  }

  /* ---------- 앱 틀 ---------- */
  const avatar = (cls) => { const f = data && safeImg(data.child.face); return f ? el('img', { class: 'ava ' + (cls || ''), src: f, alt: '' }) : el('span', { class: 'ava ' + (cls || '') }, initials(cur && cur.name)); };
  let viewBox = null, tabBox = null, topBox = null;
  function shell() {
    topBox = el('header', { class: 'top' });
    viewBox = el('main', { class: 'view', id: 'view', tabindex: '-1' });
    tabBox = el('div', { class: 'tabbar-in', role: 'tablist' });
    mount(app, el('div', { class: 'app' }, topBox, viewBox, el('nav', { class: 'tabbar', 'aria-label': '메뉴' }, tabBox)));
    drawTop(); drawTabs();
  }
  function drawTop() {
    if (!topBox) return;
    mount(topBox, el('button', { class: 'kid', type: 'button', onclick: menu, 'aria-label': '아이 바꾸기 · 메뉴' }, avatar(), el('div', { class: 'grow' }, el('b', {}, cur.name || '', ic('down', 'sm')), el('small', {}, [data ? data.child.grade || cur.grade : cur.grade, data ? data.academy.name : cur.academy].filter(Boolean).join(' · ')))),
      el('button', { class: 'icon-btn', type: 'button', title: '새로 고침', 'aria-label': '새로 고침', onclick: (e) => { const b = e.currentTarget; b.style.transform = 'rotate(360deg)'; b.style.transition = 'transform .5s'; setTimeout(() => { b.style.transform = ''; b.style.transition = ''; }, 520); refresh(false); } }, ic('refresh')));
  }
  function drawTabs() {
    if (!tabBox) return;
    const unread = data ? Number(data.unread) || 0 : 0;
    mount(tabBox, TABS.map(([k, t, ic_]) => el('button', { type: 'button', role: 'tab', class: 'tab' + (view === k ? ' on' : ''), 'aria-selected': String(view === k), onclick: () => go(k) }, ic(ic_, 'ti'), t, k === 'msgs' && unread ? el('span', { class: 'bd' }, unread > 99 ? '99+' : String(unread)) : null)));
  }
  function go(k) { if (location.hash !== '#/' + k) location.hash = '#/' + k; else render(); }
  W.addEventListener('hashchange', () => { const k = (location.hash.match(/^#\/(\w+)/) || [])[1]; if (cur && TABS.some((t) => t[0] === k)) { view = k; render(); } });

  async function start() {
    if (!cur) return loginView();
    const k = (location.hash.match(/^#\/(\w+)/) || [])[1]; view = TABS.some((t) => t[0] === k) ? k : 'home';
    shell();
    mount(viewBox, el('div', { class: 'center', style: 'padding:40px 0' }, el('div', { class: 'spin', style: 'margin:0 auto' })));
    await refresh(false, true);
    bgNotif(); // 새 아이를 처음 등록하면 기준만 저장해요
    loadAtt();
    clearInterval(tRefresh); tRefresh = setInterval(() => { refresh(true); }, 60e3); // 화면이 가려져 있어도(최소화 · 백그라운드) 계속 확인해서 알림을 보내요
  }
  async function refresh(silent, first) {
    if (!cur) return;
    const me = cur;
    try {
      const d = await authed('summary');
      if (me !== cur) return;
      const old = data; data = d; lastRefresh = Date.now();
      cur.name = d.child.name; cur.grade = d.child.grade; cur.academy = d.academy.name; saveKids();
      drawTop(); drawTabs();
      if (view !== 'msgs' || first) render(); else if (!tChat) render();
    } catch (e) {
      if (e.status === 401) return;
      if (!silent || !data) { if (!data) mount(viewBox, el('div', { class: 'card center' }, el('p', {}, e.message), el('button', { class: 'btn pri', type: 'button', onclick: () => refresh(false) }, '다시 시도'))); else toast(e.message, 'err'); }
    }
  }
  D.addEventListener('visibilitychange', () => { if (D.visibilityState === 'visible' && cur && Date.now() - lastRefresh > 15e3) refresh(true); });

  /* 새 소식 알림: 등록된 모든 아이를 20초마다 가볍게(notif) 확인해서 새 등원 · 하원 · 지각 소식과 새 메시지를 알려요.
   *  이미 본 소식은 “소식 목록(종류|시각|내용)”으로 기억해서, 시계가 어긋나 있어도 놓치지 않고 · 중복으로 알리지도 않아요. 처음 확인할 때는 기준만 저장하고 알리지 않아요.
   *  화면이 보이고 앱을 보고 있으면 토스트로, 최소화 · 다른 창을 보는 중이면 시스템 알림(PC=윈도우 알림 · 앱=네이티브 알림)으로 알려요. */
  const NSEEN = 'palparents:nseen:'; let bgBusy = false;
  const loadSeen = (id) => { try { return JSON.parse(localStorage.getItem(NSEEN + id) || 'null'); } catch (e) { return null; } };
  async function bgNotif() {
    if (bgBusy || !kids.length) return; bgBusy = true;
    try {
      for (const k of kids.slice()) {
        let r; try { r = await call({ action: 'notif', token: k.token }); } catch (e) { continue; }
        const key = (f) => `${f.t}|${f.at}|${f.text}`, feed = r.feed || [], prev = loadSeen(k.id);
        const next = { k: Array.from(new Set((prev ? prev.k : []).concat(feed.map(key)))).slice(-60), u: Number(r.unread) || 0 };
        try { localStorage.setItem(NSEEN + k.id, JSON.stringify(next)); } catch (e) {}
        if (!prev) continue;
        const fresh = feed.filter((f) => !prev.k.includes(key(f))).sort((x, y) => x.at - y.at);
        const away = D.visibilityState !== 'visible' || !D.hasFocus(), isCur = !!cur && cur.id === k.id, name = r.name || k.name || '';
        fresh.forEach((f) => { const text = `${name}: ${f.text}`; if (isCur && !away) toast(text); else sysNotify('PAL edu 패런츠', text); });
        const more = next.u > (prev.u || 0);
        if (more) { const t = `${r.academy || '학원'}에서 메시지가 왔어요`; if (isCur && !away) { if (view !== 'msgs') toast(t); } else sysNotify('새 메시지', t); }
        if (isCur && (fresh.length || more)) refresh(true);
      }
    } finally { bgBusy = false; }
  }
  setInterval(bgNotif, 20e3); setTimeout(bgNotif, 1500);
  W.addEventListener('online', () => bgNotif());
  function sysNotify(title, body) {
    try {
      if (W.Lab && Lab.notify && Lab.notify(title, body, 'palparents')) return; // PC 앱 · 안드로이드 앱 · 웹 알림 (lab.js)
      if (!('Notification' in W) || Notification.permission !== 'granted') return;
      if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, { body, icon: 'img/icon-192.png', badge: 'img/icon-192.png', tag: 'palparents' })).catch(() => {});
      else new Notification(title, { body, icon: 'img/icon-192.png' });
    } catch (e) {}
  }

  /* ---------- 화면 ---------- */
  function render() {
    if (!viewBox || !data) return;
    clearInterval(tChat); tChat = null;
    drawTabs();
    const V = { home: homeView, attend: attendView, hw: hwView, points: pointsView, msgs: msgsView, call: callView }[view] || homeView;
    const TT = { home: '홈', attend: '출결', hw: '숙제', points: '포인트', msgs: '메시지', call: '전화' };
    mount(viewBox, view === 'msgs' ? null : el('h1', { class: 'ltitle' }, TT[view] || ''), V());
    W.scrollTo(0, 0);
  }
  const chip = (st, extra) => el('span', { class: 'chip ' + st }, (ATT[st] || st) + (extra || ''));
  const attChip = (it) => chip(it.st, it.st === 'late' && it.min ? ` ${it.min}분` : '');
  const feedChip = (t) => el('span', { class: 'chip ' + (t === 'in' ? 'in' : t === 'out' ? 'out' : 'note') }, t === 'in' ? '등원' : t === 'out' ? '하원' : '소식');
  const card = (title, more, ...kids) => el('section', { class: 'card' }, el('h2', {}, title, more || null), kids);
  const moreBtn = (k, t) => el('button', { class: 'link-btn', type: 'button', onclick: () => go(k) }, t || '더보기');

  function todayInfo(d) {
    const today = dayKey(d.now), wd = dowOf(today);
    const moves = d.feed.filter((f) => (f.t === 'in' || f.t === 'out') && dayKey(f.at) === today).sort((a, b) => b.at - a.at);
    const last = moves[0] || null, firstIn = moves.filter((f) => f.t === 'in').pop() || null;
    const att = (d.attend.find((a) => a.date === today) || { items: [] }).items;
    const cls = []; d.classes.forEach((c) => c.sched.filter((x) => x.d === wd).forEach((x) => cls.push({ c, s: x.s, e: x.e, r: att.find((a) => a.cls === c.name) || null })));
    cls.sort((a, b) => a.s.localeCompare(b.s));
    return { today, last, firstIn, cls, here: !!(last && last.t === 'in') };
  }
  function homeView() {
    const d = data, T = todayInfo(d);
    const st = T.last ? (T.here ? `${hm(T.last.at)} 등원` : `${hm(T.last.at)} 하원`) : (T.cls.length ? '등원 전' : '오늘 수업 없음');
    const wk = d.attend.filter((a) => a.date > dayKey(d.now - 7 * 864e5)); let n = 0, p = 0; wk.forEach((a) => a.items.forEach((it) => { if (ATT[it.st]) { n++; if (it.st === 'in' || it.st === 'late' || it.st === 'early') p++; } }));
    const hw = d.homework.filter((h) => h.date <= T.today).slice(0, 3);
    return el('div', {},
      setupCard(),
      el('section', { class: 'card today' }, el('div', { class: 'faint' }, '오늘 ' + mdLabel(T.today)),
        el('div', { class: 'today-st' }, el('span', { class: 'big' }, st)),
        T.firstIn && !T.here ? el('div', { class: 'faint' }, `등원 ${hm(T.firstIn.at)}`) : null,
        T.cls.length ? el('div', { class: 'cls' }, T.cls.map((x) => el('div', {}, el('b', {}, x.c.name), el('span', { class: 'grow' }, `${x.s}~${x.e}${x.c.room ? ' · ' + x.c.room : ''}`), x.r ? attChip(x.r) : el('span', { class: 'chip plan' }, '예정')))) : null),
      el('div', { class: 'stats' },
        el('button', { class: 'stat pos', type: 'button', onclick: () => go('points') }, el('b', {}, String(d.points.total)), el('span', {}, '포인트')),
        el('button', { class: 'stat', type: 'button', onclick: () => go('attend') }, el('b', {}, n ? Math.round((p / n) * 100) + '%' : '-'), el('span', {}, '이번 주 출석')),
        el('button', { class: 'stat' + (d.unread ? ' warn' : ''), type: 'button', onclick: () => go('msgs') }, el('b', {}, String(d.unread || 0)), el('span', {}, '새 메시지'))),
      card('최근 소식', moreBtn('attend'), d.feed.length ? el('ul', { class: 'list' }, d.feed.slice(0, 5).map((f) => el('li', {}, feedChip(f.t), el('span', { class: 'grow' }, f.text), el('span', { class: 'when' }, whenOf(f.at, d.now))))) : el('p', { class: 'empty' }, '소식이 없어요.')),
      card('숙제', moreBtn('hw'), hw.length ? hw.map(hwItem) : el('p', { class: 'empty' }, '숙제가 없어요.')),
      d.tests.length ? card('최근 시험', null, d.tests.slice(0, 3).map(testItem)) : null,
      card(d.academy.name || '학원', null,
        d.classes.length ? el('ul', { class: 'list' }, d.classes.map((c) => el('li', {}, el('span', { class: 'dot', style: 'background:' + (/^#[0-9A-Fa-f]{3,8}$/.test(c.color) ? c.color : '#14806F') }), el('div', { class: 'grow' }, el('b', {}, c.name), el('div', { class: 'faint' }, c.sched.map((x) => `${DAYS[x.d] || ''} ${x.s}~${x.e}`).join(', ') || '시간 미정', c.room ? ' · ' + c.room : ''))))) : el('p', { class: 'empty' }, '수강 중인 반이 없어요.'),
        el('div', { class: 'row', style: 'margin-top:10px;flex-wrap:wrap' }, d.academy.phone ? el('a', { class: 'btn sm', href: 'tel:' + d.academy.phone.replace(/[^\d+]/g, '') }, ic('phone'), d.academy.phone) : null, el('button', { class: 'btn sm', type: 'button', onclick: () => go('msgs') }, ic('chat'), '메시지 보내기')),
        d.academy.address ? el('p', { class: 'faint', style: 'margin-top:8px;font-size:.85rem' }, d.academy.address) : null),
      el('p', { class: 'ac-foot' }, 'PAL edu 패런츠  |  ', el('a', { href: 'https://ramalok.kr/privacy', target: '_blank', rel: 'noopener' }, '개인정보처리방침')));
  }
  function hwItem(h) {
    const today = dayKey(data.now);
    return el('div', { class: 'hw' + (h.date < today ? ' done' : '') }, el('div', { class: 'row between' }, el('b', {}, h.cls || '숙제'), el('span', { class: 'when' }, h.date === today ? '오늘' : h.date > today ? short(h.date) + ' 예정' : short(h.date))), el('div', { class: 'hw-t' }, h.hw), [h.unit, h.content].filter(Boolean).length ? el('div', { class: 'faint', style: 'font-size:.84rem' }, '수업: ' + [h.unit, h.content].filter(Boolean).join(' · ')) : null);
  }
  function testItem(t) {
    const pct = t.score === null ? 0 : Math.max(0, Math.min(100, Math.round((t.score / (t.max || 100)) * 100)));
    return el('div', { style: 'margin:10px 0' }, el('div', { class: 'row between' }, el('b', {}, t.name), el('span', { class: 'when' }, short(t.date) + (t.cls ? ' · ' + t.cls : ''))),
      el('div', { class: 'score' }, el('div', { class: 'bar' }, el('i', { style: `width:${pct}%` })), el('b', {}, t.score === null ? '-' : `${t.score}/${t.max}`)));
  }
  function attendView() {
    const d = data, by = {};
    d.attend.forEach((a) => { by[a.date] = { items: a.items, moves: [] }; });
    d.feed.filter((f) => f.t === 'in' || f.t === 'out').forEach((f) => { const k = dayKey(f.at); (by[k] = by[k] || { items: [], moves: [] }).moves.push(f); });
    const days = Object.keys(by).sort().reverse();
    const c = { in: 0, late: 0, early: 0, absent: 0, excused: 0 }; d.attend.forEach((a) => a.items.forEach((it) => { if (c[it.st] !== undefined) c[it.st]++; }));
    return el('div', {},
      el('div', { class: 'stats' }, el('div', { class: 'stat pos' }, el('b', {}, String(c.in)), el('span', {}, '출석')), el('div', { class: 'stat' }, el('b', {}, String(c.late)), el('span', {}, '지각')), el('div', { class: 'stat' + (c.absent ? ' warn' : '') }, el('b', {}, String(c.absent + c.excused)), el('span', {}, '결석'))),
      card('최근 3주 출결', null, days.length ? days.map((k) => { const x = by[k], ins = x.moves.filter((m) => m.t === 'in').sort((a, b) => a.at - b.at), outs = x.moves.filter((m) => m.t === 'out').sort((a, b) => a.at - b.at);
        return el('div', { class: 'day' }, el('div', { class: 'day-h' }, el('span', {}, mdLabel(k)), el('span', { class: 'when' }, [ins[0] ? '등원 ' + hm(ins[0].at) : '', outs.length ? '하원 ' + hm(outs[outs.length - 1].at) : ''].filter(Boolean).join(' · '))),
          el('div', { class: 'day-items' }, x.items.length ? x.items.map((it) => el('div', {}, el('b', {}, it.cls || '수업'), attChip(it), it.note ? el('span', { class: 'faint' }, it.note) : null)) : el('div', { class: 'faint' }, '출결 기록 없음')));
      }) : el('p', { class: 'empty' }, '출결 기록이 없어요.')),
      el('p', { class: 'ac-foot' }, '최근 3주 기록'));
  }
  function hwView() {
    const d = data, today = dayKey(d.now);
    const up = d.homework.filter((h) => h.date >= today), past = d.homework.filter((h) => h.date < today);
    return el('div', {},
      card('반 숙제', null, d.homework.length ? [up.length ? [el('div', { class: 'faint' }, '예정'), up.slice().reverse().map(hwItem)] : null, past.length ? [el('div', { class: 'faint', style: 'margin-top:8px' }, '지난 숙제'), past.map(hwItem)] : null] : el('p', { class: 'empty' }, '숙제가 없어요.')),
      card('개별 과제', null, d.personal.length ? el('ul', { class: 'list' }, d.personal.map((x) => el('li', {}, el('div', { class: 'grow' }, el('b', {}, [x.book, x.range].filter(Boolean).join(' ')), x.note ? el('div', { class: 'faint' }, x.note) : null), el('span', { class: 'when' }, x.date ? short(x.date) : '')))) : el('p', { class: 'empty' }, '개별 과제가 없어요.')),
      d.tests.length ? card('시험 점수', null, d.tests.map(testItem)) : null);
  }
  function pointsView() {
    const d = data, P = d.points;
    return el('div', {},
      el('section', { class: 'card' }, el('div', { class: 'pt-big' + (P.total < 0 ? ' neg' : '') }, el('b', {}, String(P.total)), el('div', { class: 'faint' }, '보유 포인트')),
        el('div', { class: 'pt-row' }, el('div', {}, el('b', { style: 'color:var(--in)' }, '+' + P.pos), el('div', { class: 'faint' }, '받은 점수')), el('div', {}, el('b', { style: 'color:var(--absent)' }, '−' + P.neg), el('div', { class: 'faint' }, '차감')))),
      card('최근 포인트', null, P.recent.length ? el('ul', { class: 'list' }, P.recent.map((r) => el('li', {}, el('span', { class: 'pts ' + (r.pts >= 0 ? 'pos' : 'neg') }, (r.pts > 0 ? '+' : '') + r.pts), el('div', { class: 'grow' }, el('b', {}, r.name), el('div', { class: 'faint' }, [r.cls, r.note].filter(Boolean).join(' · '))), el('span', { class: 'when' }, whenOf(r.at, d.now))))) : el('p', { class: 'empty' }, '포인트 기록이 없어요.')));
  }

  /* 메시지 (학원과 주고받기) */
  function msgsView() {
    const body = el('div', { class: 'chat-body', role: 'log', 'aria-live': 'polite' }, el('div', { class: 'spin', style: 'margin:30px auto' }));
    const ta = el('textarea', { rows: 1, maxlength: 1000, placeholder: '메시지 입력', 'aria-label': '보낼 말' });
    ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; });
    let list = [], sending = false;
    const draw = () => {
      let last = ''; const items = [];
      list.forEach((m) => { const k = dayKey(m.at); if (k !== last) { items.push(el('div', { class: 'chat-day' }, mdLabel(k))); last = k; } items.push(el('div', { class: 'msg ' + (m.from === 'parent' ? 'me' : 'them') }, el('div', { class: 'bub' }, m.text), el('div', { class: 'meta' }, (m.from === 'parent' ? '' : (m.by || '학원') + ' · ') + hm(m.at) + (m.fail ? ' · 보내지 못했어요' : m.pending ? ' · 보내는 중' : '')))); });
      const atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 80;
      mount(body, items.length ? items : el('p', { class: 'empty center', style: 'margin:auto' }, '대화 내용이 없어요.'));
      if (atBottom || !body.dataset.ready) { body.scrollTop = body.scrollHeight; body.dataset.ready = '1'; }
    };
    const load = async () => { try { const j = await authed('messages'); const pend = list.filter((m) => m.pending || m.fail); list = j.messages.concat(pend); draw(); if (data.unread) { data.unread = 0; drawTabs(); } } catch (e) { if (e.status !== 401 && !list.length) mount(body, el('p', { class: 'empty center' }, e.message)); } };
    const send = async () => {
      const v = ta.value.trim(); if (!v || sending) return;
      sending = true; const m = { id: 'tmp' + Date.now(), from: 'parent', text: v, at: Date.now(), pending: true }; list.push(m); ta.value = ''; ta.style.height = ''; draw(); body.scrollTop = body.scrollHeight;
      try { await authed('send', { text: v }); list = list.filter((x) => x !== m); await load(); }
      catch (e) { m.pending = false; m.fail = true; draw(); toast(e.message, 'err'); if (e.code !== 'too_fast') ta.value = v; }
      finally { sending = false; }
    };
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !('ontouchstart' in W)) { e.preventDefault(); send(); } });
    load();
    tChat = setInterval(() => { if (D.visibilityState === 'visible' && view === 'msgs') load(); }, 8000);
    return el('div', { class: 'chat' }, body, el('div', { class: 'chat-send' }, ta, el('button', { class: 'btn pri', type: 'button', onclick: send }, '보내기')));
  }

  /* ---------- PALAttend: 앱 전화 · ARS · 처음 설정(설치 → 알림 → 배터리 최적화 제외) ----------
   * 전화 엔진은 /palattend/js/ (학원 화면 PAL 아카데미와 같은 파일). 학원이 설정에서 앱 전화를 켠 경우에만 '전화' 탭이 생겨요. */
  const Lab = W.Lab;
  if (Lab) Lab.toast = (m, k) => toast(m, k === 'err' ? 'err' : '');
  const attApi = () => Lab.parentApi(() => cur.token);
  let attDl = {}; // 설치 파일 주소 (시스템 관리자가 정해요)
  async function loadAtt() {
    att = null; TABS = BASE_TABS.slice(); if (!Lab || !cur) { drawTabs(); return; }
    const me = cur;
    try { const c = await attApi()('config', {}); if (me === cur) attDl = c.downloads || {}; if (me === cur && c.enabled) { att = c; if (c.pack) { Lab.setVoice({ api: attApi(), pack: c.pack, voice: c.voice }); Lab.prefetchVoice(); } /* ARS 음성 팩을 기기에 저장해 두면 인터넷이 약해도 또렷하게 나와요 */ TABS = BASE_TABS.slice(0, 4).concat([['call', '전화', 'phone']], BASE_TABS.slice(4)); } } catch (e) {}
    if (me !== cur) return; drawTabs(); startAttPoll();
  }
  /** 앱이 켜져 있는 동안 3초마다: 학원이 거는 전화가 있는지 확인하고 '앱이 연결돼 있다'고 학원에 알려요 */
  let incomingUp = false; const seenCalls = new Set();
  function startAttPoll() {
    clearInterval(tAtt); tAtt = null; if (!att) return; let n = 0;
    const tick = async () => {
      if (curCall || !att || !cur) return;
      try {
        const r = await attApi()('poll', {});
        if (r.incoming && !seenCalls.has(r.incoming.id) && !incomingUp) {
          seenCalls.add(r.incoming.id); incomingUp = true; const x = r.incoming; sysNotify('학원에서 전화가 왔어요', x.name);
          Lab.incoming({ name: att.academy.name || '학원', sub: x.name + ' 선생님', kind: x.kind,
            onAccept: async () => { incomingUp = false; try { await attApi()('callAccept', { id: x.id }); const c = new Lab.Call({ api: attApi(), id: x.id, kind: x.kind, caller: false, ice: att.ice }); runCall(c, att.academy.name, x.name + ' 선생님'); await c.start(); logCall(x.kind, '받음'); } catch (e) { toast(e.message, 'err'); curCall = null; } },
            onReject: async () => { incomingUp = false; try { await attApi()('callEnd', { id: x.id, reason: 'rejected' }); } catch (e) {} } });
        }
      } catch (e) { if (e.status === 409 || e.status === 402) { clearInterval(tAtt); tAtt = null; } }
    };
    tAtt = setInterval(() => { if (D.visibilityState === 'visible' || n++ % 3 === 0) tick(); }, 3000); tick();
  }
  const recents = () => { try { return JSON.parse(localStorage.getItem('palparents:calls:' + cur.id) || '[]'); } catch (e) { return []; } };
  const logCall = (kind, result) => { const r = recents(); r.unshift({ kind, at: Date.now(), result }); try { localStorage.setItem('palparents:calls:' + cur.id, JSON.stringify(r.slice(0, 20))); } catch (e) {} };
  const onWarn = (n) => { const L = att.ars.legal; Lab.say(n >= 2 ? L.warn2 : L.warn1); };
  function runCall(c, who, sub) { curCall = c; c.onWarn = onWarn;
    c.onRec(() => { if (!c.caller && att && att.ars.legal.record) Lab.say(att.ars.legal.recordText || '이 통화는 녹음됩니다.'); }); /* 학원이 건 전화는 받는 순간 녹음 안내 (학부모가 건 전화는 ARS 시작 안내로 알려요) */ Lab.callScreen({ name: who, sub, call: c, onEnd: () => { curCall = null; if (view === 'call') render(); } }); }
  async function callAcademy(kind) {
    if (curCall) return toast('이미 통화 중이에요', 'err'); Lab.audioCtx();
    if (!navigator.mediaDevices || !W.RTCPeerConnection) return toast('이 기기에서는 통화를 쓸 수 없어요.', 'err');
    const api = attApi(); let live = null;
    Lab.arsPhone({ ars: att.ars, name: att.academy.name, child: att.child, api, today: async () => (await api('today', {})).today,
      onConnect: async (dept) => {
        const r = await api('callStart', { kind, dept }); if (!r.queued) return { reason: 'no_staff' };
        const c = new Lab.Call({ api, id: r.id, kind, caller: true, ice: att.ice }); c.onWarn = onWarn;
        let res; const waitP = new Promise((ok) => { res = ok; }); const timeout = setTimeout(() => { c.hangup('noanswer'); res({ reason: 'noanswer' }); }, att.ars.waitSec * 1000);
        c.onInfo = (x) => { if (x.state === 'active') { clearTimeout(timeout); c.onInfo = null; res({ ok: true }); } };
        c.onEnd = (why) => { clearTimeout(timeout); res({ reason: why === 'rejected' ? 'rejected' : 'noanswer' }); };
        try { await c.start(); } catch (e) { clearTimeout(timeout); toast(e.message, 'err'); try { await api('callEnd', { id: r.id, reason: 'cancel' }); } catch (x) {} return { reason: 'error' }; }
        const out = await waitP; if (out.ok) live = c; else c.finish('x', 'system'); return out;
      },
      onClose: (r) => { if (r.connected && live) { logCall(kind, '연결됨'); runCall(live, att.academy.name, '상담원 통화'); } else { logCall(kind, r.end === 'vm' ? '메시지 남김' : '연결 안 됨'); if (view === 'call') render(); } } });
  }
  function callView() {
    let num = ''; const disp = el('div', { class: 'pv-disp ph' }, att.academy.name);
    const upd = () => { disp.textContent = num || att.academy.name; disp.classList.toggle('ph', !num); };
    const rec = recents();
    return el('div', {},
      el('section', { class: 'card' }, el('div', { class: 'pv-phone', style: 'margin:0 auto' }, disp, el('div', { class: 'pv-hint' }, '전화번호 없이 앱으로 바로 걸려요. 처음엔 자동응답(ARS) 안내가 나와요.'),
        Lab.dialpad({ onKey: (k) => { if (num.length < 12) { num += k; upd(); } } }),
        el('div', { class: 'pv-callrow' }, el('button', { class: 'pv-round green', type: 'button', 'aria-label': '음성 통화', onclick: () => callAcademy('voice') }, pico('phone', 28)), el('button', { class: 'pv-round blue', type: 'button', 'aria-label': '영상 통화', onclick: () => callAcademy('video') }, pico('video', 28)), el('button', { class: 'pv-round gray', type: 'button', 'aria-label': '지우기', onclick: () => { num = num.slice(0, -1); upd(); } }, pico('back', 26))))),
      card('최근 통화', null, rec.length ? el('ul', { class: 'list' }, rec.map((r) => el('li', {}, el('span', { class: 'grow' }, `${att.academy.name} · ${r.result}`), el('span', { class: 'when' }, `${r.kind === 'video' ? '영상 ' : ''}${whenOf(r.at, Date.now())}`)))) : el('p', { class: 'empty' }, '통화 기록이 없어요.')),
      el('p', { class: 'faint', style: 'font-size:.82rem;padding:0 4px' }, '상담 직원이 없거나 시간 밖이면 자동응답에서 메시지를 남길 수 있어요.'));
  }
  const pico = (name, size) => { const sp = D.createElement('span'); sp.className = 'ico'; sp.innerHTML = Lab ? Lab.icon(name, size) : ''; return sp; };

  /* 처음 설정: 설치 → 알림 허용 → 배터리 최적화 제외 (홈 맨 위. 끝나면 사라져요) */
  const setupState = () => { try { return JSON.parse(localStorage.getItem(LSSET) || '{}'); } catch (e) { return {}; } };
  const setSetup = (o) => { try { localStorage.setItem(LSSET, JSON.stringify(Object.assign(setupState(), o))); } catch (e) {} };
  function setupCard() {
    if (!Lab) return null; const s = setupState(), perm = Lab.notifPerm();
    const done = { install: Lab.standalone() || !!s.install, notif: perm === 'granted', battery: !!s.battery || isIOS() };
    if ((done.install && done.notif && done.battery) || s.hide) return null;
    const again = () => { if (view === 'home') render(); };
    const step = (n, ok, title, desc, ...acts) => el('div', { class: 'step' + (ok ? ' ok' : '') }, el('div', { class: 'sn' }, ok ? ic('check') : String(n)), el('div', { class: 'grow' }, el('b', {}, title), el('div', { class: 'faint' }, desc), el('div', { class: 'row', style: 'flex-wrap:wrap;margin-top:6px' }, acts)));
    const link = (t, href) => href ? el('a', { class: 'btn sm', href, rel: 'noopener' }, ic('install'), t) : el('span', { class: 'chip note' }, t + ' 준비 중');
    return el('section', { class: 'card setup' }, el('h2', {}, '알림을 받으려면 3가지만 해 주세요'),
      step(1, done.install, '앱 설치', isIOS() ? '아이폰 앱은 나중에 나와요. 지금은 공유 버튼 → 홈 화면에 추가를 눌러 주세요.' : '앱으로 설치하면 알림이 더 잘 와요.',
        installEvt ? el('button', { class: 'btn pri sm', type: 'button', onclick: async () => { try { installEvt.prompt(); await installEvt.userChoice; } catch (e) {} installEvt = null; setSetup({ install: true }); again(); } }, ic('install'), '이 기기에 설치') : null,
        NATIVE ? null : el('button', { class: 'btn sm', type: 'button', onclick: () => Lab.installDialog({ app: 'parent', downloads: attDl, onClose: again }) }, ic('install'), '앱 받기 (EXE · APK · PWA)'), el('button', { class: 'btn sm', type: 'button', onclick: () => { setSetup({ install: true }); again(); } }, '이미 설치했어요')),
      step(2, done.notif, '알림 허용', perm === 'denied' ? '알림이 막혀 있어요. 기기 설정에서 이 앱의 알림을 허용해 주세요.' : perm === 'unsupported' ? '이 브라우저는 알림을 지원하지 않아요. 앱을 설치해 주세요.' : '등원 · 하원 · 학원 전화를 알려 드려요.',
        perm === 'default' ? el('button', { class: 'btn pri sm', type: 'button', onclick: async () => { const r = await Lab.askNotif(); toast(r === 'granted' ? '알림을 켰어요' : '알림이 허용되지 않았어요'); again(); } }, ic('bell'), '알림 허용') : null),
      step(3, done.battery, '배터리 최적화 제외', isIOS() ? '아이폰은 필요 없어요.' : '꺼 두면 앱이 닫혔을 때 알림이 늦거나 안 와요. “제한 없음 / 최적화 안 함”으로 바꿔 주세요.',
        el('button', { class: 'btn pri sm', type: 'button', onclick: async () => { const r = await Lab.askBattery(); if (r === 'granted') { setSetup({ battery: true }); toast('배터리 최적화에서 제외했어요'); again(); } else if (r === 'manual') toast('설정 → 앱 → PAL edu 패런츠 → 배터리 → 제한 없음 으로 바꿔 주세요'); } }, ic('right'), '설정 열기'), el('button', { class: 'btn sm', type: 'button', onclick: () => { setSetup({ battery: true }); again(); } }, '설정했어요')),
      el('div', { class: 'row' }, el('button', { class: 'btn sm', type: 'button', onclick: () => Lab.appSetup('parent') }, ic('check'), '권한 한 번에 보기'), el('button', { class: 'link-btn', type: 'button', onclick: () => { setSetup({ hide: true }); again(); } }, '나중에 하기')));
  }

  /* ---------- 메뉴 (아이 바꾸기 · 추가 · 로그아웃 · 알림 · 설치) ---------- */
  function sheet(title, items) {
    const wrap = el('div', { class: 'sheet-wrap', onclick: (e) => { if (e.target === wrap) close(); } });
    const close = () => { wrap.remove(); D.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    mount(wrap, el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, el('h3', {}, title), items.filter(Boolean).map((it) => it instanceof Node ? it : el('button', { class: 'item ' + (it.cls || ''), type: 'button', onclick: () => { close(); it.on(); } }, it.icon ? ic(it.icon, 'lead') : null, el('div', { class: 'grow' }, el('b', {}, it.label), it.sub ? el('div', { class: 'faint' }, it.sub) : null))), el('button', { class: 'btn wide', type: 'button', style: 'margin-top:10px', onclick: close }, '닫기')));
    D.body.appendChild(wrap); D.addEventListener('keydown', onKey);
  }
  function menu() {
    const canNotify = 'Notification' in W && Notification.permission === 'default' && !NATIVE;
    sheet('설정', [
      ...kids.map((k) => ({ icon: k.id === cur.id ? 'check' : 'user', label: k.name, sub: [k.grade, k.academy].filter(Boolean).join(' · '), cls: k.id === cur.id ? 'on' : '', on: () => { if (k.id === cur.id) return; cur = k; try { localStorage.setItem(LSCUR, k.id); } catch (e) {} data = null; start(); } })),
      { icon: 'plus', label: '아이 추가', on: () => loginView() },
      canNotify ? { icon: 'bell', label: '알림 켜기', sub: '등하원, 새 메시지', on: async () => { try { const p = await Notification.requestPermission(); toast(p === 'granted' ? '알림을 켰어요' : '알림을 허용하지 않았어요'); } catch (e) {} } } : null,
      !NATIVE && W.Lab ? { icon: 'install', label: '앱 받기 (EXE · APK · PWA)', sub: '약관 동의 후 받아요', on: () => Lab.installDialog({ app: 'parent', downloads: attDl }) } : null,
      W.Lab ? { icon: 'bell', label: '앱 설정 · 업데이트', sub: '알림 · 배터리 · 자동 실행 · 앱 업데이트 확인', on: () => Lab.appSetup('parent') } : null,
      isIOS() && !standalone() && !NATIVE ? { icon: 'share', label: '홈 화면에 추가하는 법', sub: null, on: () => toast('공유 버튼 → 홈 화면에 추가') } : null,
      { icon: 'logout', label: `${cur.name} 로그아웃`, cls: 'danger', on: () => { dropKid(cur, '로그아웃했어요'); } },
    ]);
  }
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => W.matchMedia && W.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  W.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });

  /* ---------- 시작 ---------- */
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !NATIVE) W.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  const qs = new URLSearchParams(location.search), qcode = (qs.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), qaid = (qs.get('aid') || '').replace(/[^A-Za-z0-9]/g, '');
  if (qs.has('code') || qs.has('aid')) history.replaceState(null, '', location.pathname + location.hash);
  if (CODE_RE.test(qcode)) loginView('', qcode);
  else if (qaid && !cur) loginView('', '', qaid);
  else start();
})();

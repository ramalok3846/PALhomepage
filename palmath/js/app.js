/* PALMath app shell: 로그인 확인(PAL SSO) · 학생 계정 · 내비 · 수식 · 입력 컴포넌트(키패드·분수 틀·수식 키보드) · 공통 UI */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const doc = g.document;
  const script = doc.currentScript;
  const BASE = new URL('..', script.src).href;           // 서비스 루트(…/palmath/)
  const host = g.location.hostname;
  const isM = /^m\./.test(host) || host === 'mpalhomepage.vercel.app';
  if (isM) doc.documentElement.classList.add('is-m');
  const coarse = !!(g.matchMedia && g.matchMedia('(pointer: coarse)').matches);

  const $ = (s, r) => (r || doc).querySelector(s);
  const $$ = (s, r) => Array.from((r || doc).querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, attrs, ...kids) => {
    const n = doc.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (v === null || v === undefined || v === false) return; if (k === 'class') n.className = v; else if (k === 'html') n.innerHTML = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); });
    kids.flat(Infinity).forEach((c) => {
      if (c === null || c === undefined || c === false) return;
      if (typeof c === 'string' && c.indexOf('<svg class="ic"') === 0) { const t = doc.createElement('template'); t.innerHTML = c; n.append(t.content); return; } // 아이콘(SVG 문자열)
      n.append(c.nodeType ? c : doc.createTextNode(c));
    });
    return n;
  };
  const go = (path) => { g.location.href = BASE + path; };
  const url = (path, params) => BASE + path + (params ? '?' + new URLSearchParams(params).toString() : '');
  const baseIcon = g.PM && g.PM.icon;
  const icon = (n, s) => (baseIcon ? baseIcon(n, s) : '');

  /* ---------- 수식 ---------- */
  function typeset(root) {
    root = root || doc.body;
    if (typeof g.renderMathInElement !== 'function') { g.__typesetQueue = true; return; }
    g.renderMathInElement(root, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }], throwOnError: false, strict: 'ignore' });
  }
  g.addEventListener('load', () => { if (g.__typesetQueue) typeset(); });

  /* ---------- 토스트 · 모달 ---------- */
  function toast(msg, kind) {
    let box = $('#toasts'); if (!box) { box = el('div', { id: 'toasts', 'aria-live': 'polite' }); doc.body.append(box); }
    const t = el('div', { class: 'toast ' + (kind || '') }, msg); box.append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2600);
  }
  function modal(title, body, actions, opts) {
    opts = opts || {};
    const back = el('div', { class: 'modal-back', onclick: (e) => { if (e.target === back && !opts.sticky) close(); } });
    const box = el('div', { class: 'modal' + (opts.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      el('h3', {}, title), el('div', { class: 'modal-body' }, body),
      actions === null ? null : el('div', { class: 'modal-actions' }, (actions || [{ label: '닫기', primary: true }]).map((a) => el('button', { class: 'btn ' + (a.primary ? 'btn-primary' : 'btn-ghost'), onclick: async () => { if (a.onclick) { const r = await a.onclick(); if (r === false) return; } close(); } }, a.label))));
    back.append(box); doc.body.append(back);
    const close = () => back.remove();
    typeset(box);
    return { close, box };
  }

  /* ---------- 입력 컴포넌트: 키패드 / 분수 틀 / 수식 키보드 ---------- */
  const PAD = {
    num: [['7', '8', '9', '⌫'], ['4', '5', '6', '−'], ['1', '2', '3', '.'], ['0', ',', '/', '확인']],
    letters: ['x', 'y', 'z', 'a', 'b', 'c', 'n', 'k', 'm', 'p', 'q', 'r', 't', 'u', 'v', 'w', 'A', 'B', 'C', 'P', 'Q', 'R', 'S', 'T'],
    greek: ['π', 'θ', 'α', 'β', 'γ', 'δ', 'λ', 'μ', 'σ', 'φ', 'ω', 'Δ', 'Σ', '∞', 'e', 'i'],
    ops: ['+', '−', '×', '÷', '=', '≠', '<', '>', '≤', '≥', '(', ')', '[', ']', '{', '}', '√', '^', '²', '³', '₁', '₂', '|', '%', '°', '∠', '△', '∥', '⊥', '∈', '∪', '∩', '⊂', '→', '∴', '∵']
  };
  const PadUI = { box: null, target: null, mode: 'num', full: false };
  function padClose() { if (PadUI.box) { PadUI.box.remove(); PadUI.box = null; PadUI.target = null; doc.body.classList.remove('pad-open'); } }
  function padInsert(ch) {
    const t = PadUI.target; if (!t || !t.isConnected) return;
    const s = t.selectionStart === null ? t.value.length : t.selectionStart, e = t.selectionEnd === null ? t.value.length : t.selectionEnd;
    if (ch === '⌫') { if (s !== e) { t.value = t.value.slice(0, s) + t.value.slice(e); t.setSelectionRange(s, s); } else if (s > 0) { t.value = t.value.slice(0, s - 1) + t.value.slice(s); t.setSelectionRange(s - 1, s - 1); } }
    else { if (ch === '−' && t.dataset.pad !== 'math') ch = '-'; t.value = t.value.slice(0, s) + ch + t.value.slice(e); t.setSelectionRange(s + ch.length, s + ch.length); }
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function padOpen(target) {
    PadUI.target = target; const kind = target.dataset.pad || 'num'; PadUI.full = kind === 'math';
    if (!PadUI.box) { PadUI.box = el('div', { class: 'pad', role: 'group', 'aria-label': '입력 키보드' }); doc.body.append(PadUI.box); doc.body.classList.add('pad-open'); }
    PadUI.box.onmousedown = (e) => e.preventDefault();
    const draw = () => {
      const tabs = PadUI.full ? el('div', { class: 'pad-tabs' }, [['num', '숫자'], ['letters', '문자'], ['greek', '그리스·상수'], ['ops', '기호']].map(([k, t]) => el('button', { type: 'button', class: PadUI.mode === k ? 'on' : '', onclick: () => { PadUI.mode = k; draw(); } }, t))) : null;
      const keys = PadUI.mode === 'num' || !PadUI.full ? el('div', { class: 'pad-grid n' }, PAD.num.flat().map((k) => el('button', { type: 'button', class: 'k' + (k === '확인' ? ' ok' : k === '⌫' ? ' del' : ''), onclick: () => { if (k === '확인') { padNext(); } else padInsert(k); } }, k === '⌫' ? '⌫' : k)))
        : el('div', { class: 'pad-grid s' }, PAD[PadUI.mode].map((k) => el('button', { type: 'button', class: 'k s', onclick: () => padInsert(k) }, k)).concat([el('button', { type: 'button', class: 'k del', onclick: () => padInsert('⌫') }, '⌫'), el('button', { type: 'button', class: 'k ok', onclick: () => padNext() }, '확인')]));
      PadUI.box.replaceChildren(...[tabs, keys].filter(Boolean)); // null 을 그대로 넘기면 'null' 글자가 화면에 찍혀요
    };
    if (!PadUI.full) PadUI.mode = 'num'; draw();
  }
  function padNext() {
    const all = $$('input[data-pad], textarea[data-pad]').filter((x) => !x.disabled && x.offsetParent !== null), i = all.indexOf(PadUI.target);
    if (i >= 0 && i < all.length - 1 && PadUI.target.dataset.pad !== 'math') all[i + 1].focus(); else { PadUI.target && PadUI.target.blur(); padClose(); }
  }
  doc.addEventListener('focusin', (e) => { const t = e.target; if (t && t.dataset && t.dataset.pad && (coarse || t.dataset.pad === 'math' && coarse)) padOpen(t); else if (PadUI.box && !(t && t.closest && t.closest('.pad'))) padClose(); });
  doc.addEventListener('mousedown', (e) => { if (PadUI.box && !e.target.closest('.pad') && !(e.target.dataset && e.target.dataset.pad)) padClose(); });
  /** 숫자 입력칸: 허용 문자만 남겨요(터치 기기에서는 OS 키보드 대신 자체 키패드) */
  function numInput(allow, label) {
    const i = el('input', { type: 'text', 'data-pad': 'num', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': label || '숫자 입력', inputmode: coarse ? 'none' : 'decimal' });
    const re = new RegExp('[^' + allow + ']', 'g');
    i.addEventListener('input', () => { const v = i.value.replace(/−/g, '-').replace(re, ''); if (v !== i.value) i.value = v; });
    return i;
  }
  /** 문제 형태에 맞는 답 입력: 정수·소수=숫자 칸 / 분수=분수 틀 / 대분수=3칸 틀 / 여러 값=쉼표 / 단위는 미리 붙여 둠 */
  function answerInput(q) {
    const k = q.ans ? q.ans.k : q.answer ? q.answer.k : 'int';
    const wrap = el('div', { class: 'ain' }); let read, setv;
    if (k === 'frac' || k === 'mixed') {
      const w = k === 'mixed' ? numInput('0-9\\-', '정수 부분') : null, n = numInput('0-9\\-', '분자'), d = numInput('0-9', '분모');
      [n, d].forEach((x) => x.classList.add('fi')); if (w) w.classList.add('wi');
      wrap.append(el('span', { class: 'fracin' }, w ? el('span', { class: 'whole' }, w) : null, el('span', { class: 'fr' }, n, el('i', { class: 'bar' }), d)));
      read = () => { const nn = n.value.trim(), dd = d.value.trim(), ww = w ? w.value.trim() : ''; if (!nn && !dd && !ww) return ''; if (!dd) return ww || nn; return (ww ? ww + ' ' : '') + nn + '/' + dd; };
      setv = (v) => { const m = String(v).match(/^(?:(-?\d+)\s+)?(-?\d+)(?:\/(\d+))?$/); if (!m) return; if (w && m[1]) w.value = m[1]; n.value = m[2] || ''; d.value = m[3] || ''; };
      wrap.focusFirst = () => (w || n).focus();
    } else {
      const i = numInput(k === 'list' ? '0-9.,\\-/ ' : k === 'dec' ? '0-9.\\-' : '0-9.\\-/', '정답'); i.classList.add('si'); i.placeholder = k === 'list' ? '값을 쉼표로 구분' : '정답';
      wrap.append(i); read = () => i.value.trim(); setv = (v) => (i.value = v); wrap.focusFirst = () => i.focus();
    }
    if (q.unit) wrap.append(el('span', { class: 'unit', html: q.unit }));
    wrap.read = read; wrap.set = setv; wrap.lock = () => $$('input', wrap).forEach((x) => (x.disabled = true));
    return wrap;
  }
  /** 서술형·식 입력: 수식 키보드가 열리는 글상자 */
  function mathArea(ph) {
    const t = el('textarea', { rows: 4, 'data-pad': 'math', placeholder: ph || '풀이 과정을 적어 보세요. (연습용이며 채점되지 않아요)', inputmode: coarse ? 'none' : 'text', 'aria-label': '풀이 작성' });
    const bar = el('div', { class: 'mathbar' }, ['x', 'y', 'π', '√', '^', '²', '÷', '×', '≤', '≥', '(', ')'].map((k) => el('button', { type: 'button', class: 'mk', onmousedown: (e) => e.preventDefault(), onclick: () => { t.focus(); PadUI.target = t; padInsert(k); } }, k)));
    return el('div', { class: 'marea' }, t, coarse ? null : bar);
  }

  /* ---------- 라우팅·인증 ---------- */
  const NAV = [['home/', '학습', 'book'], ['bank/', 'PALMathBank', 'file'], ['exam/', '시험', 'edit'], ['review/', '복습·오답', 'repeat'], ['streak/', '기록', 'chart'], ['book/', '교재', 'file'], ['org/', '단체', 'users'], ['curriculum-info/', '교육과정', 'map'], ['about/', '소개', 'info']];
  const MORE = [['book/', '교재 만들기', 'file'], ['org/', 'PAL 아카데미(단체)', 'users'], ['curriculum-info/', '교육과정', 'map'], ['about/', 'PALMath 소개', 'info'], ['edubook/', '내 에듀북 문제', 'file'], ['donate/', '자료 기부', 'gift'], ['student/', '학생 코드 로그인', 'key']];
  const studentSession = () => { try { return JSON.parse(localStorage.getItem('palmath:stu') || 'null'); } catch (e) { return null; } };

  function renderNav(active) {
    const user = PM.user, stu = PM.student;
    const links = NAV.map(([p, t]) => `<a href="${BASE + p}" class="${active === p ? 'on' : ''}">${t}</a>`).join('');
    const who = user
      ? `<span class="chip" title="${esc(user.email || '')}">${user.photoURL ? `<img src="${esc(user.photoURL)}" alt="" referrerpolicy="no-referrer">` : icon('user', 16)} ${esc(user.displayName || (user.email || '').split('@')[0] || '회원')}</span><button class="btn btn-ghost btn-sm" id="navLogout">로그아웃</button>`
      : stu ? `<span class="chip chip-stu">${icon('school', 16)} ${esc(stu.name)}</span><button class="btn btn-ghost btn-sm" id="navStuOut">나가기</button>`
        : `<button class="btn btn-ghost btn-sm" id="navStu">학생 코드</button><button class="btn btn-primary btn-sm" id="navLogin">PAL 로그인</button>`;
    const bar = el('header', { class: 'topbar' }, el('div', { class: 'topbar-in' },
      el('a', { href: BASE + 'home/', class: 'brand', html: `<img src="${BASE}img/logo.svg" alt="" width="30" height="30"><span>PaL<b>Math</b></span>` }),
      el('nav', { class: 'nav', html: links }), el('div', { class: 'nav-actions', html: who })));
    doc.body.prepend(bar);
    const tabs = [['home/', '학습', 'book'], ['exam/', '시험', 'edit'], ['review/', '복습', 'repeat'], ['streak/', '기록', 'chart']].map(([p, t, i]) => `<a href="${BASE + p}" class="${active === p ? 'on' : ''}">${icon(i, 22)}<span>${t}</span></a>`).join('') + `<a href="#" id="tabMore" class="${['book/', 'org/', 'curriculum-info/', 'about/'].includes(active) ? 'on' : ''}">${icon('grid', 22)}<span>더보기</span></a>`;
    doc.body.append(el('nav', { class: 'tabbar', 'aria-label': '주 메뉴', html: tabs }));
    const tm = $('#tabMore'); if (tm) tm.onclick = (e) => { e.preventDefault(); modal('더보기', el('div', { class: 'moregrid' }, MORE.map(([p, t, i]) => el('a', { class: 'more-it', href: BASE + p, html: `${icon(i, 22)}<span>${t}</span>` }))), [{ label: '닫기' }]); };
    const lo = $('#navLogout'); if (lo) lo.onclick = async () => { await PM.logout(); };
    const li = $('#navLogin'); if (li) li.onclick = () => PM.login();
    const so = $('#navStuOut'); if (so) so.onclick = () => { localStorage.removeItem('palmath:stu'); g.location.href = BASE + 'index.html'; };
    const sg = $('#navStu'); if (sg) sg.onclick = () => go('student/');
    if (!user && !stu) bar.after(el('div', { class: 'guest-banner' }, '게스트로 둘러보는 중이에요. 학습 기록은 이 기기에만 저장돼요. ', el('a', { href: '#', onclick: (e) => { e.preventDefault(); PM.login(); } }, 'PAL 로그인'), ' 또는 ', el('a', { href: '#', onclick: (e) => { e.preventDefault(); PM.signup(); } }, '회원가입'), '으로 이어서 공부할 수 있어요.'));
  }

  const PM = {
    BASE, $, $$, el, esc, go, url, typeset, toast, modal, icon, isM, coarse, answerInput, mathArea, user: null, guest: false, student: null,
    mount(node, ...kids) { node.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false)); return node; },
    pub(u) { return u ? { uid: u.uid, email: u.email || '', displayName: u.displayName || '', photoURL: u.photoURL || '' } : null; },
    async boot(opts) {
      opts = opts || {};
      const ready = new Promise((res) => { if (g.palAuth) res(true); else { g.addEventListener('pal-firebase-ready', () => res(true), { once: true }); setTimeout(() => res(false), 5000); } });
      const ok = await ready;
      await new Promise((res) => { if (g.palDb || g.__palDbMock) return res(); g.addEventListener('palmath-db-ready', res, { once: true }); setTimeout(res, 3000); });
      let user = null;
      if (ok && g.palAuth) {
        user = await new Promise((res) => { let done = false; const t = setTimeout(() => { if (!done) { done = true; res(g.palAuth.currentUser()); } }, 4500); g.palAuth.onAuthStateChanged((u) => { if (done) return; done = true; clearTimeout(t); res(u); }); });
        if (!user && !studentSession()) { user = await new Promise((res) => { const t = setTimeout(() => res(null), 1800); g.addEventListener('pal-sso-signed-in', () => { clearTimeout(t); res(g.palAuth.currentUser()); }, { once: true }); }); }
      }
      PM.user = PM.pub(user);
      PM.student = !PM.user ? studentSession() : null;
      PM.guest = !PM.user && !PM.student && localStorage.getItem('palmath:guest') === '1';
      if (!PM.user && !PM.student && !PM.guest && opts.require !== false) { g.location.replace(BASE + 'index.html?next=' + encodeURIComponent(g.location.pathname.replace(BASE.replace(g.location.origin, ''), '') + g.location.search)); return null; }
      await PAL.store.init(PM.user ? PM.user.uid : PM.student ? 'stu:' + PM.student.sh : 'guest');
      if (PM.user) { const pr = PAL.store.get().profile; if (!pr.name && PM.user.displayName) PAL.store.setProfile({ name: PM.user.displayName }); }
      if (opts.nav !== false) renderNav(opts.active);
      if (g.palAuth && PM.user) g.palAuth.onAuthStateChanged((u) => { if (!u && PM.user) g.location.reload(); });
      if (opts.tour !== false && !localStorage.getItem('palmath:toured') && opts.nav !== false) setTimeout(() => PM.tour(), 700);
      return PM.user || PM.student || { guest: true };
    },
    async login(next) {
      PM.event('login-start');
      if (!g.PalSSO) { modal('PAL 통합 로그인', '지금은 통합 로그인을 불러오지 못했어요. 인터넷 연결을 확인하거나 게스트로 먼저 둘러보세요.'); return null; }
      try { const r = await g.PalSSO.login({ popup: true, redirect: next || BASE + 'home/', service: 'palmath' }); if (r && r.user) { localStorage.removeItem('palmath:guest'); PM.event('login-done'); g.location.href = next || BASE + 'home/'; } return r; }
      catch (e) { toast('로그인에 실패했어요. 다시 시도해 주세요.', 'err'); return null; }
    },
    /** 회원가입은 PAL 통합 가입 화면에서 해요 */
    signup() { PM.event('signup-start'); const hub = g.PalSSO && g.PalSSO.hub ? g.PalSSO.hub : g.location.origin; g.location.href = hub + '/signup?redirect=' + encodeURIComponent(BASE + 'home/'); },
    async logout() { localStorage.removeItem('palmath:guest'); try { if (g.PalSSO) { await g.PalSSO.logout({ page: true, redirect: BASE + 'index.html', service: 'palmath' }); return; } } catch (e) {} g.location.href = BASE + 'index.html'; },
    startGuest() { localStorage.setItem('palmath:guest', '1'); PM.event('guest-start'); g.location.href = BASE + 'home/'; },
    event: (n) => { try { if (g.PalAnalytics) g.PalAnalytics.event(n); } catch (e) {} },
    /** 처음 오면 보여 주는 둘러보기 */
    tour(force) {
      const steps = [
        ['book', '학습', '단원을 고르면 개념 → 예제 → 확인 퀴즈 → 연습 순서로 공부해요. 난이도는 실력에 맞게 자동으로 바뀌어요.', 'home/'],
        ['edit', '시험', '여러 학기·단원·개념을 골라 문항 수·난이도·유형·배점까지 직접 정해 시험지를 만들어요. 시험 코드로 같은 시험을 함께 칠 수 있어요.', 'exam/'],
        ['repeat', '복습·오답', '틀린 문제는 오답노트에 모이고, 단원마다 1·3·7·14·30일 뒤 복습 일정이 잡혀요.', 'review/'],
        ['users', '단체 (PAL 아카데미)', '학교·학원·기관의 학급·학생 계정·과제·성적 관리는 PAL 아카데미에서 해요. 같은 PAL 계정으로 바로 이어져요.', 'org/'],
        ['file', '교재', '단원 개념과 문제를 교재로 묶어 교사용·학생용 PDF로 인쇄해요.', 'book/'],
        ['info', '더 알아보기', '기능 소개 페이지에서 시험지 QR·OMR, 단체 기능, 자료 기부까지 자세히 볼 수 있어요.', 'about/']
      ];
      let i = 0;
      const show = () => {
        const [ic, t, d, to] = steps[i];
        $$('.nav a, .tabbar a').forEach((a) => a.classList.remove('tour-hl')); const hit = $$(`.nav a[href$="${to}"], .tabbar a[href$="${to}"]`); hit.forEach((a) => a.classList.add('tour-hl'));
        const m = modal(`둘러보기 ${i + 1} / ${steps.length}`, el('div', { class: 'tour' }, el('div', { class: 'tour-ic', html: icon(ic, 30) }), el('h4', {}, t), el('p', {}, d)),
          [{ label: '건너뛰기', onclick: () => { localStorage.setItem('palmath:toured', '1'); $$('.tour-hl').forEach((a) => a.classList.remove('tour-hl')); } }].concat(i > 0 ? [{ label: '이전', onclick: () => { i--; setTimeout(show, 0); } }] : []).concat([{ label: i === steps.length - 1 ? '시작하기' : '다음', primary: true, onclick: () => { if (i === steps.length - 1) { localStorage.setItem('palmath:toured', '1'); $$('.tour-hl').forEach((a) => a.classList.remove('tour-hl')); } else { i++; setTimeout(show, 0); } } }]), { sticky: true });
      };
      show();
    }
  };

  /* ---------- 공통 문제 카드 ---------- */
  const CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
  PM.CIRC = CIRC;
  PM.questionCard = function (q, opts) {
    opts = opts || {};
    const name = 'q' + Math.random().toString(36).slice(2, 7);
    const card = el('article', { class: 'qcard' });
    const tierName = ['', '기본', '표준', '심화', '최상', '킬러'][q.tier || q.diff] || '표준';
    card.append(el('div', { class: 'qmeta' }, opts.number ? el('span', { class: 'qnum' }, opts.number) : null, el('span', { class: 'pill d' + Math.min(q.tier || q.diff || 2, 5) }, tierName), q.kind === 'multi' ? el('span', { class: 'pill multi' }, '정답 모두 고르기') : null, q.kind === 'essay' ? el('span', { class: 'pill essay' }, '서술형') : null, opts.points ? el('span', { class: 'pts' }, `[${opts.points}점]`) : null), el('div', { class: 'qstem', html: q.stem }));
    if (q.figure) card.append(el('div', { class: 'qfig', html: q.figure }));
    let input, ain = null;
    if (q.kind === 'choice' || q.kind === 'multi') {
      const multi = q.kind === 'multi';
      input = el('div', { class: 'choices', role: multi ? 'group' : 'radiogroup' }, q.choices.map((c, i) => el('label', { class: 'choice' }, el('input', { type: multi ? 'checkbox' : 'radio', name, value: i }), el('span', { class: 'mark' }, CIRC[i]), el('span', { class: 'ctext', html: c }))));
    } else if (q.kind === 'essay') { input = mathArea(); }
    else { ain = answerInput(q); input = el('div', { class: 'short' }, el('label', {}, '정답'), ain); }
    card.append(input);
    card.read = () => {
      if (q.kind === 'choice') { const c = $('input:checked', input); return c ? Number(c.value) : null; }
      if (q.kind === 'multi') return $$('input:checked', input).map((c) => Number(c.value));
      if (q.kind === 'essay') return $('textarea', input).value.trim();
      return ain.read();
    };
    /** 풀던 답을 저장했다가 되돌릴 수 있게: write(값) = read() 와 같은 모양의 값을 입력칸에 채워요, onChange(콜백) = 입력이 바뀔 때마다 호출 */
    card.write = (v) => {
      if (v === null || v === undefined) return;
      if (q.kind === 'choice') { const c = $$('input', input)[Number(v)]; if (c) c.checked = true; }
      else if (q.kind === 'multi') { const set = new Set((v || []).map(Number)); $$('input', input).forEach((c, i) => { c.checked = set.has(i); }); }
      else if (q.kind === 'essay') { $('textarea', input).value = String(v); }
      else if (ain && typeof ain.set === 'function') ain.set(String(v));
    };
    card.onChange = (cb) => { card.addEventListener('input', cb); card.addEventListener('change', cb); };
    card.locked = false;
    const fb = el('div', { class: 'feedback', hidden: true }); card.append(fb);
    card.reveal = (resp, ok, extra) => {
      card.locked = true; card.classList.add(ok === null ? 'neutral' : ok ? 'ok' : 'bad');
      $$('input, textarea', input).forEach((i) => (i.disabled = true));
      if (q.kind === 'choice') $$('.choice', input).forEach((lab, i) => { if (i === q.correct) lab.classList.add('is-correct'); else if (i === resp && !ok) lab.classList.add('is-wrong'); });
      if (q.kind === 'multi') $$('.choice', input).forEach((lab, i) => { if (q.correctSet.includes(i)) lab.classList.add('is-correct'); else if ((resp || []).includes(i)) lab.classList.add('is-wrong'); });
      const head = ok === null ? '모범 답안' : ok ? '정답입니다' : '오답입니다';
      const ans = q.kind === 'choice' ? CIRC[q.correct] + ' ' + q.choices[q.correct] : q.kind === 'multi' ? q.correctSet.map((i) => CIRC[i]).join(', ') : q.answerText;
      fb.hidden = false;
      fb.innerHTML = `<div class="fb-head">${ok === null ? icon('file', 18) : ok ? icon('check', 18) : icon('x', 18)} <span>${head}</span>${ok ? '' : `<span class="fb-ans">정답: ${ans}</span>`}${extra ? `<span class="fb-xp">${extra}</span>` : ''}</div><details class="fb-sol" ${opts.openSol === false ? '' : 'open'}><summary>해설 보기</summary>${PAL.engine.solutionHtml(q)}</details>`;
      typeset(fb);
    };
    return card;
  };

  /** 시험지·교재 워터마크: "PALMath" 고정 + 파비콘 로고 SVG. 진하고 크고 촘촘하게 타일링(인쇄 시 모든 쪽에 반복). */
  let wmN = 0;
  PM.watermark = function () {
    const id = 'wmp' + (++wmN);
    const w = document.createElement('div');
    w.className = 'wm';
    w.setAttribute('aria-hidden', 'true');
    w.innerHTML = '<svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7C5CFC"/><stop offset="1" stop-color="#4B2FC9"/></linearGradient>' +
      '<pattern id="' + id + '" width="250" height="130" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">' +
      '<g opacity=".24"><rect x="8" y="30" width="44" height="44" rx="11" fill="url(#' + id + 'g)"/><path d="M16 64 L30 38 L44 64 Z" fill="none" stroke="#fff" stroke-width="3.2" stroke-linejoin="round"/><circle cx="42" cy="44" r="5" fill="#F3C6E8"/><path d="M16 67h28" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></g>' +
      '<text x="60" y="66" font-family="Pretendard,sans-serif" font-size="42" font-weight="900" fill="#5B3DF5" fill-opacity=".22">PALMath</text></pattern></defs>' +
      '<rect width="100%" height="100%" fill="url(#' + id + ')"/></svg>';
    return w;
  };
  /** "Tests Engines Powered By Cutting-Edge Smart PALMathBank" ↔ "최첨단 Smart PALMathBank 기반 시험 엔진" 을 번갈아 보여 주는 모션 SVG 배지 */
  let bbN = 0;
  PM.bankBadge = function (cls) {
    const id = 'bbg' + (++bbN);
    const svg = `<svg class="bb" viewBox="0 0 470 40" role="img" aria-label="Tests Engines Powered By Cutting-Edge Smart PALMathBank. 최첨단 Smart PALMathBank 기반 시험 엔진"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5B3FD9"/><stop offset="1" stop-color="#2FA67E"/></linearGradient></defs><rect class="bb-bg" x="0.5" y="0.5" width="469" height="39" rx="19.5" fill="none" stroke="url(#${id})"/><circle class="bb-dot" cx="21" cy="20" r="4" fill="#2FA67E"/><circle class="bb-ring" cx="21" cy="20" r="4" fill="none" stroke="#2FA67E"/><g class="bb-en"><text x="38" y="25" class="bb-t">Tests Engines Powered By <tspan class="bb-hl" fill="url(#${id})">Cutting-Edge Smart PALMathBank</tspan></text></g><g class="bb-ko"><text x="38" y="25" class="bb-t"><tspan class="bb-hl" fill="url(#${id})">최첨단 Smart PALMathBank</tspan> 기반 시험 엔진</text></g></svg>`;
    return el('div', { class: 'bank-badge ' + (cls || ''), html: svg });
  };
  PM.iconNames = g.PM && g.PM.iconNames;
  g.PM = PM;
})(typeof window !== 'undefined' ? window : globalThis);

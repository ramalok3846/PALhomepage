/* PaLMath app shell: 로그인 확인(PAL SSO) · 상단 내비 · 수식 렌더링 · 공통 UI 도우미 */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const doc = g.document;
  const script = doc.currentScript;
  // 서비스 루트(…/palmath/ 또는 /) — js/app.js 의 한 단계 위. 어디에 올려도(예: 홈페이지의 /palmath/ 폴더) 링크가 깨지지 않아요.
  const BASE = new URL('..', script.src).href;
  const host = g.location.hostname;
  // 홈페이지의 /palmath/ 폴더로 서비스되므로 같은 주소의 PAL 통합 로그인(/js/pal-sso.js)을 그대로 써요.
  const ssoCapable = true;

  // 홈페이지가 폰은 m 주소, PC는 www 주소로 자동 연결해 줘요(scripts/router.src.js). 같은 파일을 두 주소에서 쓰고, m 주소에서는 하단 탭 바 화면으로 보여요.
  const isM = /^m\./.test(host) || host === 'mpalhomepage.vercel.app';
  if (isM) doc.documentElement.classList.add('is-m');
  const $ = (s, r) => (r || doc).querySelector(s);
  const $$ = (s, r) => Array.from((r || doc).querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, attrs, ...kids) => {
    const n = doc.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (v === null || v === undefined || v === false) return; if (k === 'class') n.className = v; else if (k === 'html') n.innerHTML = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); });
    kids.flat().forEach((c) => { if (c === null || c === undefined || c === false) return; n.append(c.nodeType ? c : doc.createTextNode(c)); });
    return n;
  };
  const go = (path) => { g.location.href = BASE + path; };
  const url = (path, params) => BASE + path + (params ? '?' + new URLSearchParams(params).toString() : '');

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
  function modal(title, body, actions) {
    const back = el('div', { class: 'modal-back', onclick: (e) => { if (e.target === back) close(); } });
    const box = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      el('h3', {}, title), el('div', { class: 'modal-body' }, body), el('div', { class: 'modal-actions' }, (actions || [{ label: '닫기', primary: true }]).map((a) => el('button', { class: 'btn ' + (a.primary ? 'btn-primary' : 'btn-ghost'), onclick: async () => { if (a.onclick) { const r = await a.onclick(); if (r === false) return; } close(); } }, a.label))));
    back.append(box); doc.body.append(back);
    const close = () => back.remove();
    typeset(box);
    return { close, box };
  }

  /* ---------- 라고(마스코트) ---------- */
  const RAGO = (mood) => BASE + 'images/rago_' + mood + '.png';
  const RAGO_LINES = {
    studying: ['천천히 읽어 보자!', '같이 공부해 볼까?'], happy: ['잘했어!', '좋아, 이 느낌이야!'], thumbsup: ['완벽해!', '대단한걸?'],
    angry: ['아쉽다, 다시 한번!', '괜찮아, 틀린 문제가 실력이 돼!'], crying: ['힘내! 해설을 같이 보자.', '실수는 누구나 해.'], reading: ['개념을 꼼꼼히 읽어 봐요.'], sleeping: ['오늘도 한 문제만 풀어 볼래?']
  };
  const ragoSay = (mood) => { const a = RAGO_LINES[mood] || RAGO_LINES.happy; return a[Math.floor(Math.random() * a.length)]; };

  /* ---------- 상단 내비 ---------- */
  const NAV = [['home/', '학습', '📚'], ['exam/', '시험', '📝'], ['review/', '복습·오답', '🔁'], ['streak/', '기록', '📈'], ['curriculum-info/', '교육과정', '🗺']];
  function renderNav(active) {
    const user = PM.user;
    const links = NAV.map(([p, t]) => `<a href="${BASE + p}" class="${active === p ? 'on' : ''}">${t}</a>`).join('');
    const tabs = NAV.map(([p, t, e]) => `<a href="${BASE + p}" class="${active === p ? 'on' : ''}"><i>${e}</i><span>${t.replace('복습·오답', '복습')}</span></a>`).join('');
    const who = user
      ? `<span class="chip" title="${esc(user.email || '')}">${user.photoURL ? `<img src="${esc(user.photoURL)}" alt="" referrerpolicy="no-referrer">` : '👤'} ${esc(user.displayName || (user.email || '').split('@')[0] || '학생')}</span><button class="btn btn-ghost btn-sm" id="navLogout">로그아웃</button>`
      : `<span class="chip chip-guest">게스트</span><button class="btn btn-primary btn-sm" id="navLogin">PAL 로그인</button>`;
    const bar = el('header', { class: 'topbar' }, el('div', { class: 'topbar-in' },
      el('a', { href: BASE + 'home/', class: 'brand', html: `<img src="${RAGO('happy')}" alt="" width="34" height="34"><span>PaL<b>Math</b></span>` }),
      el('nav', { class: 'nav', html: links }),
      el('div', { class: 'nav-actions', html: who })));
    doc.body.prepend(bar);
    doc.body.append(el('nav', { class: 'tabbar', 'aria-label': '주 메뉴', html: tabs }));
    const lo = $('#navLogout'); if (lo) lo.onclick = async () => { await PM.logout(); };
    const li = $('#navLogin'); if (li) li.onclick = () => PM.login();
    if (!user) {
      const b = el('div', { class: 'guest-banner' }, '게스트 모드 — 학습 기록은 이 기기에만 저장돼요. ', el('a', { href: '#', onclick: (e) => { e.preventDefault(); PM.login(); } }, 'PAL 계정으로 로그인'), '하면 어디서든 이어서 공부할 수 있어요.');
      bar.after(b);
    }
  }

  /* ---------- 인증 ---------- */
  const PM = {
    BASE, $, $$, el, esc, go, url, typeset, toast, modal, mount(node, ...kids) { node.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false)); return node; }, RAGO, ragoSay, ssoCapable, user: null, guest: false,
    pub(u) { return u ? { uid: u.uid, email: u.email || '', displayName: u.displayName || '', photoURL: u.photoURL || '' } : null; },
    /** 로그인 상태를 확인하고 store 를 준비해요. opts.require=false 이면 로그인 없이도 통과(랜딩 등) */
    async boot(opts) {
      opts = opts || {};
      const ready = new Promise((res) => { if (g.palAuth) res(true); else { g.addEventListener('pal-firebase-ready', () => res(true), { once: true }); setTimeout(() => res(false), 5000); } });
      const ok = await ready;
      await new Promise((res) => { if (g.palDb || g.__palDbMock) return res(); g.addEventListener('palmath-db-ready', res, { once: true }); setTimeout(res, 3000); });
      let user = null;
      if (ok && g.palAuth) {
        user = await new Promise((res) => { let done = false; const t = setTimeout(() => { if (!done) { done = true; res(g.palAuth.currentUser()); } }, 4500); g.palAuth.onAuthStateChanged((u) => { if (done) return; done = true; clearTimeout(t); res(u); }); });
        // 통합 로그인이 다른 주소에서 이어받기 중일 수 있어 잠깐 더 기다려요
        if (!user && ssoCapable) { user = await new Promise((res) => { const t = setTimeout(() => res(null), 1800); g.addEventListener('pal-sso-signed-in', () => { clearTimeout(t); res(g.palAuth.currentUser()); }, { once: true }); }); }
      }
      PM.user = PM.pub(user);
      PM.guest = !PM.user && localStorage.getItem('palmath:guest') === '1';
      if (!PM.user && !PM.guest && opts.require !== false) { g.location.replace(BASE + 'index.html?next=' + encodeURIComponent(g.location.pathname.replace(BASE.replace(g.location.origin, ''), '') + g.location.search)); return null; }
      await PAL.store.init(PM.user ? PM.user.uid : 'guest');
      if (PM.user) { const pr = PAL.store.get().profile; if (!pr.name && PM.user.displayName) PAL.store.setProfile({ name: PM.user.displayName }); }
      if (opts.nav !== false) renderNav(opts.active);
      if (g.PalAnalytics && PM.user) { /* uid 는 pal-analytics 가 자동 첨부 */ }
      // 다른 탭·주소에서 로그아웃하면 이 화면도 게스트 상태로
      if (g.palAuth && PM.user) g.palAuth.onAuthStateChanged((u) => { if (!u && PM.user) g.location.reload(); });
      return PM.user || { guest: true };
    },
    async login(next) {
      PalAnalyticsEvent('login-start');
      if (!ssoCapable || !g.PalSSO) { modal('PAL 통합 로그인', '지금은 통합 로그인을 불러오지 못했어요. 인터넷 연결을 확인하거나 게스트로 먼저 체험해 보세요.'); return null; }
      try {
        const r = await g.PalSSO.login({ popup: true, redirect: next || BASE + 'home/', service: 'palmath' });
        if (r && r.user) { localStorage.removeItem('palmath:guest'); PalAnalyticsEvent('login-done'); g.location.href = next || BASE + 'home/'; }
        return r;
      } catch (e) { toast('로그인에 실패했어요. 다시 시도해 주세요.', 'err'); return null; }
    },
    async logout() { try { if (g.PalSSO) await g.PalSSO.logout(); } catch (e) {} localStorage.removeItem('palmath:guest'); g.location.href = BASE + 'index.html'; },
    startGuest() { localStorage.setItem('palmath:guest', '1'); PalAnalyticsEvent('guest-start'); g.location.href = BASE + 'home/'; },
    event: (n) => PalAnalyticsEvent(n)
  };
  function PalAnalyticsEvent(n) { try { if (g.PalAnalytics) g.PalAnalytics.event(n); } catch (e) {} }

  /* ---------- 공통 문제 렌더링 ---------- */
  /** 문제 한 개를 카드 DOM으로. opts: {number, onAnswer(resp) -> void} */
  PM.questionCard = function (q, opts) {
    opts = opts || {};
    const name = 'q' + Math.random().toString(36).slice(2, 7);
    const card = el('article', { class: 'qcard' });
    const badge = el('div', { class: 'qmeta' },
      opts.number ? el('span', { class: 'qnum' }, opts.number) : null,
      el('span', { class: 'pill d' + q.diff }, ['', '기본', '표준', '심화'][q.diff] || '표준'),
      q.kind === 'multi' ? el('span', { class: 'pill multi' }, '정답 모두 고르기') : null);
    const stem = el('div', { class: 'qstem', html: q.stem });
    card.append(badge, stem);
    if (q.figure) card.append(el('div', { class: 'qfig', html: q.figure }));
    let input;
    if (q.kind === 'choice') {
      input = el('div', { class: 'choices', role: 'radiogroup' }, q.choices.map((c, i) => el('label', { class: 'choice' }, el('input', { type: 'radio', name, value: i }), el('span', { class: 'mark' }, '①②③④⑤⑥'[i]), el('span', { class: 'ctext', html: c }))));
    } else if (q.kind === 'multi') {
      input = el('div', { class: 'choices' }, q.choices.map((c, i) => el('label', { class: 'choice' }, el('input', { type: 'checkbox', name, value: i }), el('span', { class: 'mark' }, '①②③④⑤⑥⑦'[i]), el('span', { class: 'ctext', html: c }))));
    } else {
      input = el('div', { class: 'short' }, el('label', {}, '정답'), el('input', { type: 'text', inputmode: 'text', autocomplete: 'off', placeholder: q.placeholder || '정답 입력', class: 'short-in', 'aria-label': '정답 입력' }), q.unit ? el('span', { class: 'unit', html: q.unit.replace(/²/g, '²') }) : null);
    }
    card.append(input);
    const read = () => {
      if (q.kind === 'choice') { const c = $('input:checked', input); return c ? Number(c.value) : null; }
      if (q.kind === 'multi') return $$('input:checked', input).map((c) => Number(c.value));
      return $('input', input).value.trim();
    };
    const fb = el('div', { class: 'feedback', hidden: true });
    card.append(fb);
    card.read = read; card.locked = false;
    card.reveal = (resp, ok, extra) => {
      card.locked = true; card.classList.add(ok ? 'ok' : 'bad');
      $$('input', input).forEach((i) => (i.disabled = true));
      if (q.kind === 'choice') $$('.choice', input).forEach((lab, i) => { if (i === q.correct) lab.classList.add('is-correct'); else if (i === resp && !ok) lab.classList.add('is-wrong'); });
      if (q.kind === 'multi') $$('.choice', input).forEach((lab, i) => { if (q.correctSet.includes(i)) lab.classList.add('is-correct'); else if ((resp || []).includes(i)) lab.classList.add('is-wrong'); });
      const steps = q.solution.map((s, i) => `<li>${s}</li>`).join('');
      fb.hidden = false;
      fb.innerHTML = `<div class="fb-head">${ok ? '✅ 정답이에요!' : '❌ 아쉬워요'} ${ok ? '' : `<span class="fb-ans">정답: ${q.kind === 'choice' ? '①②③④⑤⑥'[q.correct] + ' ' + q.choices[q.correct] : q.kind === 'multi' ? q.correctSet.map((i) => '①②③④⑤⑥⑦'[i]).join(', ') : q.answerText}</span>`}${extra ? `<span class="fb-xp">${extra}</span>` : ''}</div><div class="fb-sol"><b>풀이</b><ol>${steps}</ol></div>`;
      typeset(fb);
    };
    return card;
  };

  g.PM = PM;
})(typeof window !== 'undefined' ? window : globalThis);

/* PALEnglish app shell: 로그인 확인(PAL SSO) · 내비 · 공통 UI · 문제 카드 · 연습 진행기 */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const doc = g.document;
  const BASE = new URL('..', doc.currentScript.src).href;   // 서비스 루트(…/edu-palbank/english/)
  const host = g.location.hostname;
  if (/^m\./.test(host) || host === 'mpalhomepage.vercel.app') doc.documentElement.classList.add('is-m');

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
  const baseIcon = g.PM && g.PM.icon;                       // icons.js 가 먼저 올려 둔 아이콘 함수(아래에서 g.PM 을 덮어쓰기 전에 잡아 둬요)
  const icon = (n, s) => (baseIcon ? baseIcon(n, s) : '');
  const studentless = () => null;

  function toast(msg, kind) {
    let box = $('#toasts'); if (!box) { box = el('div', { id: 'toasts', 'aria-live': 'polite' }); doc.body.append(box); }
    const t = el('div', { class: 'toast ' + (kind || '') }, msg); box.append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2600);
  }
  function modal(title, body, actions) {
    const back = el('div', { class: 'modal-back', onclick: (e) => { if (e.target === back) close(); } });
    const box = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      el('h3', {}, title), el('div', { class: 'modal-body' }, body),
      el('div', { class: 'modal-actions' }, (actions || [{ label: '닫기', primary: true }]).map((a) => el('button', { class: 'btn ' + (a.primary ? 'btn-primary' : 'btn-ghost'), onclick: async () => { if (a.onclick) { const r = await a.onclick(); if (r === false) return; } close(); } }, a.label))));
    back.append(box); doc.body.append(back);
    const close = () => back.remove();
    return { close, box };
  }

  /** 영어 발음 듣기(브라우저 음성합성). 지원하지 않으면 안내만 해요. */
  function speak(text) {
    const s = g.speechSynthesis;
    if (!s || !g.SpeechSynthesisUtterance) { toast('이 브라우저는 발음 듣기를 지원하지 않아요', 'err'); return; }
    s.cancel();
    const u = new g.SpeechSynthesisUtterance(String(text)); u.lang = 'en-US'; u.rate = 0.9;
    const v = s.getVoices().find((x) => /^en[-_]US/i.test(x.lang)) || s.getVoices().find((x) => /^en/i.test(x.lang));
    if (v) u.voice = v;
    s.speak(u);
  }
  const speakBtn = (text, label) => el('button', { type: 'button', class: 'spk', 'aria-label': (label || '발음 듣기'), title: '발음 듣기', onclick: (e) => { e.preventDefault(); e.stopPropagation(); speak(text); }, html: icon('play', 16) });

  /* ---------- 라우팅·인증 ---------- */
  const NAV = [['home/', '학습', 'book'], ['bank/', '문제은행', 'file'], ['words/', '단어장', 'layers'], ['review/', '복습·오답', 'repeat'], ['streak/', '기록', 'chart']];
  /** 단체(학급·학생·과제)는 PAL 아카데미가 맡아요 · 문제 기부는 PAL Edu 공통 기부함(검증소가 확인해 결과를 알려 줘요) */
  const hubUrl = () => (g.PalSSO && g.PalSSO.hub) || g.location.origin;
  const EXT = [[() => hubUrl() + '/palacademy/', '단체(아카데미)'], [() => '/paledu/donate/?subject=english', '문제 기부']];

  function renderNav(active) {
    const user = PM.user;
    const links = NAV.map(([p, t]) => `<a href="${BASE + p}" class="${active === p ? 'on' : ''}">${t}</a>`).join('') + EXT.map(([f, t]) => `<a href="${f()}">${t}</a>`).join('');
    const who = user
      ? `<span class="chip" title="${esc(user.email || '')}">${user.photoURL ? `<img src="${esc(user.photoURL)}" alt="" referrerpolicy="no-referrer">` : icon('user', 16)} ${esc(user.displayName || (user.email || '').split('@')[0] || '회원')}</span><button class="btn btn-ghost btn-sm" id="navLogout">로그아웃</button>`
      : `<button class="btn btn-primary btn-sm" id="navLogin">PAL 로그인</button>`;
    const bar = el('header', { class: 'topbar' }, el('div', { class: 'topbar-in' },
      el('a', { href: BASE + 'home/', class: 'brand', html: `<img src="${BASE}img/logo.svg" alt="" width="30" height="30"><span>PAL<b>English</b></span>` }),
      el('nav', { class: 'nav', html: links }), el('div', { class: 'nav-actions', html: who })));
    doc.body.prepend(bar);
    const tabs = NAV.map(([p, t, i]) => `<a href="${BASE + p}" class="${active === p ? 'on' : ''}">${icon(i, 22)}<span>${t}</span></a>`).join('');
    doc.body.append(el('nav', { class: 'tabbar', 'aria-label': '주 메뉴', html: tabs }));
    const lo = $('#navLogout'); if (lo) lo.onclick = async () => { await PM.logout(); };
    const li = $('#navLogin'); if (li) li.onclick = () => PM.login();
    if (!user) bar.after(el('div', { class: 'guest-banner' }, '게스트로 둘러보는 중이에요. 학습 기록은 이 기기에만 저장돼요. ', el('a', { href: '#', onclick: (e) => { e.preventDefault(); PM.login(); } }, 'PAL 로그인'), ' 또는 ', el('a', { href: '#', onclick: (e) => { e.preventDefault(); PM.signup(); } }, '회원가입'), '으로 이어서 공부할 수 있어요.'));
  }

  const PM = {
    BASE, $, $$, el, esc, go, url, toast, modal, icon, speak, speakBtn, user: null, guest: false, student: studentless(),
    pub(u) { return u ? { uid: u.uid, email: u.email || '', displayName: u.displayName || '', photoURL: u.photoURL || '' } : null; },
    async boot(opts) {
      opts = opts || {};
      const ready = new Promise((res) => { if (g.palAuth) res(true); else { g.addEventListener('pal-firebase-ready', () => res(true), { once: true }); setTimeout(() => res(false), 5000); } });
      const ok = await ready;
      await new Promise((res) => { if (g.palDb || g.__palDbMock) return res(); g.addEventListener('edupalbank-english-db-ready', res, { once: true }); setTimeout(res, 3000); });
      let user = null;
      if (ok && g.palAuth) {
        user = await new Promise((res) => { let done = false; const t = setTimeout(() => { if (!done) { done = true; res(g.palAuth.currentUser()); } }, 4500); g.palAuth.onAuthStateChanged((u) => { if (done) return; done = true; clearTimeout(t); res(u); }); });
        if (!user) { user = await new Promise((res) => { const t = setTimeout(() => res(null), 1800); g.addEventListener('pal-sso-signed-in', () => { clearTimeout(t); res(g.palAuth.currentUser()); }, { once: true }); }); }
      }
      PM.user = PM.pub(user);
      PM.guest = !PM.user && localStorage.getItem('edupalbank-en:guest') === '1';
      if (!PM.user && !PM.guest && opts.require !== false) { g.location.replace(BASE + 'index.html?next=' + encodeURIComponent(g.location.pathname.replace(BASE.replace(g.location.origin, ''), '') + g.location.search)); return null; }
      await PAL.store.init(PM.user ? PM.user.uid : 'guest');
      if (PM.user) { const pr = PAL.store.get().profile; if (!pr.name && PM.user.displayName) PAL.store.setProfile({ name: PM.user.displayName }); }
      if (opts.nav !== false) renderNav(opts.active);
      if (g.palAuth && PM.user) g.palAuth.onAuthStateChanged((u) => { if (!u && PM.user) g.location.reload(); });
      return PM.user || { guest: true };
    },
    async login(next) {
      PM.event('login-start');
      if (!g.PalSSO) { modal('PAL 통합 로그인', '지금은 통합 로그인을 불러오지 못했어요. 인터넷 연결을 확인하거나 게스트로 먼저 둘러보세요.'); return null; }
      try { const r = await g.PalSSO.login({ popup: true, redirect: next || BASE + 'home/', service: 'edu-palbank' }); if (r && r.user) { localStorage.removeItem('edupalbank-en:guest'); PM.event('login-done'); g.location.href = next || BASE + 'home/'; } return r; }
      catch (e) { toast('로그인에 실패했어요. 다시 시도해 주세요.', 'err'); return null; }
    },
    /** 회원가입은 PAL 통합 가입 화면에서 해요 */
    signup() { PM.event('signup-start'); const hub = g.PalSSO && g.PalSSO.hub ? g.PalSSO.hub : g.location.origin; g.location.href = hub + '/signup?redirect=' + encodeURIComponent(BASE + 'home/'); },
    async logout() { localStorage.removeItem('edupalbank-en:guest'); try { if (g.PalSSO) { await g.PalSSO.logout({ page: true, redirect: BASE + 'index.html', service: 'edu-palbank' }); return; } } catch (e) {} g.location.href = BASE + 'index.html'; },
    startGuest() { localStorage.setItem('edupalbank-en:guest', '1'); PM.event('guest-start'); g.location.href = BASE + 'home/'; },
    event: (n) => { try { if (g.PalAnalytics) g.PalAnalytics.event(n); } catch (e) {} }
  };

  /* ---------- 문제 카드 ---------- */
  const CIRC = ['①', '②', '③', '④', '⑤'];
  PM.CIRC = CIRC;
  PM.questionCard = function (q, opts) {
    opts = opts || {};
    const name = 'q' + Math.random().toString(36).slice(2, 7);
    const card = el('article', { class: 'qcard' });
    const tierName = ['', '기본', '표준', '심화'][q.diff] || '표준';
    card.append(el('div', { class: 'qmeta' }, opts.number ? el('span', { class: 'qnum' }, opts.number) : null, el('span', { class: 'pill d' + Math.min(q.diff || 2, 5) }, tierName), q.kind === 'short' ? el('span', { class: 'pill essay' }, '직접 쓰기') : null, q.auto ? el('span', { class: 'pill', title: '자동으로 만들어졌고 아직 Claude 검수 전이에요' }, '검수 전') : null));
    if (q.passage) card.append(el('div', { class: 'passage' }, q.passage));
    card.append(el('div', { class: 'qstem' }, q.speak ? speakBtn(q.speak) : null, q.stem));
    let input;
    if (q.kind === 'choice') {
      input = el('div', { class: 'choices', role: 'radiogroup' }, q.choices.map((c, i) => el('label', { class: 'choice' }, el('input', { type: 'radio', name, value: i }), el('span', { class: 'mark' }, CIRC[i]), el('span', { class: 'ctext' }, c))));
    } else {
      const inp = el('input', { type: 'text', class: 'short-in', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: q.placeholder || '영어로 쓰세요', 'aria-label': '정답 입력' });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && opts.onEnter) { e.preventDefault(); opts.onEnter(); } });
      input = el('div', { class: 'short' }, el('label', {}, '정답'), inp);
    }
    card.append(input);
    card.read = () => {
      if (q.kind === 'choice') { const c = $('input:checked', input); return c ? Number(c.value) : null; }
      return $('input', input).value.trim();
    };
    card.focusFirst = () => { if (q.kind === 'short') $('input', input).focus(); };
    const fb = el('div', { class: 'feedback', hidden: true }); card.append(fb);
    card.reveal = (resp, ok, extra) => {
      card.classList.add(ok ? 'ok' : 'bad');
      $$('input', input).forEach((i) => (i.disabled = true));
      if (q.kind === 'choice') $$('.choice', input).forEach((lab, i) => { if (i === q.correct || (q.also || []).includes(i)) lab.classList.add('is-correct'); else if (i === resp && !ok) lab.classList.add('is-wrong'); });
      fb.hidden = false;
      fb.replaceChildren(
        el('div', { class: 'fb-head' }, el('span', { html: ok ? icon('check', 18) : icon('x', 18) }), el('span', {}, ok ? '정답입니다' : '오답입니다'), ok ? null : el('span', { class: 'fb-ans' }, '정답: ' + q.answerText), extra ? el('span', { class: 'fb-xp' }, extra) : null),
        el('details', { class: 'fb-sol', open: true }, el('summary', {}, '해설 보기'), el('div', { class: 'sol-text' }, q.solution || '')));
    };
    return card;
  };

  /**
   * 연습 진행기: 문제를 한 개씩 풀고 → 결과(복습 단계)까지 보여 줘요.
   * unit: {id,title,level,type}, qs: 문제 목록, opts: { fromReview, onDone(res), retry() }
   */
  PM.runQuiz = function (root, unit, qs, opts) {
    opts = opts || {};
    const st = PAL.store;
    let i = 0, correct = 0, xp = 0;
    const results = [];
    function show() {
      const q = qs[i];
      const bar = el('div', { class: 'bar', style: 'margin-bottom:14px' }, el('i', { style: `width:${Math.round((i / qs.length) * 100)}%` }));
      const head = el('div', { class: 'row between', style: 'margin-bottom:6px' }, el('b', {}, `문제 ${i + 1} / ${qs.length}`), el('span', { class: 'pill' }, `정답 ${correct}`));
      let done = false;
      const check = () => {
        if (done) return; const r = card.read();
        if (r === null || r === '') return toast(q.kind === 'choice' ? '보기를 먼저 골라 주세요' : '답을 입력해 주세요');
        done = true;
        const ok = PAL.engine.check(q, r);
        if (ok) correct++;
        const res = st.recordAnswer(unit, q, ok, { mine: q.kind === 'choice' ? (q.choices[r] || '') : r, fromReview: !!opts.fromReview });
        xp += res.xp; results.push(ok);
        card.reveal(r, ok, '+' + res.xp + ' XP');
        btn.textContent = i === qs.length - 1 ? '결과 보기' : '다음 문제';
        btn.onclick = next;
      };
      const card = PM.questionCard(q, { number: i + 1, onEnter: () => (done ? next() : check()) });
      const btn = el('button', { class: 'btn btn-primary', style: 'margin-top:4px', onclick: check }, '정답 확인');
      root.replaceChildren(bar, head, card, btn);
      card.focusFirst();
    }
    function next() { i++; if (i >= qs.length) finish(); else { show(); root.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }
    function finish() {
      const r = opts.fromReview ? null : st.finishSession(unit, { correct, total: qs.length }); // 오답 복습은 단원 복습 단계를 바꾸지 않아요
      const pct = Math.round((correct / qs.length) * 100);
      root.replaceChildren(el('div', { class: 'card result' },
        el('h2', {}, pct === 100 ? '만점이에요!' : pct >= 80 ? '아주 잘했어요!' : pct >= 50 ? '좋아요, 조금만 더!' : '다시 도전해 봐요'),
        el('div', { class: 'big' }, `${correct} / ${qs.length}`),
        el('p', { class: 'muted' }, `획득 XP +${xp}` + (r ? ` · 복습 ${r.stage}/5단계` + (r.mastered ? ' · 단원 마스터!' : ` · 다음 복습 ${r.days}일 뒤`) : ' · 맞힌 문제는 오답노트에서 지워졌어요')),
        el('div', { class: 'row', style: 'justify-content:center;margin-top:14px' },
          el('button', { class: 'btn btn-primary', onclick: () => (opts.retry ? opts.retry() : g.location.reload()) }, '다시 풀기'),
          el('a', { class: 'btn btn-ghost', href: BASE + 'home/' }, '단원 목록'),
          el('a', { class: 'btn btn-ghost', href: BASE + 'review/' }, '오답노트'))));
      if (opts.onDone) opts.onDone({ correct, total: qs.length, stage: r });
    }
    show();
  };

  PM.iconNames = g.PM && g.PM.iconNames;
  g.PM = PM;
})(typeof window !== 'undefined' ? window : globalThis);

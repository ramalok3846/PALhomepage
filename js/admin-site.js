// 관리자 > 사이트 관리: 로고·파비콘 적용 방식, 연말 정리(/test) 페이지, 주소 이동, 연결된 서비스 카드 현황
// 저장 위치(모두 settings/ 아래 — 공개 읽기, 쓰기는 최고관리자만. 규칙 변경 없음)
//   settings/brand     { mode: 'schedule'|'new'|'old', at: 적용 시각(ms) }       → js/pal-brand.js
//   settings/yearend   { on, hide:{섹션id:true}, manifesto, redirect }          → js/yearend-cfg.js
//   settings/redirects { list:[{from,to,code,enabled,note}] }                  → middleware.js · worker/index.js (없는 주소일 때만)
export function init(ctx) {
  const { h, $, toast, askConfirm, P, audit, rtdb } = ctx;
  const { db, ref, get, set } = rtdb;
  const root = $('#site-root');
  const KST = 9 * 3600000;
  const toLocal = (ms) => new Date(ms + KST).toISOString().slice(0, 16); // KST 표기(datetime-local 값)
  const fromLocal = (v) => { const t = Date.parse(v + ':00Z'); return Number.isFinite(t) ? t - KST : 0; };
  const DEFAULT_AT = Date.UTC(2026, 11, 16, 8, 0, 0);
  let tab = 'brand';
  const tabs = [['brand', '로고·파비콘'], ['yearend', '연말 정리 페이지'], ['redirects', '주소 이동'], ['services', '서비스 카드 연결'], ['shield', '보호 설정'], ['backup', '홈 설정 백업·복구'], ['xmas', '크리스마스']];

  const section = (title, ...kids) => h('div', { class: 'ac-card', style: 'margin-bottom:14px;padding:16px' }, h('h3', { text: title, style: 'margin:0 0 10px' }), ...kids);
  const note = (t) => h('p', { class: 'ac-note', text: t });
  const btn = (label, fn, primary = true) => { const b = h('button', { type: 'button', class: 'btn btn-sm ' + (primary ? 'btn-primary' : 'btn-ghost'), text: label }); b.addEventListener('click', async () => { b.disabled = true; try { await fn(); } catch (e) { console.error(e); toast('처리하지 못했어요: ' + (e.message || e), 'err'); } b.disabled = false; }); return b; };
  const row = (...kids) => h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0' }, ...kids);
  const input = (attrs) => h('input', Object.assign({ type: 'text', class: 'ac-in' }, attrs));
  const read = async (path) => (await get(ref(db, path))).val();

  // ---------- 로고·파비콘 ----------
  async function viewBrand() {
    const cur = (await read('settings/brand')) || {};
    const mode = ['new', 'old'].includes(cur.mode) ? cur.mode : 'schedule';
    const at = typeof cur.at === 'number' && cur.at > 0 ? cur.at : DEFAULT_AT;
    const radios = [['schedule', '정한 시각에 자동으로 새 로고 (기본)'], ['new', '지금 바로 모두 새 로고'], ['old', '예전 로고 유지 (적용 보류)']].map(([v, t]) => {
      const r = h('input', { type: 'radio', name: 'brand-mode', value: v }); r.checked = v === mode;
      return h('label', { style: 'display:block;margin:6px 0' }, r, ' ' + t);
    });
    const when = input({ type: 'datetime-local', value: toLocal(at), 'aria-label': '새 로고 적용 시각(한국 시간)' });
    const state = (Date.now() >= (mode === 'new' ? 0 : mode === 'old' ? Infinity : at)) ? '지금은 새 로고가 적용돼 있어요.' : '지금은 예전 로고가 보여요.';
    const box = section('적용 방식', note(state + ' 방문자 화면은 최대 1~2분 안에 따라와요. 이미 열려 있는 화면은 새로고침해야 해요.'), ...radios, row(h('span', { text: '자동 적용 시각 (한국 시간)' }), when),
      row(btn('저장', async () => {
        const m = (radios.map((l) => l.firstChild).find((r) => r.checked) || {}).value || 'schedule';
        const t = fromLocal(when.value);
        if (m === 'schedule' && !t) return toast('적용 시각을 입력해 주세요.', 'err');
        if (!await askConfirm({ title: '로고 적용 방식을 저장할까요?', message: m === 'new' ? '모든 사이트가 곧바로 새 로고·파비콘으로 바뀌어요.' : m === 'old' ? '새 로고 적용이 멈추고 예전 로고로 보여요.' : '정한 시각부터 모든 사이트가 새 로고로 바뀌어요.', okText: '저장' })) return;
        await set(ref(db, 'settings/brand'), { mode: m, at: t || DEFAULT_AT, ts: Date.now() });
        audit('site.brand', 'brand', `${m} ${when.value}`); toast('저장했어요.'); load();
      })));
    const links = section('미리 보기 (이 탭에서만)', note('주소 뒤에 ?brand=new 또는 ?brand=old 를 붙이면 설정과 상관없이 확인할 수 있어요.'),
      row(...[['/', '홈'], ['/test', '연말 정리'], ['/pal_browser', 'PALbrowser'], ['/doraksil', '도락실'], ['/purpletalk', 'PurpleTalk']].flatMap(([u, t]) => [h('a', { href: u + '?brand=new', target: '_blank', rel: 'noopener', class: 'btn btn-ghost btn-sm', text: t + ' 새 로고' }), h('a', { href: u + '?brand=old', target: '_blank', rel: 'noopener', class: 'btn btn-ghost btn-sm', text: '예전' })])));
    const files = section('아이콘 파일', note('새 로고 원본은 /brand/ 폴더의 SVG예요. 서비스별 아이콘은 /brand/svc/<서비스>.svg 이고, 파비콘은 /favicon.svg 예요. 파일을 바꾸려면 저장소의 해당 파일을 교체해요.'),
      row(...[['/favicon.svg?v=20261217', '파비콘'], ['/brand/pal-logo.svg', '로고'], ['/brand/pal-mark.svg', '마크']].map(([u, t]) => h('a', { href: u, target: '_blank', rel: 'noopener', class: 'btn btn-ghost btn-sm', text: t + ' 열기' }))),
      row(...(window.PalConnected || []).filter((c) => c.image).map((c) => h('img', { src: c.image, alt: c.name, title: c.name, width: 36, height: 36, style: 'border-radius:8px' }))));
    return [box, links, files];
  }

  // ---------- 연말 정리(/test) ----------
  // 임시저장(settings/yearendDraft) → 미리보기 → 게시(settings/yearend). 방문자 화면은 게시본만 써요.
  const SECS = [['look-back', '지난 시간 요약 문단'], ['timeline', '월별 타임라인'], ['base', '서비스 기반 소개'], ['ahead', '2027 계획'], ['logo', '새 로고 안내'], ['all', '전체 서비스 목록'], ['contact', '마무리 · 문의']];
  const SEC_NAME = { 'tx-hero': '첫 화면', 'tx-manifesto': '요약', 'look-back': '요약', 'tx-numbers': '숫자', timeline: '타임라인', base: '기반 작업', 'tx-flip': '2026→2027', ahead: '2027 계획', logo: '새 로고 안내', all: '전체 서비스', contact: '마무리', 'tx-foot': '맨 아래' };
  let leavesMod = null;
  async function loadLeaves() {
    if (!window.PalYearendLeaves) await new Promise((ok, bad) => { const sc = document.createElement('script'); sc.src = '/js/yearend-leaves.js?v=20261216a'; sc.onload = ok; sc.onerror = () => bad(new Error('편집 도구를 불러오지 못했어요')); document.head.appendChild(sc); });
    if (!leavesMod) {
      const html = await (await fetch('/js/yearend-source.txt', { cache: 'no-store' })).text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      leavesMod = window.PalYearendLeaves.leaves(doc).map((l) => ({ i: l.i, text: l.text, sec: l.sec }));
    }
    return leavesMod;
  }
  async function viewYearend() {
    const live = (await read('settings/yearend')) || {};
    const dr = await read('settings/yearendDraft');
    const hasDraft = !!dr;
    const cur = dr || live;
    const leaves = await loadLeaves();
    const texts = Object.assign({}, cur.texts || {}); // { 번호: { o: 원래 글, t: 바꾼 글 } }
    const on = h('input', { type: 'checkbox' }); on.checked = cur.on !== false;
    const redirect = input({ value: cur.redirect || '/', placeholder: '/', 'aria-label': '꺼졌을 때 이동할 주소' });
    const alias = input({ value: cur.alias || '', placeholder: '예: /2026', 'aria-label': '추가 주소' });
    const hide = SECS.map(([id, t]) => { const c = h('input', { type: 'checkbox' }); c.checked = !!(cur.hide && cur.hide[id]); return [id, c, h('label', { style: 'display:block;margin:4px 0' }, c, ' ' + t + ' 숨기기')]; });
    const collect = () => {
      const next = { on: on.checked, redirect: /^\/(?!\/)/.test(redirect.value.trim()) ? redirect.value.trim() : '/', alias: '', hide: {}, texts: {}, ts: Date.now() };
      const al = alias.value.trim();
      if (al) { if (!/^\/[A-Za-z0-9_\-\/]{1,60}$/.test(al) || /^\/(admin|api|brand|css|js|logout|404|test)(\/|$)/i.test(al)) throw new Error('추가 주소는 /로 시작하는 영문·숫자·-·_ 만 쓸 수 있고, 사이트가 쓰는 주소는 안 돼요.'); next.alias = al; }
      hide.forEach(([id, c]) => { if (c.checked) next.hide[id] = true; });
      Object.keys(texts).forEach((k) => { const e = texts[k]; if (e && e.t && e.t !== e.o) next.texts[k] = { o: e.o, t: e.t }; });
      return next;
    };
    const status = note(hasDraft ? '임시저장본이 있어요. (게시 전까지 방문자에게는 보이지 않아요)' : '게시된 내용을 불러왔어요.');
    // 글 편집 목록
    const filter = input({ placeholder: '글 검색', 'aria-label': '글 검색' });
    const list = h('div', { style: 'max-height:520px;overflow:auto;border:1px solid var(--line);border-radius:12px;padding:8px' });
    const draw = () => {
      const q = filter.value.trim();
      list.textContent = '';
      let lastSec = '';
      leaves.forEach((l) => {
        const cur2 = texts[l.i] ? texts[l.i].t : l.text;
        if (q && !(l.text + cur2).includes(q)) return;
        if (l.sec !== lastSec) { lastSec = l.sec; list.appendChild(h('div', { text: SEC_NAME[l.sec] || l.sec || '기타', style: 'font-weight:700;margin:12px 0 4px;color:var(--primary-deep,inherit)' })); }
        const ta = h('textarea', { class: 'ac-in', rows: l.text.length > 50 || l.text.includes('\n') ? 3 : 1, maxlength: 400, 'aria-label': l.text.slice(0, 30), style: 'width:100%;resize:vertical' });
        ta.value = cur2;
        ta.addEventListener('input', () => { if (ta.value === l.text) delete texts[l.i]; else texts[l.i] = { o: l.text, t: ta.value }; });
        list.appendChild(h('div', { style: 'margin:6px 0' }, ta, texts[l.i] ? h('div', { class: 'ac-note', text: '원래: ' + l.text }) : null));
      });
      if (!list.firstChild) list.appendChild(note('일치하는 글이 없어요.'));
    };
    filter.addEventListener('input', draw); draw();
    const saveDraft = btn('임시저장', async () => { const next = collect(); await set(ref(db, 'settings/yearendDraft'), next); audit('site.yearendDraft', 'test', Object.keys(next.texts).length + '곳'); status.textContent = '임시저장했어요. "미리보기"로 확인한 뒤 게시하세요.'; toast('임시저장했어요.'); }, false);
    const publish = btn('게시', async () => {
      const next = collect();
      if (!await askConfirm({ title: '/test 를 게시할까요?', message: `글 ${Object.keys(next.texts).length}곳을 바꾼 내용으로 방문자 화면에 바로 반영돼요.${next.on ? '' : '\n(페이지 공개가 꺼져 있어서 방문자는 ' + next.redirect + ' 로 이동해요.)'}${next.alias ? '\n추가 주소 ' + next.alias + ' → /test 도 함께 연결해요.' : ''}`, okText: '게시' })) return;
      await set(ref(db, 'settings/yearendDraft'), next);
      await set(ref(db, 'settings/yearend'), next);
      // 추가 주소는 '주소 이동'(없는 주소 → /test)으로 연결해요. 이전에 이 기능으로 만든 항목은 교체해요.
      const rv = await read('settings/redirects/list');
      const rl = (Array.isArray(rv) ? rv : rv ? Object.values(rv) : []).filter((x) => x && x.note !== 'yearend');
      if (next.alias) rl.push({ from: next.alias, to: '/test', code: 302, enabled: true, note: 'yearend' });
      await set(ref(db, 'settings/redirects'), { list: rl, ts: Date.now() });
      audit('site.yearend', 'test', (next.on ? '공개' : '비공개') + ' · ' + Object.keys(next.texts).length + '곳');
      status.textContent = '게시했어요. 방문자 화면에 바로 반영돼요.'; toast('게시했어요.');
    });
    const reset = btn('게시본으로 되돌리기', async () => { if (!await askConfirm({ title: '임시저장본을 버릴까요?', message: '임시저장한 내용을 지우고 게시된 내용으로 돌아가요.', okText: '되돌리기', danger: true })) return; await set(ref(db, 'settings/yearendDraft'), null); toast('되돌렸어요.'); load(); }, false);
    const manifestoNote = note('글을 바꾸면 원래 글과 번호가 모두 맞는 곳에만 적용돼요. /test 페이지 구성이 나중에 바뀌면 달라진 곳은 원래 글로 보여요. 링크 주소·이미지·숫자는 코드에서 바꿔요.');
    return [
      section('상태', status, row(saveDraft, publish, h('a', { href: '/test?preview=1&draft=1', target: '_blank', rel: 'noopener', class: 'btn btn-ghost btn-sm', text: '임시저장본 미리보기' }), h('a', { href: '/test', target: '_blank', rel: 'noopener', class: 'btn btn-ghost btn-sm', text: '공개 중인 /test' }), reset)),
      section('페이지 공개 · 주소', h('label', { style: 'display:block' }, on, ' /test 연말 정리 페이지를 공개'), row(h('span', { text: '꺼졌을 때 이동할 주소' }), redirect), row(h('span', { text: '추가 주소 (선택)' }), alias), note('추가 주소를 적으면 그 주소로 들어와도 /test 로 연결돼요. (예: /2026) 게시할 때 "주소 이동"에 함께 저장돼요. 이미 있는 주소는 쓸 수 없어요.')),
      section('보이는 구역', ...hide.map((x) => x[2])),
      section('글 바꾸기', manifestoNote, filter, list)
    ];
  }

  // ---------- 주소 이동 ----------
  async function viewRedirects() {
    const v = await read('settings/redirects/list');
    let list = (Array.isArray(v) ? v : v ? Object.values(v) : []).filter((x) => x && typeof x === 'object').map((x) => ({ from: String(x.from || ''), to: String(x.to || ''), code: [301, 302, 307, 308].includes(Number(x.code)) ? Number(x.code) : 302, enabled: x.enabled !== false, note: String(x.note || '') }));
    const body = h('div');
    const draw = () => {
      body.textContent = '';
      if (!list.length) body.appendChild(note('등록된 이동이 없어요. 아래에서 추가해요.'));
      list.forEach((r, i) => {
        const f = input({ value: r.from, placeholder: '/옛주소', 'aria-label': '옛 주소' }); f.addEventListener('input', () => (r.from = f.value.trim()));
        const t = input({ value: r.to, placeholder: '/새주소 또는 https://…', 'aria-label': '이동할 주소' }); t.addEventListener('input', () => (r.to = t.value.trim()));
        const c = h('select', { 'aria-label': '이동 방식' }, [[302, '임시(302)'], [301, '영구(301)'], [307, '임시·방식유지(307)'], [308, '영구·방식유지(308)']].map(([n, tx]) => h('option', { value: n, text: tx, selected: n === r.code }))); c.addEventListener('change', () => (r.code = Number(c.value)));
        const e = h('input', { type: 'checkbox' }); e.checked = r.enabled; e.addEventListener('change', () => (r.enabled = e.checked));
        const d = btn('삭제', () => { list.splice(i, 1); draw(); }, false);
        body.appendChild(row(f, h('span', { text: '→' }), t, c, h('label', null, e, ' 사용'), d));
      });
    };
    draw();
    const msg = note('');
    const test = input({ placeholder: '/옛주소 입력해서 확인', 'aria-label': '이동 확인' });
    const testOut = note('');
    test.addEventListener('input', () => {
      const k = (p) => p.replace(/\/+$/, '').toLowerCase() || '/';
      const m = list.find((r) => r.enabled && r.from && k(r.from) === k(test.value.trim()));
      testOut.textContent = m ? `→ ${m.to} (${m.code})` : '일치하는 이동이 없어요.';
    });
    return [
      section('없는 주소 → 다른 주소', note('방문자가 열었는데 사이트에 없는 주소(404)일 때만 이동해요. 이미 있는 페이지는 바꾸지 않아요. 저장 후 최대 1분 안에 반영돼요. 서비스 주소(/폴더) 자체를 옮기는 건 config/site.json 에서 해요.'), body,
        row(btn('+ 이동 추가', () => { list.push({ from: '/', to: '/', code: 302, enabled: true, note: '' }); draw(); }, false), btn('저장', async () => {
          const problems = [];
          const clean = list.map((r) => ({ ...r, from: r.from.replace(/[?#].*$/, '') })).filter((r) => r.from || r.to);
          const seen = new Set();
          clean.forEach((r, i) => {
            if (!/^\/(?!\/)/.test(r.from)) problems.push(`${i + 1}번: 옛 주소는 / 로 시작해야 해요`);
            if (!(/^\/(?!\/)/.test(r.to) || /^https:\/\//i.test(r.to))) problems.push(`${i + 1}번: 이동할 주소는 / 또는 https:// 로 시작해야 해요`);
            if (r.from === '/' || /^\/(admin|api|brand|css|js|logout|404)(\/|$)/i.test(r.from)) problems.push(`${i + 1}번: ${r.from} 은(는) 사이트가 쓰는 주소라 이동할 수 없어요`);
            const k = r.from.replace(/\/+$/, '').toLowerCase(); if (seen.has(k)) problems.push(`${i + 1}번: 같은 옛 주소가 두 번 있어요`); seen.add(k);
          });
          if (problems.length) return toast(problems[0], 'err');
          await set(ref(db, 'settings/redirects'), { list: clean, ts: Date.now() }); list = clean; draw();
          audit('site.redirects', 'redirects', clean.length + '개'); toast('저장했어요. 1분 안에 반영돼요.');
        })), msg),
      section('확인', test, testOut)
    ];
  }

  // ---------- 서비스 카드 연결 현황 ----------
  // 폴더가 있는지만 보지 않고, 실제로 그 주소를 열어 보고(서버가 대신 확인: /_pal/route-check) 열리는 것만 카드로 넣어요.
  const check = async (path) => { try { const r = await fetch('/_pal/route-check?path=' + encodeURIComponent(path), { cache: 'no-store' }); return await r.json(); } catch (e) { return { ok: false, status: 0, error: '확인하지 못했어요.' }; } };
  async function viewServices() {
    const home = (await read('settings/home')) || {};
    const items = (home.services && home.services.items) || [];
    const key = (u) => String(u || '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
    const have = new Map(items.filter(Boolean).map((it) => [key(it.url), it]));
    const auto = !(home.services && home.services.auto === false);
    const list = (window.PalConnected || []).slice();
    const results = new Map();
    const tbl = h('div');
    const cellFor = (c) => {
      const it = have.get(key(c.url)), r = results.get(c.url);
      const conn = !r ? '확인 전' : r.ok ? '열려요' + (r.final ? ' → ' + r.final : '') : '안 열려요 (' + (r.status || r.error || '연결 실패') + ')';
      const st = it ? (it.visible === false ? '카드 있음 · 숨김' : '카드 있음') : (auto ? '자동으로 보여요' : '카드 없음');
      return row(c.image ? h('img', { src: c.image, alt: '', width: 28, height: 28, style: 'border-radius:7px' }) : h('span', { text: '·', style: 'width:28px;text-align:center' }), h('b', { text: c.name }), h('code', { text: c.url }),
        h('span', { text: conn, style: 'font-weight:600;color:' + (!r ? 'inherit' : r.ok ? '#1a7f4b' : '#b42318') }), h('span', { text: st, style: 'opacity:.75' }));
    };
    const draw = () => { tbl.textContent = ''; list.forEach((c) => tbl.appendChild(cellFor(c))); };
    draw();
    const msg = note('');
    const runChecks = btn('접속 확인', async () => {
      msg.textContent = '주소를 하나씩 열어 보는 중이에요…';
      await Promise.all(list.map(async (c) => { results.set(c.url, await check(c.url)); draw(); }));
      const bad = list.filter((c) => !(results.get(c.url) || {}).ok);
      msg.textContent = bad.length ? `열리지 않는 주소 ${bad.length}개: ` + bad.map((c) => c.url).join(', ') : '모든 주소가 열려요.';
    }, false);
    const custom = input({ placeholder: '/주소 직접 확인 (예: /bbald_ai)', 'aria-label': '직접 확인할 주소' });
    const addCustom = btn('확인 후 목록에 추가', async () => {
      const p = custom.value.trim();
      if (!/^\/[A-Za-z0-9_\-\/.%]{1,120}$/.test(p)) return toast('/로 시작하는 주소를 적어 주세요.', 'err');
      const r = await check(p);
      if (!r.ok) return toast(`열리지 않아요 (${r.status || r.error || '연결 실패'})`, 'err');
      const name = (r.title || p).split(/\s[—–|·-]\s/)[0].slice(0, 40);
      list.push({ id: p.replace(/\W+/g, '-').replace(/^-|-$/g, ''), name, desc: (r.desc || '').slice(0, 60), url: p, image: /^(\/|https:)/.test(r.icon || '') && !/^\/\//.test(r.icon || '') ? r.icon : '' });
      results.set(p, r); draw(); toast('목록에 넣었어요. 아래 "게시본에 바로 추가"로 올려요.'); custom.value = '';
    }, false);
    const add = btn('열리는 서비스를 게시본에 바로 추가', async () => {
      msg.textContent = '확인하는 중이에요…';
      await Promise.all(list.map(async (c) => { if (!results.has(c.url)) results.set(c.url, await check(c.url)); }));
      draw();
      const missing = list.filter((c) => !have.has(key(c.url)) && (results.get(c.url) || {}).ok);
      const skipped = list.filter((c) => !have.has(key(c.url)) && !(results.get(c.url) || {}).ok);
      if (!missing.length) { msg.textContent = '새로 넣을 수 있는 서비스가 없어요.' + (skipped.length ? ` (열리지 않아 제외: ${skipped.map((c) => c.url).join(', ')})` : ''); return; }
      if (!await askConfirm({ title: `${missing.length}개를 홈페이지에 바로 게시할까요?`, message: missing.map((m) => '· ' + m.name + ' (' + m.url + ')').join('\n') + (skipped.length ? '\n\n열리지 않아 제외: ' + skipped.map((c) => c.url).join(', ') : '') + '\n\n공개 중인 홈페이지 서비스 카드 뒤에 붙여요. 다른 내용은 건드리지 않아요.', okText: '게시' })) { msg.textContent = ''; return; }
      const next = items.concat(missing.map((c) => { const r = results.get(c.url) || {}; return { id: c.id, icon: '', image: c.image || (/^(\/|https:)/.test(r.icon || '') && !/^\/\//.test(r.icon || '') ? r.icon : ''), name: c.name || (r.title || c.url).split(/\s[—–|·-]\s/)[0], desc: c.desc || (r.desc || '').slice(0, 60), detail: '', url: c.url, visible: true, badge: '', category: '' }; }));
      await set(ref(db, 'settings/home/services/items'), next);
      audit('site.servicesImport', 'home', missing.map((m) => m.id).join(','));
      toast(`${missing.length}개를 추가했어요. 공개 페이지에 바로 반영돼요.`); load();
    });
    return [section('연결된 서비스 ' + list.length + '개', note('config/site.json 의 서비스 주소를 실제로 열어 보고, 열리는 것만 카드로 넣어요. 홈 편집 > 바로가기 카드의 "자동으로 넣기"가 켜져 있으면 방문자 화면에는 자동으로 보여요. (' + (auto ? '켜짐' : '꺼짐') + ')'), tbl, row(runChecks, add), msg, row(custom, addCustom))];
  }

  // ---------- 보호 설정 (오른쪽 버튼 · 개발자 도구 차단) ----------
  // settings/shield = { devtools:{on,off:[경로…]}, rightclick:{on,mode:'all'|'media',off:[경로…]} } → js/pal-shield.js (모든 화면이 읽어요)
  // 기본(설정 없음)은 ramalok.kr 전체에서 켜짐. 관리자 화면에 로그인한 브라우저는 개발자 도구 차단에서 항상 제외돼요.
  async function viewShield() {
    const cur = (await read('settings/shield')) || {};
    const d = cur.devtools || {}, r = cur.rightclick || {};
    const lines = (a) => (Array.isArray(a) ? a : []).join('\n');
    const cb = (on) => { const c = h('input', { type: 'checkbox' }); c.checked = on; return c; };
    const devOn = cb(d.on !== false), rcOn = cb(r.on !== false);
    const mode = h('select', { 'aria-label': '오른쪽 버튼 차단 범위' }, [['all', '필요한 곳(글자 입력칸) 외 모두 차단'], ['media', '이미지·영상·그림만 차단']].map(([v, t]) => h('option', { value: v, text: t, selected: (r.mode === 'media' ? 'media' : 'all') === v })));
    const devOff = h('textarea', { class: 'ac-in', rows: 4, placeholder: '/palmath/admin\n/pal-canva', 'aria-label': '개발자 도구 차단 제외 경로', style: 'width:100%' }); devOff.value = lines(d.off);
    const rcOff = h('textarea', { class: 'ac-in', rows: 4, placeholder: '/pal-canva\n/palacademy', 'aria-label': '오른쪽 버튼 차단 제외 경로', style: 'width:100%' }); rcOff.value = lines(r.off);
    const parse = (t) => t.value.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => (x.startsWith('/') ? x.replace(/[?#].*$/, '') : '')).filter(Boolean).slice(0, 100);
    const save = btn('저장', async () => {
      const next = { devtools: { on: devOn.checked, off: parse(devOff) }, rightclick: { on: rcOn.checked, mode: mode.value, off: parse(rcOff) }, ts: Date.now() };
      await set(ref(db, 'settings/shield'), next); audit('site.shield', 'shield', `개발자도구 ${next.devtools.on ? '차단' : '허용'} · 오른쪽버튼 ${next.rightclick.on ? '차단' : '허용'}`);
      toast('저장했어요. 방문자 화면에는 바로(길어도 1분 안에) 반영돼요.');
    });
    return [
      section('개발자 도구 차단', h('label', { style: 'display:block' }, devOn, ' 개발자 도구(F12 · Ctrl+Shift+I/J/C · Ctrl+U 등)를 막고, 열면 경고 페이지로 이동'),
        note('기본은 켜짐(ramalok.kr 전체). 아래에 적은 경로(와 그 아래 주소)에서는 차단하지 않아요. 한 줄에 하나, /로 시작해요. 관리자로 로그인한 브라우저는 항상 제외돼요.'), devOff),
      section('오른쪽 마우스 버튼 차단 (도용 방지)', h('label', { style: 'display:block' }, rcOn, ' 필요 외 오른쪽 버튼 메뉴를 막고, 이미지를 끌어 저장하는 것도 막기'),
        row(h('span', { text: '차단 범위' }), mode), note('글자 입력칸·편집 가능한 곳은 항상 허용해요(붙여넣기). 아래 경로에서는 차단하지 않아요.'), rcOff),
      row(save)
    ];
  }

  // ---------- 홈 설정 백업 · 복구 ----------
  // 게시된 홈 설정(settings/home)을 점검하고, 백업(settings/homeBackups/{시각})을 만들거나 JSON 파일로 내려받고, 되돌려요.
  // 복구하기 전에는 지금 게시본을 자동으로 한 번 더 백업해 둬요 (되돌리기를 되돌릴 수 있게).
  async function viewBackup() {
    const live = (await read('settings/home')) || {};
    const bk = (await read('settings/homeBackups')) || {};
    const keys = Object.keys(bk).sort().reverse().slice(0, 15);
    const count = (v) => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : v ? 1 : 0);
    const sum = [
      ['새 첫 화면 편집 내용(landing)', live.landing ? '있음 (섹션 ' + count(live.landing.sections) + '개)' : '없음 → 기본 화면으로 그려져요'],
      ['큰 배너 슬라이드', count(live.promo && live.promo.slides) + '개'],
      ['서비스 카드', count(live.services && live.services.items) + '개 (자동 추가 ' + (live.services && live.services.auto === false ? '꺼짐' : '켜짐') + ')'],
      ['자주 묻는 질문 · 특징', count(live.faq && live.faq.items) + ' · ' + count(live.features && live.features.items) + '개'],
      ['상담 창', live.consult && live.consult.enabled ? '켜짐' : '꺼짐'],
      ['마지막 게시', live.updatedAt ? new Date(live.updatedAt).toLocaleString('ko-KR') : '기록 없음']
    ];
    const when = (k) => { const t = Number(k.replace(/\D/g, '')); return t ? new Date(t).toLocaleString('ko-KR') : k; };
    const snapshot = async (label) => { const id = 'b' + Date.now(); await set(ref(db, 'settings/homeBackups/' + id), { at: Date.now(), label: label || '', data: (await read('settings/home')) || {} }); return id; };
    const list = h('div');
    keys.forEach((k) => {
      const b = bk[k] || {};
      list.appendChild(row(h('b', { text: when(k) }), h('span', { text: (b.label || '백업') + ' · 서비스 ' + count(b.data && b.data.services && b.data.services.items) + ' · 슬라이드 ' + count(b.data && b.data.promo && b.data.promo.slides), style: 'opacity:.75' }),
        btn('이 백업으로 복구', async () => {
          if (!b.data || typeof b.data !== 'object') return toast('백업 내용이 비어 있어요.', 'err');
          if (!await askConfirm({ title: '이 백업으로 복구할까요?', message: when(k) + ' 시점의 홈 설정으로 게시본을 바꿔요. 지금 게시본은 먼저 자동으로 백업해 둬요.', okText: '복구', danger: true })) return;
          await snapshot('복구 직전 자동 백업'); await set(ref(db, 'settings/home'), Object.assign({}, b.data, { updatedAt: Date.now() }));
          audit('site.homeRestore', 'home', when(k)); toast('복구했어요. 방문자 화면에 바로 반영돼요.'); load();
        }, false)));
    });
    if (!keys.length) list.appendChild(note('아직 백업이 없어요. "지금 백업"을 눌러 만들어 두세요.'));
    const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0]; file.value = ''; if (!f) return;
      try {
        const obj = JSON.parse(await f.text()); const data = obj && obj.data && typeof obj.data === 'object' ? obj.data : obj;
        if (!data || typeof data !== 'object' || Array.isArray(data) || !('services' in data || 'hero' in data || 'landing' in data || 'promo' in data)) return toast('홈 설정 백업 파일이 아니에요.', 'err');
        if (!await askConfirm({ title: '파일로 복구할까요?', message: f.name + ' 의 내용으로 게시본을 바꿔요. 지금 게시본은 먼저 자동으로 백업해 둬요.', okText: '복구', danger: true })) return;
        await snapshot('파일 복구 직전 자동 백업'); await set(ref(db, 'settings/home'), Object.assign({}, data, { updatedAt: Date.now() }));
        audit('site.homeRestoreFile', 'home', f.name); toast('복구했어요.'); load();
      } catch (e) { toast('파일을 읽지 못했어요: ' + (e.message || e), 'err'); }
    });
    return [
      section('지금 게시된 홈 설정', ...sum.map(([k, v]) => row(h('b', { text: k }), h('span', { text: v }))), note('편집 화면 미리보기와 실제 화면이 다르면, 아래 "새 첫 화면 편집 내용"이 없음인지 먼저 보세요. 없음이면 홈은 기본 화면으로 그려지고 편집기는 기본값을 보여 줘요. 편집기에서 "현재 첫 화면으로 편집 시작"을 눌러 게시하면 둘이 같은 데이터를 써요.')),
      section('백업', row(btn('지금 백업', async () => { await snapshot('수동 백업'); toast('백업했어요.'); load(); }), btn('JSON 내려받기', async () => {
        const data = (await read('settings/home')) || {}; const blob = new Blob([JSON.stringify({ kind: 'pal-home-backup', at: Date.now(), data }, null, 1)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'pal-home-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }, false), btn('JSON 파일로 복구', async () => file.click(), false), file), note('백업은 최근 15개를 보여 줘요. 복구 전에는 지금 게시본을 자동으로 백업해요.')),
      section('백업 목록', list)
    ];
  }

  // ---------- 크리스마스 꾸미기 ----------
  // settings/xmas = { mode:'auto'|'on'|'off', variant:'a'|'b'|'c'|'d', from, to, hat, snow } → js/pal-brand.js (모든 화면이 읽어요)
  // 기본(설정 없음): 2026-12-22 ~ 2027-01-31(한국 시간) 자동, 시안 A, 산타 모자 켜짐, 눈 꺼짐.
  async function viewXmas() {
    const cur = (await read('settings/xmas')) || {};
    const D_FROM = Date.UTC(2026, 11, 21, 15, 0, 0), D_TO = Date.UTC(2027, 0, 31, 14, 59, 59);
    let mode = ['on', 'off'].includes(cur.mode) ? cur.mode : 'auto', variant = /^[a-hr]$/.test(cur.variant) ? cur.variant : 'r';
    const from = Number(cur.from) > 0 ? Number(cur.from) : D_FROM, to = Number(cur.to) > 0 ? Number(cur.to) : D_TO;
    const NAMES = { a: 'A · 보라 + 산타 모자', b: 'B · 밤하늘 + 달·별', c: 'C · 눈 쌓인 창', d: 'D · 빨강 + 금빛 별', e: 'E · 새해 불꽃', f: 'F · 크리스마스 트리 초록', g: 'G · 루돌프 뿔', h: 'H · 눈 쌓인 마크 + 사탕 지팡이', r: '날마다 바꾸기 (A~H 돌려가며)' };
    const cards = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px;margin:8px 0' });
    const paint = () => { [...cards.children].forEach((c) => { const on = c.dataset.v === variant; c.style.outline = on ? '3px solid #7B6CDA' : '1px solid var(--line, #E4E0F4)'; c.setAttribute('aria-pressed', String(on)); }); };
    ['r', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].forEach((k) => { const c = h('button', { type: 'button', 'data-v': k, style: 'display:grid;gap:6px;justify-items:center;padding:10px;border:0;border-radius:16px;background:var(--panel, #fff);cursor:pointer' }, (k === 'r' ? h('div', { style: 'width:96px;height:96px;border-radius:20px;display:grid;place-items:center;background:var(--tint,#F1EFFB);font-size:2rem;font-weight:800;color:#7B6CDA', text: 'A~H' }) : h('img', { src: '/brand/xmas/' + k + '.svg', alt: NAMES[k], width: 96, height: 96, style: 'border-radius:20px' })), h('span', { text: NAMES[k], style: 'font-size:.8rem;font-weight:700' })); c.addEventListener('click', () => { variant = k; paint(); }); cards.appendChild(c); });
    paint();
    const sel = h('select', { 'aria-label': '적용 방식' }, [['auto', '정한 기간에만 자동으로 (기본)'], ['on', '기간과 상관없이 항상 켜기'], ['off', '끄기 (적용 안 함)']].map(([v, t]) => h('option', { value: v, text: t, selected: mode === v }))); sel.addEventListener('change', () => { mode = sel.value; });
    const f = input({ type: 'datetime-local', value: toLocal(from), 'aria-label': '시작(한국 시간)' }), t = input({ type: 'datetime-local', value: toLocal(to), 'aria-label': '끝(한국 시간)' });
    const hat = h('input', { type: 'checkbox' }); hat.checked = cur.hat !== false;
    const snow = h('input', { type: 'checkbox' }); snow.checked = cur.snow === true;
    const now = Date.now(), active = mode === 'on' || (mode === 'auto' && now >= from && now <= to);
    return [
      section('상태', note(active ? '지금 크리스마스 꾸미기가 적용돼 있어요.' : '지금은 적용되지 않아요.'), note('방문자 화면에는 저장한 뒤 길어도 1~2분 안에 반영돼요. 탭 아이콘(파비콘)·홈 화면 아이콘·화면 위쪽 로고 칸이 고른 시안으로 바뀌어요. 시안 8종은 마크 굵기가 모두 같아요.')),
      section('시안 고르기', cards, row(...['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => h('a', { href: '/?xmas=' + k, target: '_blank', rel: 'noopener', class: 'btn btn-ghost btn-sm', text: k.toUpperCase() + ' 미리보기' })), h('a', { href: '/?xmas=off', target: '_blank', rel: 'noopener', class: 'btn btn-ghost btn-sm', text: '끈 모습' }))),
      section('적용 방식 · 기간', row(sel), row(h('span', { text: '시작' }), f, h('span', { text: '끝' }), t), note('기본 기간은 2026-12-22 ~ 2027-01-31 (한국 시간)이에요. "자동"일 때만 기간을 봐요.')),
      section('꾸미기 옵션', h('label', { style: 'display:block;margin:4px 0' }, hat, ' 로고 칸(홈·관리자·로그인 위쪽)도 크리스마스 아이콘으로 바꾸기'), h('label', { style: 'display:block;margin:4px 0' }, snow, ' 화면에 눈 내리기 (움직임 줄이기 설정이면 안 보여요)')),
      row(btn('저장', async () => {
        const a = fromLocal(f.value), b = fromLocal(t.value);
        if (mode === 'auto' && (!a || !b || b <= a)) return toast('시작과 끝 시각을 확인해 주세요. 끝이 시작보다 뒤여야 해요.', 'err');
        await set(ref(db, 'settings/xmas'), { mode, variant, from: a || D_FROM, to: b || D_TO, hat: hat.checked, snow: snow.checked, ts: Date.now() });
        audit('site.xmas', 'xmas', `${mode} · 시안 ${variant.toUpperCase()}`); toast('저장했어요.'); load();
      }), btn('기본값으로 되돌리기', async () => { if (!await askConfirm({ title: '기본값으로 되돌릴까요?', message: '자동 · 날마다 바꾸기 · 12/22~1/31 · 로고 칸 아이콘 켜짐 · 눈 꺼짐으로 돌아가요.', okText: '되돌리기' })) return; await set(ref(db, 'settings/xmas'), null); toast('기본값으로 되돌렸어요.'); load(); }, false))
    ];
  }

  const VIEWS = { brand: viewBrand, yearend: viewYearend, redirects: viewRedirects, services: viewServices, shield: viewShield, backup: viewBackup, xmas: viewXmas };
  async function load() {
    root.textContent = '';
    const bar = h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px' }, ...tabs.map(([id, t]) => { const b = h('button', { type: 'button', class: 'btn btn-sm ' + (id === tab ? 'btn-primary' : 'btn-ghost'), text: t }); b.addEventListener('click', () => { tab = id; load(); }); return b; }));
    root.appendChild(bar);
    const body = h('div', null, note('불러오는 중…')); root.appendChild(body);
    try {
      const kids = await VIEWS[tab]();
      body.textContent = ''; kids.forEach((k) => body.appendChild(k));
    } catch (e) {
      console.error(e);
      body.textContent = ''; body.appendChild(note('불러오지 못했어요: ' + (e && e.message || e)));
    }
  }
  return { show: load };
}

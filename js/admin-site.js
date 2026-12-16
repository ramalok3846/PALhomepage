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
  const tabs = [['brand', '로고·파비콘'], ['yearend', '연말 정리 페이지'], ['redirects', '주소 이동'], ['services', '서비스 카드 연결']];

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
      row(...[['/favicon.svg', '파비콘'], ['/brand/pal-logo.svg', '로고'], ['/brand/pal-mark.svg', '마크']].map(([u, t]) => h('a', { href: u, target: '_blank', rel: 'noopener', class: 'btn btn-ghost btn-sm', text: t + ' 열기' }))),
      row(...(window.PalConnected || []).filter((c) => c.image).map((c) => h('img', { src: c.image, alt: c.name, title: c.name, width: 36, height: 36, style: 'border-radius:8px' }))));
    return [box, links, files];
  }

  // ---------- 연말 정리(/test) ----------
  const SECS = [['look-back', '지난 시간 요약 문단'], ['timeline', '월별 타임라인'], ['base', '서비스 기반 소개'], ['ahead', '2027 계획'], ['logo', '새 로고 안내'], ['all', '전체 서비스 목록'], ['contact', '마무리 · 문의']];
  async function viewYearend() {
    const cur = (await read('settings/yearend')) || {};
    const on = h('input', { type: 'checkbox' }); on.checked = cur.on !== false;
    const redirect = input({ value: cur.redirect || '/', placeholder: '/', 'aria-label': '꺼졌을 때 이동할 주소' });
    const text = h('textarea', { class: 'ac-in', rows: 3, maxlength: 300, placeholder: '비우면 기본 문장을 써요', 'aria-label': '요약 문단' }); text.value = cur.manifesto || '';
    const hide = SECS.map(([id, t]) => { const c = h('input', { type: 'checkbox' }); c.checked = !!(cur.hide && cur.hide[id]); return [id, c, h('label', { style: 'display:block;margin:4px 0' }, c, ' ' + t + ' 숨기기')]; });
    const save = btn('저장', async () => {
      const next = { on: on.checked, redirect: /^\/(?!\/)/.test(redirect.value.trim()) ? redirect.value.trim() : '/', manifesto: text.value.trim().slice(0, 300), hide: {}, ts: Date.now() };
      hide.forEach(([id, c]) => { if (c.checked) next.hide[id] = true; });
      await set(ref(db, 'settings/yearend'), next); audit('site.yearend', 'test', on.checked ? '공개' : '비공개'); toast('저장했어요. /test 에 바로 반영돼요.');
    });
    return [
      section('페이지 공개', h('label', { style: 'display:block' }, on, ' /test 연말 정리 페이지를 공개'), note('끄면 방문자가 /test 를 열 때 아래 주소로 이동해요. 관리자 확인용: /test?preview=1'), row(h('span', { text: '이동할 주소' }), redirect)),
      section('보이는 구역', ...hide.map((x) => x[2])),
      section('요약 문단 글', text, note('\"8월 9일\" 같은 강조 구절은 기본 문장에서만 표시돼요.')),
      row(save, h('a', { href: '/test?preview=1', target: '_blank', rel: 'noopener', class: 'btn btn-ghost btn-sm', text: '/test 열어 보기' }))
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
  async function viewServices() {
    const home = (await read('settings/home')) || {};
    const items = (home.services && home.services.items) || [];
    const key = (u) => String(u || '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
    const have = new Map(items.filter(Boolean).map((it) => [key(it.url), it]));
    const auto = !(home.services && home.services.auto === false);
    const list = window.PalConnected || [];
    const tbl = h('div');
    list.forEach((c) => {
      const it = have.get(key(c.url));
      const st = it ? (it.visible === false ? '카드 있음 · 숨김' : '카드 있음') : (auto ? '자동으로 보여요 (게시본에는 없음)' : '카드 없음');
      tbl.appendChild(row(c.image ? h('img', { src: c.image, alt: '', width: 28, height: 28, style: 'border-radius:7px' }) : h('span', { text: '·', style: 'width:28px;text-align:center' }), h('b', { text: c.name }), h('code', { text: c.url }), h('span', { text: st, style: 'opacity:.75' })));
    });
    const add = btn('없는 서비스를 게시본에 바로 추가', async () => {
      const missing = list.filter((c) => !have.has(key(c.url)));
      if (!missing.length) return toast('모두 카드에 있어요.');
      
      if (!await askConfirm({ title: `${missing.length}개를 홈페이지에 바로 게시할까요?`, message: missing.map((m) => '· ' + m.name).join('\n') + '\n\n공개 중인 홈페이지 서비스 카드 뒤에 붙여요. 다른 내용은 건드리지 않아요.', okText: '게시' })) return;
      const next = items.concat(missing.map((c) => ({ id: c.id, icon: '', image: c.image || '', name: c.name, desc: c.desc || '', detail: '', url: c.url, visible: true, badge: '', category: '' })));
      await set(ref(db, 'settings/home/services/items'), next);
      audit('site.servicesImport', 'home', missing.map((m) => m.id).join(','));
      toast(`${missing.length}개를 추가했어요. 공개 페이지에 바로 반영돼요.`); load();
    });
    return [section('연결된 서비스 ' + list.length + '개', note('config/site.json 의 서비스 주소와 각 페이지의 이름·아이콘을 모은 목록이에요. 홈 편집 > 바로가기 카드의 "자동으로 넣기"가 켜져 있으면 방문자 화면에는 자동으로 보여요. (' + (auto ? '켜짐' : '꺼짐') + ')'), tbl, row(add))];
  }

  const VIEWS = { brand: viewBrand, yearend: viewYearend, redirects: viewRedirects, services: viewServices };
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

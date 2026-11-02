// 관리자 > 요금·쿠폰: 요금제 편집, 쿠폰 발급, 회원 크레딧·요금제 지급
// 요금제(plans)·쿠폰(coupons)은 Realtime Database에 바로 저장하고(규칙: 요금 담당만 쓰기),
// 회원별 크레딧·요금제 변경은 서버 API(/api/billing)가 처리해요.
export function init(ctx) {
  const { h, $, toast, askConfirm, P, rtdb } = ctx;
  const { db, ref, get, set } = rtdb;
  const root = $('#bl-root');
  let plans = {}, coupons = {};

  async function api(action, payload) {
    const token = await P.getIdToken(false);
    const r = await fetch('/api/billing', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ action, ...(payload || {}) }) });
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j || j.ok !== true) {
      const e = new Error(explain(r.status, j)); e.code = j && j.error; throw e;
    }
    return j;
  }
  function explain(status, j) {
    const c = j && j.error;
    if (c === 'server_misconfigured') return '서버 설정이 아직이에요. Vercel 환경변수(FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY)를 넣어 주세요.';
    if (status === 404 && !c) return '요금 API(/api/billing)를 찾을 수 없어요. Vercel에서 배포됐는지 확인해 주세요.';
    return (j && j.message) || ({ forbidden: '요금·크레딧 권한이 없어요.', user_not_found: '그런 회원을 찾지 못했어요.', invalid_plan: '없는 요금제예요.', invalid_amount: '숫자를 확인해 주세요.' }[c]) || ('요청에 실패했어요 (' + (c || status) + ')');
  }
  const num = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : 0; };
  const won = (n) => (Number(n) ? Number(n).toLocaleString('ko-KR') + '원' : '무료');
  const when = (ts) => (ts ? new Date(ts).toLocaleString('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric' }) : '');
  const guard = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { console.error(e); toast(e.message || String(e), 'err'); } finally { btn.disabled = false; } };
  const denied = (e) => /permission/i.test(String(e && (e.code || e.message)));

  async function load() {
    try { plans = (await get(ref(db, 'plans'))).val() || {}; } catch (e) { plans = {}; if (denied(e)) toast('요금제를 읽을 권한이 없거나 규칙이 아직 배포되지 않았어요.', 'err'); }
    try { coupons = (await get(ref(db, 'coupons'))).val() || {}; } catch (e) { coupons = {}; }
    render();
  }

  // ---------- 요금제 ----------
  function planRow(id, p) {
    const name = h('input', { type: 'text', value: p.name || '', maxlength: 30, 'aria-label': '요금제 이름' });
    const price = h('input', { type: 'number', min: 0, value: String(p.price || 0), 'aria-label': '월 요금(원)' });
    const cr = h('input', { type: 'number', min: 0, value: String(p.credits || 0), 'aria-label': '지급 크레딧' });
    const perks = h('input', { type: 'text', value: (p.perks || []).join(', '), maxlength: 200, placeholder: '혜택을 쉼표로 구분', 'aria-label': '혜택' });
    const vis = h('input', { type: 'checkbox' }); vis.checked = p.visible !== false;
    const save = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '저장' });
    save.addEventListener('click', () => guard(save, async () => {
      if (!name.value.trim()) { toast('요금제 이름을 입력해 주세요.', 'err'); return; }
      const data = { name: name.value.trim(), price: Math.max(0, num(price.value)), credits: Math.max(0, num(cr.value)), perks: perks.value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12), visible: vis.checked, order: Number(p.order) || Date.now() };
      await set(ref(db, 'plans/' + id), data); plans[id] = data; toast('요금제를 저장했어요.');
    }));
    const del = h('button', { type: 'button', class: 'btn danger btn-sm', text: '삭제' });
    del.addEventListener('click', () => guard(del, async () => {
      if (!(await askConfirm({ title: '요금제를 삭제할까요?', message: `"${p.name || id}" 요금제가 목록에서 사라져요. 이미 이 요금제를 쓰는 회원에게는 만료일까지 그대로 적용돼요.`, okText: '삭제', danger: true }))) return;
      await set(ref(db, 'plans/' + id), null); delete plans[id]; render(); toast('삭제했어요.');
    }));
    return h('div', { class: 'bl-row' }, h('div', { class: 'bl-id', text: id }),
      h('label', null, h('span', { text: '이름' }), name), h('label', null, h('span', { text: '월 요금(원)' }), price), h('label', null, h('span', { text: '지급 크레딧' }), cr),
      h('label', { class: 'wide' }, h('span', { text: '혜택' }), perks),
      h('label', { class: 'chk' }, vis, h('span', { text: '회원에게 보이기' })), h('div', { class: 'bl-btns' }, save, del));
  }
  function plansCard() {
    const list = h('div', { class: 'bl-list' });
    const ids = Object.keys(plans).sort((a, b) => (plans[a].order || 0) - (plans[b].order || 0));
    if (!ids.length) list.appendChild(h('p', { class: 'ac-note', text: '아직 요금제가 없어요. 아래 버튼으로 첫 요금제를 만들어 보세요. (무료 요금제는 기본으로 있어요)' }));
    ids.forEach((id) => list.appendChild(planRow(id, plans[id])));
    const idIn = h('input', { type: 'text', placeholder: '영문 소문자 번호 (예: pro)', maxlength: 20, 'aria-label': '새 요금제 번호' });
    const add = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '+ 요금제 추가' });
    add.addEventListener('click', () => guard(add, async () => {
      const id = idIn.value.trim().toLowerCase();
      if (!/^[a-z][a-z0-9_-]{1,19}$/.test(id) || id === 'free') { toast('번호는 영문 소문자로 시작하는 2~20자 (free 제외)여야 해요.', 'err'); return; }
      if (plans[id]) { toast('이미 있는 번호예요.', 'err'); return; }
      const data = { name: '새 요금제', price: 0, credits: 0, perks: [], visible: false, order: Date.now() };
      await set(ref(db, 'plans/' + id), data); plans[id] = data; idIn.value = ''; render(); toast('만들었어요. 이름과 요금을 채우고 "회원에게 보이기"를 켜 주세요.');
    }));
    return h('section', { class: 'bl-card' }, h('h3', { text: '요금제' }), h('p', { class: 'ac-note', text: '결제(카드 등)는 결제사 연동 후 열려요. 그 전에는 쿠폰·관리자 지급으로 요금제와 크레딧을 줄 수 있어요.' }), list, h('div', { class: 'bl-add' }, idIn, add));
  }

  // ---------- 쿠폰 ----------
  const rand = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const a = new Uint8Array(10); crypto.getRandomValues(a); return Array.from(a, (x) => A[x % A.length]).join('').replace(/^(.{5})/, '$1-'); };
  function couponCreate() {
    const code = h('input', { type: 'text', value: rand(), maxlength: 32, 'aria-label': '쿠폰 번호' });
    const gen = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '새로 만들기' }); gen.addEventListener('click', () => { code.value = rand(); });
    const type = h('select', { 'aria-label': '쿠폰 종류' }, h('option', { value: 'credits', text: '크레딧 지급' }), h('option', { value: 'plan', text: '요금제 이용권' }));
    const credits = h('input', { type: 'number', min: 1, value: '100', 'aria-label': '크레딧' });
    const plan = h('select', { 'aria-label': '요금제' }); Object.keys(plans).forEach((id) => plan.appendChild(h('option', { value: id, text: plans[id].name || id })));
    const days = h('input', { type: 'number', min: 1, value: '30', 'aria-label': '이용 일수' });
    const max = h('input', { type: 'number', min: 0, value: '1', 'aria-label': '사용 가능 횟수' });
    const exp = h('input', { type: 'date', 'aria-label': '만료일' });
    const note = h('input', { type: 'text', maxlength: 60, placeholder: '메모 (예: 11월 이벤트)', 'aria-label': '메모' });
    const wc = h('label', null, h('span', { text: '크레딧' }), credits), wp = h('label', { hidden: true }, h('span', { text: '요금제' }), plan), wd = h('label', { hidden: true }, h('span', { text: '이용 일수' }), days);
    type.addEventListener('change', () => { const c = type.value === 'credits'; wc.hidden = !c; wp.hidden = c; wd.hidden = c; });
    const mk = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '쿠폰 만들기' });
    mk.addEventListener('click', () => guard(mk, async () => {
      const c = code.value.trim().toUpperCase();
      if (!/^[A-Z0-9][A-Z0-9-]{3,31}$/.test(c)) { toast('쿠폰 번호는 영문 대문자·숫자·하이픈 4~32자예요.', 'err'); return; }
      if (coupons[c]) { toast('이미 있는 쿠폰 번호예요.', 'err'); return; }
      const data = { type: type.value, active: true, used: 0, maxUses: Math.max(0, num(max.value)), note: note.value.trim(), createdAt: Date.now(), by: (P.currentUser() && P.currentUser().email) || '' };
      if (type.value === 'credits') { data.credits = Math.max(1, num(credits.value)); }
      else { if (!plan.value) { toast('먼저 요금제를 만들어 주세요.', 'err'); return; } data.plan = plan.value; data.days = Math.max(1, num(days.value)); }
      if (exp.value) data.expiresAt = new Date(exp.value + 'T23:59:59').getTime();
      await set(ref(db, 'coupons/' + c), data); coupons[c] = data; render(); toast('쿠폰을 만들었어요: ' + c);
    }));
    return h('div', { class: 'bl-form' }, h('label', { class: 'wide' }, h('span', { text: '쿠폰 번호' }), h('div', { class: 'bl-inline' }, code, gen)),
      h('label', null, h('span', { text: '종류' }), type), wc, wp, wd,
      h('label', null, h('span', { text: '사용 가능 횟수 (0 = 무제한)' }), max), h('label', null, h('span', { text: '만료일 (선택)' }), exp), h('label', { class: 'wide' }, h('span', { text: '메모' }), note), h('div', { class: 'bl-btns' }, mk));
  }
  function couponRow(c, v) {
    const what = v.type === 'plan' ? `요금제 ${(plans[v.plan] && plans[v.plan].name) || v.plan} ${v.days || 0}일` : `크레딧 ${v.credits || 0}`;
    const tog = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: v.active === false ? '다시 켜기' : '사용 중지' });
    tog.addEventListener('click', () => guard(tog, async () => { v.active = v.active === false; await set(ref(db, `coupons/${c}/active`), v.active); render(); }));
    const copy = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '복사' });
    copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(c); toast('복사했어요.'); } catch (e) { toast(c); } });
    const del = h('button', { type: 'button', class: 'btn danger btn-sm', text: '삭제' });
    del.addEventListener('click', () => guard(del, async () => {
      if (!(await askConfirm({ title: '쿠폰을 삭제할까요?', message: `${c} · ${what}. 이미 쓴 회원의 혜택은 그대로예요.`, okText: '삭제', danger: true }))) return;
      await set(ref(db, 'coupons/' + c), null); delete coupons[c]; render(); toast('삭제했어요.');
    }));
    const left = v.maxUses ? `${v.used || 0}/${v.maxUses}회` : `${v.used || 0}회 · 무제한`;
    return h('div', { class: 'bl-crow' + (v.active === false ? ' off' : '') },
      h('div', { class: 'bl-cmain' }, h('b', { text: c }), h('small', { text: `${what} · 사용 ${left}${v.expiresAt ? ' · ~' + when(v.expiresAt) : ''}${v.note ? ' · ' + v.note : ''}` })),
      h('div', { class: 'bl-btns' }, copy, tog, del));
  }
  function couponsCard() {
    const keys = Object.keys(coupons).sort((a, b) => (coupons[b].createdAt || 0) - (coupons[a].createdAt || 0));
    return h('section', { class: 'bl-card' }, h('h3', { text: '쿠폰' }), couponCreate(),
      h('div', { class: 'bl-list' }, keys.length ? keys.map((c) => couponRow(c, coupons[c])) : h('p', { class: 'ac-note', text: '아직 쿠폰이 없어요.' })));
  }

  // ---------- 회원별 지급 ----------
  function memberCard() {
    const email = h('input', { type: 'email', placeholder: '회원 이메일', 'aria-label': '회원 이메일' });
    const out = h('div', { class: 'bl-out' });
    const find = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '조회' });
    let target = '';
    const show = (r) => {
      target = r.user.email; out.textContent = '';
      const b = r.billing;
      const amt = h('input', { type: 'number', value: '100', 'aria-label': '크레딧(음수=회수)' }), why = h('input', { type: 'text', maxlength: 60, placeholder: '사유 (선택)', 'aria-label': '사유' });
      const give = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '크레딧 지급/회수' });
      give.addEventListener('click', () => guard(give, async () => {
        const n = num(amt.value); if (!n) { toast('0이 아닌 숫자를 넣어 주세요.', 'err'); return; }
        if (!(await askConfirm({ title: n > 0 ? '크레딧을 지급할까요?' : '크레딧을 회수할까요?', message: `${target} · ${n > 0 ? '+' : ''}${n}`, okText: '확인', danger: n < 0 }))) return;
        show(await api('grant', { email: target, credits: n, reason: why.value })); toast('반영했어요.');
      }));
      const ps = h('select', { 'aria-label': '요금제' }); Object.keys(plans).forEach((id) => ps.appendChild(h('option', { value: id, text: plans[id].name || id })));
      const dd = h('input', { type: 'number', min: 0, value: '30', 'aria-label': '이용 일수(0=기한 없음)' });
      const setp = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '요금제 적용' });
      setp.addEventListener('click', () => guard(setp, async () => {
        if (!ps.value) { toast('요금제를 먼저 만들어 주세요.', 'err'); return; }
        if (!(await askConfirm({ title: '요금제를 적용할까요?', message: `${target} → ${(plans[ps.value] || {}).name || ps.value} (${num(dd.value) ? num(dd.value) + '일' : '기한 없음'})`, okText: '적용' }))) return;
        show(await api('setPlan', { email: target, plan: ps.value, days: num(dd.value) })); toast('적용했어요.');
      }));
      out.append(h('p', { class: 'bl-sum' }, h('b', { text: r.user.email }), ` · 요금제 ${b.plan}${b.planUntil ? ' (~' + when(b.planUntil) + ')' : ''} · 크레딧 ${b.credits}`),
        h('div', { class: 'bl-inline' }, amt, why, give), h('div', { class: 'bl-inline' }, ps, dd, setp));
    };
    find.addEventListener('click', () => guard(find, async () => { if (!email.value.trim()) return; show(await api('lookup', { email: email.value.trim() })); }));
    email.addEventListener('keydown', (e) => { if (e.key === 'Enter') find.click(); });
    return h('section', { class: 'bl-card' }, h('h3', { text: '회원 크레딧 · 요금제 지급' }), h('div', { class: 'bl-inline' }, email, find), out);
  }

  function render() {
    root.textContent = '';
    root.append(plansCard(), couponsCard(), memberCard());
  }
  return { show: load };
}

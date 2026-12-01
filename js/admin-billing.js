// 관리자 > 요금·쿠폰: 요금제 편집, 쿠폰 발급, 회원 크레딧·요금제 지급
// 요금제(plans)·쿠폰(coupons)은 Realtime Database에 바로 저장하고(규칙: 요금 담당만 쓰기),
// 회원별 크레딧·요금제 변경은 서버 API(/api/billing)가 처리해요.
export function init(ctx) {
  const { h, $, toast, askConfirm, P, rtdb, audit } = ctx;
  const log = (a, t, d) => { if (audit) audit(a, t, d); };
  const { db, ref, get, set } = rtdb;
  const root = $('#bl-root');
  let plans = {}, coupons = {}, pay = { mode: 'test' }, benefit = {}, events = {}, creditCfg = {};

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
    try { pay = (await get(ref(db, 'paymentConfig'))).val() || { mode: 'test' }; } catch (e) { pay = { mode: 'test' }; }
    try { benefit = (await get(ref(db, 'benefitConfig'))).val() || {}; } catch (e) { benefit = {}; }
    try { events = (await get(ref(db, 'benefitEvents'))).val() || {}; } catch (e) { events = {}; }
    try { creditCfg = (await get(ref(db, 'creditConfig'))).val() || {}; } catch (e) { creditCfg = {}; }
    render();
  }

  // 크레딧 유효기간 입력(빈칸 = 기본값 사용, 0 = 만료 없음)
  const daysVal = (inp) => { const v = String(inp.value).trim(); if (v === '') return undefined; const n = Math.floor(Number(v)); if (!Number.isFinite(n) || n < 0 || n > 3650) throw new Error('유효기간은 0~3650일로 적어 주세요. (빈칸 = 기본값, 0 = 만료 없음)'); return n; };
  const daysInput = (val, label) => h('input', { type: 'number', min: 0, max: 3650, value: val === undefined || val === null ? '' : String(val), placeholder: '기본값', 'aria-label': label || '크레딧 유효기간(일)' });
  const defDays = () => (Number.isFinite(Number(creditCfg.expiryDays)) && creditCfg.expiryDays !== null && creditCfg.expiryDays !== undefined ? Number(creditCfg.expiryDays) : 365);

  // ---------- 크레딧 유효기간 (전체 기본값) ----------
  function creditExpiryCard() {
    const days = h('input', { type: 'number', min: 0, max: 3650, value: String(defDays()), 'aria-label': '크레딧 기본 유효기간(일)' });
    const save = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '유효기간 저장' });
    save.addEventListener('click', () => guard(save, async () => {
      const n = Math.floor(Number(days.value)); if (!Number.isFinite(n) || n < 0 || n > 3650) throw new Error('0~3650일로 적어 주세요. (0 = 만료 없음)');
      await set(ref(db, 'creditConfig'), { expiryDays: n, updatedAt: Date.now() }); creditCfg = { expiryDays: n }; log('billing.creditConfig', 'creditConfig', `유효기간 ${n}일`); toast('저장했어요. 앞으로 지급하는 크레딧부터 적용돼요.');
    }));
    return h('section', { class: 'bl-card' }, h('h3', { text: '크레딧 유효기간' }),
      h('p', { class: 'ac-note', text: '크레딧은 지급한 날부터 이 기간이 지나면 사라져요. 기본은 365일(1년)이고, 0으로 하면 만료되지 않아요. 이미 지급한 크레딧에는 영향이 없고 앞으로 지급하는 크레딧부터 적용돼요. 요금제·쿠폰·이벤트·지급마다 따로 정할 수도 있어요(칸을 비워 두면 이 기본값). 사용할 때는 먼저 만료되는 크레딧부터 차감돼요.' }),
      h('div', { class: 'bl-form' }, h('label', null, h('span', { text: '기본 유효기간 (일, 0 = 만료 없음)' }), days), h('div', { class: 'bl-btns' }, save)));
  }

  // ---------- 요금제 ----------
  function planRow(id, p) {
    const name = h('input', { type: 'text', value: p.name || '', maxlength: 30, 'aria-label': '요금제 이름' });
    const price = h('input', { type: 'number', min: 0, value: String(p.price || 0), 'aria-label': '월 요금(원)' });
    const cr = h('input', { type: 'number', min: 0, value: String(p.credits || 0), 'aria-label': '지급 크레딧' });
    const cdp = daysInput(p.creditDays, '이 요금제 크레딧 유효기간(일)');
    const perks = h('input', { type: 'text', value: (p.perks || []).join(', '), maxlength: 200, placeholder: '혜택을 쉼표로 구분', 'aria-label': '혜택' });
    const vis = h('input', { type: 'checkbox' }); vis.checked = p.visible !== false;
    const save = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '저장' });
    save.addEventListener('click', () => guard(save, async () => {
      if (!name.value.trim()) { toast('요금제 이름을 입력해 주세요.', 'err'); return; }
      const data = { name: name.value.trim(), price: Math.max(0, num(price.value)), credits: Math.max(0, num(cr.value)), perks: perks.value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12), visible: vis.checked, ...(daysVal(cdp) !== undefined ? { creditDays: daysVal(cdp) } : {}), order: Number(p.order) || Date.now() };
      await set(ref(db, 'plans/' + id), data); plans[id] = data; log('billing.plan.save', id, `${data.name} ${data.price}원`); toast('요금제를 저장했어요.');
    }));
    const del = h('button', { type: 'button', class: 'btn danger btn-sm', text: '삭제' });
    del.addEventListener('click', () => guard(del, async () => {
      if (!(await askConfirm({ title: '요금제를 삭제할까요?', message: `"${p.name || id}" 요금제가 목록에서 사라져요. 이미 이 요금제를 쓰는 회원에게는 만료일까지 그대로 적용돼요.`, okText: '삭제', danger: true }))) return;
      await set(ref(db, 'plans/' + id), null); delete plans[id]; log('billing.plan.delete', id, p.name || ''); render(); toast('삭제했어요.');
    }));
    return h('div', { class: 'bl-row' }, h('div', { class: 'bl-id', text: id }),
      h('label', null, h('span', { text: '이름' }), name), h('label', null, h('span', { text: '월 요금(원)' }), price), h('label', null, h('span', { text: '지급 크레딧 (요금제를 받으면 함께)' }), cr), h('label', null, h('span', { text: '크레딧 유효기간 (일, 빈칸=기본)' }), cdp),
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
    const cdc = daysInput(undefined, '쿠폰 크레딧 유효기간(일)');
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
      if (daysVal(cdc) !== undefined) data.creditDays = daysVal(cdc);
      if (exp.value) data.expiresAt = new Date(exp.value + 'T23:59:59').getTime();
      await set(ref(db, 'coupons/' + c), data); coupons[c] = data; log('billing.coupon.create', c, data.type === 'plan' ? `요금제 ${data.plan} ${data.days}일` : `크레딧 ${data.credits}`); render(); toast('쿠폰을 만들었어요: ' + c);
    }));
    return h('div', { class: 'bl-form' }, h('label', { class: 'wide' }, h('span', { text: '쿠폰 번호' }), h('div', { class: 'bl-inline' }, code, gen)),
      h('label', null, h('span', { text: '종류' }), type), wc, wp, wd,
      h('label', null, h('span', { text: '사용 가능 횟수 (0 = 무제한)' }), max), h('label', null, h('span', { text: '쿠폰 만료일 (선택)' }), exp), h('label', null, h('span', { text: '받은 크레딧 유효기간 (일, 빈칸=기본)' }), cdc), h('label', { class: 'wide' }, h('span', { text: '메모' }), note), h('div', { class: 'bl-btns' }, mk));
  }
  function couponRow(c, v) {
    const what = v.type === 'plan' ? `요금제 ${(plans[v.plan] && plans[v.plan].name) || v.plan} ${v.days || 0}일` : `크레딧 ${v.credits || 0}`;
    const tog = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: v.active === false ? '다시 켜기' : '사용 중지' });
    tog.addEventListener('click', () => guard(tog, async () => { v.active = v.active === false; await set(ref(db, `coupons/${c}/active`), v.active); log('billing.coupon.toggle', c, v.active ? '다시 켬' : '사용 중지'); render(); }));
    const copy = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '복사' });
    copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(c); toast('복사했어요.'); } catch (e) { toast(c); } });
    const del = h('button', { type: 'button', class: 'btn danger btn-sm', text: '삭제' });
    del.addEventListener('click', () => guard(del, async () => {
      if (!(await askConfirm({ title: '쿠폰을 삭제할까요?', message: `${c} · ${what}. 이미 쓴 회원의 혜택은 그대로예요.`, okText: '삭제', danger: true }))) return;
      await set(ref(db, 'coupons/' + c), null); delete coupons[c]; log('billing.coupon.delete', c, ''); render(); toast('삭제했어요.');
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
      const gd = daysInput(undefined, '유효기간(일)');
      const give = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '크레딧 지급/회수' });
      give.addEventListener('click', () => guard(give, async () => {
        const n = num(amt.value); if (!n) { toast('0이 아닌 숫자를 넣어 주세요.', 'err'); return; }
        if (!(await askConfirm({ title: n > 0 ? '크레딧을 지급할까요?' : '크레딧을 회수할까요?', message: `${target} · ${n > 0 ? '+' : ''}${n}`, okText: '확인', danger: n < 0 }))) return;
        const cd = daysVal(gd); show(await api('grant', { email: target, credits: n, reason: why.value, ...(cd !== undefined ? { creditDays: cd } : {}) })); toast('반영했어요.');
      }));
      const ps = h('select', { 'aria-label': '요금제' }); Object.keys(plans).forEach((id) => ps.appendChild(h('option', { value: id, text: plans[id].name || id })));
      const dd = h('input', { type: 'number', min: 0, value: '30', 'aria-label': '이용 일수(0=기한 없음)' });
      const withCr = h('input', { type: 'checkbox' }); withCr.checked = true;
      const setp = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '요금제 적용' });
      setp.addEventListener('click', () => guard(setp, async () => {
        if (!ps.value) { toast('요금제를 먼저 만들어 주세요.', 'err'); return; }
        if (!(await askConfirm({ title: '요금제를 적용할까요?', message: `${target} → ${(plans[ps.value] || {}).name || ps.value} (${num(dd.value) ? num(dd.value) + '일' : '기한 없음'})`, okText: '적용' }))) return;
        show(await api('setPlan', { email: target, plan: ps.value, days: num(dd.value), withCredits: withCr.checked })); toast('적용했어요.' + (withCr.checked && (plans[ps.value] || {}).credits ? ` 요금제 크레딧 ${plans[ps.value].credits}도 함께 지급했어요.` : ''));
      }));
      out.append(h('p', { class: 'bl-sum' }, h('b', { text: r.user.email }), ` · 요금제 ${b.plan}${b.planUntil ? ' (~' + when(b.planUntil) + ')' : ''} · 크레딧 ${b.credits}`),
        h('div', { class: 'bl-inline' }, amt, why, gd, give), h('div', { class: 'bl-inline' }, ps, dd, h('label', { class: 'chk' }, withCr, h('span', { text: '요금제 크레딧도 함께' })), setp));
    };
    find.addEventListener('click', () => guard(find, async () => { if (!email.value.trim()) return; show(await api('lookup', { email: email.value.trim() })); }));
    email.addEventListener('keydown', (e) => { if (e.key === 'Enter') find.click(); });
    return h('section', { class: 'bl-card' }, h('h3', { text: '회원 크레딧 · 요금제 지급' }), h('div', { class: 'bl-inline' }, email, find), out);
  }

  // ---------- 결제 설정 (Google Pay) ----------
  function payCard() {
    const mode = h('select', { 'aria-label': '결제 모드' }, h('option', { value: 'test', text: '테스트 결제 (실제 청구 없음)' }), h('option', { value: 'live', text: '실제 결제' }));
    mode.value = pay.mode === 'live' ? 'live' : 'test';
    const gw = h('input', { type: 'text', value: pay.gateway || '', placeholder: '결제대행사 코드 (예: stripe)', 'aria-label': '게이트웨이' });
    const gwm = h('input', { type: 'text', value: pay.gatewayMerchantId || '', placeholder: '대행사가 준 판매자 ID', 'aria-label': '게이트웨이 판매자 ID' });
    const mid = h('input', { type: 'text', value: pay.merchantId || '', placeholder: 'Google Pay 판매자 ID (BCR2DN...)', 'aria-label': 'Google 판매자 ID' });
    const mnm = h('input', { type: 'text', value: pay.merchantName || 'PAL', maxlength: 40, 'aria-label': '결제창에 표시할 상호' });
    const save = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '결제 설정 저장' });
    save.addEventListener('click', () => guard(save, async () => {
      const live = mode.value === 'live';
      if (live && pay.mode !== 'live' && !(await askConfirm({ title: '실제 결제를 켤까요?', message: '켜면 회원 화면에 Google Pay 결제 버튼이 열려요. 게이트웨이 연결이 끝나기 전에는 결제가 진행되지 않고 "준비 중"으로 안내돼요.', okText: '실제 결제 켜기', danger: true }))) return;
      const data = { mode: mode.value, gateway: gw.value.trim(), gatewayMerchantId: gwm.value.trim(), merchantId: mid.value.trim(), merchantName: mnm.value.trim() || 'PAL', updatedAt: Date.now() };
      await set(ref(db, 'paymentConfig'), data); pay = data; toast('결제 설정을 저장했어요.');
    }));
    // 테스트 결제 버튼
    const ps = h('select', { 'aria-label': '테스트할 요금제' }); Object.keys(plans).forEach((id) => ps.appendChild(h('option', { value: id, text: (plans[id].name || id) + ' · ' + won(plans[id].price) })));
    const tb = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', id: 'bl-testpay', text: 'Google Pay 테스트 결제' });
    tb.addEventListener('click', () => guard(tb, async () => {
      if (!ps.value) { toast('먼저 요금제를 만들어 주세요.', 'err'); return; }
      if (!window.PalGPay) throw new Error('결제 도우미를 불러오지 못했어요.');
      let token;
      try { token = await window.PalGPay.pay({ test: true, cfg: pay, price: plans[ps.value].price, label: plans[ps.value].name }); }
      catch (e) { if (e.canceled) { toast(e.message); return; } throw e; }
      const r = await api('pay', { plan: ps.value, token, test: true });
      toast('테스트 결제 완료 (청구 없음) · 내 계정에 ' + (plans[ps.value].name || ps.value) + ' 적용됐어요.');
    }));
    return h('section', { class: 'bl-card' }, h('h3', { text: '결제 (Google Pay)' }),
      h('p', { class: 'ac-note', text: '카드 번호는 Google 결제창이 받아요. 테스트 결제는 돈이 청구되지 않고, 내 관리자 계정에 요금제·크레딧이 적용돼서 흐름을 확인할 수 있어요. 실제 결제는 결제대행사(게이트웨이)와 Google 판매자 승인이 끝난 뒤에 열려요.' }),
      h('div', { class: 'bl-form' },
        h('label', null, h('span', { text: '모드' }), mode), h('label', null, h('span', { text: '게이트웨이' }), gw), h('label', null, h('span', { text: '게이트웨이 판매자 ID' }), gwm),
        h('label', null, h('span', { text: 'Google 판매자 ID' }), mid), h('label', null, h('span', { text: '결제창 상호' }), mnm), h('div', { class: 'bl-btns' }, save)),
      h('div', { class: 'bl-inline' }, ps, tb));
  }


  // ---------- 생일 · 가입 기념일 혜택 (회원 화면 "요금제 · 크레딧 > 기념일 혜택") ----------
  function benefitCard() {
    const KINDS = [['birthday', '생일 선물', '회원이 내 계정에서 생일 등록·동의를 한 경우에만 받을 수 있어요.'], ['anniversary', '가입 기념일 선물', '가입한 지 1년이 지난 해부터, 가입일(월·일) 기간에 받을 수 있어요.']];
    const rows = KINDS.map(([k, name, note]) => {
      const c = benefit[k] || {};
      const on = h('input', { type: 'checkbox' }); on.checked = c.enabled === true;
      const cr = h('input', { type: 'number', min: 0, max: 10000000, value: c.credits || 0, 'aria-label': name + ' 크레딧' });
      const wd = h('input', { type: 'number', min: 1, max: 30, value: c.windowDays || 7, 'aria-label': name + ' 받을 수 있는 일수' });
      const cdk = daysInput(c.creditDays, name + ' 크레딧 유효기간(일)');
      return { k, on, cr, wd, cdk, el: h('div', { class: 'bl-form', style: 'margin-bottom:10px' }, h('label', { class: 'sw sc-sw' }, on, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text: name + ' 사용' }), h('small', { text: note }))), h('label', null, h('span', { text: '지급 크레딧' }), cr), h('label', null, h('span', { text: '받을 수 있는 기간 (일)' }), wd), h('label', null, h('span', { text: '크레딧 유효기간 (일, 빈칸=기본)' }), cdk)) };
    });
    const save = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '혜택 설정 저장' });
    save.addEventListener('click', () => guard(save, async () => {
      const data = {}; rows.forEach((r) => { data[r.k] = { enabled: r.on.checked, credits: Math.max(0, Math.min(10000000, Math.floor(Number(r.cr.value) || 0))), windowDays: Math.max(1, Math.min(30, Math.floor(Number(r.wd.value) || 7))), ...(daysVal(r.cdk) !== undefined ? { creditDays: daysVal(r.cdk) } : {}) }; });
      if (Object.values(data).some((d) => d.enabled && d.credits < 1)) throw new Error('사용을 켠 혜택은 지급 크레딧을 1 이상으로 정해 주세요.');
      await set(ref(db, 'benefitConfig'), data); benefit = data; log('billing.benefitConfig', 'benefitConfig', JSON.stringify(data).slice(0, 190)); toast('혜택 설정을 저장했어요.');
    }));
    return h('section', { class: 'bl-card' }, h('h3', { text: '생일 · 가입 기념일 혜택' }),
      h('p', { class: 'ac-note', text: '회원이 직접 "받기"를 눌러 크레딧을 받는 방식이고, 해마다 한 번씩만 받아요. 만 14세 미만 회원은 받을 수 없어요. 사용을 끄면 회원 화면에 "지금은 진행하지 않아요"로 보여요.' }),
      ...rows.map((r) => r.el), h('div', { class: 'bl-btns' }, save));
  }

  // ---------- 즉시 지급: 선택한 회원 / 전체 회원 ----------
  function bulkCard() {
    const type = h('select', { 'aria-label': '지급 대상' }, h('option', { value: 'list', text: '선택한 회원 (이메일)' }), h('option', { value: 'all', text: '전체 회원' }));
    const emails = h('textarea', { rows: 4, placeholder: '이메일을 한 줄에 하나씩 (또는 쉼표로 구분, 최대 200명)', 'aria-label': '지급할 회원 이메일' });
    const credits = h('input', { type: 'number', min: 0, max: 1000000, placeholder: '예: 100', 'aria-label': '지급 크레딧' });
    const plan = h('select', { 'aria-label': '지급할 요금제' }, h('option', { value: '', text: '요금제는 지급 안 함' }), ...Object.keys(plans).map((id) => h('option', { value: id, text: (plans[id].name || id) })));
    const days = h('input', { type: 'number', min: 0, max: 3650, placeholder: '기간(일), 0=기간 없음', 'aria-label': '요금제 기간(일)' });
    const reason = h('input', { type: 'text', maxlength: 80, placeholder: '지급 사유 (회원 크레딧 내역에 보여요) 예: 서비스 점검 보상', 'aria-label': '지급 사유' });
    const cdb = daysInput(undefined, '크레딧 유효기간(일)');
    const planCr = h('input', { type: 'checkbox' }); planCr.checked = true;
    const minors = h('input', { type: 'checkbox' }); minors.checked = true;
    const confirmWord = h('input', { type: 'text', placeholder: '전체지급', 'aria-label': '전체 지급 확인 문구', autocomplete: 'off' });
    const confirmBox = h('label', { class: 'int-f' }, h('span', { text: '전체 지급 확인: "전체지급" 을 입력해 주세요' }), confirmWord);
    const out = h('div', { class: 'ac-note', role: 'status' });
    const emailsWrap = h('div', { class: 'wide' }, h('label', null, h('span', { text: '회원 이메일' }), emails));
    const sync = () => { emailsWrap.hidden = type.value !== 'list'; confirmBox.hidden = type.value !== 'all'; };
    type.addEventListener('change', sync);
    const payload = () => {
      const base = { audience: type.value === 'all' ? { type: 'all' } : { type: 'list', emails: emails.value.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean) }, credits: Number(credits.value) || 0, planId: plan.value, planDays: Number(days.value) || 0, reason: reason.value.trim(), excludeMinors: minors.checked, planCredits: planCr.checked };
      if (!base.credits) delete base.credits;
      const cd = daysVal(cdb); if (cd !== undefined) base.creditDays = cd;
      return base;
    };
    async function loop(dry, batchId) {
      let tok = '', tot = { processed: 0, granted: 0, skippedMinor: 0, skippedDisabled: 0, skippedDone: 0, failed: 0, missing: [] }, pages = 0;
      do {
        const r = await api('bulkGrant', { ...payload(), dryRun: dry, batchId, confirm: type.value === 'all' ? confirmWord.value.trim() : undefined, pageToken: tok || undefined });
        Object.keys(tot).forEach((k) => { if (k === 'missing') tot.missing = tot.missing.concat(r.missing || []); else tot[k] += r[k] || 0; });
        tok = r.nextPageToken || ''; pages++;
        out.textContent = `${dry ? '확인 중…' : '지급 중…'} ${tot.processed}명 처리`;
      } while (tok && pages < 200);
      return tot;
    }
    const sum = (t, dry) => `${dry ? '대상' : '지급'} ${t.granted}명 · 만 14세 미만 제외 ${t.skippedMinor}명 · 이용 중지 ${t.skippedDisabled}명` + (t.skippedDone ? ` · 이미 지급됨 ${t.skippedDone}명` : '') + (t.failed ? ` · 실패 ${t.failed}명` : '') + (t.missing.length ? ` · 없는 이메일 ${t.missing.length}개(${t.missing.slice(0, 3).join(', ')}${t.missing.length > 3 ? ' …' : ''})` : '');
    const check = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '대상 미리보기' });
    check.addEventListener('click', () => guard(check, async () => { const t = await loop(true); out.textContent = '미리보기 · ' + sum(t, true); }));
    const run = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '지금 지급하기' });
    run.addEventListener('click', () => guard(run, async () => {
      const p = payload();
      if (!p.reason) throw new Error('지급 사유를 적어 주세요.');
      if (!p.credits && !p.planId) throw new Error('지급할 크레딧이나 요금제를 정해 주세요.');
      if (type.value === 'all' && confirmWord.value.trim() !== '전체지급') throw new Error('전체 지급은 확인 문구("전체지급")를 입력해야 해요.');
      const pre = await loop(true);
      if (!pre.granted) { out.textContent = '지급할 대상이 없어요. · ' + sum(pre, true); return; }
      if (!(await askConfirm({ title: `${pre.granted}명에게 지급할까요?`, message: `${p.credits ? '크레딧 ' + p.credits : ''}${p.credits && p.planId ? ' + ' : ''}${p.planId ? '요금제 ' + (plans[p.planId] && plans[p.planId].name || p.planId) + (p.planDays ? ' ' + p.planDays + '일' : '') : ''} · 사유: ${p.reason}. 지급 후에는 되돌릴 수 없어요.` }))) return;
      const batchId = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); // 같은 사람에게 두 번 지급되지 않게 해요
      const t = await loop(false, batchId);
      out.textContent = '지급 완료 · ' + sum(t, false); toast('지급을 마쳤어요.'); log('billing.bulkGrant', type.value === 'all' ? '전체' : `${p.audience.emails.length}명`, p.reason);
    }));
    sync();
    return h('section', { class: 'bl-card' }, h('h3', { text: '즉시 지급 (선택한 회원 · 전체 회원)' }),
      h('p', { class: 'ac-note', text: '크레딧이나 요금제를 지금 바로 지급해요. 회원 화면의 크레딧 내역에 사유와 함께 남아요. 전체 지급은 한 번에 200명씩 나눠 처리하고, 같은 지급을 다시 눌러도 두 번 지급되지 않아요.' }),
      h('div', { class: 'bl-form' }, h('label', null, h('span', { text: '지급 대상' }), type), emailsWrap,
        h('label', null, h('span', { text: '크레딧' }), credits), h('label', null, h('span', { text: '요금제 (선택)' }), plan), h('label', null, h('span', { text: '요금제 기간(일)' }), days),
        h('label', null, h('span', { text: '크레딧 유효기간 (일, 빈칸=기본, 0=만료 없음)' }), cdb),
        h('label', { class: 'sw sc-sw wide' }, planCr, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text: '요금제를 지급하면 그 요금제의 크레딧도 함께' }), h('small', { text: '기본: 함께 지급. 끄면 요금제만 지급해요.' }))),
        h('label', { class: 'wide' }, h('span', { text: '지급 사유' }), reason), confirmBox,
        h('label', { class: 'sw sc-sw wide' }, minors, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text: '만 14세 미만 회원 제외' }), h('small', { text: '법정대리인 동의가 필요한 아동 계정에는 혜택을 지급하지 않아요. (기본: 제외)' }))),
        h('div', { class: 'bl-btns' }, check, run)), out);
  }

  // ---------- 기념일 이벤트 (관리자가 날짜·대상·보상을 직접 정해요) ----------
  function eventsCard() {
    const rows = Object.keys(events).sort((a, c) => (events[c].createdAt || 0) - (events[a].createdAt || 0)).map((id) => {
      const e = events[id], on = e.enabled === true;
      const toggle = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: on ? '끄기' : '켜기' });
      toggle.addEventListener('click', () => guard(toggle, async () => { await set(ref(db, `benefitEvents/${id}/enabled`), !on); events[id].enabled = !on; log('billing.event', id, `${e.name} ${!on ? '켬' : '끔'}`); render(); }));
      const edit = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '고치기', onclick: () => { editing = { id, ...e }; render(); } });
      const del = h('button', { type: 'button', class: 'btn danger btn-sm', text: '삭제' });
      del.addEventListener('click', () => guard(del, async () => { if (!(await askConfirm({ title: `"${e.name}" 이벤트를 삭제할까요?`, message: '이미 받은 회원의 기록은 그대로예요.' }))) return; await set(ref(db, `benefitEvents/${id}`), null); delete events[id]; log('billing.event', id, `${e.name} 삭제`); render(); }));
      return h('div', { class: 'bl-row' }, h('b', { text: e.name }), h('span', { class: 'ac-note', text: `${e.from}${e.to && e.to !== e.from ? ' ~ ' + e.to : ''}${e.yearly ? ' · 매년' : ''} · ${e.audience === 'selected' ? '선택 ' + Object.keys(e.uids || {}).length + '명' : '전체'} · ${e.credits ? '크레딧 ' + e.credits : ''}${e.planId ? ' 요금제 ' + e.planId : ''}${on ? '' : ' · 꺼짐'}` }), h('div', { class: 'bl-btns' }, toggle, edit, del));
    });
    return h('section', { class: 'bl-card' }, h('h3', { text: '기념일 이벤트' }),
      h('p', { class: 'ac-note', text: '날짜와 보상, 받을 사람을 정하면 회원 화면(요금제·크레딧 > 기념일 혜택)에 "받기" 버튼이 떠요. 기간이 끝나면 저절로 사라지고, 매년 반복하면 해마다 한 번씩 받아요.' }),
      ...(rows.length ? rows : [h('p', { class: 'ac-note', text: '아직 만든 이벤트가 없어요.' })]), eventForm());
  }
  let editing = null;
  function eventForm() {
    const e = editing || { enabled: true, audience: 'all', excludeMinors: true, yearly: false };
    const name = h('input', { type: 'text', maxlength: 60, value: e.name || '', placeholder: '이벤트 이름 (회원에게 보여요) 예: PAL 창립 1주년', 'aria-label': '이벤트 이름' });
    const note = h('input', { type: 'text', maxlength: 200, value: e.note || '', placeholder: '짧은 안내 (선택)', 'aria-label': '안내 문구' });
    const from = h('input', { type: 'date', value: e.from || '', 'aria-label': '시작 날짜' }), to = h('input', { type: 'date', value: e.to || '', 'aria-label': '끝 날짜' });
    const yearly = h('input', { type: 'checkbox' }); yearly.checked = e.yearly === true;
    const credits = h('input', { type: 'number', min: 0, max: 10000000, value: e.credits || '', placeholder: '크레딧', 'aria-label': '지급 크레딧' });
    const plan = h('select', { 'aria-label': '지급할 요금제' }, h('option', { value: '', text: '요금제는 지급 안 함' }), ...Object.keys(plans).map((id) => h('option', { value: id, text: plans[id].name || id }))); plan.value = e.planId || '';
    const days = h('input', { type: 'number', min: 0, max: 3650, value: e.planDays || '', placeholder: '요금제 기간(일)', 'aria-label': '요금제 기간(일)' });
    const cde = daysInput(e.creditDays, '크레딧 유효기간(일)');
    const aud = h('select', { 'aria-label': '받을 사람' }, h('option', { value: 'all', text: '전체 회원' }), h('option', { value: 'selected', text: '선택한 회원만 (이메일)' })); aud.value = e.audience || 'all';
    const emails = h('textarea', { rows: 3, placeholder: '이메일을 한 줄에 하나씩', 'aria-label': '받을 회원 이메일' }); emails.value = (e.emails || []).join('\n');
    const minors = h('input', { type: 'checkbox' }); minors.checked = e.excludeMinors !== false;
    const enabled = h('input', { type: 'checkbox' }); enabled.checked = e.enabled !== false;
    const emailsWrap = h('div', { class: 'wide' }, h('label', null, h('span', { text: '회원 이메일' }), emails));
    const sync = () => { emailsWrap.hidden = aud.value !== 'selected'; }; aud.addEventListener('change', sync);
    const save = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: editing ? '이벤트 저장' : '이벤트 만들기' });
    save.addEventListener('click', () => guard(save, async () => {
      if (!name.value.trim()) throw new Error('이벤트 이름을 적어 주세요.');
      if (!from.value) throw new Error('시작 날짜를 정해 주세요.');
      const end = to.value || from.value; if (end < from.value) throw new Error('끝 날짜가 시작 날짜보다 빨라요.');
      if (yearly.checked && from.value.slice(0, 4) !== end.slice(0, 4)) throw new Error('매년 반복하는 이벤트는 같은 해 안의 기간으로 정해 주세요.');
      const cr = Math.max(0, Math.floor(Number(credits.value) || 0)); if (!cr && !plan.value) throw new Error('지급할 크레딧이나 요금제를 정해 주세요.');
      const data = { name: name.value.trim(), note: note.value.trim(), enabled: enabled.checked, from: from.value, to: end, yearly: yearly.checked, credits: cr, planId: plan.value, planDays: Math.max(0, Math.floor(Number(days.value) || 0)), ...(daysVal(cde) !== undefined ? { creditDays: daysVal(cde) } : {}), audience: aud.value, excludeMinors: minors.checked, updatedAt: Date.now(), createdAt: (editing && editing.createdAt) || Date.now() };
      if (aud.value === 'selected') {
        const list = Array.from(new Set(emails.value.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))).slice(0, 500);
        if (!list.length) throw new Error('받을 회원의 이메일을 적어 주세요.');
        const uids = {}, missing = [];
        for (const em of list) { try { const r = await api('lookup', { email: em }); uids[r.user.uid] = true; } catch (er) { missing.push(em); } }
        if (missing.length) throw new Error('없는 이메일이 있어요: ' + missing.slice(0, 5).join(', '));
        data.uids = uids; data.emails = list;
      }
      const id = (editing && editing.id) || 'ev' + Date.now().toString(36);
      await set(ref(db, `benefitEvents/${id}`), data); events[id] = data; log('billing.event', id, `${data.name} ${editing ? '수정' : '생성'}`); editing = null; toast('이벤트를 저장했어요.'); render();
    }));
    const cancel = editing ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '취소', onclick: () => { editing = null; render(); } }) : null;
    const f = h('div', { class: 'bl-form', style: 'margin-top:12px' }, h('h4', { class: 'int-h4', text: editing ? '이벤트 고치기' : '새 이벤트' }),
      h('label', { class: 'wide' }, h('span', { text: '이름' }), name), h('label', { class: 'wide' }, h('span', { text: '안내 문구' }), note),
      h('label', null, h('span', { text: '시작 날짜 (한국 시간)' }), from), h('label', null, h('span', { text: '끝 날짜 (포함)' }), to),
      h('label', { class: 'sw sc-sw wide' }, yearly, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text: '매년 반복' }), h('small', { text: '켜면 해마다 같은 월·일에 한 번씩 받을 수 있어요. 끄면 이 기간에 딱 한 번이에요.' }))),
      h('label', null, h('span', { text: '크레딧' }), credits), h('label', null, h('span', { text: '요금제 (선택)' }), plan), h('label', null, h('span', { text: '요금제 기간(일)' }), days),
      h('label', null, h('span', { text: '크레딧 유효기간 (일, 빈칸=기본)' }), cde), h('label', null, h('span', { text: '받을 사람' }), aud), emailsWrap,
      h('label', { class: 'sw sc-sw wide' }, minors, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text: '만 14세 미만 회원 제외' }), h('small', { text: '기본은 제외예요.' }))),
      h('label', { class: 'sw sc-sw wide' }, enabled, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text: '바로 공개' }))),
      h('div', { class: 'bl-btns' }, save, cancel));
    sync(); return f;
  }

  function render() {
    root.textContent = '';
    root.append(payCard(), creditExpiryCard(), plansCard(), couponsCard(), bulkCard(), benefitCard(), eventsCard(), memberCard());
  }
  return { show: load };
}

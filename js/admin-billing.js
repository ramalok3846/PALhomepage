// 관리자 > 요금·쿠폰: 요금제 편집, 쿠폰 발급, 회원 크레딧·요금제 지급
// 요금제(plans)·쿠폰(coupons)은 Realtime Database에 바로 저장하고(규칙: 요금 담당만 쓰기),
// 회원별 크레딧·요금제 변경은 서버 API(/api/billing)가 처리해요.
export function init(ctx) {
  const { h, $, toast, askConfirm, P, rtdb, audit } = ctx;
  const log = (a, t, d) => { if (audit) audit(a, t, d); };
  const { db, ref, get, set } = rtdb;
  const root = $('#bl-root');
  let plans = {}, coupons = {}, pay = { mode: 'test' }, benefit = {};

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
      await set(ref(db, 'plans/' + id), data); plans[id] = data; log('billing.plan.save', id, `${data.name} ${data.price}원`); toast('요금제를 저장했어요.');
    }));
    const del = h('button', { type: 'button', class: 'btn danger btn-sm', text: '삭제' });
    del.addEventListener('click', () => guard(del, async () => {
      if (!(await askConfirm({ title: '요금제를 삭제할까요?', message: `"${p.name || id}" 요금제가 목록에서 사라져요. 이미 이 요금제를 쓰는 회원에게는 만료일까지 그대로 적용돼요.`, okText: '삭제', danger: true }))) return;
      await set(ref(db, 'plans/' + id), null); delete plans[id]; log('billing.plan.delete', id, p.name || ''); render(); toast('삭제했어요.');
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
      await set(ref(db, 'coupons/' + c), data); coupons[c] = data; log('billing.coupon.create', c, data.type === 'plan' ? `요금제 ${data.plan} ${data.days}일` : `크레딧 ${data.credits}`); render(); toast('쿠폰을 만들었어요: ' + c);
    }));
    return h('div', { class: 'bl-form' }, h('label', { class: 'wide' }, h('span', { text: '쿠폰 번호' }), h('div', { class: 'bl-inline' }, code, gen)),
      h('label', null, h('span', { text: '종류' }), type), wc, wp, wd,
      h('label', null, h('span', { text: '사용 가능 횟수 (0 = 무제한)' }), max), h('label', null, h('span', { text: '만료일 (선택)' }), exp), h('label', { class: 'wide' }, h('span', { text: '메모' }), note), h('div', { class: 'bl-btns' }, mk));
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
      return { k, on, cr, wd, el: h('div', { class: 'bl-form', style: 'margin-bottom:10px' }, h('label', { class: 'sw sc-sw' }, on, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text: name + ' 사용' }), h('small', { text: note }))), h('label', null, h('span', { text: '지급 크레딧' }), cr), h('label', null, h('span', { text: '받을 수 있는 기간 (일)' }), wd)) };
    });
    const save = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '혜택 설정 저장' });
    save.addEventListener('click', () => guard(save, async () => {
      const data = {}; rows.forEach((r) => { data[r.k] = { enabled: r.on.checked, credits: Math.max(0, Math.min(10000000, Math.floor(Number(r.cr.value) || 0))), windowDays: Math.max(1, Math.min(30, Math.floor(Number(r.wd.value) || 7))) }; });
      if (Object.values(data).some((d) => d.enabled && d.credits < 1)) throw new Error('사용을 켠 혜택은 지급 크레딧을 1 이상으로 정해 주세요.');
      await set(ref(db, 'benefitConfig'), data); benefit = data; log('billing.benefitConfig', 'benefitConfig', JSON.stringify(data).slice(0, 190)); toast('혜택 설정을 저장했어요.');
    }));
    return h('section', { class: 'bl-card' }, h('h3', { text: '생일 · 가입 기념일 혜택' }),
      h('p', { class: 'ac-note', text: '회원이 직접 "받기"를 눌러 크레딧을 받는 방식이고, 해마다 한 번씩만 받아요. 만 14세 미만 회원은 받을 수 없어요. 사용을 끄면 회원 화면에 "지금은 진행하지 않아요"로 보여요.' }),
      ...rows.map((r) => r.el), h('div', { class: 'bl-btns' }, save));
  }

  function render() {
    root.textContent = '';
    root.append(payCard(), plansCard(), couponsCard(), benefitCard(), memberCard());
  }
  return { show: load };
}

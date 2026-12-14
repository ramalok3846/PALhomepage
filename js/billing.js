// 요금제 · 크레딧: 현재 요금제와 크레딧, 요금제 선택(Google Pay), 쿠폰 등록, 생일·가입 기념일 혜택, 크레딧 내역
// 서버: /api/billing (me · redeem · pay · benefits · claimBenefit) — 금액과 지급은 항상 서버가 정해요.
import { app } from '/js/firebase-init.js?v=20261214a';
import { getDatabase, ref, get } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const Mb = window.Mb, { h, ic } = Mb;
const db = getDatabase(app);
const root = document.getElementById('mb-root');
document.getElementById('mb-yr').textContent = new Date().getFullYear();
Mb.shell('billing');
document.getElementById('mb-hero').replaceWith(Mb.hero('PLAN & CREDIT', '요금제 · 크레딧', '내 요금제와 크레딧, 쿠폰과 기념일 혜택을 한곳에서 확인해요.'));

const guard = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { console.error(e); Mb.toast(e.canceled ? e.message : (Mb.errText(e)), e.canceled ? '' : 'err'); } finally { btn.disabled = false; } };
const pub = async (p) => { try { return (await get(ref(db, p))).val(); } catch (e) { return null; } };
const card = (id, icon, title, sub, ...kids) => h('section', { class: 'mb-card', id }, h('h2', null, ic(icon), title), sub ? h('p', { class: 'sub', text: sub }) : null, ...kids);

function summary(b, plans) {
  const nm = (plans[b.plan] && plans[b.plan].name) || (b.plan === 'free' ? '무료' : b.plan);
  const left = b.planUntil ? Math.ceil((b.planUntil - Date.now()) / 86400e3) : 0;
  const soon = (b.lots || []).find((l) => l.exp > 0);
  return h('section', { class: 'mb-stats', id: 'summary' },
    h('div', { class: 'mb-stat' }, h('div', { class: 'k' }, ic('card'), '현재 요금제'), h('div', { class: 'big', text: nm }), h('div', { class: 's', text: b.planUntil ? `${Mb.fmtDate(b.planUntil)}까지 (${left > 0 ? left + '일 남음' : '오늘 끝나요'})` : b.plan === 'free' ? '기간 제한 없이 이용 중이에요.' : '기간 제한 없이 이용 중이에요.' }), b.expired ? h('div', { class: 's', style: 'color:var(--warn)', text: '이용하던 요금제 기간이 끝나 무료로 돌아왔어요.' }) : null),
    h('div', { class: 'mb-stat' }, h('div', { class: 'k' }, ic('coin'), '보유 크레딧'), h('div', { class: 'big', text: Mb.num(b.credits) }), h('div', { class: 's', text: soon ? `가장 먼저 ${Mb.num(soon.remaining)}크레딧이 ${Mb.fmtDate(soon.exp)}에 만료돼요 (${Math.max(0, Math.ceil((soon.exp - Date.now()) / 86400e3))}일 남음)` : (b.credits ? '유효기간 없이 쓸 수 있어요.' : '아직 크레딧이 없어요.') })));
}

function plansCard(b, plans, payCfg, minor, refresh) {
  const vis = Object.keys(plans).filter((k) => plans[k] && plans[k].visible !== false).sort((a, c) => (plans[a].order || 0) - (plans[c].order || 0));
  const live = payCfg && payCfg.mode === 'live';
  const kids = [];
  if (minor) kids.push(h('div', { class: 'mb-msg info', style: 'margin:0 0 14px', text: '만 14세 미만 회원은 유료 결제를 이용할 수 없어요.' }));
  if (!vis.length) kids.push(h('div', { class: 'mb-empty', text: '지금 선택할 수 있는 요금제가 없어요.' }));
  else kids.push(h('div', { class: 'mb-plans' }, vis.map((k) => {
    const p = plans[k], on = b.plan === k;
    const btn = h('button', { type: 'button', class: 'mb-btn ' + (on ? '' : 'pri'), disabled: on || !live || minor, text: on ? '이용 중' : minor ? '결제할 수 없어요' : live ? 'Google Pay로 결제' : '결제 준비 중' });
    btn.addEventListener('click', () => guard(btn, async () => {
      if (!window.PalGPay) throw new Error('결제 도우미를 불러오지 못했어요.');
      const token = await window.PalGPay.pay({ test: false, cfg: payCfg, price: p.price, label: p.name });
      try { await Mb.api('pay', { plan: k, token }); Mb.toast('결제가 완료됐어요.'); refresh(); }
      catch (e) { if (['payment_gateway_not_configured', 'payment_not_implemented', 'live_disabled'].includes(e.code)) throw new Error('결제는 곧 열릴 예정이에요. 조금만 기다려 주세요.'); throw e; }
    }));
    const perks = [].concat(p.credits ? [`크레딧 ${Mb.num(p.credits)} 함께 지급`] : [], p.perks || []);
    return h('div', { class: 'mb-plan' + (on ? ' on' : '') }, h('h3', null, p.name || k, on ? h('span', { class: 'mb-pill ac', text: '이용 중' }) : null),
      h('div', { class: 'price' }, p.price ? Mb.num(p.price) + '원' : '무료', p.periodDays ? h('small', { text: ` / ${p.periodDays}일` }) : null),
      perks.length ? h('ul', null, perks.map((t) => h('li', null, ic('check'), t))) : null, btn);
  })));
  kids.push(h('p', { class: 'sub', style: 'margin:14px 0 0;font-size:.82rem', }, '결제·환불은 ', h('a', { href: '/refund', style: 'text-decoration:underline;text-underline-offset:3px', text: '환불 정책' }), '을 따라요. 카드 정보는 Google 결제창이 받고 PAL은 저장하지 않아요.'));
  return card('plans', 'card', '요금제', '필요한 만큼 골라 쓰세요.', ...kids);
}

function couponCard(refresh) {
  const code = h('input', { type: 'text', maxlength: 32, placeholder: '쿠폰 번호 입력', autocomplete: 'off', 'aria-label': '쿠폰 번호', style: 'text-transform:uppercase' });
  const msg = h('div', { class: 'mb-msg', role: 'alert' });
  const go = h('button', { type: 'button', class: 'mb-btn pri', text: '등록' });
  const run = () => guard(go, async () => {
    if (!code.value.trim()) return;
    msg.textContent = ''; msg.className = 'mb-msg';
    try { const r = await Mb.api('redeem', { code: code.value }); msg.textContent = '쿠폰을 등록했어요: ' + r.applied.join(', '); msg.className = 'mb-msg ok'; code.value = ''; refresh(true); }
    catch (e) { msg.textContent = e.message; msg.className = 'mb-msg'; }
  });
  go.addEventListener('click', run); code.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
  return card('coupon', 'tag', '쿠폰 등록', '쿠폰 번호는 한 계정에서 한 번만 쓸 수 있어요.', h('div', { style: 'display:grid;grid-template-columns:1fr auto;gap:10px;max-width:520px' }, code, go), msg);
}

function benefitsCard(bn, refresh) {
  if (!bn) return null;
  const KIND = { birthday: ['gift', '생일 선물', '생일 기간에 한 번'], anniversary: ['sparkle', '가입 기념일 선물', '가입 기념일 기간에 한 번'] };
  const rows = Object.keys(KIND).map((k) => {
    const s = bn.kinds[k]; if (!s) return null;
    const [icon, title, when] = KIND[k];
    let desc, btn = null;
    if (bn.blocked) desc = '만 14세 미만 회원은 혜택을 받을 수 없어요.';
    else if (!s.open) desc = '지금은 진행하지 않아요.';
    else if (k === 'birthday' && s.why === 'no_birthday') { desc = `${when} 크레딧 ${Mb.num(s.credits)}을 드려요.`; btn = h('a', { class: 'mb-btn sm', href: '/account#privacy', text: '생일 등록하러 가기' }); }
    else if (s.claimed) desc = '이번에는 이미 받았어요. 다음 기념일에 또 만나요.';
    else if (s.available) { desc = `크레딧 ${Mb.num(s.credits)}을 받을 수 있어요. (${Mb.fmtDate(s.claimable.until - 1)}까지)`; btn = h('button', { type: 'button', class: 'mb-btn pri sm', text: '받기' }); btn.addEventListener('click', () => guard(btn, async () => { const r = await Mb.api('claimBenefit', { kind: k }); Mb.toast(`크레딧 ${Mb.num(r.credits)}을 받았어요.`); refresh(true); })); }
    else desc = `${when} 크레딧 ${Mb.num(s.credits)}을 드려요. 아직 기간이 아니에요.`;
    return h('div', { class: 'mb-gift' }, h('div', { class: 'gi' }, ic(icon)), h('div', null, h('b', { text: title }), h('small', { text: desc })), btn);
  }).filter(Boolean);
  (bn.events || []).forEach((ev) => {
    const parts = [ev.credits ? `크레딧 ${Mb.num(ev.credits)}` : '', ev.planId ? `요금제 ${ev.planId}${ev.planDays ? ' ' + ev.planDays + '일' : ''}` : ''].filter(Boolean).join(' + ');
    let desc = `${parts}${ev.note ? ' · ' + ev.note : ''} (${Mb.fmtDate(ev.until - 1)}까지)`, btn = null;
    if (ev.blocked === 'minor') desc = '만 14세 미만 회원은 받을 수 없어요.';
    else if (ev.claimed) desc = '이미 받았어요.';
    else if (ev.available) { btn = h('button', { type: 'button', class: 'mb-btn pri sm', text: '받기' }); btn.addEventListener('click', () => guard(btn, async () => { await Mb.api('claimBenefit', { kind: 'event', id: ev.id }); Mb.toast(`"${ev.name}" 선물을 받았어요.`); refresh(true); })); }
    rows.push(h('div', { class: 'mb-gift' }, h('div', { class: 'gi' }, ic('sparkle')), h('div', null, h('b', { text: ev.name }), h('small', { text: desc })), btn));
  });
  if (!rows.length) return null;
  return card('benefits', 'gift', '기념일 혜택', '생일, 가입 기념일, 진행 중인 이벤트 선물을 받을 수 있어요.', ...rows);
}

function ledgerCard(ledger, lots) {
  const kids = ledger.length ? [h('ul', { class: 'mb-list' }, ledger.map((l) => h('li', null, h('div', null, h('div', { text: l.reason || '내역' }), h('div', { class: 'd', text: Mb.fmtTime(l.ts) })), l.delta ? h('span', { class: l.delta > 0 ? 'mb-pos' : 'mb-neg', text: (l.delta > 0 ? '+' : '') + Mb.num(l.delta) }) : h('span', { class: 'd', text: '변동 없음' }))))] : [h('div', { class: 'mb-empty', text: '아직 크레딧 내역이 없어요.' })];
  const lotBox = lots && lots.length ? h('div', { style: 'margin-bottom:16px' }, h('b', { style: 'font-size:.9rem', text: '유효기간별 보유 크레딧' }), h('ul', { class: 'mb-list' }, lots.map((l) => h('li', null, h('div', null, h('div', { text: l.reason || '크레딧' }), h('div', { class: 'd', text: l.exp ? `${Mb.fmtDate(l.exp)}까지` : '유효기간 없음' })), h('span', { class: 'mb-pos', text: Mb.num(l.remaining) }))))) : null;
  return card('ledger', 'log', '크레딧 내역', '크레딧은 지급일로부터 정해진 기간(기본 1년)이 지나면 소멸해요. 최근 15건이에요.', lotBox, ...kids);
}

let seq = 0, plansCache = null, cfgCache = null;
async function render(u, soft) {
  const my = ++seq;
  if (!u) { root.replaceChildren(Mb.gate('로그인이 필요해요', '요금제와 크레딧을 보려면 먼저 로그인해 주세요.')); return; }
  if (!soft) root.replaceChildren(h('div', { class: 'mb-spin', role: 'status' }));
  try {
    if (!plansCache) { const [p, c] = await Promise.all([pub('plans'), pub('paymentConfig')]); plansCache = p || {}; cfgCache = c || {}; }
    const [me, bn, minor] = await Promise.all([Mb.api('me'), Mb.api('benefits').then((x) => x.benefits).catch(() => null), pub(`minors/${u.uid}`)]);
    if (my !== seq) return;
    const refresh = (soft2) => render(window.palAuth.currentUser(), !!soft2);
    const isMinor = Mb.minorRestricted(minor) || !!(bn && bn.blocked);
    const SIDE = [['summary', 'coin', '요약'], ['plans', 'card', '요금제'], ['coupon', 'tag', '쿠폰 등록'], ['benefits', 'gift', '기념일 혜택'], ['ledger', 'log', '크레딧 내역']];
    const secs = [summary(me.billing, plansCache), plansCard(me.billing, plansCache, cfgCache, isMinor, () => refresh(true)), couponCard(refresh), benefitsCard(bn, refresh), ledgerCard(me.ledger || [], me.billing.lots)].filter(Boolean);
    const have = new Set(secs.map((s) => s.id));
    const side = h('nav', { class: 'mb-side', 'aria-label': '요금 메뉴' }, SIDE.filter((s) => have.has(s[0])).map((s, i) => h('a', { href: '#' + s[0], class: i === 0 ? 'on' : '', 'data-k': s[0] }, ic(s[1]), s[2])));
    root.replaceChildren(h('div', { class: 'mb-cols' }, side, h('div', { class: 'mb-main' }, secs)));
    if (window.IntersectionObserver) {
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) side.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.k === e.target.id)); }), { rootMargin: '-25% 0px -65% 0px' });
      secs.forEach((s) => io.observe(s));
    }
  } catch (e) {
    console.error(e);
    root.replaceChildren(h('div', { class: 'mb-card mb-gate' }, h('div', { class: 'gi' }, ic('alert')), h('h2', { text: '불러오지 못했어요' }), h('p', { text: e.message }), h('button', { type: 'button', class: 'mb-btn pri', onclick: () => render(window.palAuth.currentUser()) }, '다시 시도')));
  }
}
Mb.onUser((u) => render(u));

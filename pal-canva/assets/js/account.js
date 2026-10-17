import { requireUser } from './firebase.js';
import { loadBilling, statusOf, cancelSubscription, redeemMembership, fmtDay, fmtWon, PRICE } from './billing.js';
import { couponCards } from './billingui.js';
import { h, toast, confirmBox } from './ui.js';

const user = await requireUser();
const stateBox = document.getElementById('state');
const couponBox = document.getElementById('coupons');
let b;

function paint() {
  const s = statusOf(b);
  stateBox.innerHTML = '';
  stateBox.append(
    h('div', { class: 'sum-plan' }, h('b', {}, s.label), h('span', { class: s.pro ? 'pro-badge' : 'hint' }, s.pro ? 'PRO' : 'Free')),
    h('p', { class: 'modal-text', style: { margin: '0 0 12px' } }, s.sub)
  );
  const actions = h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } });
  if (s.autoRenew) {
    actions.appendChild(
      h('button', {
        class: 'btn ghost', type: 'button',
        onclick: async () => {
          const ok = await confirmBox('구독 해지', s.trialActive ? '무료체험 기간 안이라 해지해도 요금이 청구되지 않아요. 체험 종료일까지는 계속 PRO를 쓸 수 있어요. 해지할까요?' : '해지해도 이용 기간이 끝날 때까지는 PRO를 쓸 수 있어요. 해지할까요?', '해지하기', true);
          if (!ok) return;
          try {
            await cancelSubscription(user.uid);
            b.autoRenew = false;
            toast('해지했어요. 남은 기간 동안은 PRO를 쓸 수 있어요.', 'ok');
            paint();
          } catch (e) {
            toast('해지하지 못했어요.', 'error');
          }
        },
      }, '구독 해지')
    );
  } else {
    actions.appendChild(h('a', { class: 'btn primary', href: '/pal-canva/checkout/' }, b.trialUsed ? 'PRO 시작하기' : '1개월 무료체험 시작'));
  }
  actions.appendChild(h('a', { class: 'btn soft', href: '/pal-canva/pricing/' }, '요금제 보기'));
  stateBox.appendChild(actions);
  stateBox.appendChild(h('p', { class: 'sum-note' }, `월 ${fmtWon(PRICE)} · 테스트 모드라 실제 청구는 없어요.`));
  couponBox.innerHTML = '';
  couponBox.appendChild(couponCards(b, { onRedeem: redeem }));
}

async function redeem() {
  try {
    const until = await redeemMembership(user.uid);
    b.coupons.signup_member3.used = true;
    b.proUntil = until;
    toast(`멤버십 3개월 쿠폰을 사용했어요. ${fmtDay(until)}까지 PRO예요!`, 'ok', 4500);
    paint();
  } catch (e) {
    toast(e.message || '쿠폰을 사용하지 못했어요.', 'error');
  }
}

try {
  b = await loadBilling(user.uid);
  paint();
} catch (e) {
  console.error(e);
  stateBox.innerHTML = '<p class="hint">정보를 불러오지 못했어요. 새로고침해 주세요. (Firebase 규칙에 billing 항목이 없으면 저장이 거부돼요 — pal-canva/database.rules.merged.json 참고)</p>';
}

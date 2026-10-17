// PAL Design - PRO 요금제 / 무료체험 / 쿠폰 (테스트 모드)
//
// ※ 이 사이트의 결제는 테스트 모드입니다. 실제 결제·청구는 일어나지 않고, 카드 정보는 저장하지 않아요.
//    구독 상태와 쿠폰은 pal_canva/billing/{uid} 에 저장됩니다. (본인만 읽고 쓰기)
//
// pal_canva/billing/{uid} = {
//   proUntil: 밀리초,          // PRO 이용 가능 시각 (자동 갱신 중이면 무시)
//   autoRenew: boolean,        // 구독(정기결제) 중
//   trialUsed: boolean, trialEndsAt: 밀리초,
//   method: 'google-pay-test' | 'card-test', subscribedAt, agreedAt,
//   coupons: { signup_tpl3: {remaining,total,grantedAt}, signup_member3: {used,usedAt,grantedAt} }
// }

import { db, ref, get, update } from './firebase.js';

export const PRICE = 9900;
export const TRIAL_DAYS = 30;
const DAY = 86400000;
const P = 'pal_canva/billing';

export const COUPONS = {
  signup_tpl3: { title: '유료 템플릿 3회 무료 사용권', badge: '회원가입 기념', desc: 'PRO 템플릿을 3번까지 무료로 열 수 있어요.' },
  signup_member3: { title: '멤버십 3개월 무료 쿠폰', badge: '회원가입 기념', desc: 'PRO 멤버십을 3개월 동안 무료로 이용해요. 카드 등록 없이 바로 적용돼요.' },
};

// PRO 템플릿 (나머지는 누구나 무료)
export const PRO_TEMPLATE_IDS = new Set(['sale', 'slide-3col', 'birthday', 'poster-expo', 'notice']);
export const isProTemplate = (t) => !!t && PRO_TEMPLATE_IDS.has(t.id);

export const fmtWon = (n) => '₩' + Number(n).toLocaleString('ko-KR');
export function fmtDay(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

function fresh() {
  const now = Date.now();
  return {
    createdAt: now,
    trialUsed: false,
    autoRenew: false,
    proUntil: 0,
    coupons: {
      signup_tpl3: { remaining: 3, total: 3, grantedAt: now },
      signup_member3: { used: false, grantedAt: now },
    },
  };
}

/** 결제 정보를 읽어요. 처음이면 회원가입 기념 쿠폰 2장을 넣어 만들어요. */
export async function loadBilling(uid) {
  const snap = await get(ref(db, `${P}/${uid}`));
  if (snap.exists()) {
    const b = snap.val();
    b.coupons = b.coupons || {};
    return b;
  }
  const b = fresh();
  await update(ref(db), { [`${P}/${uid}`]: b });
  return b;
}

/** 지금 PRO 인지, 화면에 보여 줄 상태 */
export function statusOf(b, now = Date.now()) {
  b = b || {};
  const freeUntil = Math.max(b.trialEndsAt || 0, b.proUntil || 0); // 체험·쿠폰으로 무료인 마지막 시각
  const trialActive = !!b.autoRenew && now < freeUntil;
  const pro = !!b.autoRenew || (b.proUntil || 0) > now;
  let label = 'Free';
  let sub = '무료 플랜';
  if (b.autoRenew && trialActive) {
    label = (b.trialEndsAt || 0) > now ? 'PRO 무료체험' : 'PRO 무료 이용';
    sub = `${fmtDay(freeUntil)}까지 무료 · 이후 월 ${fmtWon(PRICE)} (테스트 결제)`;
  } else if (b.autoRenew) {
    label = 'PRO';
    sub = `월 ${fmtWon(PRICE)} 정기결제 중 (테스트 · 실제 청구 없음)`;
  } else if (pro) {
    label = 'PRO';
    sub = `${fmtDay(b.proUntil)}까지 이용 가능`;
  } else if (b.proUntil) {
    sub = `PRO 이용이 ${fmtDay(b.proUntil)}에 끝났어요`;
  }
  const daysLeft = trialActive ? Math.max(0, Math.ceil((freeUntil - now) / DAY)) : null;
  return { pro, trialActive, label, sub, daysLeft, autoRenew: !!b.autoRenew, until: b.proUntil || 0 };
}

export const tplCouponLeft = (b) => Math.max(0, (b.coupons && b.coupons.signup_tpl3 && b.coupons.signup_tpl3.remaining) || 0);
export const memberCouponUnused = (b) => !!(b.coupons && b.coupons.signup_member3 && !b.coupons.signup_member3.used);

/** 구독 시작: 무료체험이 남아 있으면 1개월 무료체험, 아니면 바로 1개월 이용 */
export async function subscribe(uid, method) {
  const b = await loadBilling(uid);
  const now = Date.now();
  const base = Math.max(now, b.proUntil || 0);
  const up = {};
  if (!b.trialUsed) {
    up.trialUsed = true;
    up.trialEndsAt = base + TRIAL_DAYS * DAY;
    up.proUntil = up.trialEndsAt;
  } else {
    up.proUntil = base + TRIAL_DAYS * DAY;
  }
  up.autoRenew = true;
  up.method = method;
  up.subscribedAt = now;
  up.agreedAt = now;
  const upd = {};
  Object.entries(up).forEach(([k, v]) => (upd[`${P}/${uid}/${k}`] = v));
  await update(ref(db), upd);
  return { ...b, ...up };
}

export async function cancelSubscription(uid) {
  const b = await loadBilling(uid);
  const upd = { [`${P}/${uid}/autoRenew`]: false };
  // 체험/이용 기간은 끝까지 유지
  if (!b.proUntil || b.proUntil < Date.now()) upd[`${P}/${uid}/proUntil`] = b.proUntil || 0;
  await update(ref(db), upd);
}

/** 멤버십 3개월 무료 쿠폰 사용 */
export async function redeemMembership(uid) {
  const b = await loadBilling(uid);
  if (!memberCouponUnused(b)) throw new Error('이미 사용한 쿠폰이에요.');
  const now = Date.now();
  const d = new Date(Math.max(now, b.proUntil || 0));
  d.setMonth(d.getMonth() + 3);
  const proUntil = d.getTime();
  await update(ref(db), {
    [`${P}/${uid}/proUntil`]: proUntil,
    [`${P}/${uid}/coupons/signup_member3/used`]: true,
    [`${P}/${uid}/coupons/signup_member3/usedAt`]: now,
  });
  return proUntil;
}

/** 템플릿 무료 사용권 1회 차감 */
export async function useTemplateCoupon(uid) {
  const b = await loadBilling(uid);
  const left = tplCouponLeft(b);
  if (left < 1) throw new Error('남은 사용권이 없어요.');
  await update(ref(db), { [`${P}/${uid}/coupons/signup_tpl3/remaining`]: left - 1 });
  return left - 1;
}

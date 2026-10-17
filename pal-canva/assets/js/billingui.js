// PAL Design - PRO 관련 공용 화면 조각 (PRO 템플릿 열기 확인, 뱃지)

import { loadBilling, statusOf, tplCouponLeft, useTemplateCoupon, isProTemplate } from './billing.js';
import { h, modal, confirmBox, toast } from './ui.js';

export const PRICING_URL = '/pal-canva/pricing/';
export const ACCOUNT_URL = '/pal-canva/account/';

export function proBadge() {
  return h('span', { class: 'pro-badge' }, 'PRO');
}

/**
 * PRO 템플릿을 열기 전에 호출. 열어도 되면 true.
 * PRO 이용 중이거나, 무료 사용권이 남아 있어 쓰기로 하면 true.
 */
export async function gateTemplate(uid, tpl) {
  if (!isProTemplate(tpl)) return true;
  let b;
  try {
    b = await loadBilling(uid);
  } catch (e) {
    console.error(e);
    toast('PRO 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    return false;
  }
  if (statusOf(b).pro) return true;
  const left = tplCouponLeft(b);
  if (left > 0) {
    const ok = await confirmBox(
      'PRO 템플릿',
      `“${tpl.name}”은(는) PRO 템플릿이에요. 회원가입 기념 무료 사용권 1회를 써서 열까요? (남은 ${left}회 → ${left - 1}회)`,
      '사용권 쓰고 열기'
    );
    if (!ok) return false;
    try {
      await useTemplateCoupon(uid);
      return true;
    } catch (e) {
      toast(e.message || '사용권을 쓰지 못했어요.', 'error');
      return false;
    }
  }
  modal({
    title: 'PRO 템플릿이에요',
    body: h('div', {},
      h('p', { class: 'modal-text' }, `“${tpl.name}”은(는) PRO 멤버십에서 쓸 수 있어요. 지금 1개월 무료체험을 시작해 보세요.`),
      h('p', { class: 'hint' }, '테스트 모드라 실제 결제는 일어나지 않아요.')
    ),
    actions: [
      { label: '닫기', kind: 'ghost' },
      { label: '요금제 보기', kind: 'primary', onClick: () => (location.href = PRICING_URL) },
    ],
  });
  return false;
}

/** 쿠폰 카드 (요금제 · 내 계정 화면 공용) */
export function couponCards(b, { onRedeem } = {}) {
  const tpl = (b.coupons && b.coupons.signup_tpl3) || null;
  const mem = (b.coupons && b.coupons.signup_member3) || null;
  const row = h('div', { class: 'coupon-row' });
  if (tpl) {
    const left = Math.max(0, tpl.remaining || 0);
    row.appendChild(
      h('div', { class: 'coupon' + (left < 1 ? ' used' : '') },
        h('div', { class: 'cbody' }, h('span', { class: 'cbadge' }, '회원가입 기념'), h('h4', {}, '유료 템플릿 3회 무료 사용권'), h('p', {}, 'PRO 템플릿을 열 때 자동으로 안내돼요.')),
        h('div', { class: 'cnum' }, `${left}/${tpl.total || 3}회`)
      )
    );
  }
  if (mem) {
    const unused = !mem.used;
    const btn = onRedeem && unused ? h('button', { class: 'btn primary sm', type: 'button', onclick: onRedeem }, '지금 사용') : null;
    row.appendChild(
      h('div', { class: 'coupon' + (unused ? '' : ' used') },
        h('div', { class: 'cbody' }, h('span', { class: 'cbadge' }, '회원가입 기념'), h('h4', {}, '멤버십 3개월 무료 쿠폰'), h('p', {}, unused ? '카드 등록 없이 PRO 3개월을 바로 쓸 수 있어요.' : '사용 완료')),
        btn || h('div', { class: 'cnum' }, unused ? '1장' : '사용함')
      )
    );
  }
  return row;
}

export const LEGAL = {
  terms: {
    title: 'PAL Design 서비스 이용약관 (테스트)',
    html: `<h5>제1조 (서비스)</h5><p>PAL Design은 웹에서 디자인을 만들고 저장·공유·내보내는 서비스입니다. 무료(Free) 플랜과 유료(PRO) 플랜이 있습니다.</p>
<h5>제2조 (테스트 모드)</h5><p>현재 결제는 <b>테스트 모드</b>로 운영됩니다. 실제 결제·청구·환불은 발생하지 않으며, 입력한 카드 정보는 서버에 저장되지 않습니다.</p>
<h5>제3조 (무료체험)</h5><p>PRO 무료체험은 계정당 1회, 시작일로부터 1개월 제공됩니다. 체험 기간 안에 해지하면 요금이 청구되지 않습니다.</p>
<h5>제4조 (쿠폰)</h5><p>회원가입 기념 쿠폰(PRO 템플릿 3회 무료 사용권, 멤버십 3개월 무료 쿠폰)은 계정당 1회 지급되며 현금으로 바꿀 수 없고 양도할 수 없습니다.</p>
<h5>제5조 (콘텐츠)</h5><p>회원이 만든 디자인과 올린 파일의 권리는 회원에게 있습니다. 회원은 타인의 권리를 침해하는 파일을 올리지 않아야 합니다.</p>
<h5>제6조 (변경)</h5><p>서비스와 약관은 사전 안내 후 변경될 수 있습니다.</p>`,
  },
  privacy: {
    title: '개인정보 수집·이용 동의 (테스트)',
    html: `<h5>수집 항목</h5><p>이메일, 이름(표시 이름), 구독 상태(체험 종료일, 쿠폰 사용 내역)</p>
<h5>이용 목적</h5><p>로그인, PRO 구독·쿠폰 관리, 서비스 안내</p>
<h5>보관 기간</h5><p>회원 탈퇴 또는 구독 정보 삭제 요청 시까지</p>
<h5>카드 정보</h5><p>테스트 모드에서는 카드번호·유효기간·CVC를 저장하지 않습니다.</p>
<p>동의를 거부할 권리가 있으며, 거부 시 PRO 가입이 제한됩니다.</p>`,
  },
  renew: {
    title: '정기결제 · 자동 갱신 동의 (테스트)',
    html: `<h5>결제 주기</h5><p>무료체험이 끝나면 매월 ₩9,900(부가세 포함)이 같은 결제 수단으로 자동 결제되는 구독입니다. (테스트 모드: 실제 청구 없음)</p>
<h5>해지</h5><p>내 요금제 · 쿠폰 화면에서 언제든 해지할 수 있습니다. 해지해도 이미 결제한(또는 무료인) 기간이 끝날 때까지는 PRO를 쓸 수 있습니다.</p>
<h5>체험 중 해지</h5><p>무료체험 기간 안에 해지하면 요금이 청구되지 않습니다.</p>`,
  },
};

export function showLegal(key) {
  const d = LEGAL[key];
  if (!d) return;
  modal({ title: d.title, body: h('div', { class: 'legal', html: d.html }), width: 520, actions: [{ label: '닫기', kind: 'primary' }] });
}

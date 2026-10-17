import { onUser } from './firebase.js';
import { loadBilling, statusOf, redeemMembership, fmtDay } from './billing.js';
import { couponCards } from './billingui.js';
import { toast } from './ui.js';

const proBtn = document.getElementById('proBtn');
const proHint = document.getElementById('proHint');
const box = document.getElementById('coupons');

onUser(async (u) => {
  if (!u) {
    proBtn.href = '/pal-canva/login/?mode=signup&next=' + encodeURIComponent('/pal-canva/checkout/');
    document.getElementById('freeBtn').href = '/pal-canva/login/?mode=signup';
    document.getElementById('navMy').textContent = '로그인';
    document.getElementById('navMy').href = '/pal-canva/login/';
    box.innerHTML = '<p class="hint center">회원가입하면 기념 쿠폰 2장(PRO 템플릿 3회 무료 · 멤버십 3개월 무료)을 드려요.</p>';
    return;
  }
  try {
    const b = await loadBilling(u.uid);
    const st = statusOf(b);
    const render = () => {
      box.innerHTML = '';
      box.appendChild(couponCards(b, { onRedeem: redeem }));
    };
    async function redeem() {
      try {
        const until = await redeemMembership(u.uid);
        b.coupons.signup_member3.used = true;
        b.proUntil = until;
        toast(`멤버십 3개월 쿠폰을 사용했어요. ${fmtDay(until)}까지 PRO예요!`, 'ok', 4500);
        render();
        paint(statusOf(b));
      } catch (e) {
        toast(e.message || '쿠폰을 사용하지 못했어요.', 'error');
      }
    }
    const paint = (s) => {
      if (s.pro) {
        proBtn.textContent = '내 요금제 보기';
        proBtn.href = '/pal-canva/account/';
        proHint.textContent = `현재 ${s.label} · ${s.sub}`;
      } else if (b.trialUsed) {
        proBtn.textContent = 'PRO 시작하기';
        proHint.textContent = '무료체험은 이미 사용했어요. 월 ₩9,900 (테스트 결제)';
      }
    };
    render();
    paint(st);
  } catch (e) {
    console.error(e);
  }
});

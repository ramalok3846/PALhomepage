// PAL Design - PRO 결제 (테스트 모드: Google Pay TEST 환경 + 모두 0 카드)
import { requireUser, isPermissionError, RULES_HELP } from './firebase.js';
import { loadBilling, statusOf, subscribe, PRICE, TRIAL_DAYS, fmtDay, fmtWon } from './billing.js';
import { showLegal } from './billingui.js';
import { h, toast } from './ui.js';

const user = await requireUser();
const $ = (s) => document.querySelector(s);
let b;
try {
  b = await loadBilling(user.uid);
} catch (e) {
  console.error(e);
  $('#summary').innerHTML = `<p class="hint">${isPermissionError(e) ? RULES_HELP : '정보를 불러오지 못했어요. 새로고침해 주세요.'}</p>`;
  throw e;
}
const trial = !b.trialUsed;
const today = trial ? 0 : PRICE;
const nextDay = Date.now() + TRIAL_DAYS * 86400000;

// ---------------------------------------------------------------- 요약
function paintSummary() {
  const s = $('#summary');
  s.innerHTML = '';
  s.append(
    h('div', { class: 'sum-plan' }, h('b', {}, 'PAL Design PRO'), h('span', { class: 'pro-badge' }, 'PRO')),
    h('div', { class: 'sum-line' }, h('span', {}, '월 이용료'), h('span', {}, fmtWon(PRICE))),
    trial ? h('div', { class: 'sum-line' }, h('span', {}, `${TRIAL_DAYS / 30}개월 무료체험`), h('span', {}, '−' + fmtWon(PRICE))) : null,
    h('div', { class: 'sum-line total' }, h('span', {}, '오늘 결제'), h('span', {}, fmtWon(today))),
    h('p', { class: 'sum-note' },
      trial
        ? `${fmtDay(nextDay)}에 체험이 끝나고, 이후 매월 ${fmtWon(PRICE)}이 결제돼요. 그 전에 해지하면 청구되지 않아요.`
        : `이용 기간이 끝나면 매월 ${fmtWon(PRICE)}이 결제돼요. 언제든 해지할 수 있어요.`),
    h('p', { class: 'sum-note' }, '테스트 모드 · 실제 결제가 일어나지 않고 카드 정보는 저장하지 않아요.')
  );
}
paintSummary();
$('#payBtn').textContent = trial ? '1개월 무료체험 시작하기' : `${fmtWon(PRICE)} 결제하고 시작하기`;
$('#payHint').textContent = trial ? '오늘은 ₩0이에요.' : '';

if (statusOf(b).autoRenew) {
  const st = statusOf(b);
  $('#summary').appendChild(h('p', { class: 'sum-note', style: { color: 'var(--p)', fontWeight: '700' } }, `이미 구독 중이에요 (${st.label}). 내 요금제에서 확인하세요.`));
}

// ---------------------------------------------------------------- 약관
const ags = Array.from(document.querySelectorAll('.ag'));
const agAll = $('#agAll');
agAll.addEventListener('change', () => ags.forEach((c) => (c.checked = agAll.checked)));
ags.forEach((c) => c.addEventListener('change', () => (agAll.checked = ags.every((x) => x.checked))));
document.querySelectorAll('.lnk').forEach((bt) =>
  bt.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    showLegal(bt.dataset.doc);
  })
);
const agreed = () => ags.every((c) => c.checked);
function needAgree() {
  toast('필수 약관에 모두 동의해 주세요.', 'error');
  agAll.focus();
}

// ---------------------------------------------------------------- 카드 입력 (테스트: 전부 0)
const cn = $('#cn'), ce = $('#ce'), cc = $('#cc');
const digits = (s) => s.replace(/\D/g, '');
cn.addEventListener('input', () => {
  const d = digits(cn.value).slice(0, 16);
  cn.value = d.replace(/(.{4})(?=.)/g, '$1-');
});
ce.addEventListener('input', () => {
  const d = digits(ce.value).slice(0, 4);
  ce.value = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
});
cc.addEventListener('input', () => (cc.value = digits(cc.value).slice(0, 3)));

export function validateTestCard(num, exp, cvc) {
  return digits(num) === '0000000000000000' && digits(exp) === '0000' && /^0{3}$/.test(cvc);
}
const cardErr = $('#cardErr');
$('#cardForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  cardErr.hidden = true;
  if (!agreed()) return needAgree();
  if (!validateTestCard(cn.value, ce.value, cc.value)) {
    cardErr.textContent = '테스트 모드에서는 카드번호 0000-0000-0000-0000, 유효기간 00/00, CVC 000처럼 모두 0으로만 결제할 수 있어요.';
    cardErr.hidden = false;
    (digits(cn.value) !== '0000000000000000' ? cn : digits(ce.value) !== '0000' ? ce : cc).focus();
    return;
  }
  await pay('card-test');
});

// ---------------------------------------------------------------- 결제 처리
let paying = false;
async function pay(method) {
  if (paying) return;
  paying = true;
  const btn = $('#payBtn');
  btn.disabled = true;
  btn.textContent = '처리 중…';
  try {
    await new Promise((r) => setTimeout(r, 700)); // 결제 승인 대기 연출 (테스트)
    const nb = await subscribe(user.uid, method);
    showDone(nb, method);
  } catch (e) {
    console.error(e);
    paying = false;
    btn.disabled = false;
    btn.textContent = trial ? '1개월 무료체험 시작하기' : `${fmtWon(PRICE)} 결제하고 시작하기`;
    toast(isPermissionError(e) ? RULES_HELP : '결제를 완료하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error', 7000);
  }
}
function showDone(nb, method) {
  document.querySelector('.ck-grid').hidden = true;
  const d = $('#done');
  d.hidden = false;
  d.innerHTML = '';
  d.append(
    h('div', { style: { fontSize: '44px' } }, '🎉'),
    h('h2', {}, trial ? 'PRO 1개월 무료체험이 시작됐어요' : 'PRO가 시작됐어요'),
    h('p', { class: 'modal-text' }, trial ? `${fmtDay(nb.trialEndsAt)}까지 무료예요. 이후 월 ${fmtWon(PRICE)} (테스트 결제 · 실제 청구 없음)` : `${fmtDay(nb.proUntil)}까지 이용할 수 있어요.`),
    h('p', { class: 'hint' }, `결제 수단: ${method === 'google-pay-test' ? 'Google Pay (테스트)' : '카드 (테스트)'}`),
    h('div', { style: { display: 'flex', gap: '8px', justifyContent: 'center', marginTop: '18px', flexWrap: 'wrap' } },
      h('a', { class: 'btn primary', href: '/pal-canva/dashboard/' }, '디자인 시작하기'),
      h('a', { class: 'btn ghost', href: '/pal-canva/account/' }, '내 요금제 보기'))
  );
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- Google Pay (TEST 환경)
function loadScript(src) {
  return new Promise((res, rej) => {
    if (window.google && window.google.payments && window.google.payments.api) return res();
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = res;
    s.onerror = () => rej(new Error('load'));
    document.head.appendChild(s);
    setTimeout(() => rej(new Error('timeout')), 8000);
  });
}
async function setupGooglePay() {
  const note = $('#gpayNote');
  try {
    await loadScript('https://pay.google.com/gp/p/js/pay.js');
    const client = new google.payments.api.PaymentsClient({ environment: 'TEST' });
    const base = { apiVersion: 2, apiVersionMinor: 0 };
    const cardParams = { allowedAuthMethods: ['PAN_ONLY', 'CRYPTOGRAM_3DS'], allowedCardNetworks: ['MASTERCARD', 'VISA'] };
    const method = {
      type: 'CARD',
      parameters: cardParams,
      tokenizationSpecification: { type: 'PAYMENT_GATEWAY', parameters: { gateway: 'example', gatewayMerchantId: 'exampleGatewayMerchantId' } },
    };
    const ready = await client.isReadyToPay({ ...base, allowedPaymentMethods: [{ type: 'CARD', parameters: cardParams }] });
    if (!ready.result) throw new Error('not-ready');
    const btn = client.createButton({
      buttonColor: 'black',
      buttonType: 'subscribe',
      buttonSizeMode: 'fill',
      onClick: async () => {
        if (!agreed()) return needAgree();
        try {
          await client.loadPaymentData({
            ...base,
            allowedPaymentMethods: [method],
            merchantInfo: { merchantName: 'PAL Design (TEST)' },
            transactionInfo: { totalPriceStatus: 'FINAL', totalPrice: String(today), currencyCode: 'KRW', countryCode: 'KR', totalPriceLabel: 'PAL Design PRO' },
          });
          await pay('google-pay-test'); // 받은 결제 토큰은 사용하지 않아요 (테스트)
        } catch (e) {
          if (!e || e.statusCode !== 'CANCELED') {
            console.error(e);
            if (!paying) toast('Google Pay 결제를 완료하지 못했어요.', 'error');
          }
        }
      },
    });
    $('#gpay').appendChild(btn);
    note.textContent = 'Google Pay 테스트 환경이에요. 실제 카드가 청구되지 않아요.';
  } catch (e) {
    $('#gpay').style.display = 'none';
    note.textContent = 'Google Pay를 불러오지 못했어요. 아래 카드(테스트)로 진행해 주세요.';
  }
}
setupGooglePay();

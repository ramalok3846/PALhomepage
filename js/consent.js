// 회원가입 약관 동의 항목 — 가입 페이지(signup.html)와 로그인 후 동의 창(home-auth.js)이 같이 씁니다.
// ※ 아래 개인정보 안내문은 기본 양식입니다. 실제 서비스 운영 기준에 맞는지 운영자가 검토해 수정하세요.
(function (g) {
  'use strict';
  var VERSION = '2026-12-31'; // 개정 약관·처리방침 시행일(한국 시간 12월 31일 0시)과 같은 버전
  var LEGACY = ['2026-11-04']; // 이전 버전
  var EFFECTIVE_AT = Date.UTC(2026, 11, 30, 15, 0, 0);
  // 개정 때 동의 마감: 시행일부터 30일. 그 전까지는 이전 버전에 동의한 회원도 이용하고(팝업 안내), 지나면 동의해야 이용할 수 있어요.
  var DEADLINE = EFFECTIVE_AT + 30 * 24 * 3600000;
  var ITEMS = [
    { id: 'terms', required: true, label: '이용약관에 동의합니다', link: '/terms', linkLabel: '전문 보기' },
    {
      id: 'privacy', required: true, label: '개인정보 수집·이용에 동의합니다', link: '/privacy', linkLabel: '처리방침 전문',
      detail: [
        '수집 항목: 이메일 주소, 이름(닉네임·선택), 프로필 사진(선택), 로그인 일시·방식, 약관 동의 기록 / 유료 이용 시 요금제·크레딧·주문 내역 / 상담 시 이름·이메일·문의 내용 / 만 14세 미만 회원은 생년월일과 법정대리인(보호자)의 이름·이메일·동의 기록',
        '이용 목적: 회원 식별과 통합 로그인, 서비스 제공, 요금제·크레딧·쿠폰 관리와 결제·환불 처리, 문의 응대, 부정 이용 방지, 공지 전달',
        '보유 기간: 회원 탈퇴 시 지체 없이 파기(법정대리인 정보 포함) (전자상거래법 등 법령에 따라 보관해야 하는 결제·계약 기록은 해당 기간 보관)',
        '처리 위탁·국외 이전: Google(Firebase), Vercel, Cloudflare 등 — 자세한 내용은 개인정보처리방침 참고',
        '동의를 거부할 수 있으나, 거부하면 회원가입과 로그인이 필요한 서비스 이용이 제한됩니다.'
      ]
    },
    { id: 'marketing', required: false, label: '소식·공지 이메일 수신에 동의합니다 (선택)' }
  ];
  function requiredOk(state) { return ITEMS.every(function (i) { return !i.required || state[i.id] === true; }); }
  // 가입·재동의 기록. 연령은 생년월일 확인 화면(js/age-gate.js)에서 따로 확인해요:
  //   age14: true  = 만 14세 이상으로 확인 / minor: true = 만 14세 미만(법정대리인 동의를 받는 중이거나 받음)
  function record(state, via, age) {
    var minor = !!(age && age.minor);
    return { version: VERSION, terms: true, privacy: true, age14: !minor, minor: minor, marketing: !minor && state.marketing === true, at: Date.now(), via: via };
  }
  // 'current' 새 버전 동의 · 'grace' 이전 버전 동의(마감 전) · 'overdue' 이전 버전 동의(마감 지남) · 'none' 동의·연령 확인 기록 없음
  function status(c) {
    if (!(c && c.terms === true && c.privacy === true && (c.age14 === true || c.minor === true))) return 'none';
    if (c.version === VERSION) return 'current';
    return Date.now() < DEADLINE ? 'grace' : 'overdue';
  }
  // 로그인·가입 흐름을 막지 않아도 되는가 (마감 전 이전 동의 회원은 통과 — 재동의 팝업은 js/pal-terms.js)
  function isCurrent(c) { var s = status(c); return s === 'current' || s === 'grace'; }
  g.PalConsent = { VERSION: VERSION, EFFECTIVE_AT: EFFECTIVE_AT, DEADLINE: DEADLINE, status: status, LEGACY: LEGACY, ITEMS: ITEMS, requiredOk: requiredOk, record: record, isCurrent: isCurrent };
})(window);

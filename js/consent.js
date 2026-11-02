// 회원가입 약관 동의 항목 — 가입 페이지(signup.html)와 로그인 후 동의 창(home-auth.js)이 같이 씁니다.
// ※ 아래 개인정보 안내문은 기본 양식입니다. 실제 서비스 운영 기준에 맞는지 운영자가 검토해 수정하세요.
(function (g) {
  'use strict';
  var VERSION = '2026-11-02';
  var ITEMS = [
    { id: 'terms', required: true, label: '이용약관에 동의합니다', link: '/terms', linkLabel: '전문 보기' },
    {
      id: 'privacy', required: true, label: '개인정보 수집·이용에 동의합니다',
      detail: [
        '수집 항목: 이메일 주소, 이름(닉네임·선택), 프로필 사진(선택), 로그인 일시·방식',
        '이용 목적: 회원 식별과 로그인, 로그인이 필요한 서비스(다운로드 등) 제공, 부정 이용 방지, 공지 전달',
        '보유 기간: 회원 탈퇴 시까지 (법령에 따라 보관해야 하는 정보는 해당 기간 동안)',
        '동의를 거부할 수 있으나, 거부하면 회원가입과 로그인이 필요한 서비스 이용이 제한됩니다.'
      ]
    },
    { id: 'age14', required: true, label: '만 14세 이상입니다' },
    { id: 'marketing', required: false, label: '소식·공지 이메일 수신에 동의합니다 (선택)' }
  ];
  function requiredOk(state) { return ITEMS.every(function (i) { return !i.required || state[i.id] === true; }); }
  function record(state, via) {
    return { version: VERSION, terms: true, privacy: true, age14: true, marketing: state.marketing === true, at: Date.now(), via: via };
  }
  function isCurrent(c) { return !!(c && c.version === VERSION && c.terms === true && c.privacy === true && c.age14 === true); }
  g.PalConsent = { VERSION: VERSION, ITEMS: ITEMS, requiredOk: requiredOk, record: record, isCurrent: isCurrent };
})(window);

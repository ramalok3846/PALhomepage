'use strict';
// 열차 종류별 로고. 고속열차(KTX · 산천 · 이음 · 청룡)는 CI 원본 파일에서 변환한 SVG,
// 일반열차는 코레일체로 만든 자체 마크입니다. 모두 assets/ci/ 에 있으며(PNG 는 assets/ci/png/), 설정 → 로고에서 바꿀 수 있습니다.
(function () {
  const FILES = { 'KTX': 'ktx', 'KTX-산천': 'ktx-sancheon', 'KTX-이음': 'ktx-eum', 'KTX-청룡': 'ktx-cheongryong', 'ITX-새마을': 'itx-saemaeul', 'ITX-마음': 'itx-maum', 'ITX-청춘': 'itx-cheongchun', '새마을호': 'saemaeul', '무궁화호': 'mugunghwa', '누리로': 'nuriro' };
  // onDark: 어두운 바탕(파란 패널)에서는 흰색 버전
  const uri = (type, onDark) => `assets/ci/${FILES[type] || 'ktx'}${onDark ? '-white' : ''}.svg`;
  const svg = (type, onDark) => `<img src="${uri(type, onDark)}" alt="${type}" style="height:100%">`;
  window.KTXLogos = { svg, uri, types: Object.keys(FILES), korail: onDark => `assets/ci/korail${onDark ? '-white' : ''}.svg` };
})();

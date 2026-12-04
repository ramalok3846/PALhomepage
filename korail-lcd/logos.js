'use strict';
// 열차 종류별 로고. 고속열차(KTX · 산천 · 이음 · 청룡)는 CI 원본 파일에서 변환한 SVG,
// 일반열차는 코레일체로 만든 자체 마크입니다. 모두 assets/ci/ 에 있으며(PNG 는 assets/ci/png/), 설정 → 로고에서 바꿀 수 있습니다.
(function () {
  const FILES = { 'KTX': 'ktx', 'KTX-산천': 'ktx-sancheon', 'KTX-이음': 'ktx-eum', 'KTX-청룡': 'ktx-cheongryong', 'ITX-새마을': 'itx-saemaeul', 'ITX-마음': 'itx-maum', 'ITX-청춘': 'itx-cheongchun', '새마을호': 'saemaeul', '무궁화호': 'mugunghwa', '누리로': 'nuriro',
    '서해금빛열차': 'west-gold', '정선아리랑열차': 'jeongseon', '남도해양열차': 'south-coast', '백두대간협곡열차': 'v-train', '동해산타열차': 'santa',
    '국악와인열차': 'korail', '팔도장터열차': 'korail', '에코레일': 'korail', '교육열차': 'korail' };   // 마지막 4종은 독립 BI 없이 코레일 CI 사용
  // onDark: 어두운 바탕(파란 패널)에서는 흰색 버전
  const REV = 3;   // 로고 파일을 바꾸면 올림(브라우저·CDN 에 남은 예전 그림을 쓰지 않게)
  const uri = (type, onDark) => `assets/ci/${FILES[type] || 'ktx'}${onDark ? '-white' : ''}.svg?v=${REV}`;
  const svg = (type, onDark) => `<img src="${uri(type, onDark)}" alt="${type}" style="height:100%">`;
  window.KTXLogos = { svg, uri, types: Object.keys(FILES), korail: onDark => `assets/ci/korail${onDark ? '-white' : ''}.svg` };
})();

'use strict';
// 열차 종류별 로고(SVG). KTX 본체는 위키미디어 공용 KTX 로고의 경로를 사용하고, 산천/이음/청룡·일반열차는
// 공식 파일이 없어 색과 서체를 최대한 비슷하게 만든 근사 로고입니다. 설정 → 로고에서 공식 파일로 교체할 수 있습니다.
(function () {
  const KTX_RED = 'M831.04,31.92c28.58-7.02,57.7-11.63,86.94-14.83,2.12-.2,4.27-.09,6.4.13-16.27,4.71-32.78,8.72-48.85,14.14-40.04,13.05-78.56,31.06-113.55,54.56-37.61,24.94-71.64,54.87-103.5,86.72-19.97,19.53-38.98,40.05-57.11,61.31-17.66,20.65-34.4,42.08-51.03,63.57-30.61-.08-61.22.06-91.83-.07,36.92-42.95,74.83-85.19,116.19-123.93,13.63-12.92,27.83-25.22,42.32-37.17,28.56-22.69,58.41-44.3,91.59-59.78,39.06-19.19,80.14-34.33,122.43-44.65z';
  const KTX_TXT = 'M99.21,203.22c13.48-46.16,26.77-92.37,40.36-138.49,27.84.05,55.67,0,83.51.03-5.85,19.63-11.31,39.4-17.3,58.98-3.59,5.29-7.98,9.99-11.83,15.09,35.08-24.69,70.2-49.32,105.23-74.08,103.99-.01,207.99.01,311.99-.01,7.42,17.01,14.94,33.97,22.3,51-5.68,6.71-11.28,13.5-16.45,20.61-14.49,11.95-28.69,24.25-42.32,37.17-7.75-18.61-16.2-36.94-24.12-55.48-25.5-.1-50.99-.01-76.49-.04-17.47,59.83-34.8,119.71-52.27,179.54-27.84-.14-55.67.08-83.51-.11,17.41-59.81,34.76-119.63,52.22-179.43-21.62,0-43.24.01-64.86-.01-22.46,14.43-44.84,28.97-67.29,43.41,17.09,45.36,34.23,90.69,51.27,136.07-27.85.09-55.7-.02-83.55.05-11.65-30.89-23.25-61.81-34.97-92.68-3.57,2.52-7.66,4.51-10.91,7.35-8.39,28.41-16.57,56.88-24.86,85.32-27.82-.02-55.64-.01-83.45,0,8.86-31.49,18.24-62.85,27.3-94.29zM601.37,233.95c18.13-21.26,37.14-41.78,57.11-61.31,18.22,41.62,36.6,83.17,54.67,124.85-27.96.04-55.92-.01-83.88.02-9.35-21.16-18.59-42.38-27.9-63.56z';
  const ktx = (ink) => `<g transform="scale(.0704) translate(-72,-17)"><path d="${KTX_RED}" fill="#e00024"/><path d="${KTX_TXT}" fill="${ink}"/></g>`;
  const F = 'font-family="\'Noto Sans KR\',\'Malgun Gothic\',sans-serif" font-weight="900" font-style="italic"';
  const wrap = (w, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 22" height="100%" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
  // onDark: 어두운 바탕(파란 패널)에서는 남색 글자를 흰색으로
  function svg(type, onDark) {
    const ink = onDark ? '#ffffff' : '#000055';
    const sub = (label, color, x) => `<text x="${x}" y="17.5" ${F} font-size="15" fill="${color}" letter-spacing="-.5">${label}</text>`;
    switch (type) {
      case 'KTX-산천': return wrap(96, ktx(ink) + sub('산천', onDark ? '#7fe6dc' : '#00857c', 63));
      case 'KTX-이음': return wrap(96, ktx(ink) + sub('이음', onDark ? '#ffb45c' : '#e2700d', 63));
      case 'KTX-청룡': return wrap(96, ktx(ink) + sub('청룡', onDark ? '#9fb6ff' : '#2340b8', 63));
      case 'ITX-새마을': return wrap(98, `<text x="1" y="17.5" ${F} font-size="19" fill="#d7121f">ITX</text>${sub('-새마을', onDark ? '#fff' : '#1d1d1f', 37)}`);
      case 'ITX-마음': return wrap(86, `<text x="1" y="17.5" ${F} font-size="19" fill="#d7121f">ITX</text>${sub('-마음', onDark ? '#fff' : '#1d1d1f', 37)}`);
      case 'ITX-청춘': return wrap(86, `<text x="1" y="17.5" ${F} font-size="19" fill="#0a8f4e">ITX</text>${sub('-청춘', onDark ? '#fff' : '#1d1d1f', 37)}`);
      case '무궁화호': return wrap(92, `<g transform="translate(10,11)">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-5.2" rx="3.9" ry="5.2" fill="#e8568a" transform="rotate(${a})"/>`).join('')}<circle r="2.6" fill="#b5102f"/></g>${sub('무궁화호', onDark ? '#fff' : '#c0132f', 23)}`);
      case '새마을호': return wrap(92, `<path d="M2 16 C8 4,16 4,20 4 L14 16 Z" fill="#0f8a4a"/><path d="M8 18 C14 10,20 9,23 9 L19 18 Z" fill="#f3b323"/>${sub('새마을호', onDark ? '#fff' : '#0b6b3a', 27)}`);
      case '누리로': return wrap(70, `<circle cx="11" cy="11" r="8" fill="none" stroke="#e8761c" stroke-width="3.4"/><circle cx="11" cy="11" r="2.4" fill="#1b6fc2"/>${sub('누리로', onDark ? '#fff' : '#1b5aa8', 24)}`);
      default: return wrap(60, ktx(ink));
    }
  }
  const uri = (type, onDark) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(type, onDark).replace('height="100%"', 'height="88"'));
  window.KTXLogos = { svg, uri, types: ['KTX', 'KTX-산천', 'KTX-이음', 'KTX-청룡', 'ITX-새마을', 'ITX-마음', 'ITX-청춘', '새마을호', '무궁화호', '누리로'] };
})();

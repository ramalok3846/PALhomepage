'use strict';
// 앱에서 쓰는 SVG 아이콘 (이모지·특수문자 대신).  HTML: <i data-ic="play"></i>   JS: KI('play')
(function () {
  const stroke = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  const P = {
    play: '<path d="M7 4.5v15l13-7.5z"/>',
    pause: '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>',
    stop: '<rect x="5.5" y="5.5" width="13" height="13" rx="1.5"/>',
    next: '<path d="M4 5v14l10-7z"/><rect x="16" y="5" width="4" height="14" rx="1"/>',
    live: '<circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/>',
    forward: '<path d="M2.500 5v14L12 12zM12.500 5v14L22 12z"/>',
    gear: `<g ${stroke}><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.200v3M2.800 12h3M18.200 12h3M5.500 5.500l2.100 2.100M16.400 16.400l2.100 2.100M5.500 18.500l2.100-2.100M16.400 7.600l2.100-2.100"/><circle cx="12" cy="12" r="6.6"/></g>`,
    table: `<g ${stroke}><rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M3.500 9.500h17M3.500 14.500h17M10 9.500V20"/></g>`,
    sliders: `<g ${stroke}><path d="M4 7h9M19 7h1M4 17h3M13 17h7"/><circle cx="16" cy="7" r="2.6"/><circle cx="10" cy="17" r="2.6"/></g>`,
    expand: `<path ${stroke} d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>`,
    shrink: `<path ${stroke} d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>`,
    check: `<path ${stroke} d="M5 12.500l4.500 4.500L19 7.500"/>`,
    warn: `<g ${stroke}><path d="M12 3.500 22 20H2z"/><path d="M12 10v4.500M12 17.300v.2"/></g>`,
    share: `<g ${stroke}><circle cx="18" cy="5" r="2.8"/><circle cx="6" cy="12" r="2.8"/><circle cx="18" cy="19" r="2.8"/><path d="M8.5 10.7l7-4.2M8.5 13.3l7 4.2"/></g>`,
    copy: `<g ${stroke}><rect x="9" y="9" width="11" height="11" rx="2.2"/><path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5"/></g>`,
    train: `<g ${stroke}><rect x="5" y="3" width="14" height="14.500" rx="4"/><path d="M5 10.500h14M8.500 21l2-3.500M15.500 21l-2-3.500"/><path d="M8.500 14h.2M15.300 14h.2"/></g>`
  };
  const KI = name => `<svg class="ki" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${P[name] || ''}</svg>`;
  // 글자 앞에 아이콘을 붙인 내용으로 바꾼다 (글자는 텍스트로만 넣는다)
  KI.set = (el, name, text) => { el.innerHTML = KI(name); if (text) el.append(' ' + text); };
  KI.apply = root => (root || document).querySelectorAll('[data-ic]').forEach(e => { e.outerHTML = KI(e.dataset.ic); });
  window.KI = KI;
  const css = document.createElement('style');
  css.textContent = '.ki{width:1.05em;height:1.05em;vertical-align:-.16em;display:inline-block;flex:none}.kiArrows .ki{width:.85em;height:.85em;vertical-align:-.04em;margin:0 .15em}';
  document.head.append(css);
  KI.apply();
})();

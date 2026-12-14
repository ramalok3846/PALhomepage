/* PALAttend — SVG 아이콘 세트. 이모지 대신 이 그림만 써요. PalIcon('mic', 24) → SVG 문자열, PalIcon.el(...) → 요소 */
(function (g) {
  'use strict';
  const P = {
    phone: '<path d="M6.6 3.5h3l1.4 4-2 1.4a12 12 0 0 0 5.1 5.1l1.4-2 4 1.4v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.6 5.7 2 2 0 0 1 6.6 3.5z"/>',
    hangup: '<path d="M3 13.2c5.4-4.2 12.6-4.2 18 0l-1.4 2.6-3.2-1v-2.3a11 11 0 0 0-8.8 0v2.3l-3.2 1z"/>',
    video: '<rect x="3" y="6.5" width="12.5" height="11" rx="2.5"/><path d="M15.5 10.5 21 7.5v9l-5.5-3"/>',
    videoOff: '<rect x="3" y="6.5" width="12.5" height="11" rx="2.5"/><path d="M15.5 10.5 21 7.5v9l-5.5-3M4 4l16 16"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
    micOff: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M4 4l16 16"/>',
    speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
    speakerOff: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 4 5m0-5-4 5"/>',
    keypad: '<g fill="currentColor" stroke="none"><circle cx="6" cy="5" r="1.7"/><circle cx="12" cy="5" r="1.7"/><circle cx="18" cy="5" r="1.7"/><circle cx="6" cy="11" r="1.7"/><circle cx="12" cy="11" r="1.7"/><circle cx="18" cy="11" r="1.7"/><circle cx="6" cy="17" r="1.7"/><circle cx="12" cy="17" r="1.7"/><circle cx="18" cy="17" r="1.7"/><circle cx="12" cy="22" r="1.7"/></g>',
    headset: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/><path d="M19 19c0 1.5-1.5 2.5-4 2.5h-2"/>',
    bluetooth: '<path d="m7 7 10 10-5 4V3l5 4L7 17"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="m15 5-7 7 7 7"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.5a3 3 0 0 1 0 6M18 14.5A6 6 0 0 1 21.5 20"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    bellOff: '<path d="M6 16.5V11a6 6 0 0 1 9-5.2M18 11v5.5l1.5 2h-15M10 20.5a2 2 0 0 0 4 0M4 4l16 16"/>',
    battery: '<rect x="3" y="8" width="16" height="9" rx="2"/><path d="M21 11v3M7 12.5h5"/>',
    download: '<path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14"/>',
    android: '<path d="M6.5 9.5h11v7a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5zM6.5 9.5a5.5 5.5 0 0 1 11 0M9 5.5 7.5 3.5M15 5.5l1.5-2"/><circle cx="9.7" cy="7.6" r=".6" fill="currentColor"/><circle cx="14.3" cy="7.6" r=".6" fill="currentColor"/>',
    desktop: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20.5h6M12 16.5v4"/>',
    apple: '<path d="M16.5 12.7c0-2.2 1.8-3.2 1.9-3.3a4.1 4.1 0 0 0-3.2-1.7c-1.4-.1-2.6.8-3.3.8-.7 0-1.700-.8-2.900-.8A4.300 4.300 0 0 0 5.300 10c-1.600 2.800-.4 6.900 1.200 9.200.8 1.100 1.700 2.300 2.900 2.300 1.100 0 1.600-.7 3-.7s1.800.7 3 .7 2-1.100 2.800-2.200a10 10 0 0 0 1.200-2.500 3.900 3.900 0 0 1-2.400-3.600zM14.700 5.800A3.600 3.600 0 0 0 15.500 3a3.800 3.800 0 0 0-2.500 1.300 3.400 3.400 0 0 0-.9 2.700 3.100 3.100 0 0 0 2.600-1.200z"/>',
    shield: '<path d="M12 3 5 6v5.500c0 4.400 2.900 7.700 7 9.500 4.100-1.800 7-5.100 7-9.500V6z"/><path d="m9 12 2.200 2.200L15.500 10"/>',
    list: '<path d="M8 6.5h12M8 12h12M8 17.5h12"/><circle cx="4" cy="6.5" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="17.5" r="1" fill="currentColor"/>',
    tablet: '<rect x="5" y="3" width="14" height="18" rx="2.2"/><path d="M11 18h2"/>',
    card: '<rect x="3" y="5.5" width="18" height="13" rx="2.2"/><path d="M3 10h18M7 15h4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>',
    mail: '<rect x="3" y="5.500" width="18" height="13" rx="2"/><path d="m3.500 7.500 8.500 6 8.500-6"/>',
    voicemail: '<circle cx="7" cy="12" r="3.500"/><circle cx="17" cy="12" r="3.500"/><path d="M7 15.500h10"/>',
    alert: '<path d="M12 4 2.800 19.500h18.400z"/><path d="M12 10v4.500M12 17.200v.1"/>',
    cup: '<path d="M5 8h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 9.500h1.500a2 2 0 0 1 0 4H16M8 3.500v2M12 3.500v2"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.500-3.500M4 5v3.500h3.500M4 13a8 8 0 0 0 14.500 3.500M20 19v-3.500h-3.500"/>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.500v2.500H14zM19 14v6M14 19.500h3"/>',
    wave: '<path d="M3 12h2.500M8 8v8M11.500 5v14M15 9v6M18.500 11v2M21 12"/>',
    power: '<path d="M12 3.500v8"/><path d="M7.200 6.500a7.500 7.500 0 1 0 9.600 0"/>',
    lock: '<rect x="5" y="10.500" width="14" height="9.500" rx="2"/><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500"/>',
    play: '<path d="M8 5.500v13l11-6.500z"/>',
    stop: '<rect x="6.500" y="6.500" width="11" height="11" rx="1.500"/>',
    trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5.500M13.500 11v5.500"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    logout: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>',
    wifi: '<path d="M3 9.500a14 14 0 0 1 18 0M6 13a9.500 9.500 0 0 1 12 0M9 16.500a5 5 0 0 1 6 0"/><circle cx="12" cy="19.500" r="1" fill="currentColor"/>',
    wifiOff: '<path d="M3 9.500a14 14 0 0 1 4-2.500M21 9.500a14 14 0 0 0-8-3.400M6 13a9.500 9.500 0 0 1 3-1.800M18 13a9.500 9.500 0 0 0-2.500-1.600M9 16.500a5 5 0 0 1 6 0M4 4l16 16"/>',
    backspace: '<path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z"/><path d="m13 9.500 5 5M18 9.500l-5 5"/>',
    camera: '<path d="M4 8h3l1.500-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.500"/>',
    arrowIn: '<path d="M4 12h12M11 6l6 6-6 6M20 5v14"/>',
    arrowOut: '<path d="M20 12H8M13 6l-6 6 6 6M4 5v14"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>',
    school: '<path d="m2.500 9.500 9.500-5 9.500 5-9.500 5z"/><path d="M6.500 12v4.500c0 1.200 2.500 2.500 5.500 2.500s5.500-1.300 5.500-2.500V12"/>',
  };
  function svg(name, size, cls) {
    const body = P[name] || P.alert, s = size || 22;
    return `<svg class="ic ${cls || ''}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
  }
  svg.el = function (name, size, cls) { const t = document.createElement('span'); t.className = 'ico'; t.innerHTML = svg(name, size, cls); return t; };
  svg.has = (n) => !!P[n];
  g.PalIcon = svg;
})(window);

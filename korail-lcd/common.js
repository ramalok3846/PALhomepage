'use strict';
// 공통: 설정 저장(localStorage) + 파일 보관함(IndexedDB). 플레이어(index.html)와 설정 페이지(settings.html)가 함께 사용.
(function () {
  const KEY = 'ktxSettings2';
  const DEF = {
    screen: { palette: 'original', genStyle: 'original', ver: 'new', theme: 'original', korailLogo: 'assets/ci/korail.svg', scale: 1, lineWidth: 66, dotSize: 124, arrowShow: true, arrowColor: '#ffab1f', arrowWidth: 38, arrowLen: 420, arrowSpeed: 3.2, langFlash: false, panelColor: '#2807c8', dotColor: '#ffab1f', lineColor: '#2b05c2', lineFutColor: '#9498c0', headStyle: 'text', curSize: 100, sideSize: 100, langGap: 8, arrivalScreen: true, korailText: 'KORAIL', arrLabel: '이번역', clockStyle: 'both', langMode: 'rotate', clockSource: 'train', enhanced: false },
    // lead: 도착 몇 초 전에 안내방송을 시작할지(실제 KTX는 도착 2~3분 전). dwell*: 정차 시간(시뮬레이션 시각 기준, 실제와 비슷하게).
    timing: { lead: 150, ann: 6, speed: 30, speeds: '1,2,5,10,30,60,120,300', ffAnnounce: true, dwellMid: 120, dwellMajor: 120, dwellTerm: 180, minShow: 10 },
    // 안내방송이 아닐 때 화면(실제 KTX 객실 모니터처럼 뉴스·날씨가 계속 돈다)과 하단 파란 줄(전역/현재/다음역)
    tv: { enabled: true, itemSec: 9, chyronSec: 6, weatherCard: true, progressCard: true, blueBar: true, barEvery: 25, barShow: 9, barLang: 'koen', chevSec: 4.6, theme: 'dark' },
    news: { enabled: true, source: 'yonhap', url: '', refreshMin: 10, count: 12 },
    live: { offset: 0, delay: 0, auto: true },   // auto: 시발~종착 시각 사이 열차는 실시간 운행
    end: { mode: 'next', delay: 30 },   // 종착 후: next(반대 방향 다음 열차로 이어서 운행) / tv(객실 모니터) / loop(같은 열차 반복) / stop
    launch: { mode: 'overwrite' },       // 시간표에서 열차를 열 때: overwrite(열려 있는 앱 창에 덮어쓰기) / tab(새 탭) / window(새 창)
    ui: { askClass: true, theme: 'system', autoHide: true, hideSec: 3, icon: '', title: '코레일 열차 안내' },
    keys: { play: 'Space', skip: 'ArrowRight', reset: 'r', live: 'l', drawer: 'c', settings: 's', table: 't', fullscreen: 'f', hideUI: 'h' },
    weather: { enabled: true, mode: 'next', fixedStation: '서울', lat: 37.55, lon: 126.97, unit: 'C', refreshMin: 30, icons: 'outline', dayNight: true, override: '', showDegree: true },
    logo: {
      height: 44, numberSize: 46, showSuffix: true,
      types: {
        'KTX': { suffix: '', accent: '#e00024', custom: '' },
        'KTX-산천': { suffix: '산천', accent: '#2aa9a0', custom: '' },
        'KTX-이음': { suffix: '이음', accent: '#f08a1c', custom: '' },
        'KTX-청룡': { suffix: '청룡', accent: '#7a5cff', custom: '' },
        'ITX-새마을': { suffix: '', accent: '#d7121f', custom: '' }, 'ITX-마음': { suffix: '', accent: '#d7121f', custom: '' }, 'ITX-청춘': { suffix: '', accent: '#0a8f4e', custom: '' },
        '새마을호': { suffix: '', accent: '#0b6b3a', custom: '' }, '무궁화호': { suffix: '', accent: '#c0132f', custom: '' }, '누리로': { suffix: '', accent: '#1b5aa8', custom: '' },
        '서해금빛열차': { suffix: '', accent: '#25447f', custom: '' }, '정선아리랑열차': { suffix: '', accent: '#4a2c0f', custom: '' }, '남도해양열차': { suffix: '', accent: '#1d2a4f', custom: '' }, '백두대간협곡열차': { suffix: '', accent: '#038fd0', custom: '' }, '동해산타열차': { suffix: '', accent: '#03a5af', custom: '' },
        '국악와인열차': { suffix: '', accent: '#005bac', custom: '' }, '팔도장터열차': { suffix: '', accent: '#005bac', custom: '' }, '에코레일': { suffix: '', accent: '#005bac', custom: '' }, '교육열차': { suffix: '', accent: '#005bac', custom: '' }
      }
    },
    map: { legend: true, lineNames: 'route', routeColorMode: 'line', trackStyle: 'solid', panel: 'off', size: 380, theme: 'dark', outline: true, spines: true, spineOpacity: 0.6, bgStations: true, labels: 'key', labelSize: 15, routeColor: '#ffffff', passedColor: '#ffffff', markerColor: '#ffc83d', routeWidth: 5.5, pad: 40, glow: true, showTimes: false, rounded: true },
    depart: { enabled: true, duration: 36, showMap: true, showTimes: true, showSafety: true, safetySec: 6, title: '안전하고 편안한 여행 되시기 바랍니다', slides: [
      '출입문 주변에서는 기대거나 짐을 두지 마시고, 열차가 완전히 멈춘 뒤 이동해 주세요.',
      '위급한 상황이 생기면 객실 출입구의 비상 장치를 이용하거나 승무원에게 즉시 알려 주세요.',
      '선반 위 짐이 떨어지지 않도록 가벼운 물건만 올려 두시고, 큰 짐은 짐칸에 보관해 주세요.',
      '객실과 화장실을 포함한 열차 안은 전 구역 금연입니다.',
      '열차가 달리는 중에는 통로에서 뛰거나 서 있지 말고 좌석에 앉아 주세요.',
      '어린이는 보호자와 함께 이동하시고, 출입문 근처에 가지 않도록 지도해 주세요.',
      '내리실 역이 가까워지면 안내방송을 확인하시고 소지품을 챙겨 주세요.'
    ] },
    audio: {
      ktxKoVoice: 'Brian',   // 고속열차 한국어 안내 목소리: Brian / Hyunsu / InJoon / Andrew / female
      engine: 'auto',   // auto(성우 파일 → 음성 팩 → 브라우저) / actor / pack / browser
      musicVer: 'new', allLangs: false, musicVol: 1, duck: 0.25, ttsRate: 0.96, afterFade: 0,
      trimIntro: true, introFade: 0.8, fadeSec: 4, maxAll: 90, maxSec: { wait: 80, start: 50, mid: 75, term: 80, after: 150 },
      music: { wait: 'default', start: 'default', mid: 'default', term: 'default', after: 'default' },
      gen: { useActor: false, lang: 'original', musicVer: 'new', music: { wait: 'default', start: 'default', mid: 'default', term: 'default' } },   // 일반열차 전용 음악
      lib: [],     // [{id,name,size}]
      actorLangs: { mode: 'all', ko: true, en: false, zh: false, ja: false },   // 성우 적용 범위: all(파일이 있는 모든 언어) / pick(고른 언어만)
      voice: {     // 상황별 성우 파일. src = 한국어(주) 파일, files = 다른 언어의 별도 파일(비우면 주 파일의 구간 사용)
        origin: { src: 'tts', files: { en: '', zh: '', ja: '' }, seg: { ko: [0, 0], en: [0, 0], zh: [0, 0], tw: [0, 0], ja: [0, 0] } },
        mid: { src: 'tts', files: { en: '', zh: '', ja: '' }, seg: { ko: [0, 0], en: [0, 0], zh: [0, 0], tw: [0, 0], ja: [0, 0] } },
        terminal: { src: 'tts', files: { en: '', zh: '', ja: '' }, seg: { ko: [0, 0], en: [0, 0], zh: [0, 0], tw: [0, 0], ja: [0, 0] } }
      }
    }
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  function merge(base, over) {
    if (Array.isArray(base) || typeof base !== 'object' || base === null) return over === undefined ? base : over;
    const out = {}; for (const k of Object.keys(base)) out[k] = merge(base[k], over && over[k]);
    if (over && typeof over === 'object') for (const k of Object.keys(over)) if (!(k in base)) out[k] = over[k];
    return out;
  }
  // 기본 수록곡: KORAIL 플레이리스트 통합본을 챕터별로 나눈 것 (보관함에 올리지 않아도 음악 선택에 나옴)
  const BUILTIN = [
    { id: 'pk:ktx1', name: '[KTX 통합본 1] 몽금포 타령 (가야금) · 감성밴드 나봄', file: 'audio/고속열차_KTX/통합본/KTX통합본1_몽금포타령.m4a' },
    { id: 'pk:ktx2', name: '[KTX 통합본 2] California Vibes · Steve Barakatt', file: 'audio/고속열차_KTX/통합본/KTX통합본2_California_Vibes.m4a' },
    { id: 'pk:ktx3', name: '[KTX 통합본 3] HAPPINESS · 이랑', file: 'audio/고속열차_KTX/통합본/KTX통합본3_Happiness.m4a' },
    { id: 'pk:ktxall', name: '[KTX 통합본 전체] 3곡 이어듣기', file: 'audio/고속열차_KTX/통합본/KTX통합본_전체_3곡.m4a' },
    { id: 'pk:gen1', name: '[일반 통합본 1] 봄 소나기', file: 'audio/일반열차/통합본/일반통합본1_봄소나기.m4a' },
    { id: 'pk:gen2', name: '[일반 통합본 2] 어린달', file: 'audio/일반열차/통합본/일반통합본2_어린달.m4a' },
    { id: 'pk:gen3', name: '[일반 통합본 3] 날자꾸나', file: 'audio/일반열차/통합본/일반통합본3_날자꾸나.m4a' },
    { id: 'pk:genall', name: '[일반 통합본 전체] 3곡 이어듣기', file: 'audio/일반열차/통합본/일반통합본_전체_3곡.m4a' }
  ];
  const builtin = id => BUILTIN.find(b => b.id === id);
  const VER = 16;
  // 시간표의 여러 시트에 나뉘어 실린 열차(t.f = 전체 구간)를 전체 구간으로 펼친다. 표에 없던 역은 그 방향의 역 목록 뒤에 덧붙임(d.base = 원래 개수)
  function expandThrough(D) {
    D.lines.forEach(l => l.dirs.forEach(d => {
      d.base = d.base || d.stations.length;
      d.trains.forEach(t => { if (t.f) t.s = t.f.map(([name, ...r]) => { let i = d.stations.indexOf(name, 0); if (i < 0) i = d.stations.push(name) - 1; return [i, ...r]; }); });
    }));
    return D;
  }   // 기본값이 바뀌어 예전 저장값을 버려야 할 때 올림
  function get() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
      if ((raw._v || 0) < 3) { delete raw.timing; if (raw.audio) delete raw.audio.maxSec; }
      if ((raw._v || 0) < 4) { if (raw.timing) { delete raw.timing.dwellMid; delete raw.timing.dwellMajor; } if (raw.screen) delete raw.screen.arrowSpeed; }   // v4: 기본 정차 2분, 화살표 움직임 변경
      if ((raw._v || 0) < 5 && raw.screen && !raw.screen.korailLogo) delete raw.screen.korailLogo;   // v5: 코레일 로고 기본 적용
      if ((raw._v || 0) < 6 && raw.map) delete raw.map.routeColorMode;   // v6: 실제 노선별 색 기본
      if ((raw._v || 0) < 7 && raw.screen) delete raw.screen.arrowWidth;   // v7: 화살표 기본 두께를 굵게
      if ((raw._v || 0) < 8) { if (raw.screen) { for (const k of ['panelColor', 'lineColor']) delete raw.screen[k]; if (!raw.screen.korailLogo || raw.screen.korailLogo === 'assets/korail_logo.png') delete raw.screen.korailLogo; } if (raw.ui && raw.ui.title === '코레일 열차 안내') delete raw.ui.title; }   // v8: 코레일 색상·CI·새 이름
      if ((raw._v || 0) < 9 && raw.screen) delete raw.screen.arrowLen;   // v9: 화살표 기본 길이를 길게
      if ((raw._v || 0) < 10 && raw.screen) { if (raw.screen.panelColor === '#005bac') delete raw.screen.panelColor; if (raw.screen.lineColor === '#00366e' || raw.screen.lineColor === '#005bac') delete raw.screen.lineColor; }   // v10: 원래 LCD 파란색으로 복원
      if ((raw._v || 0) < 11 && raw.ui && raw.ui.title === 'KTX 도착 안내') delete raw.ui.title;   // v11: 예전 창 제목 정리
      if ((raw._v || 0) < 14 && raw.screen) for (const [k, old] of [['lineWidth', 44], ['dotSize', 70], ['arrowColor', '#f9b900'], ['arrowWidth', 46], ['arrowLen', 290], ['lineFutColor', '#b9bec8']]) if (raw.screen[k] === old) delete raw.screen[k];   // v14: 실차 사진에 맞춘 선·동그라미·화살표
      if ((raw._v || 0) < 14 && raw.screen) { delete raw.screen.arrowWidth; delete raw.screen.arrowLen; delete raw.screen.dotSize; delete raw.screen.lineWidth; }   // 모양이 바뀌어 예전 크기 값은 쓰지 않음
      if ((raw._v || 0) < 15 && raw.screen) for (const [k, olds] of [['panelColor', ['#1b2dbb']], ['dotColor', ['#f5a21a']], ['arrowColor', ['#f5a21a', '#f9b900']], ['lineColor', ['#0f1f5c']], ['lineFutColor', ['#8e94bf', '#b9bec8']]]) if (olds.includes(raw.screen[k])) delete raw.screen[k];   // v15: 실차 사진의 색
      if ((raw._v || 0) < 16 && raw.screen && raw.screen.arrowSpeed === 1.5) delete raw.screen.arrowSpeed;   // v16: 화살표를 더 천천히
      if (raw.audio && raw.audio.ktxKoVoice === 'male') delete raw.audio.ktxKoVoice;   // 예전 '남성' 설정은 기본 남성 음성으로
      if ((raw._v || 0) < 13 && raw.map && raw.map.passedColor === '#6f84c4') delete raw.map.passedColor;   // v13: 지나온 구간은 가는 흰 줄
      if (!raw._web2) { if (raw.news) delete raw.news.enabled; raw._web2 = 1; }
      raw._v = VER;   // v3: 안내 시점(2~3분 전)·정차 시간·음악 페이드 기본값 변경
      return merge(clone(DEF), raw);
    } catch (e) { return clone(DEF); }
  }
  function set(s) { try { s._v = VER; s._web2 = 1; localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { } }
  // ---- 파일 보관함 ----
  const idb = () => new Promise((ok, no) => { const r = indexedDB.open('ktx2', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = no; });
  const put = async (k, v) => { const d = await idb(); return new Promise(ok => { const q = d.transaction('f', 'readwrite').objectStore('f').put(v, k); q.onsuccess = () => ok(true); q.onerror = () => ok(false); }); };
  const getF = async k => { const d = await idb(); return new Promise(ok => { const q = d.transaction('f').objectStore('f').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(); }); };
  const del = async k => { const d = await idb(); return new Promise(ok => { const q = d.transaction('f', 'readwrite').objectStore('f').delete(k); q.onsuccess = () => ok(); q.onerror = () => ok(); }); };
  async function libAdd(file) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); await put('lib:' + id, file);
    const s = get(); s.audio.lib.push({ id, name: file.name, size: file.size }); set(s); return id;
  }
  async function libRemove(id) { await del('lib:' + id); const s = get(); s.audio.lib = s.audio.lib.filter(x => x.id !== id); for (const m of [s.audio.music, s.audio.gen.music]) for (const k of Object.keys(m)) if (m[k] === id) m[k] = 'default'; for (const k of Object.keys(s.audio.voice)) if (s.audio.voice[k].src === id) s.audio.voice[k].src = 'tts'; for (const k of Object.keys(s.audio.voice)) for (const l of Object.keys(s.audio.voice[k].files || {})) if (s.audio.voice[k].files[l] === id) s.audio.voice[k].files[l] = ''; set(s); }
  async function libUrl(id) { const f = await getF('lib:' + id); return f ? URL.createObjectURL(f) : null; }
  // 이 상황·언어에 쓸 성우 음원. {id, start, end(0=끝까지)} 또는 null(음성 팩·브라우저 음성)
  function actorClip(audio, kind, lang) {
    const scope = audio.actorLangs || { mode: 'all' }, v = audio.voice[kind];
    if (!v || (scope.mode === 'pick' && !scope[lang])) return null;
    const main = v.src && v.src !== 'tts' ? v.src : '', own = lang === 'ko' ? main : (v.files || {})[lang], seg = (v.seg || {})[lang] || [0, 0], cut = seg[1] > seg[0];
    if (own) {
      if (cut) return { id: own, start: seg[0], end: seg[1] };
      // 한 파일에 여러 언어를 담아 다른 언어 구간만 지정한 경우, 구간 없는 한국어는 파일 전체로 읽지 않음
      if (lang === 'ko' && ['en', 'zh', 'ja'].some(l => !(v.files || {})[l] && v.seg[l] && v.seg[l][1] > v.seg[l][0])) return null;
      return { id: own, start: seg[0] || 0, end: 0 };
    }
    return main && cut ? { id: main, start: seg[0], end: seg[1] } : null;
  }
  // 상행/하행 보정: 엑셀 표기가 아니라 서울과의 거리 변화로 판정(서울에 가까워지면 상행)
  function dirInfo(dir, ST) {
    const a = dir.stations[0], b = dir.stations[(dir.base || dir.stations.length) - 1], Z = ST && ST['서울'], A = ST && ST[a], B = ST && ST[b];
    let kind = /상행/.test(dir.label) ? '상행' : '하행';
    if (Z && A && B) { const d = p => Math.hypot((p[0] - Z[0]) * 0.8, p[1] - Z[1]); kind = d(B) < d(A) ? '상행' : '하행'; }
    return { kind, from: a, to: b, text: `${kind} · ${a}→${b}` };
  }
  // UI 테마(system/light/dark)를 <html data-theme> 에 반영
  function applyUiTheme() {
    const t = get().ui.theme, mq = window.matchMedia && matchMedia('(prefers-color-scheme: dark)');
    document.documentElement.dataset.theme = t === 'system' ? (mq && mq.matches ? 'dark' : 'light') : t;
  }
  if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyUiTheme());
  window.addEventListener('storage', e => { if (e.key === KEY) applyUiTheme(); });
  window.KS = { expandThrough, dirInfo, applyUiTheme, KEY, DEF, get, set, clone, merge, libAdd, libRemove, libUrl, actorClip, BUILTIN, builtin, reset: () => { localStorage.removeItem(KEY); } };
})();

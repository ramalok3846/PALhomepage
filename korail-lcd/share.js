/* 화면 공유 링크: ?열차·날짜·시각·배속 … #s=확인값.  확인값이 맞지 않는(손으로 바꾼) 주소는 온라인판에서 차단합니다. */
(function () {
  const KEYS = ['c', 'line', 'dir', 'no', 'date', 'stop', 't', 'spd', 'live', 'play', 'theme', 'ver', 'lcd', 'lang'];
  const ONLINE = 'https://www.ramalok.kr/korail-lcd/';
  function sign(p) {
    const text = KEYS.filter(k => p[k] !== undefined).map(k => k + '=' + p[k]).join('&') + '|korail-lcd:2026';
    let a = 0x811c9dc5, b = 0x1000193;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ (c + i), 0x5bd1e995) >>> 0; }
    return a.toString(36) + b.toString(36);
  }
  // 공유할 주소: PC 프로그램(localhost)에서는 남이 열 수 있는 온라인 주소로
  function base() {
    const h = location.hostname;
    if (!h || h === 'localhost' || h === '127.0.0.1') return ONLINE;
    return location.origin + location.pathname.replace(/[^/]*$/, '');
  }
  function build(state) {
    const p = {}; for (const k of KEYS) if (state[k] !== undefined && state[k] !== '') p[k] = String(state[k]);
    const q = new URLSearchParams(p).toString();
    return base() + (q ? '?' + q + '#s=' + sign(p) : '');
  }
  // state: none(공유 값 없음) / ok / bad(값이 조작됨)
  function read(search, hash) {
    const q = new URLSearchParams(search === undefined ? location.search : search), p = {};
    for (const k of KEYS) if (q.has(k)) p[k] = q.get(k);
    if (!Object.keys(p).length) return { state: 'none', p };
    const s = new URLSearchParams(String(hash === undefined ? location.hash : hash).replace(/^#/, '')).get('s');
    return { state: s === sign(p) ? 'ok' : 'bad', p };
  }
  window.KShare = { KEYS, sign, build, read };
})();

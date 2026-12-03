'use strict';
// 현재 시각: 인터넷이 되면 서버 시각, 안 되면 PC 시각.
(function () {
  let offset = 0, source = 'pc';
  const subs = [];
  const done = (o, s) => { offset = Math.abs(o) > 1000 ? o : 0; source = s; subs.forEach(f => f()); };   // 1초 미만 차이는 PC 시각 그대로
  async function viaLocalServer() {
    const r = await fetch('api/time', { cache: 'no-store', signal: AbortSignal.timeout(7000) }), j = await r.json();
    if (!j.ok) throw new Error('offline'); return j.offset;
  }
  async function viaDateHeader() {   // 온라인 버전: 이 사이트 응답의 Date 헤더
    const t0 = Date.now(), r = await fetch('clock.js?t=' + t0, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(7000) }), d = Date.parse(r.headers.get('date'));
    if (!r.ok || !d) throw new Error('no date'); return d + 500 - (t0 + Date.now()) / 2;
  }
  async function sync() {
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    try { done(await (local ? viaLocalServer() : viaDateHeader()), 'server'); } catch (e) { done(0, 'pc'); }
  }
  const date = () => new Date(Date.now() + offset);
  window.KClock = {
    date, sync, ready: sync(), onChange: f => subs.push(f),
    get offset() { return offset; }, get source() { return source; },
    label: () => source === 'server' ? '서버 시각 (인터넷)' : 'PC 시각',
    today: () => { const d = date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); },
    seconds: () => { const d = date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000; }
  };
  setInterval(sync, 600000);
  window.addEventListener('online', sync);
})();

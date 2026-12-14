/* PALAttend — 공용 도우미: 요소 만들기 · 서버 호출 · 키패드 소리 · 음성 안내(TTS) · 설치/알림/배터리 안내
 * PAL 아카데미(학원 화면)와 PAL edu 패런츠(학부모 앱)가 같이 써요. */
(function (g) {
  'use strict';
  const Lab = g.Lab = g.Lab || {};
  Lab.BUILD = '20261214a';
  /** h('div.cls#id', {onclick, style:'..'}, ...children)  — 문자열은 글자로, 'svg:이름' 은 SVG 아이콘으로 */
  Lab.h = function (tag, ...rest) {
    const m = /^([a-z0-9]*)((?:[.#][\w-]+)*)$/i.exec(tag) || [0, 'div', '']; const e = document.createElement(m[1] || 'div');
    (m[2].match(/[.#][\w-]+/g) || []).forEach((x) => { if (x[0] === '.') e.classList.add(x.slice(1)); else e.id = x.slice(1); });
    const first = rest[0]; let kids = rest;
    if (first && typeof first === 'object' && !(first instanceof Node) && !Array.isArray(first)) {
      kids = rest.slice(1);
      Object.keys(first).forEach((k) => { const v = first[k]; if (v == null || v === false) return; if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else if (k === 'class') e.classList.add(...String(v).split(/\s+/).filter(Boolean)); else if (k === 'html') e.innerHTML = v; else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') e[k] = v; else e.setAttribute(k, v === true ? '' : v); });
    }
    const add = (c) => { if (c == null || c === false) return; if (Array.isArray(c)) return c.forEach(add); if (typeof c === 'string' && c.indexOf('svg:') === 0) { const q = c.slice(4).split(':'); return e.appendChild(g.PalIcon.el(q[0], Number(q[1]) || 20)); } e.appendChild(c instanceof Node ? c : document.createTextNode(String(c))); };
    kids.forEach(add); return e;
  };
  Lab.icon = (name, size, cls) => g.PalIcon(name, size, cls);
  Lab.mount = (box, ...kids) => { box.textContent = ''; kids.flat(Infinity).forEach((k) => { if (k === null || k === undefined || k === false) return; if (typeof k === 'string' && k.indexOf('svg:') === 0) { const q = k.slice(4).split(':'); return box.appendChild(g.PalIcon.el(q[0], Number(q[1]) || 20)); } box.appendChild(k instanceof Node ? k : document.createTextNode(String(k))); }); return box; };
  Lab.pad = (n) => String(n).padStart(2, '0');
  Lab.hm = (t) => { const d = new Date(t); return Lab.pad(d.getHours()) + ':' + Lab.pad(d.getMinutes()); };
  Lab.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  Lab.toast = (msg, kind) => { if (g.AC && g.AC.toast) return g.AC.toast(msg, kind === 'err' ? 'err' : 'ok'); const t = Lab.h('div.toast' + (kind === 'err' ? '.err' : ''), { role: 'status' }, msg); document.body.appendChild(t); setTimeout(() => t.classList.add('show'), 10); setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3200); };
  Lab.won = (n) => Number(n || 0).toLocaleString('ko-KR') + '원';
  Lab.ymd = (d) => d.getFullYear() + '-' + Lab.pad(d.getMonth() + 1) + '-' + Lab.pad(d.getDate());

  /* ---------- 서버 호출 (/api/pal-attend) ---------- */
  const NATIVE = !!g.PALPARENTS_NATIVE || /^(capacitor|ionic):$/.test(location.protocol) || location.protocol === 'file:';
  Lab.API = g.PALATTEND_API || (NATIVE ? 'https://www.ramalok.kr/api/pal-attend' : '/api/pal-attend');
    Lab.NATIVE = NATIVE;
  async function post(url, body, token) {
    let r; try { r = await fetch(url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}), cache: 'no-store' }); } catch (e) { const er = new Error('인터넷에 연결되지 않았어요.'); er.code = 'offline'; throw er; }
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok || !j || j.ok === false) { const er = new Error((j && j.message) || (r.status === 404 && !j ? '서버 기능(/api/pal-attend)이 아직 배포되지 않았어요.' : '요청에 실패했어요 (' + r.status + (j && j.error ? ' ' + j.error + (j.missing ? ' 필요한 환경변수: ' + j.missing.join(', ') : '') : '') + ')')); er.status = r.status; er.code = (j && j.error) || 'http_' + r.status; throw er; }
    return j;
  }
  /** 직원/관리자: Lab.staffApi(aidGetter) → (action, body) => Promise */
  Lab.staffApi = (aid) => async (action, body) => { const tok = await g.palAuth.getIdToken(false); return post(Lab.API, Object.assign({ action, aid: typeof aid === 'function' ? aid() : aid }, body), tok); };
  /** 학부모: Lab.parentApi(() => token) */
  Lab.parentApi = (getTok) => (action, body) => post(Lab.API, Object.assign({ action, token: getTok() }, body));

  /* ---------- 소리: 키패드 톤 · 신호음 · 음성 안내 ---------- */
  let actx = null; const ctx = () => { try { actx = actx || new (g.AudioContext || g.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) {} return actx; };
  Lab.audioCtx = ctx;
  const DTMF = { 1: [697, 1209], 2: [697, 1336], 3: [697, 1477], 4: [770, 1209], 5: [770, 1336], 6: [770, 1477], 7: [852, 1209], 8: [852, 1336], 9: [852, 1477], '*': [941, 1209], 0: [941, 1336], '#': [941, 1477] };
  Lab.tone = (freqs, ms, vol) => { const c = ctx(); if (!c) return; const t = c.currentTime, gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol || 0.08, t + 0.01); gn.gain.setValueAtTime(vol || 0.08, t + ms / 1000 - 0.02); gn.gain.linearRampToValueAtTime(0, t + ms / 1000); gn.connect(c.destination); [].concat(freqs).forEach((f) => { const o = c.createOscillator(); o.frequency.value = f; o.connect(gn); o.start(t); o.stop(t + ms / 1000 + 0.02); }); };
  Lab.dtmf = (k) => { if (DTMF[k]) Lab.tone(DTMF[k], 130, 0.06); };
  Lab.beep = () => Lab.tone([1000], 350, 0.1);
  Lab.ringback = () => { Lab.tone([440, 480], 900, 0.05); };
  /** 음성 안내. 사람 말처럼 또박또박 읽고, 끝나면(또는 stop() 하면) Promise 가 풀려요. { stop } 도 같이 줘요 */
  Lab.say = (text, o) => {
    o = o || {}; let done; const p = new Promise((r) => { done = r; });
    const ss = g.speechSynthesis; text = String(text || '').trim();
    const fake = Math.min(12000, 700 + text.length * 120); // 음성이 없는 기기에서는 글자 수만큼 기다려요
    if (!ss || !g.SpeechSynthesisUtterance || !text) { const t = setTimeout(done, text ? fake : 0); p.stop = () => { clearTimeout(t); done(); }; return p; }
    try { ss.cancel(); } catch (e) {}
    const u = new g.SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; u.rate = o.rate || 1; u.pitch = 1; u.volume = o.volume == null ? 1 : o.volume;
    const vs = ss.getVoices ? ss.getVoices() : []; const v = vs.find((x) => /ko[-_]KR/i.test(x.lang) && /natural|neural|online|google|sun-hi|heami/i.test(x.name)) || vs.find((x) => /^ko/i.test(x.lang)); if (v) u.voice = v;
    let fin = false; const end = () => { if (fin) return; fin = true; clearTimeout(guard); done(); };
    u.onend = end; u.onerror = end; const guard = setTimeout(end, fake + 8000);
    try { ss.speak(u); } catch (e) { end(); }
    p.stop = () => { try { ss.cancel(); } catch (e) {} end(); }; return p;
  };
  Lab.stopSay = () => { try { g.speechSynthesis && g.speechSynthesis.cancel(); } catch (e) {} };

  /* ---------- 앱 설치 · 권한 안내 (부모 앱 · 직원 화면 공용) ---------- */
  Lab.isAndroid = () => /Android/i.test(navigator.userAgent);
  Lab.isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);
  Lab.standalone = () => (g.matchMedia && g.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true || Lab.NATIVE;
  /* 앱(APK) 안에서는 네이티브 플러그인 PalNative 를, 브라우저/PWA 에서는 웹 기능과 설정 화면 안내를 써요 */
  const NP = () => (g.Capacitor && g.Capacitor.Plugins && g.Capacitor.Plugins.PalNative) || null;
  Lab.native = () => NP();
  Lab.notifPerm = () => ('Notification' in g ? Notification.permission : (NP() ? 'default' : 'unsupported'));
  Lab.askNotif = async () => {
    const n = NP(); if (n && n.requestNotifications) { try { const r = await n.requestNotifications(); return r && r.granted ? 'granted' : 'denied'; } catch (e) { return 'denied'; } }
    if (!('Notification' in g)) return 'unsupported'; try { return await Notification.requestPermission(); } catch (e) { return 'denied'; }
  };
  /** 알림이 켜져 있는지: 'granted' | 'denied' | 'default' | 'unsupported' (앱에서는 비동기로 확인해요) */
  Lab.notifState = async () => { const n = NP(); if (n && n.notificationsEnabled) { try { return (await n.notificationsEnabled()).enabled ? 'granted' : 'default'; } catch (e) {} } return Lab.notifPerm(); };
  /** 배터리 최적화 제외 (알림이 늦거나 안 오는 걸 막아요). 앱: 시스템 창을 바로 띄워요. 웹: 설정 화면을 열어 보라고 안내만 해요(웹은 직접 요청할 수 없어요) */
  Lab.askBattery = async () => {
    const n = NP(); if (n && n.requestIgnoreBatteryOptimizations) { try { const r = await n.requestIgnoreBatteryOptimizations(); return r && r.granted ? 'granted' : 'asked'; } catch (e) { return 'failed'; } }
    if (Lab.isAndroid()) { try { location.href = 'intent:#Intent;action=android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS;end'; return 'opened'; } catch (e) {} }
    return 'manual';
  };
  Lab.batteryState = async () => { const n = NP(); if (n && n.isIgnoringBatteryOptimizations) { try { return (await n.isIgnoringBatteryOptimizations()).ignoring ? 'granted' : 'default'; } catch (e) {} } return 'unknown'; };
  /** 앱 고정 (출결 앱): 앱에서는 Android 화면 고정(LockTask), 웹/PWA 에서는 전체 화면 + 화면 꺼짐 방지예요. 되돌리려면 pinApp(false) */
  let wake = null;
  Lab.pinApp = async (on) => {
    const n = NP();
    if (on) {
      if (n && n.startLockTask) { try { await n.startLockTask(); return 'native'; } catch (e) { return 'failed'; } }
      try { if (document.documentElement.requestFullscreen && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) {}
      try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch (e) {}
      return document.fullscreenElement ? 'fullscreen' : 'failed';
    }
    if (n && n.stopLockTask) { try { await n.stopLockTask(); } catch (e) {} }
    try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (e) {}
    try { if (wake) { await wake.release(); wake = null; } } catch (e) {}
    return 'off';
  };
  Lab.isPinned = () => !!document.fullscreenElement || !!wake;
  Lab.notify = (title, body, tag) => {
    try {
      if (Lab.notifPerm() !== 'granted') return;
      if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then((r) => r.showNotification(title, { body, tag: tag || 'palattend', icon: '/palparents/img/icon-192.png', badge: '/palparents/img/icon-192.png', vibrate: [200, 100, 200], renotify: true })).catch(() => {});
      else new Notification(title, { body, tag: tag || 'palattend' });
    } catch (e) {}
  };
})(window);

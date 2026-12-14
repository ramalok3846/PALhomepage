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
  /* 안드로이드 앱(Capacitor)인지: 학부모 앱은 화면이 앱 안에 들어 있고(capacitor:// · file://), 출결 앱은 라이브 사이트(https://www.ramalok.kr)를 앱 틀로 열어요.
   * 출결 앱은 주소만으로는 브라우저와 구분이 안 돼서, Capacitor 가 알려 주는 "네이티브 플랫폼" 여부도 같이 봐요 — 안 그러면 앱인데도 PWA(브라우저)처럼 동작해요 */
  const capNative = () => { try { const C = g.Capacitor; return !!(C && ((C.isNativePlatform && C.isNativePlatform()) || (C.getPlatform && C.getPlatform() !== 'web'))); } catch (e) { return false; } };
  const NATIVE = !!g.PALPARENTS_NATIVE || /^(capacitor|ionic):$/.test(location.protocol) || location.protocol === 'file:' || capNative();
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



  /** 카메라 · 마이크 권한 상태: 'granted' | 'denied' | 'prompt' | 'unknown' (앱 · 브라우저가 알려 주는 만큼) */
  Lab.permState = async (name) => { try { if (navigator.permissions && navigator.permissions.query) return (await navigator.permissions.query({ name })).state; } catch (e) {} return 'unknown'; };
  /** 권한 요청 창을 직접 띄워요 (카메라 'camera' · 마이크 'microphone'). 'granted' | 'denied' | 'nodevice' | 'busy' | 'failed' */
  Lab.askMedia = async (kind) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'failed';
    try { const s = await navigator.mediaDevices.getUserMedia(kind === 'camera' ? { video: true } : { audio: true }); s.getTracks().forEach((t) => t.stop()); return 'granted'; }
    catch (e) { const n = e && e.name; return n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'nodevice' : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'failed'; }
  };
  Lab.MEDIA_MSG = { granted: '허용됐어요', denied: '막혀 있어요. 아래 “기기 설정 열기”에서 허용해 주세요', nodevice: '이 기기에서 장치를 찾지 못했어요', busy: '다른 프로그램이 쓰고 있어서 열 수 없어요. 그 프로그램을 끄고 다시 해 보세요', failed: '열지 못했어요' };
  /** 기기(OS)의 권한 설정 화면 열기: PC 앱 = 윈도우 설정(카메라 · 마이크 · 알림), 안드로이드 앱 = 앱 정보 화면. kind: 'camera' | 'microphone' | 'notifications' */
  Lab.openOsSettings = async (kind) => {
    try { const d = g.palDesktop; if (d && d.openSettings) { await d.openSettings(kind); return true; } const n = NP(); if (n && n.openAppSettings) { await n.openAppSettings(); return true; } } catch (e) {}
    return false;
  };
  /* ---------- QR 카메라 읽기 ----------
   * Lab.scanQr({ title, hint, onText(text, showErr) → true 를 돌려주면 읽기 끝(창 닫힘), onClose })
   * 카메라 고르기 · 카메라 전환(앞/뒤) · 권한 요청 버튼이 있어요. BarcodeDetector 가 있으면 그걸로, 없으면 jsQR 로 읽어요. 같은 글자는 3초 안에 다시 처리하지 않아요. */
  let jsqrP = null;
  const loadJsqr = () => jsqrP || (jsqrP = new Promise((res, rej) => { if (g.jsQR) return res(g.jsQR); const sc = document.createElement('script'); sc.src = '/palattend/vendor/jsqr/jsQR.js'; sc.onload = () => (g.jsQR ? res(g.jsQR) : rej(new Error('qr'))); sc.onerror = () => { jsqrP = null; rej(new Error('qr')); }; document.head.appendChild(sc); }));
  Lab.scanQr = (o) => {
    o = o || {}; const { h, mount } = Lab; const back = h('div.pa-modal-bg'); const video = h('video', { playsinline: true, muted: true, autoplay: true }); video.muted = true;
    const msg = h('p', o.hint || 'QR 코드를 네모 안에 맞춰 주세요.'), errEl = h('p.pa-scan-err', ''), now = h('div.pa-scan-now', ''), sel = h('select', { 'aria-label': '카메라 고르기', onchange: () => { try { localStorage.setItem('palattend:cam', sel.value); } catch (e) {} facing = ''; openCam(sel.value); } });
    let stream = null, stopped = false, timer = null, det = null, last = '', lastAt = 0, busy = false, facing = 'environment', devs = [], blackTimer = null;
    const stopStream = () => { try { stream && stream.getTracks().forEach((t) => t.stop()); } catch (e) {} stream = null; clearTimeout(blackTimer); };
    const close = () => { stopped = true; clearInterval(timer); stopStream(); back.remove(); o.onClose && o.onClose(); };
    const errText = (e) => { const n = e && e.name; return n === 'NotAllowedError' || n === 'SecurityError' ? '카메라 사용이 막혀 있어요. “카메라 권한 요청”을 누르거나 “기기 설정 열기”에서 허용해 주세요.' : n === 'NotFoundError' || n === 'OverconstrainedError' ? '카메라를 찾지 못했어요. 카메라가 연결돼 있는지 확인하거나 다른 카메라를 골라 주세요. 휴대폰 기본 카메라 앱으로 QR을 찍어도 돼요.' : n === 'NotReadableError' || n === 'AbortError' ? '다른 프로그램이 카메라를 쓰고 있어요. 그 프로그램을 끄고 “카메라 전환”이나 “카메라 권한 요청”을 눌러 보세요.' : '카메라를 쓸 수 없어요. 휴대폰 기본 카메라 앱으로 QR을 찍어 주세요.'; };
    const fillList = async () => { try { devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); } catch (e) { devs = []; }
      const cur = stream && stream.getVideoTracks()[0] && stream.getVideoTracks()[0].getSettings().deviceId; sel.textContent = '';
      devs.forEach((d, i) => { const op = document.createElement('option'); op.value = d.deviceId; op.textContent = d.label || ('카메라 ' + (i + 1)); if (d.deviceId === cur) op.selected = true; sel.appendChild(op); });
      sel.hidden = devs.length < 2; const t = stream && stream.getVideoTracks()[0]; now.textContent = t ? '사용 중: ' + (t.label || '카메라') + (devs.length > 1 ? ` (카메라 ${devs.length}개)` : '') : ''; };
    const openCam = async (deviceId) => {
      stopStream(); errEl.textContent = '';
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('nocam'), { name: 'NotFoundError' });
        const v = deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 1280 } } : { facingMode: { ideal: facing }, width: { ideal: 1280 } };
        stream = await navigator.mediaDevices.getUserMedia({ video: v, audio: false }); if (stopped) { stopStream(); return; }
        video.srcObject = stream; try { await video.play(); } catch (e) {}
        await fillList();
        blackTimer = setTimeout(() => { if (!stopped && !video.videoWidth) errEl.textContent = '카메라 화면이 나오지 않아요. 다른 카메라를 고르거나 “카메라 전환”을 눌러 보세요. (다른 프로그램이 쓰는 중이거나, 윈도우/기기 설정에서 카메라가 꺼져 있을 수 있어요)'; }, 3000);
        if (!det && !g.__qrDetTried) { g.__qrDetTried = true; try { if ('BarcodeDetector' in g) { const f = await g.BarcodeDetector.getSupportedFormats(); if (f.includes('qr_code')) det = new g.BarcodeDetector({ formats: ['qr_code'] }); } } catch (e) {} }
        if (!det && !g.jsQR) await loadJsqr();
      } catch (e) { errEl.textContent = errText(e); now.textContent = ''; await fillList(); }
    };
    const toggle = async () => { // 카메라 전환: 카메라가 여러 개면 다음 카메라로, 하나뿐이면 앞/뒤 방향을 바꿔 봐요
      if (devs.length > 1) { const i = Math.max(0, devs.findIndex((d) => stream && stream.getVideoTracks()[0] && d.deviceId === stream.getVideoTracks()[0].getSettings().deviceId)); const nx = devs[(i + 1) % devs.length]; try { localStorage.setItem('palattend:cam', nx.deviceId); } catch (e) {} await openCam(nx.deviceId); }
      else { facing = facing === 'environment' ? 'user' : 'environment'; await openCam(''); } };
    const askPerm = async () => { errEl.textContent = '카메라 권한을 요청하는 중…'; const r = await Lab.askMedia('camera'); if (r === 'granted') await openCam(sel.value || ''); else errEl.textContent = '카메라: ' + Lab.MEDIA_MSG[r]; };
    mount(back, h('div.pa-modal.pa-inst.pa-scan', h('div.pa-inst-head', h('h3', o.title || 'QR 코드 읽기'), h('button.pa-inst-x', { type: 'button', 'aria-label': '닫기', onclick: close }, 'svg:close:18')),
      h('div.pa-scan-box', video, h('div.pa-scan-frame')), msg, now, errEl,
      h('div.pa-scan-ctl', sel, h('button', { type: 'button', onclick: toggle }, '카메라 전환'), h('button', { type: 'button', onclick: askPerm }, '카메라 권한 요청'), h('button', { type: 'button', onclick: () => Lab.openOsSettings('camera') }, '기기 설정 열기')),
      h('div.pa-row', h('button', { type: 'button', onclick: close }, '닫기'))));
    document.body.appendChild(back); back.addEventListener('click', (e) => { if (e.target === back) close(); });
    let saved = ''; try { saved = localStorage.getItem('palattend:cam') || ''; } catch (e) {}
    (async () => {
      await openCam(saved);
      if (stopped) return;
      const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
      timer = setInterval(async () => {
        if (busy || stopped || !video.videoWidth) return; busy = true;
        try {
          let txt = ''; if (det) { const r = await det.detect(video); if (r && r[0]) txt = r[0].rawValue; } else if (g.jsQR) { const w = 640, hh = Math.round((w * video.videoHeight) / video.videoWidth) || 480; cv.width = w; cv.height = hh; cx.drawImage(video, 0, 0, w, hh); const r = g.jsQR(cx.getImageData(0, 0, w, hh).data, w, hh, { inversionAttempts: 'dontInvert' }); if (r) txt = r.data; }
          if (txt && !(txt === last && Date.now() - lastAt < 3000)) { last = txt; lastAt = Date.now(); errEl.textContent = ''; const done = await o.onText(txt, (m) => { errEl.textContent = m || ''; }); if (done) close(); }
        } catch (e) {} finally { busy = false; }
      }, 250);
    })();
    return { close };
  };

  /* ---------- 서버 시간 · 연결 상태 (컴퓨터 시계가 틀려도 정확하게) ----------
   * Lab.now() = 서버 기준 현재 시각(ms) · Lab.date() = 그 Date · Lab.net() = { online, reachable, rtt(핑 ms), offset(서버-내 시계 ms), synced }
   * 서버에 가볍게 3번 물어서(가장 빠른 응답 기준) 시계 차이를 재요. 5분마다 · 인터넷이 다시 연결될 때 · 화면이 다시 보일 때 다시 맞춰요. */
  const T = { offset: 0, rtt: null, synced: 0, reachable: null }; const netCbs = [];
  Lab.now = () => Date.now() + T.offset; Lab.date = () => new Date(Lab.now());
  Lab.net = () => ({ online: navigator.onLine !== false, reachable: T.reachable, rtt: T.rtt, offset: T.offset, synced: T.synced });
  Lab.onNet = (cb) => { netCbs.push(cb); return () => { const i = netCbs.indexOf(cb); if (i >= 0) netCbs.splice(i, 1); }; };
  const netEmit = () => netCbs.slice().forEach((cb) => { try { cb(Lab.net()); } catch (e) {} });
  async function ping() {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null; const to = ctl && setTimeout(() => ctl.abort(), 5000); const t0 = performance.now();
    try { const r = await fetch(Lab.API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'time' }), cache: 'no-store', signal: ctl ? ctl.signal : undefined }); const j = await r.json(); const t1 = performance.now(); const rtt = t1 - t0; if (!(j && j.t > 0)) throw new Error('bad'); return { rtt, offset: j.t + rtt / 2 - Date.now() }; }
    catch (e) { return null; } finally { if (to) clearTimeout(to); }
  }
  Lab.syncTime = async (n) => {
    if (navigator.onLine === false) { T.reachable = false; T.rtt = null; netEmit(); return Lab.net(); }
    let best = null; for (let i = 0; i < (n || 3); i++) { const r = await ping(); if (r && (!best || r.rtt < best.rtt)) best = r; }
    if (best) { T.offset = best.offset; T.rtt = Math.round(best.rtt); T.synced = Date.now(); T.reachable = true; } else { T.reachable = false; T.rtt = null; }
    netEmit(); return Lab.net();
  };
  let clockOn = false;
  Lab.startClock = () => {
    if (clockOn) return; clockOn = true; Lab.syncTime(3);
    setInterval(() => Lab.syncTime(3), 5 * 60e3); setInterval(() => { if (navigator.onLine !== false) Lab.syncTime(1); }, 30e3); // 30초마다 가볍게 한 번 더: 연결 · 핑 확인
    g.addEventListener('online', () => Lab.syncTime(3)); g.addEventListener('offline', () => { T.reachable = false; T.rtt = null; netEmit(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) Lab.syncTime(2); });
  };
  setTimeout(() => { try { Lab.startClock(); } catch (e) {} }, 800);

  /* ---------- 효과음 (출석체크 · 설정 미리 듣기 공용) ----------
   * Lab.sfx(style, vol): style = in · out · again · info · err · pinerr (상황별) / dingdong(띵~동~) · chime(차임) · soft(부드러운 한 번) · alert(주의 삑삑삑)
   * vol 1~3 (소리 크기. 압축기로 찌그러짐을 막아요). 길이(ms)를 돌려줘요 */
  Lab.SFX = { auto: '상황별 기본', dingdong: '띵~동~ (초인종)', chime: '차임 (반짝)', soft: '부드러운 한 번', alert: '주의 삑삑삑', in: '딩동댕 (올라가요)', out: '댕동딩 (내려가요)', err: '낮은 삑삑 (실패)', pinerr: '부부부 (거부)' };
  let sctx = null;
  Lab.sfx = (style, vol) => {
    try {
      sctx = sctx || new (g.AudioContext || g.webkitAudioContext)(); if (sctx.state === 'suspended') sctx.resume();
      const master = sctx.createGain(), comp = sctx.createDynamicsCompressor(); master.gain.value = Math.max(0.5, Math.min(3, Number(vol) || 2)); master.connect(comp); comp.connect(sctx.destination);
      const tone = (f, d, len, type, v) => { const o = sctx.createOscillator(), gn = sctx.createGain(), t0 = sctx.currentTime + d; o.type = type; o.frequency.setValueAtTime(f, t0); gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(v, t0 + 0.015); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + len); o.connect(gn); gn.connect(master); o.start(t0); o.stop(t0 + len + 0.03); };
      const bell = (f, d, len, v) => { tone(f, d, len, 'sine', v); tone(f * 2, d, len * 0.6, 'sine', v * 0.35); tone(f * 3, d, len * 0.35, 'sine', v * 0.15); };
      const N = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568 };
      let total = 600;
      switch (style) {
        case 'dingdong': bell(N.G5, 0, 1.0, 0.6); bell(N.E5, 0.55, 1.5, 0.6); total = 2100; break; // 띵~ 동~
        case 'chime': [N.C6, N.G5, N.E6, N.G6].forEach((f, i) => bell(f, i * 0.11, 0.7, 0.4)); total = 1100; break;
        case 'soft': bell(N.A5, 0, 0.7, 0.4); total = 800; break;
        case 'alert': [0, 0.18, 0.36].forEach((d) => { tone(880, d, 0.13, 'square', 0.3); }); total = 600; break;
        case 'in': bell(N.C5, 0, 0.32, 0.55); bell(N.E5, 0.13, 0.32, 0.55); bell(N.G5, 0.26, 0.5, 0.6); total = 800; break;
        case 'out': bell(N.G5, 0, 0.3, 0.55); bell(N.E5, 0.13, 0.3, 0.55); bell(N.C5, 0.26, 0.5, 0.6); total = 800; break;
        case 'err': tone(220, 0, 0.2, 'square', 0.3); tone(185, 0, 0.2, 'sawtooth', 0.25); tone(220, 0.26, 0.2, 'square', 0.3); tone(185, 0.26, 0.2, 'sawtooth', 0.25); total = 560; break;
        case 'pinerr': [0, 0.22, 0.44].forEach((d) => { tone(150, d, 0.18, 'square', 0.32); tone(140, d, 0.18, 'sawtooth', 0.25); }); total = 700; break;
        case 'again': bell(N.A5, 0, 0.22, 0.5); bell(N.A5, 0.2, 0.3, 0.5); total = 550; break;
        default: bell(N.E6, 0, 0.4, 0.5); total = 450; // info
      }
      return total;
    } catch (e) { return 0; }
  };
  Lab.dtmf = (k) => { if (DTMF[k]) Lab.tone(DTMF[k], 130, 0.06); };
  Lab.beep = () => Lab.tone([1000], 350, 0.1);
  Lab.ringback = () => { Lab.tone([440, 480], 900, 0.05); };
  /* ---------- 음성 안내 ----------
   * 1) 학원이 미리 만든 신경망 음성(음성 팩, 서버가 Google Cloud TTS 로 만든 MP3)을 기기에 내려받아 저장(IndexedDB)해 두고 → 인터넷이 없어도 또렷하게 재생
   * 2) 팩에 없는 문장(예: 오늘 출결 안내)은 온라인이면 즉석에서 만들어 받아 저장
   * 3) 그래도 안 되면 기기에 있는 가장 좋은 한국어 음성(브라우저 TTS)으로 읽어요 */
  const V = { map: new Map(), api: null, mem: new Map(), db: null, on: false };
  const idb = () => V.db || (V.db = new Promise((res) => { try { const r = indexedDB.open('palattend-voice', 1); r.onupgradeneeded = () => r.result.createObjectStore('a'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } }));
  const idbGet = async (h) => { if (V.mem.has(h)) return V.mem.get(h); const d = await idb(); if (!d) return null; return new Promise((res) => { try { const q = d.transaction('a').objectStore('a').get(h); q.onsuccess = () => { if (q.result) V.mem.set(h, q.result); res(q.result || null); }; q.onerror = () => res(null); } catch (e) { res(null); } }); };
  const idbPut = async (h, b64) => { V.mem.set(h, b64); const d = await idb(); if (!d) return; try { d.transaction('a', 'readwrite').objectStore('a').put(b64, h); } catch (e) {} };
  const online = () => navigator.onLine !== false;
  /** Lab.setVoice({ api, pack:[{h,t,r}] }) — 서버가 알려 준 문구 ↔ 음성 목록을 등록해요 (학부모 앱 · 학원 화면이 설정을 읽은 뒤 불러요) */
  Lab.setVoice = (o) => { V.api = o.api || V.api; if (o.voice) V.voice = o.voice; V.map = new Map((o.pack || []).map((x) => [x.t, x.h])); V.pack = o.pack || []; V.on = !!V.api; };
  /** 아직 기기에 없는 음성을 백그라운드로 내려받아 저장해요 → 이후에는 인터넷 없이도 재생. cb(저장됨, 전체) */
  Lab.prefetchVoice = async (cb) => {
    if (!V.on || !online()) return { done: 0, total: (V.pack || []).length };
    const all = (V.pack || []).filter((x) => x.r); let have = 0; const need = [];
    for (const x of all) { if (await idbGet(x.h)) have++; else need.push(x.h); }
    cb && cb(have, all.length);
    for (let i = 0; i < need.length; i += 4) { try { const r = await V.api('ttsGet', { hashes: need.slice(i, i + 4) }); for (const h of Object.keys(r.audio || {})) { await idbPut(h, r.audio[h]); have++; } cb && cb(have, all.length); } catch (e) { break; } }
    // 서버에 아직 안 만들어진 문구(팩이 처음이면 전부)는 즉석에서 만들어 저장해요 (한 번에 최대 24개 · 하루 한도 안에서)
    let made = 0; for (const x of (V.pack || []).filter((q) => !q.r)) { if (made >= 24 || !online()) break; if (await idbGet(x.h)) continue; try { const r = await V.api('ttsSay', { text: x.t }); if (r && r.a) { await idbPut(r.h || x.h, r.a); have++; made++; } } catch (e) { break; } }
    return { done: have, total: (V.pack || []).length };
  };
  /** 직원 화면: 음성 팩이 덜 만들어져 있으면 서버에서 이어서 만들고(원장 · 실장 권한일 때), 이 기기에 저장해 둬요. 방문할 때마다 조용히 돌아가요 */
  Lab.voiceReady = Promise.resolve(); let vrRes = null;
  Lab.ensureVoicePack = async (api, canBuild) => {
    if (!online()) return null; Lab.voiceReady = new Promise((r) => { vrRes = r; }); // 첫 설정(setVoice)만 끝나면 바로 음성을 쓸 수 있어요 — 팩을 만들고 내려받는 건 뒤에서 계속해요
    try {
      let r = await api('arsGet', {}); Lab.setVoice({ api, pack: r.pack, voice: r.ars && r.ars.voice }); vrRes && vrRes();
      if (canBuild && r.ttsReady < r.ttsTotal) { for (let i = 0; i < 40; i++) { let b; try { b = await api('ttsBuild', { max: 5 }); } catch (e) { break; } if (!b || b.left <= 0 || (b.built === 0)) break; } r = await api('arsGet', {}); Lab.setVoice({ api, pack: r.pack, voice: r.ars && r.ars.voice }); }
      return await Lab.prefetchVoice();
    } catch (e) { vrRes && vrRes(); return null; }
  };

  Lab.voiceStats = async () => { const all = (V.pack || []).filter((x) => x.r); let n = 0; for (const x of all) if (await idbGet(x.h)) n++; return { saved: n, total: all.length, ready: V.on }; };
  const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
  /** 서버와 똑같은 방식으로 문구의 음성 번호(해시)를 이 기기에서 계산해요 → 인터넷 없이도 저장된 음성을 바로 찾고, 네트워크 왕복 없이 재생해요 */
  const hashOf = async (text) => { if (!V.voice || !(g.crypto && g.crypto.subtle)) return null; try { const d = await g.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${V.voice.gender}|${Number(V.voice.rate).toFixed(2)}|${text}`)); return Array.from(new Uint8Array(d).slice(0, 8), (x) => x.toString(16).padStart(2, '0')).join(''); } catch (e) { return null; } };
  async function voiceAudio(text, o) {
    if (!V.on || !text) return null; const ms = (o && o.timeout) || 6500;
    const h = V.map.get(text) || await hashOf(text);
    if (h) { const c = await idbGet(h); if (c) return c; if (!online()) return null; }
    if (h && V.map.get(text)) { try { const r = await withTimeout(V.api('ttsGet', { hashes: [h] }), ms); const a = r && r.audio && r.audio[h]; if (a) { idbPut(h, a); return a; } } catch (e) {} } // 팩에 있는데 아직 안 만들어졌으면 아래에서 즉석에서 만들어요
    if (text.length > 200 || !online()) return null; // 팩에 없는 문장: 즉석에서 만들어 받아요 (같은 문장은 저장해 두고 다시 써요 — 시간이 걸려도 받던 건 끝까지 받아서 다음번에는 바로 나와요)
    const p = V.api('ttsSay', { text }).then((r) => { if (r && r.a) { idbPut(r.h, r.a); return r.a; } return null; }).catch(() => null);
    return await withTimeout(p, ms);
  }
  /** 미리 불러 두기: 곧 읽을 문구의 음성을 메모리에 올려 둬요 (재생 직전 지연을 없애요) */
  Lab.warmVoice = (text) => { try { voiceAudio(String(text || '').trim(), { timeout: 8000 }); } catch (e) {} };
  /** 짧은 문구(학생 이름 등)를 서버에서 미리 만들어 이 기기에 저장해요. 백그라운드로 조용히 이어서 해요. texts 가 많아도 이미 있는 건 건너뛰어요 */
  Lab.prefetchTexts = async (texts, cb) => {
    if (!V.on || !V.voice || !online()) return 0; const need = []; let have = 0;
    for (const t of Array.from(new Set(texts.map((x) => String(x || '').trim()).filter(Boolean)))) { const h = await hashOf(t); if (h && await idbGet(h)) have++; else need.push(t); }
    for (let i = 0; i < need.length; i += 6) { if (!online()) break; try { const r = await V.api('ttsBatch', { texts: need.slice(i, i + 6) }); for (const it of (r.items || [])) { if (it.a) { await idbPut(it.h, it.a); have++; } } cb && cb(have, have + need.length - i - 6); if (!(r.items || []).length) break; } catch (e) { break; } await new Promise((res) => setTimeout(res, 250)); }
    return have;
  };
  /** 소리를 키워서 재생해요 (o.gain > 1 이면 볼륨 증폭 + 찌그러짐 방지). 안 되면 보통 소리로 틀어요 */
  let boostCtx = null;
  function boosted(a, gain) {
    try { const AC = g.AudioContext || g.webkitAudioContext; if (!AC || !(gain > 1)) return;
      boostCtx = boostCtx || new AC(); if (boostCtx.state === 'suspended') boostCtx.resume();
      const src = boostCtx.createMediaElementSource(a), gn = boostCtx.createGain(), cp = boostCtx.createDynamicsCompressor(); gn.gain.value = gain;
      src.connect(gn); gn.connect(cp); cp.connect(boostCtx.destination);
    } catch (e) {}
  }
  /** 기기(브라우저) 음성: 가장 자연스러운 한국어 음성을 골라요 (Natural · Neural · Online · Google 우선) */
  function browserSay(text, o) {
    o = o || {}; let done; const p = new Promise((r) => { done = r; });
    const ss = g.speechSynthesis; text = String(text || '').trim();
    const fake = Math.min(12000, 700 + text.length * 120); // 음성이 없는 기기에서는 글자 수만큼 기다려요
    if (!ss || !g.SpeechSynthesisUtterance || !text) { const t = setTimeout(done, text ? fake : 0); p.stop = () => { clearTimeout(t); done(); }; return p; }
    try { ss.cancel(); } catch (e) {}
    const u = new g.SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; u.rate = o.rate || 0.96; u.pitch = 1; u.volume = o.volume == null ? 1 : o.volume;
    const vs = (ss.getVoices ? ss.getVoices() : []).filter((x) => /^ko/i.test(x.lang));
    const v = vs.find((x) => /natural|neural|online|premium|enhanced/i.test(x.name)) || vs.find((x) => /sun-?hi|in-?joon|heami|yuna|google/i.test(x.name)) || vs[0]; if (v) u.voice = v;
    let fin = false; const end = () => { if (fin) return; fin = true; clearTimeout(guard); done(); };
    u.onend = end; u.onerror = end; const guard = setTimeout(end, fake + 8000);
    try { ss.speak(u); } catch (e) { end(); }
    p.stop = () => { try { ss.cancel(); } catch (e) {} end(); }; return p;
  }
  /** 음성 안내. 끝나면(또는 stop() 하면) Promise 가 풀려요 */
  Lab.say = (text, o) => {
    o = o || {}; text = String(text || '').trim(); let stopFn = null, stopped = false, res; const p = new Promise((r) => { res = r; });
    p.stop = () => { stopped = true; if (stopFn) stopFn(); res(); };
    (async () => {
      try {
        const b64 = await voiceAudio(text, o);
        if (stopped) return;
        if (b64) {
          const a = new Audio('data:audio/mpeg;base64,' + b64); a.volume = o.volume == null ? 1 : o.volume; stopFn = () => { try { a.pause(); } catch (e) {} }; boosted(a, o.gain);
          const ok = await new Promise((r) => { a.onended = () => r(true); a.onerror = () => r(false); a.play().catch(() => r(false)); });
          if (stopped) return; if (ok) return res();
        }
      } catch (e) {}
      if (stopped) return; if (o.noSystem) return res(); // noSystem: 구글(신경망) 음성이 없으면 기기 음성으로 대신하지 않고 조용히 넘어가요
      const b = browserSay(text, o); stopFn = b.stop; b.then(res);
    })();
    return p;
  };
  Lab.stopSay = () => { try { g.speechSynthesis && g.speechSynthesis.cancel(); } catch (e) {} };

  /* ---------- 앱 설치 · 권한 안내 (부모 앱 · 직원 화면 공용) ---------- */
  Lab.isAndroid = () => /Android/i.test(navigator.userAgent);
  Lab.isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);
  Lab.standalone = () => (g.matchMedia && g.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true || Lab.NATIVE;
  /* 앱(APK) 안에서는 네이티브 플러그인 PalNative 를, 브라우저/PWA 에서는 웹 기능과 설정 화면 안내를 써요 */
  let npProxy = null;
  const NP = () => { // 앱의 네이티브 기능(PalNative 플러그인). 라이브 사이트로 열린 출결 앱에서는 Plugins 에 미리 안 들어 있을 수 있어서 직접 등록해서 써요
    const C = g.Capacitor; if (!C) return null; if (C.Plugins && C.Plugins.PalNative) return C.Plugins.PalNative;
    try { if (!npProxy && C.registerPlugin && capNative()) npProxy = C.registerPlugin('PalNative'); } catch (e) {} return npProxy;
  };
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
  /** 시스템 알림. PC 앱(EXE)은 윈도우 알림으로, 안드로이드 앱은 네이티브 알림으로(웹 Notification 은 앱 안에서 안 돼요), 브라우저·PWA 는 웹 알림으로 보내요. 보냈으면 true */
  Lab.notify = (title, body, tag) => {
    try {
      const d = g.palDesktop; if (d && d.notify) { d.notify(title, body); return true; }
      const n = NP(); if (n && n.notify) { n.notify({ title, body, id: Math.abs(String(tag || title).split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % 100000 }); return true; }
      if (Lab.notifPerm() !== 'granted') return false;
      if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then((r) => r.showNotification(title, { body, tag: tag || 'palattend', icon: '/palparents/img/icon-192.png', badge: '/palparents/img/icon-192.png', vibrate: [200, 100, 200], renotify: true })).catch(() => { try { new Notification(title, { body, tag: tag || 'palattend' }); } catch (e) {} });
      else new Notification(title, { body, tag: tag || 'palattend' });
      return true;
    } catch (e) { return false; }
  };
  /** 학부모 앱(안드로이드): 앱이 꺼져 있어도 알림이 오도록 백그라운드 확인에 로그인 정보를 넘겨요. kids = [{id, token, name}] · 빈 목록이면 멈춰요 */
  let lastNotifyCfg = '';
  Lab.syncNotifyService = (kids) => { try { const n = NP(); const key = JSON.stringify((kids || []).map((k) => [k.id, k.token, k.name])); if (key === lastNotifyCfg) return; lastNotifyCfg = key; if (n && n.setNotifyTokens) n.setNotifyTokens({ base: 'https://www.ramalok.kr', kids: (kids || []).map((k) => ({ id: k.id, token: k.token, name: k.name || '' })), enabled: true }).catch(() => {}); } catch (e) {} };
})(window);

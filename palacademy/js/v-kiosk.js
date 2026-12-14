/* PAL 출석체크 — 학원 입구 태블릿용 전체 화면 키오스크 (/palacademy/?mode=attend&aid=학원)
 * 학생이 전화번호 뒤 4자리 · QR 학생 카드(카메라 · 바코드 스캐너)로 등원 · 하원을 찍어요.
 *  - 처음 찍으면 등원: 지금 하는 수업과 곧(설정: 120분 안) 시작하는 수업을 반 출석부에 출석 · 지각(n분)으로 넣어요.
 *  - 10분이 지나 다시 찍으면 하원: 수업이 10분 넘게 남았으면 조퇴로 바꾸고(설정), 아직 시작 안 한 수업 체크는 지워요.
 *  - 학부모 앱(PAL edu 패런츠)에 "16:02 등원했어요" 같은 소식을 남겨요 (data/{aid}/pfeed/{sid}).
 *  기록: data/{aid}/checkins/{날짜}/{sid} {in, out, n, by} · 출결: data/{aid}/attend/{sid}/{날짜}/{cid} {st, min?, note?, at, by, kiosk:true}
 *  설정: data/{aid}/kiosk — 학원 › 학부모 · 출석체크 › 출석체크 탭에서 바꿔요 (v-parents.js)
 */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, db, P, S } = AC;
  const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
  const VBASE = (() => { try { return new URL('../vendor/', document.currentScript.src).href; } catch (e) { return location.origin + '/palacademy/vendor/'; } })();
  const hm = (t) => { const d = new Date(t); return AC.pad(d.getHours()) + ':' + AC.pad(d.getMinutes()); };
  const minOf = (d) => d.getHours() * 60 + d.getMinutes();
  const digits = (v) => String(v || '').replace(/\D/g, '');
  const mask = (n) => { n = Array.from(String(n || '')); if (n.length <= 1) return n.join(''); if (n.length === 2) return n[0] + '*'; return n[0] + '*'.repeat(n.length - 2) + n[n.length - 1]; };
  /** 읽은 글자에서 QR 카드 코드 꺼내기: "ABCD-2345", "abcd2345", "https://…/palparents/?code=ABCD2345" 모두 돼요 */
  const parseCode = (txt) => { const s = String(txt || ''); const m = /[?&#]code=([A-Za-z0-9-]{8,9})/.exec(s); const c = (m ? m[1] : s).toUpperCase().replace(/[\s-]+/g, ''); return CODE_RE.test(c) ? c : ''; };
  AC.parseKioskCode = parseCode;

  /* ---------- 등원 · 하원 기록 (키오스크 · 선생님 화면 공용) ----------
   * opt.force: 'in' | 'out' (선생님이 직접 처리), opt.by: 기록한 사람
   * 돌려줘요: {kind: in|out|again|again-out, s, t, at?, marks:[{x:수업, st, min?, kept?, left?}], sess} */
  async function check(sid, cfg, opt) {
    opt = opt || {}; cfg = Object.assign({}, AC.KIOSK_DEF || {}, cfg || {});
    const s = Object.assign({ id: sid }, S.students[sid] || {});
    const now = new Date(), t = now.getTime(), day = AC.ymd(now), nm = minOf(now), by = opt.by || '출석체크';
    const cur = (await db().get(P(`checkins/${day}/${sid}`))) || null;
    let kind = opt.force || '';
    if (!kind) {
      if (!cur || !cur.in) kind = 'in';
      else if (cur.out && cur.out >= cur.in) kind = t - cur.out < Number(cfg.reenter || 3) * 60e3 ? 'again-out' : 'in';
      else kind = t - cur.in < Number(cfg.again || 10) * 60e3 ? 'again' : 'out';
    }
    const res = { kind, s, t, marks: [], sess: AC.sessionsOn(s, day) };
    if (kind === 'again') { res.at = cur.in; return res; }
    if (kind === 'again-out') { res.at = cur.out; return res; }
    const att = (await db().get(P(`attend/${sid}/${day}`))) || {};
    if (kind === 'in') {
      for (const x of res.sess) {
        const st = AC.toMin(x.s), en = AC.toMin(x.e);
        if (st === null || en === null || en <= nm || st - nm > Number(cfg.before || 120)) continue;
        const ex = att[x.c.id];
        if (ex && ex.st) { res.marks.push({ x, st: ex.st, min: ex.min, kept: true }); continue; }
        const late = nm - st;
        const r = late > Number(cfg.grace || 0) ? { st: 'late', min: late } : { st: 'in' };
        await db().set(P(`attend/${sid}/${day}/${x.c.id}`), Object.assign({ cid: x.c.id, at: t, by, kiosk: true }, r));
        res.marks.push(Object.assign({ x }, r));
        if (r.st === 'late' && cfg.latePoint) { const k = AC.list(S.skills).find((q) => q.name === '지각'); if (k) { try { await AC.givePoint(sid, k, x.c.id, `${day} 지각 ${late}분 (출석체크)`); } catch (e) { console.warn(e); } } }
      }
      await db().set(P(`checkins/${day}/${sid}`), { in: t, n: ((cur && cur.n) || 0) + 1, by });
      const txt = `${hm(t)} 등원했어요` + (res.marks.length ? ' · ' + res.marks.map((m) => `${m.x.c.name} ${AC.ATT[m.st] ? AC.ATT[m.st][0] : m.st}${m.st === 'late' && m.min ? ' ' + m.min + '분' : ''}`).join(', ') : '');
      await db().push(P('pfeed/' + sid), { t: 'in', text: txt, at: t });
    } else {
      for (const x of res.sess) {
        const st = AC.toMin(x.s), en = AC.toMin(x.e), r = att[x.c.id];
        if (!r || st === null || en === null) continue;
        if (st > nm) { if (r.kiosk && cur && cur.in && (r.at || 0) >= cur.in) { await db().remove(P(`attend/${sid}/${day}/${x.c.id}`)); res.marks.push({ x, st: 'cleared' }); } continue; } // 수업 시작 전에 갔어요
        if (cfg.early && en - nm > Number(cfg.earlyMin || 10) && (r.st === 'in' || r.st === 'late')) {
          const note = [r.st === 'late' && r.min ? `지각 ${r.min}분` : '', `${hm(t)} 하원 (${en - nm}분 일찍)`].filter(Boolean).join(' · ');
          await db().update(P(`attend/${sid}/${day}/${x.c.id}`), { st: 'early', note, out: t, at: t, by });
          res.marks.push({ x, st: 'early', left: en - nm });
        }
      }
      await db().update(P(`checkins/${day}/${sid}`), Object.assign({ out: t }, cur && cur.in ? {} : { in: t, n: 1, by }));
      const early = res.marks.filter((m) => m.st === 'early');
      await db().push(P('pfeed/' + sid), { t: 'out', text: `${hm(t)} 하원했어요` + (early.length ? ` · ${early.map((m) => m.x.c.name).join(', ')} 조퇴` : ''), at: t });
    }
    return res;
  }
  AC.kioskCheck = check;

  /* ---------- 소리 ---------- */
  let actx = null;
  let sfxOn = true, sfxVol = 2;
  /* 효과음: 잘 들리도록 소리를 키우고(압축기로 찌그러짐 방지) 상황마다 다른 소리를 내요
   *  in = 밝은 3음 상승(딩-동-댕) · out = 부드러운 3음 하강 · again = 같은 음 두 번(이미 찍음) · info = 한 번 딩 · err = 낮고 거친 “삑-삑”(못 찾음 · 실패) · pinerr = 더 길고 낮은 “부-부-부”(잠금 번호 틀림) */
  const NOTE = { C5: 523.25, E5: 659.25, G5: 783.99, C6: 1046.5, E6: 1318.5, A5: 880, D5: 587.33 };
  function beep(kind) {
    if (!sfxOn) return;
    try {
      actx = actx || new (g.AudioContext || g.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const master = actx.createGain(), comp = actx.createDynamicsCompressor(); master.gain.value = Math.max(0.5, Math.min(3, sfxVol)); master.connect(comp); comp.connect(actx.destination);
      const tone = (f, d, len, type, vol, slide) => { const o = actx.createOscillator(), gn = actx.createGain(), t0 = actx.currentTime + d; o.type = type; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + len); gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(vol, t0 + 0.015); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + len); o.connect(gn); gn.connect(master); o.start(t0); o.stop(t0 + len + 0.03); };
      const bell = (f, d, len, vol) => { tone(f, d, len, 'sine', vol); tone(f * 2, d, len * 0.6, 'sine', vol * 0.35); tone(f * 3, d, len * 0.35, 'sine', vol * 0.15); }; // 맑은 종소리 느낌
      if (kind === 'in') { bell(NOTE.C5, 0, 0.32, 0.55); bell(NOTE.E5, 0.13, 0.32, 0.55); bell(NOTE.G5, 0.26, 0.5, 0.6); }
      else if (kind === 'out') { bell(NOTE.G5, 0, 0.3, 0.55); bell(NOTE.E5, 0.13, 0.3, 0.55); bell(NOTE.C5, 0.26, 0.5, 0.6); }
      else if (kind === 'err') { tone(220, 0, 0.2, 'square', 0.3); tone(185, 0.0, 0.2, 'sawtooth', 0.25); tone(220, 0.26, 0.2, 'square', 0.3); tone(185, 0.26, 0.2, 'sawtooth', 0.25); }
      else if (kind === 'pinerr') { [0, 0.22, 0.44].forEach((d) => { tone(150, d, 0.18, 'square', 0.32); tone(140, d, 0.18, 'sawtooth', 0.25); }); }
      else if (kind === 'again') { bell(NOTE.A5, 0, 0.22, 0.5); bell(NOTE.A5, 0.2, 0.3, 0.5); }
      else { bell(NOTE.E6, 0, 0.4, 0.5); } // info
    } catch (e) {}
  }

  /* ---------- QR (카메라) ---------- */
  let jsqrP = null;
  const jsqr = () => jsqrP || (jsqrP = new Promise((res, rej) => { if (g.jsQR) return res(g.jsQR); const s = document.createElement('script'); s.src = VBASE + 'jsqr/jsQR.js'; s.onload = () => (g.jsQR ? res(g.jsQR) : rej(new Error('QR 읽기 도구를 불러오지 못했어요.'))); s.onerror = () => { jsqrP = null; rej(new Error('QR 읽기 도구를 불러오지 못했어요.')); }; document.head.appendChild(s); }));
  async function detector() {
    if (!('BarcodeDetector' in g)) return null;
    try { const f = await g.BarcodeDetector.getSupportedFormats(); return f.includes('qr_code') ? new g.BarcodeDetector({ formats: ['qr_code'] }) : null; } catch (e) { return null; }
  }

  /* ---------- 키오스크 화면 ---------- */
  AC.kiosk = async function kiosk() {
    const app = document.getElementById('app');
    document.title = 'PAL 출석체크 · ' + (S.academy.name || '');
    // 출결 앱을 처음 열면 권한(알림 · 배터리 최적화 제외 · 앱 고정)을 한 번 안내해요
    try { if (g.Lab && Lab.appSetup && !localStorage.getItem('palattend:kioskSetup')) { localStorage.setItem('palattend:kioskSetup', '1'); setTimeout(() => Lab.appSetup('attend'), 800); } } catch (e) {}
    if (!AC.can('students')) {
      mount(app, el('div', { class: 'kz kz-plain' }, el('div', { class: 'kz-card' }, el('h1', {}, 'PAL 출석체크'), el('p', {}, `이 계정(${S.user.email || ''})은 '학생 관리' 권한이 없어 출석체크를 열 수 없어요.`), el('p', { class: 'faint' }, '원장님께 권한을 요청하거나 다른 계정으로 로그인해 주세요.'), el('a', { class: 'btn btn-primary', href: location.pathname }, 'PAL 아카데미로'))));
      return;
    }
    document.body.classList.add('kz-body');
    if (AC.loadTheme) await AC.loadTheme().catch(() => {}); // 학원이 설정에서 고른 화면 색
    let cfg = Object.assign({}, AC.KIOSK_DEF, (await db().get(P('kiosk')).catch(() => null)) || {});
    await AC.loadFaces().catch(() => {});
    /* 안내 음성: 인터넷이 되면 이름을 넣은 문장을 Google 신경망 음성으로, 안 되면 기기에 저장해 둔 음성 팩(이름 없는 문장)으로 읽어요 */
    const sayCfg = () => Object.assign({}, AC.KIOSK_SAY, cfg.say || {});
    const volOf = () => { const v = Number(sayCfg().vol); return v >= 1 && v <= 3 ? v : 2; };
    let voiceP = null, curSay = null, sayTok = 0;
    const voiceInit = () => voiceP || (voiceP = (async () => { try { if (!g.Lab || !Lab.ensureVoicePack) return; await Lab.ensureVoicePack(Lab.staffApi(() => S.aid), true); } catch (e) { voiceP = null; } })());
    /* 안내 음성은 전부 Google 신경망 음성이에요. 이름이 들어간 문장은 “이름 부분”(처음 한 번만 만들어 저장)과 “나머지 문장”(음성 팩)을 이어서 읽어서, 인터넷이 약해도 나머지 문장은 또렷하게 나와요. 기기 기본(시스템) 음성은 구글 음성이 하나도 없을 때만 써요 */
    function speak(kind, name) {
      const sc = sayCfg(); sfxOn = sc.sfx !== false; sfxVol = volOf(); if (sc.on === false || !g.Lab || !Lab.say) return;
      const tpl = String(sc[kind] || '').trim(); if (!tpl) return;
      const m = /^\{이름\}\s*(학생|님)?(은|는|이|가)?\s*[,，]?\s*([\s\S]*)$/.exec(tpl); const tok = ++sayTok;
      const o = { gain: volOf(), noSystem: true };
      setTimeout(async () => {
        try {
          await voiceInit(); if (tok !== sayTok) return; if (curSay && curSay.stop) curSay.stop();
          if (m && name) { // “김학생 학생” + “어서 오세요.”
            const head = String(name).trim() + (m[1] ? ' ' + m[1] : '') + (m[2] || ''), tail = (m[3] || '').trim();
            if (navigator.onLine !== false) { curSay = Lab.say(head, o); await curSay; if (tok !== sayTok) return; }
            if (tail) { curSay = Lab.say(tail, Object.assign({}, o, { noSystem: false })); }
          } else {
            const text = tpl.replace(/\{이름\}/g, name || '').replace(/\s+/g, ' ').trim(); if (text) curSay = Lab.say(text, Object.assign({}, o, { noSystem: false }));
          }
        } catch (e) {}
      }, 420);
    }
    sfxOn = sayCfg().sfx !== false; sfxVol = volOf(); voiceInit();
    let mode = 'phone', buf = '', raw = '', busyNow = false, day = AC.ymd(new Date()), chk = {}, offChk = null, overT = null, cam = null, wake = null;

    const ic = (n, z) => el('span', { class: 'kz-ic', 'aria-hidden': 'true', html: g.Lab && g.Lab.icon ? g.Lab.icon(n, z || 20) : '' });
    const clock = el('div', { class: 'kz-clock' }), sec = el('span', { class: 'kz-sec' }), date = el('div', { class: 'kz-date' });
    const disp = el('div', { class: 'kz-disp', 'aria-live': 'polite' }), hint = el('div', { class: 'kz-hint' });
    const keys = el('div', { class: 'kz-keys' }), modes = el('div', { class: 'kz-modes', role: 'tablist' });
    const stats = el('div', { class: 'kz-stats' }), feed = el('div', { class: 'kz-feed' });
    const over = el('div', { class: 'kz-over', hidden: true });
    const camBox = el('div', { class: 'kz-cam', hidden: true });
    const net = el('span', { class: 'kz-net' });
    const tool = (icon, label, on, extra) => el('button', { class: 'kz-tool' + (extra ? ' ' + extra : ''), type: 'button', onclick: on, title: label }, ic(icon, 18), el('span', {}, label));
    const fsBtn = tool('expand', '전체 화면', () => goFull(), 'kz-fs');
    const unlockBtn = g.palDesktop && g.palDesktop.kiosk ? tool('lock', '작업 표시줄 보이기', () => askExit(true), 'kz-unlock') : null; if (unlockBtn) unlockBtn.hidden = true; // PC 앱: 전체 화면 · 앱 고정 중일 때만 보여요
    const mark = ((S.academy.name || 'P').trim()[0] || 'P').toUpperCase();
    mount(app, el('div', { class: 'kz pal' },
      el('header', { class: 'kz-top' },
        el('div', { class: 'kz-brand' }, el('span', { class: 'kz-mark' }, mark), el('div', {}, el('b', {}, '출석체크'), el('span', {}, S.academy.name || ''))),
        el('div', { class: 'kz-tools' }, net, fsBtn, tool('shield', '앱 설정', () => { if (g.Lab && Lab.appSetup) Lab.appSetup('attend'); }), unlockBtn, tool('logout', '나가기', () => askExit()))),
      el('main', { class: 'kz-main' },
        el('section', { class: 'kz-info' },
          el('div', { class: 'kz-hello' }, el('span', { class: 'kz-hi' }, '안녕하세요!'), el('div', { class: 'kz-time' }, clock, sec), date),
          stats,
          el('div', { class: 'kz-card kz-recent' }, el('h3', {}, ic('clock', 18), '방금 기록'), feed)),
        el('section', { class: 'kz-panel kz-card' }, el('div', { class: 'kz-ptitle' }, el('h2', {}, '등원 · 하원'), modes), disp, hint, camBox, keys)),
      over));
    const netState = () => { const on = navigator.onLine !== false; net.className = 'kz-net ' + (on ? 'on' : 'off'); mount(net, ic(on ? 'wifi' : 'wifiOff', 16), on ? '연결됨' : '인터넷 끊김'); };
    g.addEventListener('online', netState); g.addEventListener('offline', netState); netState();

    /* 시계 · 날짜 바뀜 */
    const tick = () => {
      const d = new Date(); clock.textContent = AC.pad(d.getHours()) + ':' + AC.pad(d.getMinutes()); sec.textContent = AC.pad(d.getSeconds());
      date.textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${AC.DAYS[d.getDay()]}요일`;
      const k = AC.ymd(d); if (k !== day) { day = k; listen(); }
    };
    tick(); const tClock = setInterval(tick, 1000);
    /* 오늘 기록 (실시간) */
    const listen = () => {
      if (typeof offChk === 'function') offChk(); offChk = null;
      if (db().on) offChk = db().on(P('checkins/' + day), (v) => { chk = v || {}; drawSide(); });
      else db().get(P('checkins/' + day)).then((v) => { chk = v || {}; drawSide(); }).catch(() => {});
    };
    const drawSide = () => {
      const ids = Object.keys(chk), isHere = (r) => r && r.in && !(r.out && r.out >= r.in), isOut = (r) => r && r.out && r.out >= (r.in || 0);
      const here = ids.filter((id) => isHere(chk[id])).length, out = ids.filter((id) => isOut(chk[id])).length;
      let wait = 0; try { wait = AC.studentList().filter((s) => AC.sessionsOn(s, day).length && !(chk[s.id] && chk[s.id].in)).length; } catch (e) {}
      const stat = (cls, icon, n, label) => el('div', { class: 'kz-stat ' + cls }, el('span', { class: 'kz-sico' }, ic(icon, 22)), el('div', {}, el('b', {}, String(n)), el('span', {}, label)));
      mount(stats, stat('in', 'arrowIn', here, '학원에 있어요'), stat('out', 'arrowOut', out, '하원했어요'), stat('wait', 'clock', wait, '아직 안 왔어요'));
      const ev = []; ids.forEach((id) => { const r = chk[id] || {}, st = S.students[id] || {}; if (r.in) ev.push({ t: r.in, k: 'in', st: Object.assign({ id }, st) }); if (isOut(r)) ev.push({ t: r.out, k: 'out', st: Object.assign({ id }, st) }); });
      ev.sort((a, b) => b.t - a.t);
      mount(feed, ev.length ? el('ul', { class: 'kz-recent' }, ev.slice(0, 7).map((e) => el('li', {}, AC.faceEl(e.st, 'kz-ava'), el('b', {}, mask(e.st.name || '')), el('span', { class: 'kz-tag ' + e.k }, e.k === 'in' ? '등원' : '하원'), el('time', {}, hm(e.t))))) : el('p', { class: 'kz-empty' }, ic('bell', 22), '아직 기록이 없어요. 첫 번째로 찍어 보세요!'));
    };
    listen();

    /* 입력 칸 · 키패드 */
    const drawDisp = () => {
      if (mode === 'cam') { mount(disp); disp.hidden = true; return; }
      disp.hidden = false;
      mount(disp, Array.from({ length: 4 }, (_, i) => el('span', { class: 'kz-box' + (i < buf.length ? ' on' : '') + (i === buf.length ? ' cur' : '') }, buf[i] || '')));
    };
    const key = (label, onclick, cls) => el('button', { type: 'button', class: 'kz-key ' + (cls || ''), onclick: (e) => { e.preventDefault(); onclick(); } }, label);
    const drawKeys = () => {
      if (mode === 'cam') { mount(keys, el('button', { type: 'button', class: 'kz-key wide fn', onclick: () => setMode('phone') }, ic('phone', 22), '전화번호로 찍기')); return; }
      mount(keys, el('div', { class: 'kz-grid k3' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((c) => key(c, () => push(c))), el('button', { type: 'button', class: 'kz-key fn', 'aria-label': '모두 지우기', onclick: (e) => { e.preventDefault(); clear(); } }, '지움'), key('0', () => push('0')), el('button', { type: 'button', class: 'kz-key fn', 'aria-label': '한 칸 지우기', onclick: (e) => { e.preventDefault(); back(); } }, ic('backspace', 28))));
    };
    const drawModes = () => mount(modes, [['phone', '전화번호', 'phone'], cfg.camera ? ['cam', 'QR 카드', 'qr'] : null].filter(Boolean).map(([k, t, i]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(mode === k), class: 'kz-mode' + (mode === k ? ' on' : ''), onclick: () => setMode(k) }, ic(i, 18), t)));
    const setHint = () => { mount(hint, ic(mode === 'phone' ? 'phone' : 'camera', 18), mode === 'phone' ? '학생 또는 학부모 전화번호 뒤 4자리를 눌러요' : 'QR 학생 카드를 카메라에 보여 주세요'); hint.classList.remove('warn'); };
    function setMode(k) { mode = k; buf = ''; raw = ''; drawModes(); drawDisp(); drawKeys(); setHint(); if (k === 'cam') camOn(); else camOff(); }
    function push(c) { if (buf.length >= 4) return; buf += c; drawDisp(); if (buf.length === 4) setTimeout(submit, 120); }
    function back() { buf = buf.slice(0, -1); drawDisp(); }
    function clear() { buf = ''; raw = ''; drawDisp(); }

    async function submit() {
      if (busyNow) return;
      const text = raw.length > 8 ? raw : buf; raw = '';
      const code = text.length > 8 ? parseCode(text) : '';
      if (!code) { if (buf.length === 4) await byPhone(buf); else if (buf.length) { beep('err'); flash('전화번호 뒤 4자리를 모두 눌러 주세요'); } return; }
      await byCode(code);
    }
    const findCode = (code) => Object.keys(S.students).find((id) => S.students[id] && S.students[id].palNo === code && S.students[id].status !== 'left' && S.students[id].status !== 'expelled');
    async function byCode(code) {
      busyNow = true;
      try {
        let sid = findCode(code);
        if (!sid) { try { const fresh = await db().get(P('students')); if (fresh) S.students = fresh; } catch (e) {} sid = findCode(code); }
        if (!sid) { beep('err'); showMsg('err', 'QR 카드를 찾지 못했어요', '예전 카드일 수 있어요. 전화번호로 찍거나 선생님께 말해 주세요.', 'notFound'); return; }
        await doCheck(sid);
      } finally { busyNow = false; buf = ''; drawDisp(); }
    }
    async function byPhone(d4) {
      const list = AC.list(S.students).filter((s) => s.status !== 'left' && s.status !== 'expelled' && [s.phone, s.parentPhone, (s.intake || {}).phone2].some((p) => digits(p).length >= 7 && digits(p).endsWith(d4))).sort(AC.byName);
      buf = ''; drawDisp();
      if (!list.length) { beep('err'); showMsg('err', '찾지 못했어요', `뒤 4자리가 ${d4}인 전화번호가 없어요. QR 카드로 찍거나 선생님께 말해 주세요.`, 'notFound'); return; }
      beep('info');
      openOver(el('div', { class: 'kz-pick' }, el('h2', {}, '누구인가요?'), el('p', { class: 'kz-faint' }, `전화번호 뒤 4자리 ${d4}`),
        el('div', { class: 'kz-picks' }, list.slice(0, 12).map((s) => el('button', { type: 'button', class: 'kz-pbtn', onclick: () => { closeOver(); busyNow = true; doCheck(s.id).finally(() => { busyNow = false; }); } }, AC.faceEl(s, 'kz-pface'), el('b', {}, mask(s.name)), el('span', {}, [s.school, s.grade].filter(Boolean).join(' '))))),
        el('button', { type: 'button', class: 'kz-key fn wide', onclick: closeOver }, '아니에요 · 돌아가기')), 20000);
    }
    async function doCheck(sid) {
      let r;
      try { r = await check(sid, cfg); } catch (e) { console.error(e); beep('err'); showMsg('err', '기록하지 못했어요', '인터넷 연결을 확인하고 다시 찍어 주세요. ' + (e.message || '')); return; }
      beep(r.kind === 'out' ? 'out' : r.kind === 'in' ? 'in' : 'again');
      showResult(r);
      speak(r.kind === 'in' ? (r.marks.some((m) => m.st === 'late') ? 'late' : 'in') : r.kind === 'out' ? (r.marks.some((m) => m.st === 'early') ? 'early' : 'out') : r.kind === 'again' ? 'again' : 'againOut', (r.s && r.s.name) || '');
    }

    /* 결과 화면: 등원(초록) · 하원(파랑) · 이미 찍음(노랑) · 오류(빨강) */
    function showResult(r) {
      const s = r.s, face = AC.faceEl(s, 'kz-face');
      db().get(P('photos/' + s.id + '/face')).then((src) => { if (src && face.tagName === 'IMG') face.src = src; else if (src) { const im = el('img', { class: 'ava face kz-face', src, alt: s.name || '' }); face.replaceWith(im); } }).catch(() => {});
      const T = { in: ['등원했어요', '어서 오세요!', 'check'], out: ['하원했어요', '안녕히 가세요!', 'arrowOut'], again: ['이미 등원했어요', `${hm(r.at)}에 등원했어요`, 'clock'], 'again-out': ['이미 하원했어요', `${hm(r.at)}에 하원했어요`, 'clock'] }[r.kind];
      const lines = [];
      const late = r.marks.some((m) => m.st === 'late');
      if (r.kind === 'in') {
        r.marks.forEach((m) => lines.push(el('li', {}, el('span', { class: 'kz-dot', style: { background: m.x.c.color || '#2F5F9E' } }), el('b', {}, m.x.c.name), el('span', { class: 'kz-ct' }, `${m.x.s}~${m.x.e}`), el('span', { class: 'att-chip att-' + m.st }, (AC.ATT[m.st] || [m.st])[0] + (m.st === 'late' && m.min ? ` ${m.min}분` : '')), m.kept ? el('small', {}, '이미 체크됨') : null)));
        if (!r.marks.length) lines.push(el('li', { class: 'kz-none' }, r.sess.length ? '지금은 출석으로 넣을 수업이 없어요 (등원 기록만 남겼어요).' : '오늘 시간표에 수업이 없어요 (등원 기록만 남겼어요).'));
      } else if (r.kind === 'out') {
        r.marks.forEach((m) => lines.push(el('li', {}, el('span', { class: 'kz-dot', style: { background: m.x.c.color || '#2F5F9E' } }), el('b', {}, m.x.c.name), m.st === 'early' ? el('span', { class: 'att-chip att-early' }, `조퇴 · ${m.left}분 일찍`) : el('small', {}, '수업 전에 가서 출석 체크를 지웠어요'))));
      }
      const tone = r.kind === 'in' ? (late ? 'late' : 'in') : r.kind === 'out' ? 'out' : 'again';
      openOver(el('div', { class: 'kz-res k-' + tone, onclick: () => closeOver() },
        el('div', { class: 'kz-rhead' }, el('span', { class: 'kz-ricon' }, ic(T[2], 38)), el('div', { class: 'kz-rtitle' }, T[0]), el('time', { class: 'kz-rtime' }, hm(r.t))),
        el('div', { class: 'kz-rbody' }, face, el('div', { class: 'kz-rname' }, s.name || ''), el('div', { class: 'kz-rsub' }, r.kind === 'in' ? (late ? '조금 늦었지만 잘 왔어요!' : (cfg.hello || '오늘도 화이팅!')) : T[1]),
          lines.length ? el('ul', { class: 'kz-rl' }, lines) : null,
          r.kind === 'in' || r.kind === 'out' ? el('div', { class: 'kz-rpt' }, ic('check', 16), '포인트 ', el('b', {}, String((S.students[s.id] || s).pt || 0))) : null),
        el('i', { class: 'kz-bar' })), 4500);
    }
    function showMsg(kind, title, text, vkey) { if (kind === 'err') speak(vkey || 'err', ''); openOver(el('div', { class: 'kz-res k-' + kind, onclick: () => closeOver() }, el('div', { class: 'kz-rhead' }, el('span', { class: 'kz-ricon' }, ic('alert', 38)), el('div', { class: 'kz-rtitle' }, '다시 확인해 주세요')), el('div', { class: 'kz-rbody' }, el('div', { class: 'kz-rname sm' }, title), el('div', { class: 'kz-rsub' }, text)), el('i', { class: 'kz-bar' })), 4000); }
    function flash(text) { mount(hint, ic('alert', 18), text); hint.classList.add('warn'); setTimeout(() => { hint.classList.remove('warn'); setHint(); }, 1800); }
    function openOver(node, ms) { clearTimeout(overT); mount(over, node); over.hidden = false; over.onclick = (e) => { if (e.target === over) closeOver(); }; if (ms) overT = setTimeout(closeOver, ms); }
    function closeOver() { clearTimeout(overT); over.hidden = true; mount(over); }

    /* 카메라 QR */
    async function camOn() {
      camOff();
      const video = el('video', { playsinline: true, muted: true, autoplay: true, class: 'kz-video' });
      mount(camBox, video, el('div', { class: 'kz-aim' }), el('div', { class: 'kz-camtip' }, '카드의 QR을 네모 안에 맞춰 주세요'));
      camBox.hidden = false;
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('이 기기는 카메라를 쓸 수 없어요.');
        const det = await detector(); if (!det) await jsqr();
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (mode !== 'cam') { stream.getTracks().forEach((t) => t.stop()); return; }
        video.muted = true; video.srcObject = stream; await video.play().catch(() => {});
        const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
        let last = '', lastAt = 0, scanning = false;
        const scan = async () => {
          if (!cam || scanning || busyNow || !over.hidden || video.readyState < 2) return; scanning = true;
          try {
            let txt = '';
            if (det) { const r = await det.detect(video); if (r && r[0]) txt = r[0].rawValue; }
            else { const w = 640, h = Math.round((w * video.videoHeight) / (video.videoWidth || 1)) || 480; cv.width = w; cv.height = h; cx.drawImage(video, 0, 0, w, h); const r = g.jsQR(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' }); if (r) txt = r.data; }
            if (txt && !(txt === last && Date.now() - lastAt < 5000)) { last = txt; lastAt = Date.now(); const code = parseCode(txt); if (code) await byCode(code); else { beep('err'); flash('PAL 학생 카드 QR이 아니에요'); } }
          } catch (e) { /* 다음 장면에서 다시 */ } finally { scanning = false; }
        };
        cam = { stream, timer: setInterval(scan, 220) };
      } catch (e) { mount(camBox, el('div', { class: 'kz-camerr' }, el('b', {}, '카메라를 켜지 못했어요'), el('p', {}, e && e.name === 'NotAllowedError' ? '브라우저에서 카메라를 허용해 주세요.' : (e.message || String(e))), el('p', { class: 'kz-faint' }, '학생번호나 바코드 스캐너로 찍을 수 있어요.'))); }
    }
    function camOff() { if (cam) { clearInterval(cam.timer); cam.stream.getTracks().forEach((t) => t.stop()); cam = null; } camBox.hidden = true; mount(camBox); }

    /* 키보드 · 바코드 스캐너 (QR 카드를 읽으면 주소 + Enter 가 들어와요) */
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!over.hidden) { if (e.key === 'Escape' || e.key === 'Enter') { closeOver(); e.preventDefault(); return; } if (over.querySelector('.kz-pin')) return; closeOver(); }
      if (e.key === 'Enter') { e.preventDefault(); submit(); return; }
      if (e.key === 'Backspace') { e.preventDefault(); back(); return; }
      if (e.key === 'Escape') { clear(); return; }
      if (e.key.length !== 1) return;
      raw = (raw + e.key).slice(-200);
      const c = e.key.toUpperCase();
      if (/^https?:|code=/i.test(raw)) { if (raw.length > 9) mount(hint, ic('qr', 18), 'QR 읽는 중…'); return; } // 바코드 스캐너
      if (/\d/.test(c)) { if (mode === 'cam') setMode('phone'); push(c); }
    };
    document.addEventListener('keydown', onKey);

    /* 전체 화면 · 화면 켜 두기 */
    async function goFull() {
      const d = document.documentElement;
      try { if (!document.fullscreenElement && !document.webkitFullscreenElement) await (d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : d.webkitRequestFullscreen ? d.webkitRequestFullscreen() : Promise.resolve()); } catch (e) {}
      try { if ('wakeLock' in navigator && (!wake || wake.released)) wake = await navigator.wakeLock.request('screen'); } catch (e) {}
      beep('info');
    }
    const fsState = () => { fsBtn.hidden = !!(document.fullscreenElement || document.webkitFullscreenElement) || !(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen); };
    const lockState = async () => { // PC 앱의 앱 고정(kiosk) · 전체 화면 중이면 “작업 표시줄 보이기”를 보여요
      if (!unlockBtn) return; let on = !!(document.fullscreenElement || document.webkitFullscreenElement);
      try { if (!on && g.palDesktop.isKiosk) on = !!(await g.palDesktop.isKiosk()); } catch (e) {}
      unlockBtn.hidden = !on;
    };
    const fsAll = () => { fsState(); lockState(); };
    document.addEventListener('fullscreenchange', fsAll); document.addEventListener('webkitfullscreenchange', fsAll); fsAll(); const tLock = unlockBtn ? setInterval(lockState, 3000) : null;
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wake && wake.released) navigator.wakeLock.request('screen').then((w) => { wake = w; }).catch(() => {}); });

    /* 나가기 (잠금 번호) */
    function askExit(release) {
      const unlock = async () => { // 앱 고정 · 전체 화면을 모두 풀어요 (PC 앱 kiosk + 웹 전체 화면 + 화면 고정). 풀린 뒤에는 직접 “전체 화면”을 누를 때만 다시 전체 화면이 돼요
        try { if (g.palDesktop && g.palDesktop.kiosk) await g.palDesktop.kiosk(false); } catch (e) {}
        try { if (document.fullscreenElement) await document.exitFullscreen(); else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen(); } catch (e) {}
        try { if (g.Lab && Lab.pinApp) await Lab.pinApp(false); } catch (e) {}
        fsAll();
      };
      const only = () => { unlock(); closeOver(); }; // 잠금만 풀고 출석체크 화면은 그대로
      const leave = async () => { await unlock(); document.removeEventListener('keydown', onKey); camOff(); clearInterval(tClock); clearInterval(tRefresh); clearInterval(tCfg); if (tLock) clearInterval(tLock); if (typeof offChk === 'function') offChk(); try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} location.href = location.pathname + '#/parents/kiosk'; };
      if (!cfg.pin) {
        openOver(el('div', { class: 'kz-pick' }, el('h2', {}, release ? '앱 고정을 풀까요?' : '출석체크를 끝낼까요?'), el('p', { class: 'kz-faint' }, release ? '전체 화면이 풀리고 작업 표시줄이 보여요. 출석체크 화면은 그대로 써요.' : '학원 관리 화면(학부모 · 출석체크)으로 돌아가요.'), el('div', { class: 'kz-acts' }, el('button', { type: 'button', class: 'kz-key fn', onclick: closeOver }, '계속하기'), el('button', { type: 'button', class: 'kz-key ok', onclick: release ? only : leave }, release ? '풀기' : '끝내기'))), 15000);
        return;
      }
      let pin = '';
      const dots = el('div', { class: 'kz-disp' });
      const drawPin = () => mount(dots, Array.from({ length: cfg.pin.length }, (_, i) => el('span', { class: 'kz-box' + (i < pin.length ? ' on' : '') }, i < pin.length ? '●' : '')));
      const tap = (c) => { pin += c; drawPin(); if (pin.length >= cfg.pin.length) { if (pin === cfg.pin) (release ? only : leave)(); else { beep('pinerr'); speak('pinErr', ''); pin = ''; setTimeout(drawPin, 150); } } };
      drawPin();
      openOver(el('div', { class: 'kz-pick kz-pin' }, el('h2', {}, '잠금 번호'), el('p', { class: 'kz-faint' }, release ? '앱 고정을 풀려면 잠금 번호를 눌러요.' : '관리 화면으로 가려면 잠금 번호를 눌러요.'), dots,
        el('div', { class: 'kz-grid k3' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((c) => key(c, () => tap(c))), key('취소', closeOver, 'fn'), key('0', () => tap('0')), key('⌫', () => { pin = pin.slice(0, -1); drawPin(); }, 'fn'))), 30000);
    }

    /* 10분마다 학생 · 반 · 설정 새로 읽기 (새 전화번호 · QR 카드 반영) */
    const tRefresh = setInterval(async () => { try { await AC.loadBase(); AC.faces = null; await AC.loadFaces(); cfg = Object.assign({}, AC.KIOSK_DEF, (await db().get(P('kiosk'))) || {}); drawModes(); } catch (e) {} }, 10 * 60e3);
    const tCfg = setInterval(async () => { try { cfg = Object.assign({}, AC.KIOSK_DEF, (await db().get(P('kiosk'))) || {}); sfxOn = sayCfg().sfx !== false; } catch (e) {} }, 60e3);

    drawModes(); drawDisp(); drawKeys(); setHint();
    /* 시작: 전체 화면은 사용자가 한 번 눌러야 켤 수 있어요 */
    openOver(el('div', { class: 'kz-start' }, el('span', { class: 'kz-mark big' }, mark), el('h1', {}, '출석체크'), el('p', { class: 'kz-acn' }, S.academy.name || ''),
      el('button', { type: 'button', class: 'kz-go', onclick: () => { closeOver(); goFull(); } }, ic('check', 24), '시작하기'), el('p', { class: 'kz-faint' }, '시작하면 전체 화면으로 바뀌고 화면이 꺼지지 않아요.')));
  };
})(window);

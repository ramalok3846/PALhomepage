/* PAL 출결(테스트) — 입구 태블릿 키오스크: 학생번호 · QR · 전화 뒤 4자리로 등원/하원 → 서버(/api/pal-attend kiosk)가 기록하고 학부모 앱에 알림을 보내요 */
(function (g) {
  'use strict';
  const Lab = g.Lab, { h, mount, pad } = Lab; const $app = document.getElementById('app');
  const QS = new URLSearchParams(location.search); const aid = QS.get('aid') || '';
  const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
  const api = Lab.staffApi(aid);
  let mode = 'phone', buf = '', locked = false, name = '', resetT, cam = null;
  const parseCode = (txt) => { const s = String(txt || ''); const m = /[?&#]code=([A-Za-z0-9-]{8,9})/.exec(s); const c = (m ? m[1] : s).toUpperCase().replace(/[\s-]+/g, ''); return CODE_RE.test(c) ? c : ''; };

  async function waitAuth() {
    await new Promise((res) => { if (g.palAuth) res(); else { g.addEventListener('pal-firebase-ready', res, { once: true }); setTimeout(res, 6000); } });
    if (!g.palAuth) return null;
    return new Promise((res) => { let done = false; const t = setTimeout(() => { if (!done) { done = true; res(g.palAuth.currentUser()); } }, 4500); g.palAuth.onAuthStateChanged((x) => { if (done) return; done = true; clearTimeout(t); res(x); }); });
  }
  const login = () => g.PalSSO && g.PalSSO.login({ popup: true, redirect: location.href, service: 'palacademy' }).then(() => location.reload()).catch(() => {});

  const clock = h('div.kz-clock'), date = h('div.kz-date');
  const tick = () => { const d = new Date(); clock.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()); date.textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`; };
  setInterval(tick, 5000); tick();

  function home(msg) {
    clearTimeout(resetT); buf = ''; locked = false;
    const disp = h('div.kz-disp', { 'aria-live': 'polite' }); const upd = () => { disp.textContent = buf ? (mode === 'phone' ? buf.replace(/(\d)/g, '$1 ') : buf.replace(/(.{4})(.+)/, '$1-$2')) : (mode === 'phone' ? '전화번호 뒤 4자리' : '학생번호 8자리'); disp.classList.toggle('ph', !buf); };
    const press = (k) => { if (locked) return; if (k === 'back') buf = buf.slice(0, -1); else if (k === 'clear') buf = ''; else if (buf.length < (mode === 'phone' ? 4 : 8)) buf += k; upd(); if (mode === 'phone' && buf.length === 4) submit({ phone4: buf }); else if (mode === 'code' && buf.length === 8) submit({ code: buf }); };
    const keys = mode === 'phone' ? '123456789'.split('').concat(['clear', '0', 'back']) : 'ABCDEFGH JKLMN PQRSTUVWXYZ 23456789'.replace(/ /g, '').split('').concat(['clear', 'back']);
    const pad_ = h('div.kz-pad' + (mode === 'code' ? '.alpha' : ''), keys.map((k) => h('button.kz-k' + (k === 'clear' || k === 'back' ? '.fn' : ''), { type: 'button', 'aria-label': k === 'back' ? '지우기' : k === 'clear' ? '모두 지우기' : k, onclick: () => press(k) }, k === 'back' ? 'svg:back:26' : k === 'clear' ? '지움' : k)));
    mount($app, h('div.kz',
      h('header.kz-top', h('div.kz-brand', h('span.mark', 'PAL'), 'Attend ', h('em.beta', '테스트')), h('div', clock, date)),
      h('div.kz-body',
        h('div.kz-left', h('h1', '등원 · 하원'), h('p', '학생번호 · QR 카드 · 전화번호 뒤 4자리 중 하나로 찍어 주세요.'), msg ? h('div.kz-msg', msg) : null,
          h('div.kz-modes', h('button.kz-mode' + (mode === 'phone' ? '.on' : ''), { type: 'button', onclick: () => { mode = 'phone'; home(); } }, 'svg:phone:20', ' 전화번호 뒤 4자리'), h('button.kz-mode' + (mode === 'code' ? '.on' : ''), { type: 'button', onclick: () => { mode = 'code'; home(); } }, 'svg:card:20', ' 학생번호'), h('button.kz-mode', { type: 'button', onclick: scan }, 'svg:qr:20', ' QR 카드 찍기'))),
        h('div.kz-right', disp, pad_)),
      h('footer.kz-foot', h('span', name || ''), h('a.kz-admin', { href: 'index.html?aid=' + aid }, '관리 화면'))));
    upd();
  }
  // 바코드 스캐너(키보드처럼 입력되는 것)도 받아요
  let sbuf = '', st = 0;
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !$app.querySelector('.kz-disp')) return; const now = Date.now(); if (now - st > 120) sbuf = ''; st = now;
    if (e.key === 'Enter') { const c = parseCode(sbuf); sbuf = ''; if (c) { e.preventDefault(); submit({ code: c }); } return; }
    if (e.key.length === 1) sbuf += e.key;
  });

  async function submit(body) {
    if (locked) return; locked = true; Lab.audioCtx();
    try {
      const r = await api('kiosk', Object.assign({ by: '키오스크' }, body));
      if (r.candidates) return pickOne(r.candidates);
      result(r);
    } catch (e) {
      Lab.tone([300], 400, 0.1);
      if (e.code === 'subscription_required') return fatal('출결 시스템 이용권이 필요해요. 관리 화면에서 이용권을 켜 주세요.');
      locked = false; home(h('span.bad', e.code === 'not_found' || e.code === 'bad_code' ? e.message : e.message || '다시 시도해 주세요'));
      resetT = setTimeout(() => home(), 4000);
    }
  }
  function pickOne(list) { locked = false; mount($app, h('div.kz', h('div.kz-res', h('h2', '누구인가요?'), h('div.kz-cands', list.map((c) => h('button.kz-cand', { type: 'button', onclick: () => submit({ sid: c.sid }) }, h('b', c.name), h('small', c.grade || '')))), h('button.kz-mode', { type: 'button', onclick: () => home() }, '취소')))); }
  function result(r) {
    const again = r.kind === 'again' || r.kind === 'again-out'; const out = r.kind === 'out' || r.kind === 'again-out'; const late = (r.marks || []).some((m) => m.st === 'late'); const early = (r.marks || []).some((m) => m.st === 'early');
    const cls = again ? 'again' : out ? 'out' : late ? 'late' : 'in';
    const title = again ? (out ? '이미 하원했어요' : '이미 등원했어요') : out ? '하원했어요' : late ? '지각이에요' : '등원했어요';
    Lab.tone(again ? [440] : out ? [660, 880] : [880, 1320], again ? 200 : 260, 0.1);
    const nm = r.name; Lab.say(`${nm} 학생, ${title.replace(/이에요$/, '입니다').replace(/어요$/, '습니다')}`, { rate: 1.05 });
    mount($app, h('div.kz.res.' + cls, h('div.kz-res',
      h('div.kz-ric', 'svg:' + (again ? 'check' : out ? 'back' : 'check') + ':64'), h('h2', nm, h('small', r.grade ? ' ' + r.grade : '')), h('div.kz-title', title), h('div.kz-time', Lab.hm(r.at || r.t)),
      (r.marks || []).filter((m) => m.st !== 'cleared').length ? h('div.kz-marks', r.marks.filter((m) => m.st !== 'cleared').map((m) => h('span.chip', `${m.cls} ${m.st === 'late' ? '지각' + (m.min ? ' ' + m.min + '분' : '') : m.st === 'early' ? '조퇴' : '출석'}`))) : null,
      !again ? h('div.kz-note', 'svg:bell:18', ' 학부모 앱에 알림을 보냈어요') : null)));
    resetT = setTimeout(() => home(), 3800);
  }
  function fatal(msg) { mount($app, h('div.kz', h('div.kz-res', h('h2', msg), h('a.btn.primary', { href: 'index.html?aid=' + aid }, '관리 화면')))); }

  /* ---------- QR 카메라 ---------- */
  let jsqrP = null; const jsqr = () => jsqrP || (jsqrP = new Promise((res, rej) => { if (g.jsQR) return res(g.jsQR); const s = document.createElement('script'); s.src = '/palacademy/vendor/jsqr/jsQR.js'; s.onload = () => (g.jsQR ? res(g.jsQR) : rej()); s.onerror = rej; document.head.appendChild(s); }));
  async function scan() {
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } }); } catch (e) { return Lab.toast('카메라를 쓸 수 없어요.', 'err'); }
    const v = h('video', { autoplay: true, playsinline: true, muted: true }); v.srcObject = stream; const cv = document.createElement('canvas'); let stop = false;
    const close = () => { stop = true; stream.getTracks().forEach((t) => t.stop()); back.remove(); };
    const back = h('div.modal-bg', h('div.modal.scan', h('p', 'QR 학생 카드를 화면에 보여 주세요'), v, h('button.btn.ghost', { type: 'button', onclick: close }, '닫기'))); document.body.appendChild(back);
    let det = null; try { if (g.BarcodeDetector) det = new g.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) {} const J = det ? null : await jsqr().catch(() => null);
    const loop = async () => { if (stop) return; try { if (v.videoWidth) { let txt = ''; if (det) { const r = await det.detect(v); txt = r[0] ? r[0].rawValue : ''; } else if (J) { cv.width = v.videoWidth; cv.height = v.videoHeight; const x = cv.getContext('2d'); x.drawImage(v, 0, 0); const d = x.getImageData(0, 0, cv.width, cv.height); const r = J(d.data, cv.width, cv.height); txt = r ? r.data : ''; } const c = parseCode(txt); if (c) { close(); return submit({ code: c }); } } } catch (e) {} setTimeout(loop, 250); };
    loop();
  }

  (async () => {
    if (!aid) return fatal('주소에 학원(aid)이 없어요. 관리 화면에서 키오스크를 열어 주세요.');
    const u = await waitAuth();
    if (!u) return mount($app, h('div.kz', h('div.kz-res', h('h2', '학원 계정으로 로그인해 주세요'), h('button.btn.primary.big', { onclick: login }, 'PAL 계정으로 로그인'))));
    try { const r = await api('roster', {}); name = r.academy.name; home(); } catch (e) { fatal(e.code === 'subscription_required' ? '출결 시스템 이용권이 필요해요. 관리 화면에서 이용권을 켜 주세요.' : e.message); }
  })();
})(window);

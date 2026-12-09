/* 가상 조이스틱 · 게임패드 입력 (키보드 없이 조종)
 * game.js 가 읽는 전역 값: window.DGI
 *   x : 좌(-1) ~ 우(+1)      y : 후진(-1) ~ 전진(+1)      z : 하강(-1) ~ 상승(+1)
 *   boost / drop / brake : 누르고 있는 동안 true      active : 스틱이 움직이는 중
 * 자동차 모드에서는 왼쪽 스틱 = 핸들(좌우) + 가속/브레이크(상하), 오른쪽 버튼 = 브레이크·부스트.
 */
(() => {
  const DGI = window.DGI = { x: 0, y: 0, z: 0, yaw: 0, boost: false, drop: false, brake: false, active: false };
  const $ = id => document.getElementById(id);
  const clamp = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
  const coarse = matchMedia('(pointer:coarse)').matches;
  const touch = { x: 0, y: 0, z: 0, yaw: 0, boost: false, drop: false, brake: false };
  const pad = { x: 0, y: 0, z: 0, yaw: 0, boost: false, drop: false, brake: false, on: false };

  // ---- 켜기/끄기 (터치 기기는 기본 켜짐)
  let on;
  try { const v = localStorage.getItem('dg_pad'); on = v === null ? coarse : v === '1'; } catch (e) { on = coarse; }
  function setPad(v, save = true) {
    on = v;
    document.body.classList.toggle('padon', v);
    const c = $('padOn'); if (c) c.checked = v;
    const b = $('b-pad'); if (b) b.classList.toggle('on', v);
    if (save) { try { localStorage.setItem('dg_pad', v ? '1' : '0'); } catch (e) { } }
    if (!v) { touch.x = touch.y = touch.z = touch.yaw = 0; touch.boost = touch.drop = touch.brake = false; merge(); }
  }
  document.body.classList.toggle('touch', coarse);

  // ---- 입력 합치기 (터치 + 게임패드)
  function merge() {
    DGI.x = clamp(touch.x + pad.x); DGI.y = clamp(touch.y + pad.y); DGI.z = clamp(touch.z + pad.z); DGI.yaw = clamp(touch.yaw + pad.yaw);
    DGI.boost = touch.boost || pad.boost; DGI.drop = touch.drop || pad.drop; DGI.brake = touch.brake || pad.brake;
    DGI.active = Math.abs(DGI.x) > .05 || Math.abs(DGI.y) > .05 || Math.abs(DGI.z) > .05;
  }
  // 중앙 데드존을 빼고 나머지를 0~1 로 다시 펴 줌
  const dead = (v, dz = .1) => { const m = Math.abs(v); return m < dz ? 0 : Math.sign(v) * Math.pow((m - dz) / (1 - dz), 1.25); };

  // ---- 스틱
  function makeStick(el, { onChange }) {
    const knob = el.querySelector('.knob'); let id = null, cx = 0, cy = 0, Rx = 1, Ry = 1;
    const move = e => {
      let nx = (e.clientX - cx) / Rx, ny = (e.clientY - cy) / Ry; const m = Math.hypot(nx, ny);
      if (m > 1) { nx /= m; ny /= m; }
      knob.style.transform = `translate(${nx * Rx}px,${ny * Ry}px)`;
      onChange(dead(nx), dead(-ny)); merge();
    };
    const end = e => {
      if (e.pointerId !== id) return; id = null; el.classList.remove('hold');
      knob.style.transform = ''; onChange(0, 0); merge();
    };
    el.addEventListener('pointerdown', e => {
      if (id !== null) return; id = e.pointerId; el.setPointerCapture(id); el.classList.add('hold'); e.preventDefault();
      const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      Rx = Math.max(16, r.width / 2 - knob.offsetWidth / 2); Ry = Math.max(16, r.height / 2 - knob.offsetHeight / 2); move(e);
    });
    el.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  makeStick($('stickL'), { onChange: (x, y) => { touch.x = x; touch.y = y; } });
  makeStick($('stickR'), { onChange: (x, y) => { touch.z = y; touch.yaw = x; } });   // 세로 = 상승/하강, 가로 = 회전

  // ---- 버튼 (누르고 있는 동안)
  function holdBtn(el, key) {
    if (!el) return;
    const up = e => { touch[key] = false; el.classList.remove('hold'); merge(); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); touch[key] = true; el.classList.add('hold'); merge(); });
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  holdBtn($('padDrop'), 'drop'); holdBtn($('padBoost'), 'boost'); holdBtn($('padBrake'), 'brake'); holdBtn($('padBoost2'), 'boost');
  // 화면에서 손을 떼거나 창이 가려지면 입력 해제
  addEventListener('blur', () => { touch.x = touch.y = touch.z = touch.yaw = 0; touch.boost = touch.drop = touch.brake = false; merge(); });

  // ---- 게임패드 (Xbox/PS 컨트롤러)
  let gpSeen = false;
  function pollPad() {
    const gps = navigator.getGamepads ? navigator.getGamepads() : []; let g = null;
    for (const p of gps) if (p && p.connected) { g = p; break; }
    if (g) {
      if (!gpSeen) { gpSeen = true; const t = $('toast'); if (t) { t.textContent = '🎮 게임패드 연결됨 — 왼쪽 스틱 이동 · 오른쪽 스틱 상승/하강 · RT/A 투하 · B 부스트'; t.style.display = 'block'; setTimeout(() => t.style.display = 'none', 3500); } }
      const ax = i => dead(g.axes[i] || 0, .14), bt = i => !!(g.buttons[i] && g.buttons[i].pressed);
      pad.x = ax(0); pad.y = -ax(1); pad.z = -ax(3); pad.yaw = ax(2);
      pad.drop = bt(0) || bt(7) || bt(5); pad.boost = bt(1) || bt(6) || bt(10); pad.brake = bt(2);
      if (bt(3) && !pollPad.y) { const b = $('b-swap'); b && b.click(); } pollPad.y = bt(3);
      if (bt(9) && !pollPad.s) { const b = $('b-cam'); b && b.click(); } pollPad.s = bt(9);
      merge();
    } else if (gpSeen) { gpSeen = false; pad.x = pad.y = pad.z = pad.yaw = 0; pad.drop = pad.boost = pad.brake = false; merge(); }
    requestAnimationFrame(pollPad);
  }
  requestAnimationFrame(pollPad);

  // ---- 토글 버튼들
  const cb = $('padOn'); if (cb) cb.onchange = () => setPad(cb.checked);
  const bp = $('b-pad'); if (bp) bp.onclick = () => setPad(!on);
  const mb = $('menubtn'); if (mb) mb.onclick = () => document.body.classList.toggle('menu');
  setPad(on, false);
})();

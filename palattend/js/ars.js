/* PALAttend — ARS(자동응답): 재생 엔진 · 전화 화면 · 학원용 편집기
 * 학부모가 학원에 전화를 걸면 맨 처음 안내가 나오고(인사말 → 산업안전보건법 고객응대근로자 보호 안내 → 메뉴), 번호를 누르면 그 동작을 해요.
 *   동작: 하위 메뉴(goto) · 상담원 연결(connect) · 안내 말하기(info) · 메시지 남기기(vm) · 오늘 출결 알려주기(attend) · 끊기(hangup) · 메뉴 다시 듣기(repeat)
 *   키: 0~9 메뉴 번호, * 이전 메뉴, # 처음 메뉴 (안내 중에 눌러도 바로 넘어가요. 단 법정 안내 문구는 끝까지 나와요)
 * 음성은 기기의 한국어 음성 합성(TTS)을 써요. 화면에는 같은 내용이 자막으로 나와요. */
(function (g) {
  'use strict';
  const Lab = g.Lab, { h, mount, pad } = Lab;
  /* 표준 멘트 — lib/pal-attend-core.js 의 STD 와 글자까지 같아야 미리 만든 음성(음성 팩)을 써요. 다르면 즉석 생성/기기 음성으로 읽어요. */
  /** 상담 직원 연결 안내 문구 (서버 lib/pal-attend-core.js 의 connectSay 와 똑같아야 미리 만든 음성을 써요): “상담 상담 직원” 처럼 겹치지 않게 */
  Lab.connectSay = (dept) => { const d = String(dept || '').replace(/\s+/g, ' ').trim(); const who = !d ? '상담 직원' : /상담/.test(d) ? d.replace(/\s*(직원|담당자?|팀)$/, '') + ' 직원' : /(직원|담당자?|팀)$/.test(d) ? d : d + ' 상담 직원'; return `${who.replace(/상담( 상담)+/g, '상담')}${/팀$/.test(who) ? '을' : /직원$/.test(who) ? '을' : /담당자?$/.test(who) ? '를' : '을'} 연결합니다. 잠시만 기다려 주세요.`; };
  const STD = { wrong: '잘못 누르셨습니다.', soon: '준비 중인 메뉴입니다.', idle: '입력이 없어 통화를 종료합니다. 이용해 주셔서 감사합니다.', thanks: '이용해 주셔서 감사합니다.', vmAsk: '삐 소리가 나면 메시지를 남겨 주세요. 말씀을 마치셨으면 샵 버튼을 눌러 주세요.', vmOk: '메시지가 전달되었습니다. 이용해 주셔서 감사합니다.', vmFail: '메시지를 남기지 못했습니다. 이용해 주셔서 감사합니다.', busy: '상담 직원이 지금 통화할 수 없습니다.', noAttend: '출결 정보를 불러오지 못했습니다.' };
  Lab.STD = STD;
  const KEYS = '0123456789*#'.split('');
  const ATYPES = { goto: '하위 메뉴로 이동', connect: '상담원 연결', info: '안내 말하기', vm: '메시지 남기기', attend: '오늘 출결 알려주기', hangup: '통화 끊기', repeat: '메뉴 다시 듣기' };
  Lab.ARS_TYPES = ATYPES;
  const keyName = (k) => (k === '*' ? '별표' : k === '#' ? '샵' : k);

  class ArsPlayer {
    /** o: { ars, child, say(text, {lock}) → Promise, caption(text), menu(keys|null), today() → Promise<{in,out,items}>, connect(dept) → Promise<{ok}|{reason}>, record() → Promise<bool>, preview } */
    constructor(o) { Object.assign(this, o); this.buf = null; this.ended = false; this.lock = false; this.cur = null; }
    inHours() { const a = this.ars.hours; if (!a || !a.on) return true; const d = new Date(), m = d.getHours() * 60 + d.getMinutes(); const t = (s) => { const x = /^(\d+):(\d+)$/.exec(s || ''); return x ? Number(x[1]) * 60 + Number(x[2]) : 0; }; return (a.days || []).includes(d.getDay()) && m >= t(a.start) && m < t(a.end); }
    async speak(text, lock) { if (this.ended || !text) return; this.caption && this.caption(text); this.lock = !!lock; this.cur = this.say(text); await this.cur; this.cur = null; this.lock = false; }
    key(k) { if (this.ended) return; if (this.lock) return; if (this.cur && this.cur.stop) this.cur.stop(); if (this._res) { clearTimeout(this._t); const r = this._res; this._res = null; r(k); } else this.buf = k; }
    wait(ms) { if (this.buf != null) { const k = this.buf; this.buf = null; return Promise.resolve(k); } return new Promise((res) => { this._res = res; this._t = setTimeout(() => { this._res = null; res(null); }, ms); }); }
    stop() { this.ended = true; if (this.cur && this.cur.stop) this.cur.stop(); if (this._res) { clearTimeout(this._t); const r = this._res; this._res = null; r(null); } }
    async run() {
      const A = this.ars, name = this.name || '';
      // 산업안전보건법 안내(+통화 녹음 안내)는 건너뛸 수 없어요. 녹음하는데 안내 문구에 “녹음”이 없으면 짧은 녹음 안내를 덧붙여요. (ARS 를 꺼 둬도 이 안내는 나가요)
      const L = A.legal || {};
      const legal = async () => { if (L.on) await this.speak(L.notice, true); if (L.record && !(L.on && /녹음/.test(L.notice || ''))) await this.speak(L.recordText || '이 통화는 녹음됩니다.', true); this.buf = null; };
      if (!A.enabled) { await legal(); return this.finish(await this.doConnect('')); }
      await this.speak(A.greeting, false); // 학원이 정한 첫 인사말 → 바로 이어서 법정 안내 (인사말은 번호를 눌러 넘길 수 있지만 법정 안내는 못 넘겨요)
      await legal(); // 인사말 중에 눌러 둔 번호가 안내 뒤 메뉴에서 갑자기 선택되지 않게 비워요
      if (!this.inHours()) { await this.speak(A.outOfHours); return this.finish(await this.voicemail()); }
      let stack = ['root'], idle = 0;
      while (!this.ended) {
        const node = A.nodes[stack[stack.length - 1]] || A.nodes.root;
        this.menu && this.menu(Object.keys(node.keys).sort().map((k) => ({ k, label: node.keys[k].label })));
        this.buf = this.buf; await this.speak(node.say);
        const k = await this.wait(A.idleSec * 1000); if (this.ended) return;
        if (k === null) { if (++idle > A.maxRepeat) { await this.speak(STD.idle); return this.finish({ end: 'idle' }); } continue; }
        idle = 0;
        if (k === '*') { if (stack.length > 1) stack.pop(); continue; }
        if (k === '#') { stack = ['root']; continue; }
        const e = node.keys[k]; if (!e) { await this.speak(STD.wrong); continue; }
        const a = e.a;
        if (a.t === 'goto') { if (A.nodes[a.to]) stack.push(a.to); else await this.speak(STD.soon); }
        else if (a.t === 'info') { await this.speak(a.say || e.label); }
        else if (a.t === 'repeat') { /* 다시 */ }
        else if (a.t === 'hangup') { await this.speak(STD.thanks); return this.finish({ end: 'hangup' }); }
        else if (a.t === 'attend') { await this.speak(await this.attendText()); }
        else if (a.t === 'vm') { const r = await this.voicemail(); if (r.end) return this.finish(r); }
        else if (a.t === 'connect') {
          this.menu && this.menu(null); await this.speak(Lab.connectSay(a.dept));
          const r = await this.doConnect(a.dept || ''); if (r.ok) return this.finish(r); if (this.ended) return;
          await this.speak(r.reason === 'rejected' ? STD.busy : A.noStaff);
          const v = await this.voicemail(); if (v.end) return this.finish(v);
        }
      }
    }
    async doConnect(dept) { try { return await this.connect(dept); } catch (e) { return { reason: 'error' }; } }
    async attendText() { // 학생 이름은 음성 합성 서비스(외부)로 보내지 않으려고 “자녀분”이라고만 말해요
      let t; try { t = await this.today(); } catch (e) { return STD.noAttend; }
      if (!t || !t.in) return '자녀분은 오늘 아직 등원하지 않았습니다.';
      const f = (ms) => { const d = new Date(ms); return d.getHours() + '시 ' + d.getMinutes() + '분'; };
      let s = `자녀분은 오늘 ${f(t.in)}에 등원했습니다.`; if (t.out) s += ` ${f(t.out)}에 하원했습니다.`;
      const W = { in: '출석', late: '지각', early: '조퇴', absent: '결석', excused: '사유 결석' };
      (t.items || []).slice(0, 4).forEach((x) => { s += ` ${x.cls} ${W[x.st] || x.st}${x.st === 'late' && x.min ? ' ' + x.min + '분' : ''}.`; });
      return s;
    }
    async voicemail() {
      this.menu && this.menu(null); await this.speak(STD.vmAsk); Lab.beep();
      let ok = false; try { ok = await this.record(); } catch (e) { ok = false; }
      if (this.ended) return { end: 'closed' };
      await this.speak(ok ? STD.vmOk : STD.vmFail); return { end: 'vm' };
    }
    finish(r) { if (this.ended) return; this.ended = true; this.onDone && this.onDone(r); }
  }
  Lab.ArsPlayer = ArsPlayer;

  /** 짧은 음성 메시지 녹음 (최대 sec 초). 돌려주는 객체: { done: Promise<{audio, secs}|null>, stop() } */
  Lab.recordVoice = (sec) => {
    let rec, chunks = [], stream, t0 = Date.now(), timer, stopped = false; let fin;
    const done = new Promise((r) => { fin = r; });
    const out = { done, stop: () => { if (rec && rec.state !== 'inactive') rec.stop(); else if (!stopped) { stopped = true; fin(null); } } };
    (async () => {
      try {
        if (!g.MediaRecorder) throw new Error('no');
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((m) => g.MediaRecorder.isTypeSupported && g.MediaRecorder.isTypeSupported(m)) || '';
        rec = new MediaRecorder(stream, Object.assign({ audioBitsPerSecond: 24000 }, mime ? { mimeType: mime } : {}));
        rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = () => { clearTimeout(timer); stream.getTracks().forEach((x) => x.stop()); const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' }); const fr = new FileReader(); fr.onload = () => { stopped = true; fin(blob.size > 800 && String(fr.result).length < 380000 ? { audio: fr.result, secs: Math.round((Date.now() - t0) / 1000) } : null); }; fr.onerror = () => fin(null); fr.readAsDataURL(blob); };
        rec.start(); timer = setTimeout(() => out.stop(), sec * 1000);
      } catch (e) { stopped = true; fin(null); }
    })();
    return out;
  };

  /* ---------- ARS 전화 화면 (학부모 앱 · 편집기 미리듣기 공용) ---------- */
  Lab.arsPhone = (o) => {
    // o: { ars, name, child, api(parent), preview, onConnect(dept) → Promise, onClose(result) }
    const root = h('div.pv-screen.pv-ars'); const cap = h('div.pv-capbox', { 'aria-live': 'polite' }, ''); const menu = h('div.pv-menu'); const state = h('div.pv-sub', o.preview ? '미리 듣기 (실제로 걸리지 않아요)' : '연결됨 · 자동응답');
    let rec = null; const recBar = h('div.pv-rec.hide');
    const player = new ArsPlayer({
      ars: o.ars, child: o.child, name: o.name, say: (t) => Lab.say(t),
      caption: (t) => { cap.textContent = t; },
      menu: (list) => { mount(menu, list ? list.map((x) => h('div.pv-mi', h('b', keyName(x.k) === x.k ? x.k : x.k), h('span', x.label || ''))) : []); },
      today: () => (o.preview ? Promise.resolve({ in: Date.now() - 36e5, out: 0, items: [{ cls: '수학A', st: 'in' }] }) : o.today()),
      connect: async (dept) => { if (o.preview) { await Lab.sleep(900); return { ok: true }; } state.textContent = '상담 직원을 호출하는 중…'; const r = await o.onConnect(dept); state.textContent = '자동응답'; return r; },
      record: async () => {
        if (o.preview) { await Lab.sleep(1200); return true; }
        recBar.classList.remove('hide'); mount(recBar, h('i.dot'), '녹음 중', h('button.btn-mini', { type: 'button', onclick: () => stop() }, '보내기'));
        rec = Lab.recordVoice(30); const stop = () => rec && rec.stop(); player.onHash = stop;
        const r = await rec.done; recBar.classList.add('hide'); rec = null; player.onHash = null;
        if (!r) { const txt = await Lab.askText('음성 녹음을 쓸 수 없어요. 남기실 말씀을 글로 적어 주세요.'); if (!txt) return false; await o.api('vm', { text: txt }); return true; }
        await o.api('vm', { audio: r.audio, secs: r.secs }); return true;
      },
      onDone: (r) => { if (r.ok) { root.remove(); o.onClose && o.onClose({ connected: true }); } else { state.textContent = '통화가 종료됐어요'; setTimeout(() => { root.remove(); o.onClose && o.onClose({ connected: false, end: r.end }); }, 900); } },
    });
    const press = (k) => { if (k === '#' && player.onHash) return player.onHash(); player.key(k); };
    const pad_ = Lab.dialpad({ onKey: press });
    const end = () => { player.stop(); if (rec) rec.stop(); Lab.stopSay(); root.remove(); o.onClose && o.onClose({ connected: false, end: 'hangup' }); };
    mount(root, h('div.pv-top', h('div.pv-name', o.name), state), cap, menu, recBar, pad_, h('div.pv-endrow', h('button.pv-round.red.big', { type: 'button', 'aria-label': '끊기', onclick: end }, 'svg:hangup:32')));
    document.body.appendChild(root); Lab.audioCtx(); setTimeout(() => player.run(), 400);
    return { end };
  };

  /** 글자를 받는 작은 창 */
  Lab.askText = (msg, init) => new Promise((res) => {
    const ta = h('textarea', { rows: 4, maxlength: 500 }, init || ''); const back = h('div.pa-modal-bg');
    const done = (v) => { back.remove(); res(v); };
    mount(back, h('div.pa-modal', h('p', msg), ta, h('div.pa-row', h('button', { type: 'button', onclick: () => done('') }, '취소'), h('button.pri', { type: 'button', onclick: () => done(ta.value.trim()) }, '보내기'))));
    document.body.appendChild(back); ta.focus();
  });

  /* ---------- 학원용 ARS 편집기 (palcss1 모양) ---------- */
  /** ctx: { api, pack, ttsReady, ttsTotal } — 음성 팩 만들기/미리 듣기에 써요 */
  Lab.arsEditor = (box, ars, defaults, onSave, ctx) => {
    ctx = ctx || {};
    let A = JSON.parse(JSON.stringify(ars));
    const inp = (v, on, attrs) => h('input.pal-input', Object.assign({ type: 'text', value: v == null ? '' : v, oninput: (e) => on(e.target.value) }, attrs || {}));
    const num = (v, on, a, b) => h('input.pal-input', { type: 'number', min: a, max: b, value: v, oninput: (e) => on(Number(e.target.value)) });
    const lab = (t, ctl, hint) => h('label.pa-fld', h('span.pal-label', t), ctl, hint ? h('small.pal-small', hint) : null);
    const sw = (checked, on, text) => h('label.pal-switch', h('input', { type: 'checkbox', checked, onchange: (e) => on(e.target.checked) }), text);
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    const draw = () => {
      mount(box,
        h('div.pal-card.pa-card', h('h3.pal-h3', 'svg:phone:18', ' 기본'), sw(A.enabled, (v) => { A.enabled = v; }, '자동응답(ARS) 사용 — 끄면 걸자마자 상담 직원을 호출해요'),
          lab('첫 인사말', inp(A.greeting, (v) => { A.greeting = v; })),
          h('div.pa-grid3', lab('상담원 대기 시간(초)', num(A.waitSec, (v) => { A.waitSec = v; }, 10, 60)), lab('무입력 대기(초)', num(A.idleSec, (v) => { A.idleSec = v; }, 4, 20)), lab('무입력 반복 횟수', num(A.maxRepeat, (v) => { A.maxRepeat = v; }, 0, 5))),
          sw(A.hours.on, (v) => { A.hours.on = v; draw(); }, '상담 시간 정하기 (시간 밖이면 메시지 남기기로 안내)'),
          A.hours.on ? h('div.pa-row2', inp(A.hours.start, (v) => { A.hours.start = v; }, { type: 'time' }), h('span', '~'), inp(A.hours.end, (v) => { A.hours.end = v; }, { type: 'time' }), days.map((n, i) => h('label.pal-chip' + (A.hours.days.includes(i) ? '.is-active' : ''), { onclick: (e) => { e.preventDefault(); A.hours.days = A.hours.days.includes(i) ? A.hours.days.filter((x) => x !== i) : A.hours.days.concat(i); draw(); } }, n))) : null,
          lab('상담 시간 밖 안내', inp(A.outOfHours, (v) => { A.outOfHours = v; })),
          lab('상담원 연결이 안 될 때 안내', inp(A.noStaff, (v) => { A.noStaff = v; }))),
        voiceCard(),
        h('div.pal-card.pa-card.pa-legal', h('h3.pal-h3', 'svg:shield:18', ' 고객응대근로자 보호 안내 (산업안전보건법 제41조)'),
          h('p.pal-small', '사업주는 고객의 폭언 등으로부터 상담 직원을 보호해야 하고, 시행규칙 제41조 제1호는 “폭언 등을 하지 않도록 요청하는 문구 게시 또는 ', h('b', '음성 안내'), '”를 들고 있어요. 전화를 걸면 인사말 바로 뒤에 아래 안내가 자동으로 나오고, 건너뛸 수 없어요. 문구는 참고용 기본값이며 법률 자문이 아니에요. 학원 상황에 맞는지는 국가법령정보센터 원문이나 노무 전문가에게 확인하세요.'),
          sw(A.legal.on, (v) => { A.legal.on = v; draw(); }, '시작 안내 사용'),
          !A.legal.on ? h('div.pal-alert.is-warning', h('div', h('b', '시작 안내가 꺼져 있어요'), '폭언 등을 하지 말아 달라는 음성 안내가 나오지 않아요. 문구 게시 등 다른 방법으로 조치하고 계신지 확인하세요.')) : null,
          lab('시작 안내', h('textarea.pal-textarea', { rows: 3, maxlength: 400, oninput: (e) => { A.legal.notice = e.target.value; } }, A.legal.notice)),
          sw(A.legal.record, (v) => { A.legal.record = v; draw(); }, '통화 자동 녹음 (켜면 통화가 연결될 때부터 자동으로 녹음하고, 시작 안내에 “녹음됩니다”를 꼭 알려요)'),
          A.legal.record && !/녹음/.test(A.legal.notice) ? h('div.pal-alert.is-warning', h('div', h('b', '시작 안내에 “녹음” 문구가 없어요'), '통화를 녹음할 때는 시작할 때 꼭 알려야 해서, 아래 문구가 없어도 “', A.legal.recordText, '” 안내가 자동으로 붙어요. 문구에 직접 넣으면 더 자연스러워요.')) : null,
          A.legal.record ? h('div.pa-row2', lab('녹음 보관 기간(일)', num(A.legal.recDays, (v) => { A.legal.recDays = v; }, 7, 365), '지나면 자동으로 지워져요. 듣기는 원장 · 실장만 할 수 있어요.')) : h('div.pal-alert.is-primary', h('div', '녹음을 끄면 통화는 기록되지 않아요. 폭언 대응 기록(시각 · 경고 단계 · 메모)만 남아요.')),
          lab('1차 경고 — 상담 중 [폭언 대응]을 누르면 상대에게 들려줘요', h('textarea.pal-textarea', { rows: 2, maxlength: 300, oninput: (e) => { A.legal.warn1 = e.target.value; } }, A.legal.warn1)),
          lab('2차 경고 — 한 번 더 누르면 들려주고 통화를 끊어요', h('textarea.pal-textarea', { rows: 2, maxlength: 300, oninput: (e) => { A.legal.warn2 = e.target.value; } }, A.legal.warn2))),
        Object.keys(A.nodes).map((id) => nodeCard(id)),
        h('div.pa-actions', h('button.pal-btn.is-ghost.is-sm', { type: 'button', onclick: () => { let n = 1; while (A.nodes['menu' + n]) n++; A.nodes['menu' + n] = { say: '', keys: {} }; draw(); } }, 'svg:plus:16', ' 하위 메뉴 추가'),
          h('button.pal-btn.is-ghost.is-sm', { type: 'button', onclick: () => { if (confirm('기본 설정으로 되돌릴까요? (저장하기 전까지는 바뀌지 않아요)')) { A = JSON.parse(JSON.stringify(defaults)); draw(); } } }, '기본값으로'),
          h('span.pal-grow'), h('button.pal-btn.is-soft', { type: 'button', onclick: () => Lab.arsPhone({ ars: A, name: '미리 듣기', child: { name: '김학생' }, preview: true }) }, 'svg:play:16', ' 미리 듣기'),
          h('button.pal-btn', { type: 'button', onclick: async (e) => { e.currentTarget.disabled = true; try { await onSave(A); Lab.toast('ARS 를 저장했어요', 'ok'); } catch (x) { Lab.toast(x.message, 'err'); } e.currentTarget.disabled = false; } }, 'svg:check:16', ' 저장')));
    };
    /* 목소리 · 음성 팩: 신경망 음성으로 미리 만들어 두면 기기에 저장돼 인터넷이 없어도 또렷하게 나와요 */
    const vstate = { ready: ctx.ttsReady || 0, total: ctx.ttsTotal || 0, busy: false, msg: '' };
    const voiceCard = () => {
      const bar = h('div.pa-vbar', h('i', { style: `width:${vstate.total ? Math.round((vstate.ready / vstate.total) * 100) : 0}%` }));
      const build = async (btn) => {
        if (!ctx.api) return; vstate.busy = true; vstate.msg = ''; btn.disabled = true;
        try { if (!(await onSave(A, true))) { /* 먼저 저장 */ } let r; do { r = await ctx.api('ttsBuild', { max: 5 }); vstate.ready = r.ready; vstate.total = r.total; vstate.msg = `${r.ready} / ${r.total} 만드는 중…`; draw(); if (r.failed && r.error) { vstate.msg = r.error; if (r.built === 0) break; } } while (r.left > 0 && (r.built > 0));
          vstate.msg = r.left === 0 ? '음성 팩이 모두 준비됐어요. 학부모 앱이 알아서 내려받아 저장해요.' : (vstate.msg || '일부를 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.'); }
        catch (e) { vstate.msg = e.message; }
        vstate.busy = false; draw();
      };
      return h('div.pal-card.pa-card', h('h3.pal-h3', 'svg:speaker:18', ' 목소리 · 음성 팩'),
        h('p.pal-small', 'ARS 안내를 사람처럼 또렷한 신경망 음성으로 미리 만들어 두면, 학부모 기기에 저장돼서 인터넷이 약하거나 없어도 깨끗하게 나와요. 문구나 목소리를 바꾸면 “음성 팩 만들기”를 다시 눌러 주세요.'),
        h('div.pa-grid3', lab('목소리', h('select.pal-select', { onchange: (e) => { A.voice.gender = e.target.value; vstate.ready = 0; draw(); } }, h('option', { value: 'female', selected: A.voice.gender !== 'male' }, '여성'), h('option', { value: 'male', selected: A.voice.gender === 'male' }, '남성'))),
          lab('속도', h('input.pal-input', { type: 'number', min: 0.8, max: 1.25, step: 0.05, value: A.voice.rate, oninput: (e) => { A.voice.rate = Number(e.target.value) || 1; vstate.ready = 0; } }), '0.8 느리게 ~ 1.25 빠르게')),
        bar, h('div.pal-small', vstate.msg || (vstate.total ? `준비됨 ${vstate.ready} / ${vstate.total}` : '')),
        h('div.pa-actions', h('button.pal-btn', { type: 'button', disabled: vstate.busy || !ctx.api, onclick: (e) => build(e.currentTarget) }, 'svg:refresh:16', vstate.busy ? ' 만드는 중…' : ' 음성 팩 만들기 (저장 포함)'),
          h('button.pal-btn.is-ghost', { type: 'button', onclick: async (e) => { if (!ctx.api) return; e.currentTarget.disabled = true; try { const r = await ctx.api('ttsPreview', { text: A.greeting || '안녕하세요', gender: A.voice.gender, rate: A.voice.rate }); await new Promise((res) => { const a = new Audio('data:audio/mpeg;base64,' + r.a); a.onended = res; a.onerror = res; a.play().catch(res); }); } catch (x) { Lab.toast(x.message, 'err'); } e.currentTarget.disabled = false; } }, 'svg:play:16', ' 이 목소리로 인사말 듣기')),
        h('p.pal-small', '음성 만들기는 Google Cloud Text-to-Speech 를 써요 (시스템 설정 필요). 안 되면 기기에 있는 한국어 음성으로 읽어요.'));
    };
    const nodeCard = (id) => {
      const n = A.nodes[id]; const ids = Object.keys(A.nodes).filter((x) => x !== id);
      return h('div.pal-card.pa-card', h('div.pa-row2', h('h3.pal-h3.pal-grow', 'svg:list:18', id === 'root' ? ' 첫 메뉴' : ' 하위 메뉴 · ' + id), id !== 'root' ? h('button.pal-btn.is-ghost.is-sm', { type: 'button', onclick: () => { delete A.nodes[id]; draw(); } }, 'svg:trash:16', ' 삭제') : null),
        lab('안내 멘트', h('textarea.pal-textarea', { rows: 3, maxlength: 500, oninput: (e) => { n.say = e.target.value; } }, n.say)),
        h('div.pa-keys', Object.keys(n.keys).sort().map((k) => {
          const e = n.keys[k];
          const sel = h('select.pal-select', { onchange: (ev) => { const t = ev.target.value; e.a = { t }; if (t === 'goto') e.a.to = ids[0] || ''; if (t === 'info') e.a.say = ''; if (t === 'connect') e.a.dept = ''; draw(); } }, Object.entries(ATYPES).map(([v, l]) => h('option', { value: v, selected: e.a.t === v }, l)));
          const param = e.a.t === 'goto' ? h('select.pal-select', { onchange: (ev) => { e.a.to = ev.target.value; } }, ids.map((x) => h('option', { value: x, selected: e.a.to === x }, x))) : e.a.t === 'info' ? inp(e.a.say, (v) => { e.a.say = v; }, { placeholder: '말할 내용', maxlength: 400 }) : e.a.t === 'connect' ? inp(e.a.dept, (v) => { e.a.dept = v; }, { placeholder: '부서(선택) 예: 상담', maxlength: 20 }) : h('span');
          return h('div.pa-keyrow', h('b.pa-kbadge', k), inp(e.label, (v) => { e.label = v; }, { placeholder: '버튼 이름', maxlength: 40 }), sel, param, h('button.pal-btn.is-ghost.is-sm.is-icon', { type: 'button', 'aria-label': '이 번호 지우기', onclick: () => { delete n.keys[k]; draw(); } }, 'svg:close:16'));
        })),
        h('div.pa-row2', h('select.pal-select.pa-short', { id: 'add-' + id }, KEYS.filter((k) => !n.keys[k]).map((k) => h('option', { value: k }, keyName(k) + ' 번'))), h('button.pal-btn.is-soft.is-sm', { type: 'button', onclick: () => { const s = box.querySelector('#add-' + id); if (!s || !s.value) return; n.keys[s.value] = { label: '', a: { t: 'info', say: '' } }; draw(); } }, 'svg:plus:16', ' 번호 추가'),
          h('small.pal-small', '* 이전 메뉴 · # 처음 메뉴는 늘 쓸 수 있어요')));
    };
    draw();
  };
})(window);

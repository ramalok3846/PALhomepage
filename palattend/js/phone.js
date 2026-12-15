/* PALAttend — 전화: WebRTC 통화 엔진(음성 · 영상) + 삼성 전화기 같은 화면(키패드 · 통화 중 · 수신)
 * 전화번호 없이 학원 ↔ 학부모를 앱끼리 바로 이어요. 소리는 Opus(마이크 잡음 · 울림 제거), 영상은 최대 720p.
 * 신호(offer/answer/후보)만 서버(/api/pal-attend)를 거치고, 소리와 영상은 기기끼리 직접 오가요(P2P).
 * 한 쪽이 아주 엄격한 통신망이면 직접 연결이 안 될 수 있어서, 관리자가 TURN 서버를 넣을 수 있게 해 뒀어요. */
(function (g) {
  'use strict';
  const { h, mount, pad, sleep } = g.Lab; const Lab = g.Lab;

  const opusTune = (sdp) => String(sdp || '').replace(/(a=fmtp:\d+ [^\r\n]*?minptime=\d+)([^\r\n]*)/g, (m, a, b) => (/useinbandfec/.test(m) ? m : a + ';useinbandfec=1;usedtx=1;stereo=0;maxaveragebitrate=64000' + b)).replace(/(a=rtpmap:(\d+) opus\/48000\/2\r?\n)(?![^]*?a=fmtp:\2 )/, (m, a, pt) => a + 'a=fmtp:' + pt + ' minptime=10;useinbandfec=1;usedtx=1;stereo=0;maxaveragebitrate=64000\r\n');

  /** 통화 녹음기: 내 목소리 + 상대 목소리를 한 파일(webm/opus, 24kbps)로 합쳐 녹음해요. 학원(직원) 쪽에서만 돌려요 */
  class CallRecorder {
    constructor(local, remote) { this.local = local; this.remote = remote; this.chunks = []; this.t0 = 0; this.src = []; }
    start() {
      const AC_ = g.AudioContext || g.webkitAudioContext; if (!AC_ || !g.MediaRecorder) return false;
      this.ctx = new AC_(); this.dest = this.ctx.createMediaStreamDestination(); this.attach();
      const mime = ['audio/webm;codecs=opus', 'audio/webm'].find((m) => g.MediaRecorder.isTypeSupported && g.MediaRecorder.isTypeSupported(m)) || '';
      try { this.rec = new MediaRecorder(this.dest.stream, Object.assign({ audioBitsPerSecond: 24000 }, mime ? { mimeType: mime } : {})); } catch (e) { return false; }
      this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
      this.rec.start(2000); this.t0 = Date.now(); this.timer = setInterval(() => { this.attach(); if (Date.now() - this.t0 > 17 * 60e3) this.stopped = this.stop(); }, 1500); return true; // 한 통화 최대 17분
    }
    attach() { // 상대 소리는 연결된 뒤에 도착할 수 있어서 계속 확인해요
      [['l', this.local], ['r', this.remote]].forEach(([k, st]) => { if (this[k + 's'] || !st || !st.getAudioTracks().length) return; try { this[k + 's'] = this.ctx.createMediaStreamSource(new MediaStream(st.getAudioTracks())); this[k + 's'].connect(this.dest); } catch (e) {} });
    }
    /** → { blob, secs } | null */
    stop() {
      if (this.stopped) return this.stopped; clearInterval(this.timer);
      this.stopped = new Promise((res) => { if (!this.rec || this.rec.state === 'inactive') return res(null); this.rec.onstop = () => { try { this.ctx.close(); } catch (e) {} const blob = new Blob(this.chunks, { type: 'audio/webm' }); res(blob.size > 1500 ? { blob, secs: Math.round((Date.now() - this.t0) / 1000) } : null); }; try { this.rec.stop(); } catch (e) { res(null); } });
      return this.stopped;
    }
  }
  Lab.CallRecorder = CallRecorder;
  /** 녹음을 서버로 올려요 (900KB 조각으로 나눠서). 원장 · 실장이 학원 화면 › 전화 에서 듣고, 보관 기간이 지나면 지워져요 */
  Lab.uploadRecording = async (api, callId, rec) => {
    const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(new Error('녹음을 읽지 못했어요')); fr.readAsDataURL(rec.blob); });
    const SZ = 900000, total = Math.max(1, Math.ceil(b64.length / SZ)); if (total > 6) throw new Error('녹음이 너무 길어요');
    for (let i = 0; i < total; i++) await api('recUpload', { id: callId, part: i, total, data: b64.slice(i * SZ, (i + 1) * SZ), secs: rec.secs });
  };

  class LabCall {
    /** o: { api(action, body), id, kind:'voice'|'video', caller:boolean, ice:[], onState(s), onRemote(stream), onEnd(reason, by), onWarn(n), onQuality(q) } */
    constructor(o) { Object.assign(this, o); this.seq = -1; this.handled = -1; this.seen = new Set(); this.muted = false; this.hold = false; this.loud = false; this.ended = false; this.started = 0; this.remote = new MediaStream(); this.warnSeen = 0; this.sinks = []; this.recInfo = false; this.recL = []; }
    /** 통화가 녹음되는 것으로 확인되면 fn() — 화면의 “녹음 중” 표시 · 안내 음성에 써요 */
    onRec(fn) { this.recL.push(fn); if (this.recInfo) fn(); }
    maybeRecord() { if (!this.autoRecord || !this.recInfo || !this.started || this.recorder) return; this.recorder = new CallRecorder(this.local, this.remote); if (!this.recorder.start()) this.recorder = null; }
    async media(kind) {
      const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
      try { return await navigator.mediaDevices.getUserMedia({ audio, video: kind === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: 'user' } : false }); }
      catch (e) { if (kind === 'video') { try { const a = await navigator.mediaDevices.getUserMedia({ audio, video: false }); this.noCam = true; return a; } catch (x) { e = x; } } const er = new Error(e && e.name === 'NotAllowedError' ? '마이크 사용을 허용해 주세요.' : '마이크를 찾지 못했어요.'); er.code = 'media'; throw er; }
    }
    async start() {
      this.local = await this.media(this.kind);
      const pc = this.pc = new RTCPeerConnection({ iceServers: this.ice && this.ice.length ? this.ice : [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }], bundlePolicy: 'max-bundle', iceCandidatePoolSize: 2 });
      this.local.getTracks().forEach((t) => pc.addTrack(t, this.local));
      pc.ontrack = (e) => { (e.streams[0] ? e.streams[0].getTracks() : [e.track]).forEach((t) => { if (!this.remote.getTracks().includes(t)) this.remote.addTrack(t); }); this.onRemote && this.onRemote(this.remote); };
      pc.onicecandidate = (e) => { if (e.candidate) this.api('signal', { id: this.id, type: 'cand', data: e.candidate.toJSON() }).catch(() => {}); };
      pc.onconnectionstatechange = () => { const s = pc.connectionState; if (s === 'connected' && !this.started) { this.started = Date.now(); this.tune(); this.maybeRecord(); } this.onState && this.onState(s);
        if (s === 'connected') { clearTimeout(this.rst); this.rst = null; this.rstN = 0; } else if (s === 'disconnected' || s === 'failed') this.reconnect(s); };
      if (this.caller) await this.offer();
      this.timer = setInterval(() => this.poll(), 800); this.poll();
      this.qt = setInterval(() => this.quality(), 2500);
    }
    /** 연결이 흔들리면(disconnected · failed) 바로 끊지 않고 연결 경로를 다시 찾아봐요 (ICE 재시작: 거는 쪽이 새 offer 를 보내요). 3번 시도해도 안 되면 그때 “네트워크 문제”로 끝내요 */
    reconnect(s) {
      if (this.ended || this.rst) return;
      this.rst = setTimeout(async () => {
        this.rst = null; const pc = this.pc; if (this.ended || !pc || pc.connectionState === 'connected') return;
        this.rstN = (this.rstN || 0) + 1; if (this.rstN > 3) return this.finish('network', 'system');
        if (this.caller) { try { await this.offer({ iceRestart: true }); } catch (e) {} }
        this.reconnect(pc.connectionState);
      }, s === 'failed' ? 1200 : 4000);
    }
    async offer(opt) { const pc = this.pc; this.seq = Math.max(this.seq, this.handled) + 1; const o = await pc.createOffer(opt); o.sdp = opusTune(o.sdp); await pc.setLocalDescription(o); await this.api('signal', { id: this.id, type: 'offer', data: { seq: this.seq, sdp: o.sdp } }); this.handled = Math.max(this.handled, this.seq - 0); this.waitAns = this.seq; }
    async poll() {
      if (this.busy || this.ended) return; this.busy = true;
      try {
        const r = await this.api('callPoll', { id: this.id });
        if (r.state === 'ended') return this.finish(r.reason || 'hangup', r.endBy || '', true);
        if (r.warn > this.warnSeen) { this.warnSeen = r.warn; this.onWarn && this.onWarn(r.warn); }
        const pc = this.pc; if (!pc || pc.signalingState === 'closed') return;
        // 상대가 보낸 offer (처음이거나 영상 켜기 같은 재협상)
        if (r.offer && r.offer.by !== r.mine && r.offer.seq > this.handled && pc.signalingState !== 'have-local-offer') {
          this.handled = r.offer.seq; await pc.setRemoteDescription({ type: 'offer', sdp: r.offer.sdp }); await this.flush();
          const a = await pc.createAnswer(); a.sdp = opusTune(a.sdp); await pc.setLocalDescription(a); await this.api('signal', { id: this.id, type: 'answer', data: { seq: r.offer.seq, sdp: a.sdp } });
        }
        if (r.answer && r.answer.by !== r.mine && r.answer.seq === this.waitAns && pc.signalingState === 'have-local-offer') { this.waitAns = -1; await pc.setRemoteDescription({ type: 'answer', sdp: r.answer.sdp }); await this.flush(); }
        this.pending = this.pending || [];
        r.cands.forEach(([k, d]) => { if (this.seen.has(k)) return; this.seen.add(k); let c; try { c = JSON.parse(d); } catch (e) { return; } if (pc.remoteDescription) pc.addIceCandidate(c).catch(() => {}); else this.pending.push(c); });
        if (pc.remoteDescription) await this.flush();
        if (r.rec && !this.recInfo) { this.recInfo = true; this.recL.forEach((f) => { try { f(); } catch (e) {} }); this.maybeRecord(); }
        this.onInfo && this.onInfo(r);
      } catch (e) { if (e && (e.status === 404 || e.status === 403)) this.finish('gone', 'system'); } finally { this.busy = false; }
    }
    async flush() { const q = this.pending || []; this.pending = []; for (const c of q) { try { await this.pc.addIceCandidate(c); } catch (e) {} } }
    tune() { try { this.pc.getSenders().forEach((s) => { if (s.track && s.track.kind === 'video') { const p = s.getParameters(); p.encodings = p.encodings && p.encodings.length ? p.encodings : [{}]; p.encodings[0].maxBitrate = 1500000; s.setParameters(p).catch(() => {}); } }); } catch (e) {} }
    async quality() {
      try { const st = await this.pc.getStats(); let rtt = 0, lost = 0, recv = 0, br = 0; st.forEach((x) => { if (x.type === 'candidate-pair' && x.state === 'succeeded' && x.nominated) rtt = (x.currentRoundTripTime || 0) * 1000; if (x.type === 'inbound-rtp') { lost += x.packetsLost || 0; recv += x.packetsReceived || 0; } });
        const loss = recv ? lost / (lost + recv) : 0; const q = rtt > 400 || loss > 0.08 ? 1 : rtt > 200 || loss > 0.03 ? 2 : 3; this.q = { level: q, rtt: Math.round(rtt), loss: Math.round(loss * 100) }; this.onQuality && this.onQuality(this.q); } catch (e) {}
    }
    setMute(on) { this.muted = !!on; this.local.getAudioTracks().forEach((t) => { t.enabled = !this.muted && !this.hold; }); }
    setHold(on) { this.hold = !!on; this.setMute(this.muted); this.remote.getAudioTracks().forEach((t) => { t.enabled = !this.hold; }); }
    async addVideo() {
      if (this.kind === 'video' && !this.noCam) return true; let cam; try { cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } }); } catch (e) { Lab.toast('카메라 사용을 허용해 주세요.', 'err'); return false; }
      const t = cam.getVideoTracks()[0]; this.local.addTrack(t); this.pc.addTrack(t, this.local); this.kind = 'video'; this.noCam = false; await this.offer(); this.onLocal && this.onLocal(this.local); return true;
    }
    async stopVideo() { this.local.getVideoTracks().forEach((t) => { t.enabled = false; }); }
    dtmf(k) { Lab.dtmf(k); try { const s = this.pc.getSenders().find((x) => x.track && x.track.kind === 'audio'); if (s && s.dtmf) s.dtmf.insertDTMF(String(k), 100, 70); } catch (e) {} }
    async outputs() { try { const d = await navigator.mediaDevices.enumerateDevices(); return d.filter((x) => x.kind === 'audiooutput'); } catch (e) { return []; } }
    async hangup(reason) { if (this.ended) return; try { await this.api('callEnd', { id: this.id, reason: reason || 'hangup' }); } catch (e) {} this.finish(reason || 'hangup', 'me'); }
    finish(reason, by) { if (this.ended) return; this.ended = true; clearInterval(this.timer); clearInterval(this.qt);
      if (this.recorder) { const rc = this.recorder; this.recorder = null; rc.stop().then((r) => { if (r && this.onRecorded) this.onRecorded(r); }).catch(() => {}); } try { this.local && this.local.getTracks().forEach((t) => t.stop()); } catch (e) {} try { this.pc && this.pc.close(); } catch (e) {} this.onEnd && this.onEnd(reason, by, this.started ? Date.now() - this.started : 0); }
  }
  Lab.Call = LabCall;

  /* ---------- 사람 이름 머리글자 아바타 ---------- */
  const avatar = (name, big) => h('div.pv-ava' + (big ? '.big' : ''), String(name || '?').replace(/ 학부모$/, '').trim().slice(0, 1) || '?');

  /* ---------- 수신 화면 (삼성 전화기처럼 초록/빨강 둥근 버튼) ---------- */
  Lab.incoming = (o) => {
    // o: { name, sub, kind, onAccept, onReject }
    const back = h('div.pv-screen.pv-in', { role: 'dialog', 'aria-label': '수신 전화' });
    let ringT; const ring = () => { Lab.tone([440, 480], 700, 0.05); }; ring(); ringT = setInterval(ring, 2200);
    const close = () => { clearInterval(ringT); back.remove(); };
    mount(back, h('div.pv-top', h('div.pv-sub', o.kind === 'video' ? 'PAL 영상 통화' : 'PAL 음성 통화'), h('div.pv-name', o.name), h('div.pv-sub2', o.sub || '전화번호 없이 앱으로 걸려 온 전화')), avatar(o.name, true),
      h('div.pv-btnrow',
        h('div.pv-b', h('button.pv-round.red', { 'aria-label': '거절', onclick: () => { close(); o.onReject && o.onReject(); } }, 'svg:hangup:30'), h('span', '거절')),
        h('div.pv-b', h('button.pv-round.green.pulse', { 'aria-label': '수락', onclick: () => { close(); o.onAccept && o.onAccept(); } }, o.kind === 'video' ? 'svg:video:30' : 'svg:phone:30'), h('span', '수락'))));
    document.body.appendChild(back); return { close };
  };

  /* ---------- 통화 중 화면 ---------- */
  Lab.callScreen = (o) => {
    // o: { name, sub, call:LabCall, extra:[{icon,label,onclick}], subtitle }
    const c = o.call; const root = h('div.pv-screen.pv-call');
    const vr = h('video.pv-remote', { autoplay: true, playsinline: true }); const vl = h('video.pv-local', { autoplay: true, playsinline: true, muted: true });
    const au = h('audio.pv-audio', { autoplay: true }); au.playsInline = true;
    const stat = h('div.pv-sub', '연결 중…'), timer = h('div.pv-timer', ''), q = h('div.pv-q', { title: '통화 품질' }), cap = h('div.pv-cap', { 'aria-live': 'polite' }), recBadge = h('div.pv-recbadge.hide', h('i'), '통화 녹음 중');
    c.onRec(() => recBadge.classList.remove('hide'));
    const keypad = h('div.pv-kp.hide'), kshow = h('div.pv-kdisp');
    let t0 = 0, tick;
    const showVideo = () => { const has = c.remote.getVideoTracks().length > 0 || c.kind === 'video'; root.classList.toggle('video', has); vr.srcObject = c.remote; vl.srcObject = c.local; vl.muted = true; vr.play().catch(() => {}); };
    c.onRemote = (s) => { au.srcObject = s; au.play().catch(() => {}); showVideo(); };
    c.onLocal = () => showVideo();
    c.onState = (s) => { if (s === 'connected' && !t0) { t0 = Date.now(); stat.textContent = o.sub || '통화 중'; tick = setInterval(() => { const sec = Math.floor((Date.now() - t0) / 1000); timer.textContent = pad(Math.floor(sec / 60)) + ':' + pad(sec % 60); }, 500); } else if (s === 'connecting' || s === 'new') stat.textContent = '연결 중…'; else if (s === 'disconnected') stat.textContent = '연결이 불안정해요…'; };
    c.onQuality = (x) => { q.className = 'pv-q lv' + x.level; q.innerHTML = ''; q.append('통화 품질 ', ...[1, 2, 3].map((i) => h('i' + (i <= x.level ? '.on' : ''))), h('small', ` ${x.rtt}ms`)); };
    const prevEnd = c.onEnd; c.onEnd = (r, by, ms) => { clearInterval(tick); au.pause(); root.classList.add('ending'); stat.textContent = Lab.endText(r, by); setTimeout(() => { root.remove(); o.onEnd && o.onEnd(r, by, ms); }, r === 'abuse' ? 2600 : 1100); prevEnd && prevEnd(r, by, ms); };
    const btn = (icon, label, on, extra) => { const b = h('button.pv-act' + (extra ? '.' + extra : ''), { type: 'button', onclick: (e) => on(e.currentTarget) }, h('span.pv-circ', 'svg:' + icon + ':26'), h('span', label)); return b; };
    const setIcon = (b, icon, label, on) => { b.querySelector('.pv-circ').innerHTML = g.PalIcon(icon, 26); b.querySelector('span:last-child').textContent = label; b.classList.toggle('on', !!on); };
    const bMute = btn('mic', '음소거', (b) => { c.setMute(!c.muted); setIcon(b, c.muted ? 'micOff' : 'mic', '음소거', c.muted); });
    const bKey = btn('keypad', '키패드', (b) => { keypad.classList.toggle('hide'); b.classList.toggle('on', !keypad.classList.contains('hide')); });
    const bSpk = btn('speaker', '스피커', (b) => { c.loud = !c.loud; au.volume = c.loud ? 1 : 0.55; setIcon(b, c.loud ? 'speaker' : 'speaker', c.loud ? '스피커 켬' : '스피커', c.loud); });
    au.volume = 0.55;
    const bOut = btn('headset', '오디오 출력', async (b) => {
      if (!au.setSinkId) return Lab.toast('이 기기는 오디오 출력 바꾸기를 지원하지 않아요.');
      const list = await c.outputs(); if (list.length < 2) return Lab.toast('고를 수 있는 출력 장치가 하나뿐이에요.');
      const i = (list.findIndex((d) => d.deviceId === c.sink) + 1) % list.length; c.sink = list[i].deviceId; try { await au.setSinkId(c.sink); Lab.toast((list[i].label || '출력 ' + (i + 1)) + ' 로 바꿨어요'); } catch (e) { Lab.toast('출력을 바꾸지 못했어요.', 'err'); }
    });
    const bVid = btn('video', '영상 통화', async (b) => { if (c.kind === 'video' && !c.noCam) { c.local.getVideoTracks().forEach((t) => { t.enabled = !t.enabled; }); const on = c.local.getVideoTracks().some((t) => t.enabled); setIcon(b, on ? 'video' : 'videoOff', on ? '영상 끄기' : '영상 켜기', !on); return; } if (await c.addVideo()) { setIcon(b, 'video', '영상 끄기', false); showVideo(); } });
    const bHold = btn('clock', '보류', (b) => { c.setHold(!c.hold); setIcon(b, 'clock', c.hold ? '보류 중' : '보류', c.hold); stat.textContent = c.hold ? '통화 보류 중' : (o.sub || '통화 중'); });
    const grid = h('div.pv-grid', bHold, bVid, bOut, bSpk, bKey, bMute);
    const extra = (o.extra || []).length ? h('div.pv-extra', o.extra.map((x) => btn(x.icon, x.label, x.onclick, x.cls))) : null;
    '123456789*0#'.split('').forEach((k) => keypad.appendChild(h('button.pv-key', { type: 'button', onclick: () => { c.dtmf(k); kshow.textContent += k; } }, k)));
    mount(root, vr, h('div.pv-top', h('div.pv-name', o.name), stat, timer, recBadge, q), vl, h('div.pv-capwrap', cap), h('div.pv-kwrap', kshow, keypad), extra, grid,
      h('div.pv-endrow', h('button.pv-round.red.big', { type: 'button', 'aria-label': '통화 종료', onclick: () => c.hangup('hangup') }, 'svg:hangup:32')));
    if (!o.noAvatar) root.insertBefore(avatar(o.name, true), root.children[1]);
    root.appendChild(au); document.body.appendChild(root); showVideo();
    if (c.pc && c.pc.connectionState === 'connected') c.onState('connected'); else if (c.pc) c.onState(c.pc.connectionState);
    if (c.remote.getTracks().length) c.onRemote(c.remote);
    return { root, caption: (t) => { cap.textContent = t || ''; }, status: (t) => { stat.textContent = t; } };
  };
  Lab.endText = (r, by) => ({ hangup: by === 'me' ? '통화를 종료했어요' : '상대가 통화를 종료했어요', rejected: '상대가 거절했어요', noanswer: '받지 않아요', abuse: '폭언 대응 안내에 따라 통화가 종료됐어요', network: '연결이 끊겼어요 (서로 다른 네트워크라 직접 연결이 안 될 수 있어요 — 관리자에게 TURN 서버 설정을 요청해 주세요)', gone: '통화가 종료됐어요' }[r] || '통화가 종료됐어요');

  /* ---------- 삼성 전화기 같은 키패드 ---------- */
  const LETTERS = { 1: '', 2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ', '*': '', 0: '+', '#': '' };
  /** Lab.dialpad({ onKey(k), onBack() }) → 12키 요소 */
  Lab.dialpad = (o) => h('div.pv-pad', '123456789*0#'.split('').map((k) => h('button.pv-pk', { type: 'button', 'data-k': k, onclick: () => { Lab.dtmf(k); o.onKey(k); } }, h('b', k), h('small', LETTERS[k] || ''))));
})(window);

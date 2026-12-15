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


  /* ---------- 데이터 통화(중계)용 소리 압축: IMA-ADPCM 4비트 · 8kHz 모노 (약 32kbps) ----------
   * 직접 연결(WebRTC)이 안 되는 네트워크에서도 인터넷만 되면 통화되도록, 소리를 작은 조각(약 0.4초)으로 압축해 서버(데이터베이스)로 주고받아요.
   * 조각마다 시작값(예측값 · 단계)을 같이 보내서, 조각이 하나 빠져도 다음 조각부터 바로 복원돼요. */
  const IMA_STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
  const IMA_IDX = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8];
  const clamp16 = (v) => (v > 32767 ? 32767 : v < -32768 ? -32768 : v);
  function adpcmEncode(pcm) { // Int16Array → Uint8Array (머리 5바이트: 예측값 2 · 단계 1 · 개수 2)
    let pred = pcm.length ? pcm[0] : 0, idx = 0; const n = Math.min(pcm.length, 65535); const out = new Uint8Array(5 + Math.ceil(n / 2));
    out[0] = pred & 255; out[1] = (pred >> 8) & 255; out[2] = idx; out[3] = n & 255; out[4] = (n >> 8) & 255; let o = 5, hi = false, byte = 0;
    for (let i = 0; i < n; i++) {
      const step = IMA_STEP[idx]; let diff = pcm[i] - pred, code = 0; if (diff < 0) { code = 8; diff = -diff; }
      let tmp = step; if (diff >= tmp) { code |= 4; diff -= tmp; } tmp >>= 1; if (diff >= tmp) { code |= 2; diff -= tmp; } tmp >>= 1; if (diff >= tmp) code |= 1;
      let dq = step >> 3; if (code & 4) dq += step; if (code & 2) dq += step >> 1; if (code & 1) dq += step >> 2; pred = clamp16(pred + (code & 8 ? -dq : dq)); idx = Math.max(0, Math.min(88, idx + IMA_IDX[code]));
      if (!hi) { byte = code; hi = true; } else { out[o++] = byte | (code << 4); hi = false; }
    }
    if (hi) out[o++] = byte; return out.subarray(0, o);
  }
  function adpcmDecode(u8) { // Uint8Array → Float32Array (-1~1)
    if (u8.length < 5) return new Float32Array(0); let pred = (u8[0] | (u8[1] << 8)) << 16 >> 16, idx = Math.max(0, Math.min(88, u8[2])); const n = u8[3] | (u8[4] << 8); const out = new Float32Array(n); let o = 5, hi = false, byte = 0;
    for (let i = 0; i < n; i++) {
      let code; if (!hi) { byte = u8[o++]; code = byte & 15; hi = true; } else { code = byte >> 4; hi = false; }
      const step = IMA_STEP[idx]; let dq = step >> 3; if (code & 4) dq += step; if (code & 2) dq += step >> 1; if (code & 1) dq += step >> 2; pred = clamp16(pred + (code & 8 ? -dq : dq)); idx = Math.max(0, Math.min(88, idx + IMA_IDX[code])); out[i] = pred / 32768;
    }
    return out;
  }
  const b64enc = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 4096) s += String.fromCharCode.apply(null, u8.subarray(i, i + 4096)); return btoa(s); };
  const b64dec = (str) => { const s = atob(str); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  Lab.adpcm = { encode: adpcmEncode, decode: adpcmDecode, b64enc, b64dec }; // 시험 · 다른 화면에서도 쓸 수 있게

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
        this.rstN = (this.rstN || 0) + 1; if (this.rstN > 3) return this.toRelay().then(() => { if (!this.relay) this.finish('network', 'system'); });
        if (this.caller) { try { await this.offer({ iceRestart: true }); } catch (e) {} }
        this.reconnect(pc.connectionState);
      }, s === 'failed' ? 1200 : 4000);
    }
    /** 데이터 통화(중계)로 전환: 직접 연결이 안 될 때 마이크 소리를 8kHz ADPCM 조각으로 서버에 올리고(0.4초마다), 상대가 올린 조각을 받아 이어서 들려줘요. 소리가 1초 안팎 늦게 들려요 */
    async toRelay() { if (this.relay || this.ended) return; try { await this.api('rtStart', { id: this.id }); } catch (e) { if (e && e.status === 409) return; } this.startRelay(); }
    async startRelay() {
      if (this.relay || this.ended) return; this.relay = true; clearTimeout(this.rst); clearTimeout(this.connT); try { this.pc && this.pc.close(); } catch (e) {}
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC || !this.local) return this.finish('network', 'system');
      const ctx = this.rctx = new AC(); try { await ctx.resume(); } catch (e) {}
      const src = ctx.createMediaStreamSource(new MediaStream(this.local.getAudioTracks())), proc = ctx.createScriptProcessor(2048, 1, 1), mute0 = ctx.createGain(); mute0.gain.value = 0; src.connect(proc); proc.connect(mute0); mute0.connect(ctx.destination);
      this.rin = []; this.rinLen = 0; this.rseq = 0; this.rlast = -1; this.rnext = 0; const ratio = ctx.sampleRate / 8000;
      proc.onaudioprocess = (e) => { const d = e.inputBuffer.getChannelData(0); this.rin.push(new Float32Array(d)); this.rinLen += d.length; while (this.rinLen > ctx.sampleRate * 1.6) { const x = this.rin.shift(); this.rinLen -= x.length; } };
      this.rout = ctx.createGain(); this.rout.gain.value = this.hold ? 0 : 1; this.rout.connect(ctx.destination);
      try { this.rdest = ctx.createMediaStreamDestination(); this.rout.connect(this.rdest); this.rdest.stream.getAudioTracks().forEach((t) => this.remote.addTrack(t)); } catch (e) {}
      this.proc = proc; this.src = src; this.rsync = false;
      const take = () => { // 모아 둔 입력 → 8kHz 샘플 (칸 평균 = 간단한 저역 통과)
        const all = new Float32Array(this.rinLen); let o = 0; this.rin.forEach((x) => { all.set(x, o); o += x.length; }); const n = Math.floor(all.length / ratio); const pcm = new Int16Array(n);
        for (let j = 0; j < n; j++) { const a = Math.floor(j * ratio), b = Math.max(a + 1, Math.floor((j + 1) * ratio)); let sum = 0; for (let k = a; k < b; k++) sum += all[k]; pcm[j] = clamp16(Math.round((sum / (b - a)) * 32767)); }
        const used = Math.floor(n * ratio); this.rin = used < all.length ? [all.subarray(used)] : []; this.rinLen = all.length - used; return pcm;
      };
      const playChunk = (f32) => { if (!f32.length) return; const ab = ctx.createBuffer(1, f32.length, 8000); ab.copyToChannel(f32, 0); const bs = ctx.createBufferSource(); bs.buffer = ab; bs.connect(this.rout); const now = ctx.currentTime;
        if (!this.rnext || this.rnext < now + 0.03 || this.rnext - now > 1.8) this.rnext = now + 0.4; bs.start(this.rnext); this.rnext += ab.duration; }; // 처음 · 끊긴 뒤에는 0.4초 여유를 두고, 너무 밀리면 따라잡아요
      this.started = this.started || Date.now(); this.onState && this.onState('connected'); this.onRelay && this.onRelay(); this.maybeRecord();
      this.rtimer = setInterval(async () => {
        if (this.rsync || this.ended) return; this.rsync = true;
        try {
          const pcm = this.rinLen >= ratio * 800 ? take() : new Int16Array(0); const body = { id: this.id, since: this.rlast }; if (pcm.length) { body.seq = this.rseq++; body.data = b64enc(adpcmEncode(pcm)); }
          const t0 = performance.now(); const r = await this.api('rtSync', body); this.relayRtt = Math.round(performance.now() - t0);
          if (r.state === 'ended') return this.finish(r.reason || 'hangup', r.endBy || '', true);
          (r.items || []).forEach(([n, d]) => { if (n <= this.rlast) return; this.rlast = n; try { playChunk(adpcmDecode(b64dec(d))); } catch (e) {} });
          this.onQuality && this.onQuality({ level: this.relayRtt > 900 ? 1 : this.relayRtt > 400 ? 2 : 3, rtt: this.relayRtt, loss: 0 });
        } catch (e) { if (e && (e.status === 404 || e.status === 403)) this.finish('gone', 'system'); } finally { this.rsync = false; }
      }, 400);
    }
    async offer(opt) { const pc = this.pc; this.seq = Math.max(this.seq, this.handled) + 1; const o = await pc.createOffer(opt); o.sdp = opusTune(o.sdp); await pc.setLocalDescription(o); await this.api('signal', { id: this.id, type: 'offer', data: { seq: this.seq, sdp: o.sdp } }); this.handled = Math.max(this.handled, this.seq - 0); this.waitAns = this.seq; }
    async poll() {
      if (this.busy || this.ended) return; this.busy = true;
      try {
        const r = await this.api('callPoll', { id: this.id });
        if (r.state === 'ended') return this.finish(r.reason || 'hangup', r.endBy || '', true);
        if (r.warn > this.warnSeen) { this.warnSeen = r.warn; this.onWarn && this.onWarn(r.warn); }
        if (r.state === 'active' && !this.actAt) { this.actAt = Date.now(); this.connT = setTimeout(() => { if (!this.ended && !this.relay && this.pc && this.pc.connectionState !== 'connected') this.toRelay(); }, 12000); } // 받은 뒤 12초 안에 직접 연결이 안 되면 데이터 통화로
        if (r.rec && !this.recInfo) { this.recInfo = true; this.recL.forEach((f) => { try { f(); } catch (e) {} }); this.maybeRecord(); }
        if (r.rt && !this.relay) { this.startRelay(); }
        if (this.relay) { this.onInfo && this.onInfo(r); return; }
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
    setHold(on) { this.hold = !!on; if (this.rout) this.rout.gain.value = this.hold ? 0 : 1; this.setMute(this.muted); this.remote.getAudioTracks().forEach((t) => { t.enabled = !this.hold; }); }
    async addVideo() {
      if (this.kind === 'video' && !this.noCam) return true; let cam; try { cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } }); } catch (e) { Lab.toast('카메라 사용을 허용해 주세요.', 'err'); return false; }
      const t = cam.getVideoTracks()[0]; this.local.addTrack(t); this.pc.addTrack(t, this.local); this.kind = 'video'; this.noCam = false; await this.offer(); this.onLocal && this.onLocal(this.local); return true;
    }
    async stopVideo() { this.local.getVideoTracks().forEach((t) => { t.enabled = false; }); }
    dtmf(k) { Lab.dtmf(k); try { const s = this.pc.getSenders().find((x) => x.track && x.track.kind === 'audio'); if (s && s.dtmf) s.dtmf.insertDTMF(String(k), 100, 70); } catch (e) {} }
    async outputs() { try { const d = await navigator.mediaDevices.enumerateDevices(); return d.filter((x) => x.kind === 'audiooutput'); } catch (e) { return []; } }
    async hangup(reason) { if (this.ended) return; try { await this.api('callEnd', { id: this.id, reason: reason || 'hangup' }); } catch (e) {} this.finish(reason || 'hangup', 'me'); }
    finish(reason, by) { if (this.ended) return; this.ended = true; clearInterval(this.timer); clearInterval(this.qt); clearInterval(this.rtimer); clearTimeout(this.rst); clearTimeout(this.connT); try { this.proc && (this.proc.onaudioprocess = null); this.rctx && this.rctx.close(); } catch (e) {}
      if (this.recorder) { const rc = this.recorder; this.recorder = null; rc.stop().then((r) => { if (r && this.onRecorded) this.onRecorded(r); }).catch(() => {}); } try { this.local && this.local.getTracks().forEach((t) => t.stop()); } catch (e) {} try { this.pc && this.pc.close(); } catch (e) {} this.onEnd && this.onEnd(reason, by, this.started ? Date.now() - this.started : 0); }
  }
  Lab.Call = LabCall;
  /** TURN(중계) 서버 시험: 중계 전용(relay)으로 연결 후보를 모아 보고, 중계 후보가 나오면 정상이에요. 돌려줘요: { ok, relay:개수, types:[...], ms } */
  Lab.testTurn = (ice, ms) => new Promise((res) => {
    const t0 = Date.now(), types = new Set(); let relay = 0, pc;
    try { pc = new RTCPeerConnection({ iceServers: ice && ice.length ? ice : [], iceTransportPolicy: 'relay' }); } catch (e) { return res({ ok: false, relay: 0, types: [], error: '이 기기에서는 시험할 수 없어요' }); }
    const done = () => { try { pc.close(); } catch (e) {} res({ ok: relay > 0, relay, types: Array.from(types), ms: Date.now() - t0 }); };
    const timer = setTimeout(done, ms || 7000);
    pc.onicecandidate = (e) => { if (!e.candidate) { clearTimeout(timer); return done(); } const m = /typ (\w+)/.exec(e.candidate.candidate); if (m) { types.add(m[1]); if (m[1] === 'relay') relay++; } };
    try { pc.createDataChannel('t'); pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(() => { clearTimeout(timer); done(); }); } catch (e) { clearTimeout(timer); done(); }
  });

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
    c.onRelay = () => { stat.textContent = (o.sub || '통화 중') + ' · 데이터 통화'; };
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

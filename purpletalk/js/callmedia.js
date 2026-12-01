// PAL PurpleTalk — 통화 미디어 전송 (WebRTC · 중계 서버 없이 Firebase DB 로 소리·영상 조각을 계속 주고받아요)
//
//  저장 위치 (통화 방 base 아래, 모두 덮어쓰기라 용량이 거의 늘지 않아요)
//   au/{uid}/{0..7}   { q, d(μ-law base64), r(샘플레이트), ts }   목소리 조각 (약 0.16초마다, 조용하면 보내지 않아요)
//   vi/{uid}          { d(JPEG base64), w, h, ts }                    영상 한 장 (초당 4~10장)
//   ev/{uid}          { k:'dtmf'|'emo', v, ts }                       키패드 소리 · 반응
//   cap/{uid}         { t, f, ts }                                    통화 자막(받아쓴 글)
//  지연: 조각 길이 0.16초 + DB 왕복 + 재생 대기 0.2초 → 보통 0.5~1초 안팎.  전화 품질(8kHz)~표준(16kHz) 음성 + 작은 영상이에요.
//  비용: 보내는 사람 1명당 음성 약 10~21KB/s · 영상 약 20~90KB/s 를 다른 참가자 수만큼 받아요(Firebase 다운로드 사용량).
import { R, TS, set, remove, onValue, onChildAdded, onChildChanged, now } from './db.js';

export const QUALITY = {
  save: { label: '절약', sr: 8000, chunk: 0.2, fps: 4, w: 160, h: 120, jq: 0.5 },
  std: { label: '표준', sr: 16000, chunk: 0.16, fps: 6, w: 240, h: 180, jq: 0.55 },
  high: { label: '고화질', sr: 16000, chunk: 0.16, fps: 10, w: 320, h: 240, jq: 0.62 }
};

// ---- μ-law (8bit) ----
const MU = new Float32Array(256); for (let i = 0; i < 256; i++) { const u = ~i & 0xFF, sign = u & 0x80, exp = (u >> 4) & 7, mant = u & 0x0F; let x = ((mant << 3) + 0x84) << exp; x -= 0x84; MU[i] = (sign ? -x : x) / 32768; }
function mulaw(s) { let x = Math.max(-1, Math.min(1, s)) * 32767 | 0; const sign = (x >> 8) & 0x80; if (sign) x = -x; if (x > 32635) x = 32635; x += 0x84; let exp = 7; for (let m = 0x4000; (x & m) === 0 && exp > 0; m >>= 1) exp--; return ~(sign | (exp << 4) | ((x >> (exp + 3)) & 0x0F)) & 0xFF; }
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const DTMF = { 1: [697, 1209], 2: [697, 1336], 3: [697, 1477], 4: [770, 1209], 5: [770, 1336], 6: [770, 1477], 7: [852, 1209], 8: [852, 1336], 9: [852, 1477], '*': [941, 1209], 0: [941, 1336], '#': [941, 1477] };

export class CallMedia {
  /** o: { base, me, stream(마이크), onSpeak(uid,on), onFrame(uid,dataUrl|null,w,h), onEvent(uid,ev), onCaption(uid,cap), onStats(s) } */
  constructor(o) {
    Object.assign(this, o); this.q = 0; this.slot = 0; this.peers = new Map(); this.offs = []; this.cam = null; this.camVideo = null;
    this.quality = QUALITY.std; this.muted = false; this.hold = false; this.speaker = false; this.volume = 1; this.boost = false; this.sending = 0; this.vSending = false;
    this.tx = 0; this.rx = 0; this.lat = []; this.txPrev = 0; this.rxPrev = 0; this.frames = 0; this.recvAudioAt = 0; this.joinedAt = Date.now(); this.rec = null; this.recChunks = []; this.silent = 0;
    this.acc = []; this.accLen = 0; this.level = 0;
  }
  async start() {
    const AC = window.AudioContext || window.webkitAudioContext; this.ctx = new AC({ latencyHint: 'interactive' }); if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {});
    // 재생 사슬: 사람별 이득 → (작은 소리 키우기) 압축기 → 전체 볼륨 → 스피커/녹음
    this.master = this.ctx.createGain(); this.comp = this.ctx.createDynamicsCompressor(); this.comp.threshold.value = -50; this.comp.ratio.value = 1;
    this.outDest = this.ctx.createMediaStreamDestination(); this.recDest = this.ctx.createMediaStreamDestination();
    this.comp.connect(this.master); this.master.connect(this.outDest); this.master.connect(this.recDest);
    this.audioEl = new Audio(); this.audioEl.srcObject = this.outDest.stream; this.audioEl.autoplay = true; this.audioEl.playsInline = true;
    this.audioEl.play().catch(() => { try { this.master.disconnect(this.outDest); this.master.connect(this.ctx.destination); } catch (_) {} });
    this.applyGain();
    // 내 목소리 → 녹음 믹스에도
    this.micSrc = this.ctx.createMediaStreamSource(this.stream); this.micSrc.connect(this.recDest);
    await this.startCapture();
    this.tick = setInterval(() => this.stats(), 1000);
  }
  async startCapture() {
    const ctx = this.ctx, silent = ctx.createGain(); silent.gain.value = 0; silent.connect(ctx.destination);
    const onBlock = (f) => this.onBlock(f);
    try {
      const code = "class P extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('pt-cap',P)";
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
      this.node = new AudioWorkletNode(ctx, 'pt-cap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] }); this.node.port.onmessage = (e) => onBlock(e.data);
    } catch (_) { // 작업자(worklet)를 못 쓰는 브라우저
      this.node = ctx.createScriptProcessor(2048, 1, 1); this.node.onaudioprocess = (e) => onBlock(new Float32Array(e.inputBuffer.getChannelData(0)));
    }
    this.micSrc.connect(this.node); this.node.connect(silent);
  }
  // ---------- 보내기: 소리 ----------
  onBlock(f) {
    if (this.stopped) return;
    // 내 소리 측정(말하는 중 표시)
    let s = 0; for (let i = 0; i < f.length; i += 4) s += f[i] * f[i]; const rms = Math.sqrt(s / (f.length / 4)); this.level = Math.max(rms, this.level * 0.9); this.onSpeak && this.onSpeak(this.me, !this.muted && !this.hold && this.level > 0.02);
    if (this.muted || this.hold) { this.acc = []; this.accLen = 0; return; }
    this.acc.push(f); this.accLen += f.length;
    const need = Math.round(this.ctx.sampleRate * this.quality.chunk); if (this.accLen < need) return;
    const all = new Float32Array(this.accLen); let o = 0; for (const a of this.acc) { all.set(a, o); o += a.length; } this.acc = []; this.accLen = 0;
    // 샘플레이트 낮추기(평균) + 조용하면 건너뛰기
    const ratio = this.ctx.sampleRate / this.quality.sr, n = Math.floor(all.length / ratio), out = new Uint8Array(n); let e = 0;
    for (let i = 0; i < n; i++) { const a = Math.floor(i * ratio), b = Math.max(a + 1, Math.floor((i + 1) * ratio)); let v = 0; for (let k = a; k < b; k++) v += all[k]; v /= (b - a); e += v * v; out[i] = mulaw(v); }
    const energy = Math.sqrt(e / n); if (energy < 0.006) { this.silent++; if (this.silent > 3) return; } else this.silent = 0;
    if (this.sending > 4) return; // 밀리면 버려서 지연이 쌓이지 않게
    const d = b64(out), q = ++this.q, slot = this.slot++ % 8; this.sending++; this.tx += d.length + 40;
    set(R(this.base + '/au/' + this.me + '/' + slot), { q, d, r: this.quality.sr, ts: TS() }).catch(() => {}).finally(() => { this.sending--; });
  }
  // ---------- 보내기: 영상 ----------
  async setCamera(track, mirror) { // track: 카메라 또는 화면 공유 트랙 | null
    this.stopVideo(); if (!track) { remove(R(this.base + '/vi/' + this.me)).catch(() => {}); return; }
    this.camTrack = track; this.camVideo = document.createElement('video'); this.camVideo.muted = true; this.camVideo.playsInline = true; this.camVideo.srcObject = new MediaStream([track]); await this.camVideo.play().catch(() => {});
    this.canvas = document.createElement('canvas'); this.restartVideo();
  }
  restartVideo() { clearInterval(this.vTimer); if (!this.camVideo) return; this.vTimer = setInterval(() => this.sendFrame(), Math.round(1000 / (this.screen ? Math.min(3, this.quality.fps) : this.quality.fps))); }
  stopVideo() { clearInterval(this.vTimer); this.vTimer = 0; if (this.camVideo) { this.camVideo.srcObject = null; this.camVideo = null; } }
  sendFrame() {
    const v = this.camVideo; if (!v || this.hold || this.vSending || v.readyState < 2 || !v.videoWidth) return;
    const q = this.quality, sc = this.screen ? 1.6 : 1, W = Math.round(q.w * sc), H = Math.round(W * v.videoHeight / v.videoWidth);
    const c = this.canvas; c.width = W; c.height = H; c.getContext('2d').drawImage(v, 0, 0, W, H);
    const d = c.toDataURL('image/jpeg', q.jq).slice(23); if (d.length > 75000) return;
    this.vSending = true; this.tx += d.length + 40; this.frames++;
    set(R(this.base + '/vi/' + this.me), { d, w: W, h: H, ts: TS() }).catch(() => {}).finally(() => { this.vSending = false; });
  }
  // ---------- 받기 ----------
  addPeer(uid) {
    if (this.peers.has(uid) || uid === this.me) return;
    const g = this.ctx.createGain(); g.connect(this.comp); const P = { gain: g, muted: false, vol: 1, nextT: 0, lastTs: 0, offs: [] }; this.peers.set(uid, P);
    const minTs = now() - 3000; // 방에 들어오기 전의 낡은 조각은 무시
    const onSlot = (s) => { const v = s.val(); if (!v || !v.d || v.ts == null) return; if (v.ts < minTs || v.ts < P.lastTs || (v.ts === P.lastTs && v.q <= (P.lastQ || 0))) return; P.lastTs = v.ts; P.lastQ = v.q; this.play(P, uid, v); };
    P.offs.push(onChildAdded(R(this.base + '/au/' + uid), onSlot, () => {}), onChildChanged(R(this.base + '/au/' + uid), onSlot, () => {}));
    P.offs.push(onValue(R(this.base + '/vi/' + uid), (s) => { const v = s.val(); if (!v) { this.onFrame && this.onFrame(uid, null); return; } if (v.ts < minTs) return; this.rx += (v.d || '').length + 40; this.onFrame && this.onFrame(uid, 'data:image/jpeg;base64,' + v.d, v.w, v.h); }, () => {}));
    P.offs.push(onValue(R(this.base + '/ev/' + uid), (s) => { const v = s.val(); if (!v || v.ts < minTs || v.ts <= (P.evTs || 0)) return; P.evTs = v.ts; this.onEvent && this.onEvent(uid, v); }, () => {}));
    P.offs.push(onValue(R(this.base + '/cap/' + uid), (s) => { const v = s.val(); if (!v || v.ts < minTs || v.ts <= (P.capTs || 0)) return; P.capTs = v.ts; this.onCaption && this.onCaption(uid, v); }, () => {}));
  }
  removePeer(uid) { const P = this.peers.get(uid); if (!P) return; P.offs.forEach((f) => { try { f(); } catch (_) {} }); try { P.gain.disconnect(); } catch (_) {} this.peers.delete(uid); this.onSpeak && this.onSpeak(uid, false); }
  play(P, uid, v) {
    const u = unb64(v.d), n = u.length, ctx = this.ctx; this.rx += v.d.length + 40; this.recvAudioAt = Date.now(); this.lat.push(Math.max(0, now() - v.ts)); if (this.lat.length > 30) this.lat.shift();
    const buf = ctx.createBuffer(1, n, v.r || 16000), ch = buf.getChannelData(0); let e = 0; for (let i = 0; i < n; i++) { const x = MU[u[i]]; ch[i] = x; e += x * x; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(P.gain);
    const t0 = ctx.currentTime, JIT = 0.22; let at = P.nextT; if (at < t0 + 0.05) at = t0 + JIT; else if (at > t0 + 1.2) at = t0 + JIT; // 너무 밀리면 따라잡기
    src.start(at); P.nextT = at + buf.duration;
    const loud = Math.sqrt(e / n) > 0.02; this.onSpeak && this.onSpeak(uid, loud && !P.muted); clearTimeout(P.spk); P.spk = setTimeout(() => this.onSpeak && this.onSpeak(uid, false), buf.duration * 1000 + 450);
  }
  // ---------- 조작 ----------
  applyGain() { const g = this.hold ? 0 : this.volume * (this.speaker ? 1.8 : 1); this.master.gain.setTargetAtTime(g, this.ctx.currentTime, 0.02); }
  setVolume(v) { this.volume = Math.max(0, Math.min(2, v)); this.applyGain(); }
  setSpeaker(on) { this.speaker = !!on; this.applyGain(); }
  setBoost(on) { this.boost = !!on; this.comp.threshold.value = on ? -60 : -50; this.comp.ratio.value = on ? 8 : 1; this.comp.knee.value = on ? 20 : 30; this.comp.attack.value = 0.003; this.comp.release.value = 0.25; }
  replaceMic(stream) { try { this.micSrc.disconnect(); } catch (_) {} this.stream = stream; this.micSrc = this.ctx.createMediaStreamSource(stream); this.micSrc.connect(this.node); this.micSrc.connect(this.recDest); }
  setMuted(m) { this.muted = !!m; }
  setHold(h) { this.hold = !!h; this.applyGain(); if (h) { this.acc = []; this.accLen = 0; } }
  setPeerMuted(uid, m) { const P = this.peers.get(uid); if (P) { P.muted = !!m; P.gain.gain.value = m ? 0 : P.vol; } }
  setPeerVolume(uid, v) { const P = this.peers.get(uid); if (P) { P.vol = v; if (!P.muted) P.gain.gain.value = v; } }
  setQuality(k) { this.quality = QUALITY[k] || QUALITY.std; this.qKey = k; this.restartVideo(); }
  async setSink(id) { if (this.audioEl && this.audioEl.setSinkId) { await this.audioEl.setSinkId(id); return true; } return false; }
  sendEvent(k, v) { return set(R(this.base + '/ev/' + this.me), { k: String(k).slice(0, 12), v: String(v).slice(0, 40), ts: TS() }).catch(() => {}); }
  sendCaption(t, f) { return set(R(this.base + '/cap/' + this.me), { t: String(t).slice(0, 200), f: !!f, ts: TS() }).catch(() => {}); }
  tone(d) { const f = DTMF[d]; if (!f) return; const c = this.ctx, g = c.createGain(); g.gain.value = 0.15; g.connect(this.comp); for (const fr of f) { const o = c.createOscillator(); o.frequency.value = fr; o.connect(g); o.start(); o.stop(c.currentTime + 0.18); } }
  // ---------- 녹음 ----------
  startRecord() {
    if (this.rec) return true; if (!window.MediaRecorder) return false;
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
    this.recChunks = []; this.rec = new MediaRecorder(this.recDest.stream, mime ? { mimeType: mime } : undefined); this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.recChunks.push(e.data); }; this.rec.start(1000); this.recStart = Date.now(); return true;
  }
  stopRecord() { return new Promise((res) => { const r = this.rec; if (!r) return res(null); r.onstop = () => { const blob = new Blob(this.recChunks, { type: r.mimeType || 'audio/webm' }); this.rec = null; this.recChunks = []; res({ blob, ext: /mp4/.test(blob.type) ? 'm4a' : 'webm', sec: (Date.now() - this.recStart) / 1000 }); }; try { r.stop(); } catch (_) { res(null); } }); }
  // ---------- 통계 ----------
  stats() { const tr = this.lat.length ? this.lat.reduce((a, b) => a + b, 0) / this.lat.length : -1; const s = { up: (this.tx - this.txPrev) / 1024, down: (this.rx - this.rxPrev) / 1024, lat: tr < 0 ? 0 : tr + this.quality.chunk * 1000 + 220, transit: tr < 0 ? 0 : tr, peers: this.peers.size, fps: this.frames, since: this.recvAudioAt ? (Date.now() - this.recvAudioAt) / 1000 : -1 }; this.txPrev = this.tx; this.rxPrev = this.rx; this.frames = 0; this.last = s; this.onStats && this.onStats(s); }
  async stop() {
    this.stopped = true; clearInterval(this.tick); this.stopVideo();
    for (const uid of Array.from(this.peers.keys())) this.removePeer(uid);
    try { this.node.disconnect(); this.micSrc.disconnect(); } catch (_) {}
    try { this.audioEl.pause(); this.audioEl.srcObject = null; } catch (_) {}
    const mine = ['au', 'vi', 'ev', 'cap']; await Promise.all(mine.map((k) => remove(R(this.base + '/' + k + '/' + this.me)).catch(() => {})));
    try { await this.ctx.close(); } catch (_) {}
  }
}

'use strict';
const $ = id => document.getElementById(id);
const ST = window.ST;
let D = null, T = null, CFG = KS.get();
const S = { cat: 'ktx', theme: '', gT: 0, gI: -1, endT: 0, chT: 0, chI: 0, leadP: -1, leadV: 45, blocked: false, voiceBusy: 0, vt: 0, p: 0, phase: 'idle', running: false, live: false, el: 0, voiced: false, hold: 0, lang: 0, ver: 'new', plan: [], vtoken: 0, afterDone: false, dep: null, paintId: 0, tv: false, tvT: 0, tvI: 0, barT: 0 };
// 가상 현재시각: 설정의 offset(초)을 더해 "지금" 대신 원하는 시각으로 실제와 같은 속도로 운행 가능
const trainClock = () => { const c = clockNow(); return (T && T.stops[T.stops.length - 1].sec >= 86400 && c < T.stops[0].sec - 3600) ? c + 86400 : c; };
const clockNow = () => (nowSec() + (CFG.live.offset || 0) + 86400) % 86400;
let MAJOR = new Set();
const GEN_MAJOR = new Set(['영등포', '수원', '천안', '조치원', '밀양', '구포', '광주송정', '순천', '원주', '강릉', '포항', '홍성']);   // 일반열차 주요역(고속열차 주요역에 더함)
const URLS = {};   // 보관함 파일 id -> objectURL

// ---------- 유틸 ----------
const pad = n => String(n).padStart(2, '0');
const toSec = h => { const [a, b] = h.split(':').map(Number); return a * 3600 + b * 60; };
const hm = sec => pad(Math.floor(sec / 3600) % 24) + ':' + pad(Math.floor(sec / 60) % 60);
// 자정을 넘기는 열차(예: 마산 23:52 → 진주 00:16)는 시각이 줄어들면 하루를 더해 항상 증가하게 만든다
function normSecs(t) { let off = 0, prev = -1; return t.s.map(([i, h]) => { let v = toSec(h) + off; if (v < prev) { off += 86400; v += 86400; } prev = v; return v; }); }
const nowSec = () => KClock.seconds();   // 인터넷이 되면 서버 시각, 아니면 PC 시각
const en = k => (D.names[k] && D.names[k].en) || k;
const zh = k => (D.names[k] && D.names[k].zh) || k;
const ja = k => (ST[k] && ST[k][2]) || KTXTexts.hangulKana(k);
const sp = k => k.replace(/\(.*\)/, '');
const dayCh = ds => '일월화수목금토'[new Date(ds + 'T00:00:00').getDay()];
function runsOn(t, ds) { const d = t.d || ''; if (!d || d.includes('매일')) return true; if (/^[월화수목금토일]+$/.test(d)) return d.includes(dayCh(ds)); return true; }
const nameIn = (ko, li) => li === 0 ? ko : li === 1 ? en(ko) : li === 2 ? zh(ko) : ja(ko);
const typeKey = t => { t = (t || 'KTX').replace('_', '-'); if (window.KTXLogos && window.KTXLogos.types.includes(t)) return t; return t.includes('산천') ? 'KTX-산천' : t.includes('이음') ? 'KTX-이음' : t.includes('청룡') ? 'KTX-청룡' : 'KTX'; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LEAD = () => CFG.timing.lead, ANN = () => CFG.timing.ann;
function voiceEst(plan, kind) { let t = 0; for (const [key, lang, text] of plan) { const c = actorClip(kind, key); t += c ? clipSec(c) : estSec(text, lang) + 0.6; } return t; }
function leadFor(p) {   // 안내 시작이 도착 N초 전: 설정값과 (음성 시작 + 방송 길이 + 여유) 중 큰 값
  if (S.leadP === p) return S.leadV; const plan = planFor(p); let v = LEAD();
  if (plan.length) v = Math.max(v, Math.ceil(ANN() + voiceEst(plan, kindOf(p)) + 5));
  if (S.live && p > 0) v = Math.min(v, Math.max(LEAD(), T.stops[p].sec - T.stops[p - 1].sec - 5));
  S.leadP = p; S.leadV = v; return v;
}

// ---------- 선택 UI ----------
// 엑셀의 상/하행 표기가 뒤집힌 시트가 있어 서울과의 거리 변화로 다시 판정한다(서울에 가까워지면 상행)
function dirText(d) { const i = KS.dirInfo(d, ST); return `${i.kind} (${i.from}→${i.to}) · ${d.trains.length}편`; }
function fillDirSelect(l, sel) { sel.innerHTML = ''; l.dirs.forEach((d, i) => sel.add(new Option(dirText(d), i))); }
const optList = (d, ds) => d.trains.map((t, i) => ({ t, i })).filter(x => runsOn(x.t, ds)).sort((a, b) => toSec(a.t.s[0][1]) - toSec(b.t.s[0][1]));
const catOf = l => (l && l.cat) || 'ktx';
function buildLineOptions() { const sel = $('selLine'); sel.innerHTML = ''; D.lines.forEach((l, i) => { if (catOf(l) === S.cat) sel.add(new Option(l.name, i)); }); }
function ensureCat(li) { const c = catOf(D.lines[li]); if (c !== S.cat) { S.cat = c; $('selCat').value = c; $('themeRow').hidden = c !== 'gen'; buildLineOptions(); } }
function fillLines() { buildLineOptions(); $('selLine').selectedIndex = 0; fillDirs(); }
function isRunningNow(t) { const ns = normSecs(t), now = clockNow(), nw = (ns[ns.length - 1] >= 86400 && now < ns[0] - 3600) ? now + 86400 : now; return ns[0] <= nw && nw <= ns[ns.length - 1]; }
const todayStr = () => KClock.today();
// 등급을 고르면 지금 운행 중인(시발~종착 시각 사이) 열차가 있으면 바로 실시간으로 운행
function setCat(c, autoLive) {
  S.cat = c; $('selCat').value = c; $('themeRow').hidden = c !== 'gen'; stopAll(); endDeparture(); fillLines(); refreshNear();
  if (autoLive && CFG.live.auto) { const list = nearby().filter(x => x.rank === 0); if (list.length) goLive(list[0]); }
}
function pickTrain() {   // 사용자가 열차를 고른 경우: 지금 운행 시간이면 실시간 운행
  const li = +$('selLine').value, di = +$('selDir').value, ti = +$('selTrain').value, t = D.lines[li] && D.lines[li].dirs[di].trains[ti];
  if (t && CFG.live.auto && $('inDate').value === todayStr() && isRunningNow(t)) goLive({ li, di, ti }); else loadTrain();
}
function fillDirs() {
  const l = D.lines[+$('selLine').value], sel = $('selDir'); sel.innerHTML = '';
  fillDirSelect(l, sel); sel.value = 0; fillTrains();
}
function fillTrains(pick) {
  const d = D.lines[+$('selLine').value].dirs[+$('selDir').value], ds = $('inDate').value, sel = $('selTrain'); sel.innerHTML = '';
  const list = optList(d, ds);
  list.forEach(({ t, i }) => sel.add(new Option(`${ds === todayStr() && isRunningNow(t) ? '[운행 중] ' : ''}${t.s[0][1]} ${t.t.replace('_', '-')} ${t.n}  ${d.stations[t.s[0][0]]}→${d.stations[t.s[t.s.length - 1][0]]}${t.d && t.d !== '매일' ? ' (' + t.d + ')' : ''}`, i)));
  if (!list.length) { sel.add(new Option('해당 요일 운행 열차 없음', -1)); return; }
  sel.value = pick != null ? pick : list[0].i; loadTrain();
}
function loadTrain() {
  const d = D.lines[+$('selLine').value].dirs[+$('selDir').value], t = d.trains[+$('selTrain').value];
  if (!t) return;
  stopAll(); endDeparture();
  const dly = (+CFG.live.delay || 0) * 60;   // 설정에서 직접 입력한 지연(분)을 모든 정차 시각에 반영
  T = { li: +$('selLine').value, di: +$('selDir').value, ti: +$('selTrain').value, no: t.n, type: (catOf(D.lines[+$('selLine').value]) === 'gen' && S.theme) || (t.t || 'KTX').replace('_', '-'), line: D.lines[+$('selLine').value].name, cat: catOf(D.lines[+$('selLine').value]), delay: dly, stops: (() => { const ns = normSecs(t); return t.s.map(([i, arr, dep], k) => ({ ko: d.stations[i], sec: ns[k] + dly, dwell: dep && dep !== arr ? (toSec(dep) - toSec(arr) + 86400) % 86400 : null })); })() };
  const j = $('selJump'); j.innerHTML = ''; T.stops.forEach((s, i) => j.add(new Option(`${s.ko} ${hm(s.sec)}`, i)));
  S.live = false; S.running = false; S.p = 0; S.leadP = -1; S.phase = 'travel'; S.vt = T.stops[0].sec - 200; S.el = 0; S.hold = 0; S.lang = 0; S.afterDone = false;
  KI.set($('btnPlay'), 'play', '재생'); applyGen(); paintLogo(); buildMini(); lastKey = ''; draw(true);
}

// ---------- 안내방송 계획 (나무위키 4차 개정 규칙) ----------
const kindOf = p => p === 0 ? 'origin' : p === T.stops.length - 1 ? 'terminal' : 'mid';
function texts(p) {   // 대본은 texts.js 의 공용 템플릿 사용(음성 팩 생성기와 동일한 문장)
  const r = KTXTexts.build(kindOf(p), T.stops[p].ko, T.stops[T.stops.length - 1].ko, { en, zh, ja }, T.cat === 'gen' ? { gen: true, type: T.type } : undefined);
  return { ...r, tw: r.zh };
}
// [언어키, TTS 언어, 대본, 화면 언어(0 ko,1 en,2 zh,3 ja)]
function planFor(p) {
  const k = kindOf(p), s = T.stops[p].ko, tx = texts(p);
  const all = [['ko', 'ko-KR', tx.ko, 0], ['en', 'en-US', tx.en, 1], ['zh', 'zh-CN', tx.zh, 2], ['ja', 'ja-JP', tx.ja, 3]];   // 한 → 영 → 중(간체) → 일
  if (T.cat === 'gen') {   // 일반열차: 원본은 한국어·영어, 설정에 따라 주요역/모든 역에서 중·일 추가
    const m = CFG.audio.gen.lang; return m === 'all' || (m === 'major' && (k !== 'mid' || MAJOR.has(s) || GEN_MAJOR.has(s))) ? all : all.slice(0, 2);
  }
  if (k === 'mid') {
    if ((s === '서울' || s === '용산') && !(T.stops[0].ko === '행신' || T.stops[T.stops.length - 1].ko === '행신')) return [];
    return (MAJOR.has(s) || CFG.audio.allLangs) ? all : all.slice(0, 2);
  }
  return all;
}
function showLang(i) { if (CFG.screen.langMode === 'stack') i = 0; S.lang = i; paintNames(true); }
function clearLang() { if (S.lang !== 0) { S.lang = 0; paintNames(true); } }

// ---------- 오디오 ----------
const DEFAULT_FILES = { wait: () => CFG.audio.musicVer === 'old' ? 'audio/고속열차_KTX/KTX2_시발역대기_구버전_Kiss_the_Rain.mp3' : 'audio/고속열차_KTX/KTX1_시발역대기_몽금포타령_가야금.mp3', start: () => 'audio/고속열차_KTX/KTX3_시발역출발_Jesu_Joy_of_Mans_Desiring.mp3', mid: () => 'audio/고속열차_KTX/KTX4_정차역_California_Vibes.mp3', term: () => 'audio/고속열차_KTX/KTX5_종착역진입_Same_Road_Same_Reason.mp3', after: () => CFG.audio.musicVer === 'old' ? 'audio/고속열차_KTX/KTX7_종착후_구버전_Happiness.mp3' : 'audio/고속열차_KTX/KTX6_종착후_Happiness.mp3' };
const DEFOK = {};
const DEFAULT_ALL = ['audio/고속열차_KTX/KTX1_시발역대기_몽금포타령_가야금.mp3', 'audio/고속열차_KTX/KTX2_시발역대기_구버전_Kiss_the_Rain.mp3', 'audio/고속열차_KTX/KTX3_시발역출발_Jesu_Joy_of_Mans_Desiring.mp3', 'audio/고속열차_KTX/KTX4_정차역_California_Vibes.mp3', 'audio/고속열차_KTX/KTX5_종착역진입_Same_Road_Same_Reason.mp3', 'audio/고속열차_KTX/KTX6_종착후_Happiness.mp3', 'audio/고속열차_KTX/KTX7_종착후_구버전_Happiness.mp3'];   // 고속열차 기본 음원
let AC = null, master = null, musicNode = null, musicEl = null, voiceEl = null, startTimer = null, fadeTimer = null;
function blocked() { S.blocked = true; KI.set($('statusNote'), 'warn', '브라우저가 소리 재생을 막았습니다. 화면을 한 번 클릭하면 재생됩니다.'); $('drawer').classList.add('open'); }
function ac() { if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.connect(AC.destination); } if (AC.state === 'suspended') AC.resume(); return AC; }
// 일반열차 음악: 시작역 대기(봄 소나기) · 기점 출발 뒤 안전사고 예방(Off to the Beach) · 정차(어린 달 / 구 브란덴부르크) · 종착(날자꾸나 / 구 Let it Be)
const GEN_FILES = { wait: () => 'audio/일반열차/일반1_시발역대기_봄소나기.m4a', start: () => 'audio/일반열차/일반6_출발안전안내_Off_to_the_Beach.m4a', mid: () => CFG.audio.gen.musicVer === 'old' ? 'audio/일반열차/일반3_정차역_구버전_브란덴부르크협주곡4번.m4a' : 'audio/일반열차/일반2_정차역_어린달.m4a', term: () => CFG.audio.gen.musicVer === 'old' ? 'audio/일반열차/일반5_종착역진입_구버전_Let_it_Be_가야금.m4a' : 'audio/일반열차/일반4_종착역진입_날자꾸나.m4a' };
const isGen = () => !!(T && T.cat === 'gen');
const slotChoice = slot => (isGen() ? CFG.audio.gen.music : CFG.audio.music)[slot];
const defFile = slot => (isGen() ? GEN_FILES : DEFAULT_FILES)[slot]();
function musicSrc(slot) { const f = musicFile(slot); return f && f.startsWith('audio/') ? WebMusic.url(f) : f; }
function musicFile(slot) { const c = slotChoice(slot); if (c && c !== 'default') { const b = KS.builtin(c); if (b) return b.file; if (URLS[c]) return URLS[c]; } const f = defFile(slot); return DEFOK[f] || isGen() ? f : null; }
const SC = { wait: [0, 2, 4, 7, 9, 12, 9, 7, 4, 2], start: [0, 4, 7, 12, 11, 7, 4, 7, 9, 12], mid: [0, 4, 6, 7, 11, 12, 11, 7, 6, 4], term: [0, 3, 7, 10, 12, 10, 7, 3, 5, 8], after: [0, 4, 7, 9, 12, 9, 7, 4] };
const BS = { wait: 261.63, start: 196, mid: 349.23, term: 220, after: 293.66 };
function synth(slot) {
  const c = ac(), mg = c.createGain(); mg.gain.value = 0.0001; mg.gain.linearRampToValueAtTime(.5, c.currentTime + 1.5);
  const dl = c.createDelay(); dl.delayTime.value = .31; const fb = c.createGain(); fb.gain.value = .38; dl.connect(fb); fb.connect(dl);
  mg.connect(master); mg.connect(dl); dl.connect(master);
  const sc = SC[slot], f0 = BS[slot], nodes = []; let t = c.currentTime + .1;
  for (let i = 0; i < 70; i++) { const f = f0 * Math.pow(2, sc[i % sc.length] / 12); [[f, 'sine', .5], [f * 2, 'triangle', .12]].forEach(([fr, ty, g]) => { const o = c.createOscillator(), e = c.createGain(); o.type = ty; o.frequency.value = fr; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + .04); e.gain.exponentialRampToValueAtTime(.0008, t + 1.6); o.connect(e); e.connect(mg); o.start(t); o.stop(t + 1.7); nodes.push(o); }); t += slot === 'start' ? .42 : .6; }
  return { mg, nodes };
}
const OFFS = {};   // audio/offsets.json : 파일별 앞쪽 무음/약한 도입부 길이(초)
let maxTimer = null;
function introOffset(slot) {
  if (!CFG.audio.trimIntro) return 0; const c = slotChoice(slot);
  if (c && c !== 'default') { const f = CFG.audio.lib.find(x => x.id === c); return (f && f.off) || 0; }
  return OFFS[defFile(slot).split('/').pop()] || 0;
}
function rampVolume(el, to, sec) { const t0 = performance.now(), v0 = el.volume, iv = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / (sec * 1000)); try { el.volume = v0 + (to - v0) * k; } catch (e) { } if (k >= 1 || musicEl !== el) clearInterval(iv); }, 50); }
function startMusic(slot) {
  releaseMusic(1.2); const src = musicSrc(slot), vol = CFG.audio.musicVol, off = introOffset(slot), fadeSec = Math.max(0.5, CFG.audio.fadeSec);
  let maxSec = (CFG.audio.maxSec && CFG.audio.maxSec[slot]) || 0; const cap = +CFG.audio.maxAll || 0;
  if (cap > 0 && slot !== 'after') maxSec = maxSec > 0 ? Math.min(maxSec, cap) : cap;   // 전체 재생 제한: 다음 역까지 음악이 이어지지 않도록
  if (src) {
    const el = new Audio(src); musicEl = el; el.volume = 0;
    const go = () => { if (musicEl !== el) return; if (off > 0) el.currentTime = off; el.play().catch(blocked); rampVolume(el, vol, Math.max(0.1, CFG.audio.introFade || 0.5)); };
    if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true });
  } else musicNode = synth(slot);
  if (maxSec > 0) maxTimer = setTimeout(() => fadeOutMusic(fadeSec), Math.max(1, maxSec - fadeSec) * 1000);   // 일정 시간 뒤 자동 페이드아웃(다음 음악이 나올 때까지 계속 틀지 않음)
}
function fadeOutMusic(sec) {
  if (musicNode) { const m = musicNode; try { m.mg.gain.setTargetAtTime(0, AC.currentTime, sec / 3); } catch (e) { } setTimeout(() => { if (musicNode === m) stopMusic(); }, sec * 1000 + 300); return; }
  const el = musicEl; if (!el) return; clearInterval(fadeTimer); const v0 = el.volume, t0 = performance.now();
  fadeTimer = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / (sec * 1000)); try { el.volume = Math.max(0, v0 * (1 - k)); } catch (e) { } if (k >= 1) { clearInterval(fadeTimer); if (musicEl === el) stopMusic(); } }, 80);
}
function duck(on) { if (musicEl) musicEl.volume = CFG.audio.musicVol * (on ? CFG.audio.duck : 1); if (musicNode) musicNode.mg.gain.setTargetAtTime(on ? .1 : .5, AC.currentTime, .4); }
const fading = new Set();   // 페이드아웃 중인 이전 음악
function releaseMusic(sec) {   // 현재 음악을 뚝 끊지 않고 서서히 줄이며 놓아줌(다음 음악과 자연스럽게 겹침)
  clearInterval(fadeTimer); clearTimeout(maxTimer);
  if (musicNode) stopMusic();
  const el = musicEl; if (!el) return; musicEl = null; fading.add(el); const v0 = el.volume, t0 = performance.now();
  const iv = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / (sec * 1000)); try { el.volume = Math.max(0, v0 * (1 - k)); } catch (e) { } if (k >= 1 || !fading.has(el)) { clearInterval(iv); el.pause(); fading.delete(el); } }, 60);
}
function stopMusic() {
  clearInterval(fadeTimer); clearTimeout(maxTimer); fading.forEach(el => el.pause()); fading.clear();
  if (musicEl) { musicEl.pause(); musicEl = null; }
  if (musicNode) { const m = musicNode; musicNode = null; try { m.mg.gain.setTargetAtTime(0, AC.currentTime, .15); } catch (e) { } setTimeout(() => m.nodes.forEach(o => { try { o.stop() } catch (e) { } }), 600); }
}
function stopVoice() { S.vtoken++; S.voiceBusy = 0; if (voiceEl) { voiceEl.pause(); voiceEl = null; } if (window.speechSynthesis) speechSynthesis.cancel(); }
function stopAll() { stopMusic(); clearTimeout(startTimer); stopVoice(); S.paintId++; S.afterDone = false; }
const MALE_VOICE = /injoon|인준|hyunsu|현수|bongjin|봉진|gookmin|국민|(^|[^e])male|남성/i;
function pickVoice(lang, male) {
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : []; const L = lang.toLowerCase();
  let c = vs.filter(v => v.lang.replace('_', '-').toLowerCase() === L); if (!c.length) c = vs.filter(v => v.lang.toLowerCase().startsWith(L.slice(0, 2)));
  const score = v => (male && MALE_VOICE.test(v.name) ? 100 : 0) + (/natural/i.test(v.name) ? 8 : 0) + (/online/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
  return c.sort((a, b) => score(b) - score(a))[0];
}
// 음성 팩(data/voicepack): "언어|문장" -> [파일, 길이(초)]. 있으면 온라인/브라우저 음성 대신 이 파일로 재생(오프라인 가능)
let VOICEPACK = {};
async function loadVoicePack() { try { const r = await fetch('data/voicepack/manifest.json', { cache: 'no-cache' }); if (r.ok) VOICEPACK = await r.json(); } catch (e) { VOICEPACK = {}; } }
const ktxFemale = lang => lang === 'ko-KR' && !isGen() && CFG.audio.ktxKoVoice === 'female';
const ktxKey = lang => lang !== 'ko-KR' || isGen() ? lang : ktxFemale(lang) ? 'ko-KR-F' : 'ko-KR-M-' + CFG.audio.ktxKoVoice;   // 고속열차 한국어는 고른 목소리의 음성 팩
const packOf = (text, lang) => CFG.audio.engine === 'browser' ? null : VOICEPACK[ktxKey(lang) + '|' + text];
// 상황별 성우 파일을 쓸 수 있는지(설정의 음성 방식에 따름)
function actorClip(kind, lang) { const e = CFG.audio.engine; if (e === 'pack' || e === 'browser' || (isGen() && !CFG.audio.gen.useActor)) return null; const c = KS.actorClip(CFG.audio, kind, lang); return c && URLS[c.id] ? { ...c, url: URLS[c.id] } : null; }
const DUR = {};   // 보관함 파일 길이(초)
const clipSec = c => c.end ? c.end - c.start : Math.max(0, (DUR[c.id] || 8) - c.start);
// 성우 음원 한 구간(또는 파일 끝까지) 재생
async function playClip(c, tok) {
  const el = new Audio(c.url); voiceEl = el; el.currentTime = c.start; let done = false;
  el.onended = el.onerror = () => { done = true; };
  try { await el.play(); } catch (e) { blocked(); return; }
  const t0 = Date.now(), max = (clipSec(c) + (c.end ? 0 : 600)) * 1000;
  while (!done && tok === S.vtoken && Date.now() - t0 < max) await sleep(80, tok);
  el.pause();
}
   // 음성 팩이 만들어지는 동안에도 새 파일을 바로 사용
function playPackFile(file, tok) {
  return new Promise(ok => {
    const el = new Audio('data/voicepack/' + file); voiceEl = el; let done = false, iv = null;
    const fin = () => { if (!done) { done = true; clearInterval(iv); ok(); } };
    el.onended = fin; el.onerror = fin; iv = setInterval(() => { if (tok !== S.vtoken) { el.pause(); fin(); } }, 80);
    el.play().catch(() => { blocked(); fin(); });
  });
}
const CPS = { 'ko-KR': 6.0, 'en-US': 13, 'zh-CN': 4.2, 'zh-TW': 4.2, 'ja-JP': 7.0 };   // 초당 글자 수(대략)
const estSec = (text, lang) => (packOf(text, lang) ? packOf(text, lang)[1] : 0) || text.length / (CPS[lang] || 7) / Math.max(0.5, CFG.audio.ttsRate || 1);
async function speakTTS(text, lang, tok) {
  const pk = packOf(text, lang); if (pk) { await playPackFile(pk[0], tok); return; }   // 로컬 음성 팩 우선
  const male = lang === 'ko-KR' && !isGen() && !ktxFemale(lang);   // 고속열차 한국어 안내만 남성 음성(설정에서 여성 선택 가능)
  const v = window.speechSynthesis ? pickVoice(lang, male) : null, t0 = Date.now();
  if (!v) { await sleep(estSec(text, lang) * 1000 + 400, tok); return; }   // 이 언어 음성이 없으면 자막만 충분히 보여 준 뒤 다음으로
  const parts = text.split(/(?<=[.!?。！？])\s*/).filter(Boolean);   // 문장 단위로 나눠 읽어 중간 끊김 방지
  for (const part of parts) {
    if (tok !== S.vtoken) return;
    await new Promise(ok => {
      const u = new SpeechSynthesisUtterance(part); u.lang = lang; u.rate = CFG.audio.ttsRate; u.voice = v;   // 남성 음성이 없는 브라우저는 그대로 읽음(음높이를 낮추면 기계음이 됨)
      let done = false, ka = null, to = null; const fin = () => { if (!done) { done = true; clearInterval(ka); clearTimeout(to); ok(); } };
      u.onend = fin; u.onerror = fin; to = setTimeout(fin, estSec(part, lang) * 2000 + 5000);
      if (/google/i.test(v.name)) ka = setInterval(() => { if (speechSynthesis.speaking) { speechSynthesis.pause(); speechSynthesis.resume(); } }, 9000);   // Google 음성의 15초 끊김 우회
      speechSynthesis.speak(u);
    });
    if (tok === S.vtoken) await sleep(160, tok);
  }
  const left = estSec(text, lang) * 1000 * 0.8 - (Date.now() - t0); if (left > 0) await sleep(left, tok);   // 이벤트가 너무 빨리 끝나도 읽을 시간 확보
}
// 중간에 취소(토큰 변경)되면 즉시 깨어나는 대기
const sleep = (ms, tok) => new Promise(r => { const t0 = Date.now(), iv = setInterval(() => { if (tok !== S.vtoken || Date.now() - t0 >= ms) { clearInterval(iv); r(); } }, 60); });
// 성우 파일(구간 지정) 또는 TTS 로 5개 언어를 순서대로 재생. 토큰이 바뀌면(열차·설정 변경 등) 즉시 중단되어 소리·화면이 겹치지 않음
async function playVoice(p) { try { await playVoiceInner(p); } catch (e) { console.error(e); S.voiceBusy = 0; duck(false); } }
async function playVoiceInner(p) {
  const plan = S.plan, kind = kindOf(p), tok = ++S.vtoken; if (!plan.length) return;
  S.voiceBusy = tok;
  if (voiceEl) { voiceEl.pause(); voiceEl = null; } if (window.speechSynthesis) speechSynthesis.cancel();
  duck(true);
  for (const [key, lang, text, disp] of plan) {
    if (tok !== S.vtoken) return; showLang(disp);
    const c = actorClip(kind, key);
    if (c) await playClip(c, tok); else await speakTTS(text, lang, tok);
  }
  if (tok !== S.vtoken) return; await sleep(500, tok); if (tok !== S.vtoken) return;
  S.voiceBusy = 0; showLang(0); duck(false);
  if (kind === 'terminal') startAfter();   // 종착 안내방송이 끝나면 Happiness(6번)
}
function startAfter() { if (S.afterDone) return; S.afterDone = true; if (isGen()) return; startMusic('after'); }   // 일반열차는 종착 음악을 그대로 이어 들려줌   // 종착 안내 후 음악(Happiness): 설정한 시간 뒤 자동 페이드아웃
function onAnnounce() {
  S.plan = planFor(S.p); S.afterDone = false; if (!S.plan.length) return;
  const k = kindOf(S.p); startMusic(k === 'origin' ? 'wait' : k === 'terminal' ? 'term' : 'mid');
}
function onVoice() { if (S.plan.length) playVoice(S.p); }
function onArrive() {
  if (kindOf(S.p) !== 'terminal') return;
  if (!S.voiceBusy) { startAfter(); return; }   // 방송이 아직 나오는 중이면 끝난 뒤에 시작(playVoice 끝에서). 너무 오래 걸리면 8초 뒤 강제로 시작
  const tok = S.voiceBusy; setTimeout(() => { if (S.voiceBusy === tok && !S.afterDone) { stopVoice(); duck(false); startAfter(); } }, 8000);
}
function onDepart() {
  const wasOrigin = S.p === 1;
  stopVoice(); clearLang(); releaseMusic(Math.min(3, CFG.audio.fadeSec || 3)); clearTimeout(startTimer);   // 출발하면 정차 음악은 서서히 꺼짐
  if (wasOrigin) { startMusic('start'); startDeparture(); }
}
function onEnd() { stopVoice(); clearLang(); if (kindOf(S.p) === 'terminal') startAfter(); }   // 종착 후 음악(Happiness)은 끝까지 재생

// ---------- 지도 (설정 가능) ----------
const X = lon => (lon - 126.1) * 80, Y = lat => (38.1 - lat) * 100;
const pos = ko => { const s = ST[ko]; return s ? [X(s[0]), Y(s[1])] : [0, 0]; };
let TRACKS = {};   // data/tracks.json(선택): {"A>B":[[경도,위도],...]} 가 있으면 그 선로 좌표를 우선 사용
let LINES = { seg: {}, net: [] };   // data/lines.json: 구간별 실제 선로 이름(OpenStreetMap)과 배경 노선망
async function loadTracks() { try { const r = await fetch('data/tracks.json'); if (r.ok) TRACKS = await r.json(); } catch (e) { TRACKS = {}; } try { const r = await fetch('data/lines.json'); const j = r.ok ? await r.json() : {}; if (j.net) LINES = j; } catch (e) { } }
const LINE_COLORS = { '경부고속선': '#4c8dff', '경부선': '#5ad1ff', '호남고속선': '#22c55e', '호남선': '#a3e635', '수서평택고속선': '#f472b6', '전라선': '#b46cff', '경전선': '#14c8b0', '동해선': '#ff9f43', '중앙선': '#f2c20c', '경강선': '#ff5470', '장항선': '#ff8fa3', '충북선': '#f97316', '영동선': '#8b93ff', '태백선': '#d59bff', '경북선': '#c0d860', '서해선': '#3ee6d0', '목포보성선': '#6ee7a0', '중부내륙선': '#b8c4d8', '경원선': '#4ade80', '경의선': '#c4b5fd', '교외선': '#fca5a5', '용산선': '#e879f9', '망우선': '#fb7185', '가야선': '#a78bfa', '부전선': '#f9a8d4', '미전선': '#fde047', '영일만항선': '#2dd4bf', '평택선': '#facc15', '삼척선': '#818cf8', '광주선': '#86efac', '대구선': '#ffd166' };
const colorOf = n => LINE_COLORS[n] || '#9aa7c7';
// 선로 좌표 조회: 일반열차는 일반선 우선 경로(g:)를, 고속열차는 고속선 우선 경로를 사용. 반대 방향은 뒤집어 사용
function trackOf(a, b) {
  const g = T && T.cat === 'gen' ? 'g:' : '';
  for (const [k, rev] of [[g + a + '>' + b, false], [g + b + '>' + a, true], [a + '>' + b, false], [b + '>' + a, true], ['g:' + a + '>' + b, false], ['g:' + b + '>' + a, true]]) {
    const p = TRACKS[k]; if (!p) continue;
    let from = 0; let parts = (LINES.seg[k] || [[p.length - 1, '']]).map(([to, n]) => { const x = { n, pts: p.slice(from, to + 1) }; from = to; return x; });
    if (rev) parts = parts.reverse().map(x => ({ n: x.n, pts: x.pts.slice().reverse() }));
    return { pts: rev ? p.slice().reverse() : p, parts };
  }
  return null;
}
const geoKm = p => { let L = 0; for (let i = 1; i < p.length; i++) L += haversine(p[i - 1], p[i]); return L; };
function wayOf(spine, u, v) { const W = (window.WAYPOINTS || {})[spine] || {}; return W[u + '>' + v] || (W[v + '>' + u] ? W[v + '>' + u].slice().reverse() : []); }
// 두 역 사이 경로: OpenStreetMap 실선로(노선 이름별 조각 포함), 없으면 간선 순서를 따른 약식 경로(노선 미분류)
function pathBetween(a, b) {
  const tr = trackOf(a, b);
  if (tr) {
    const parts = tr.parts.map(x => ({ n: x.n, km: geoKm(x.pts), pts: x.pts.map(([lo, la]) => [X(lo), Y(la)]) }));
    return { pts: tr.pts.map(([lo, la]) => [X(lo), Y(la)]), parts };
  }
  let best = null;
  for (const [name, sp_] of Object.entries(window.SPINES)) { const q = sp_.s, i = q.indexOf(a), j = q.indexOf(b); if (i < 0 || j < 0 || i === j) continue; const d = Math.abs(i - j); if (!best || d < best.d) best = { name, i, j, d }; }
  let pts = [pos(a), pos(b)];
  if (best) { const q = window.SPINES[best.name].s, step = best.j > best.i ? 1 : -1, names = []; for (let k = best.i; k !== best.j + step; k += step) names.push(q[k]); pts = []; names.forEach((n, k) => { if (k) wayOf(best.name, names[k - 1], n).forEach(([lo, la]) => pts.push([X(lo), Y(la)])); pts.push(pos(n)); }); }
  return { pts, parts: [{ n: '', km: 0, pts }] };
}
const plen = p => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; };
function pointAt(p, f) {
  const L = plen(p) * Math.min(1, Math.max(0, f)); let acc = 0;
  for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (acc + d >= L || i === p.length - 1) { const k = d ? Math.min(1, (L - acc) / d) : 0; return { pt: [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k], idx: i }; } acc += d; }
  return { pt: p[p.length - 1], idx: p.length - 1 };
}
// 이 열차가 실제로 지나는 노선(짧게 스치는 시내 구간·연결선도 모두 표시)
function routeLines(stops) { const km = new Map(); stops.forEach((s, i) => { if (!i) return; pathBetween(stops[i - 1].ko, s.ko).parts.forEach(x => { if (x.n) km.set(x.n, (km.get(x.n) || 0) + x.km); }); }); return [...km].filter(([, v]) => v >= 0.5).map(([n]) => n); }
const lineLabel = n => n === '경강선' ? '경강선(강릉선)' : n;
function MapView(svg, w, h, stops, o) {
  const id = 'm' + Math.random().toString(36).slice(2, 6), dark = o.theme !== 'light';
  const segs = stops.map((s, i) => i ? pathBetween(stops[i - 1].ko, s.ko) : { pts: [pos(s.ko)], parts: [] }), all = segs.flatMap(g => g.pts), pts = stops.map(s => pos(s.ko));
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; all.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  const pad = o.pad, vw = Math.max(x1 - x0 + pad * 2, (y1 - y0 + pad * 2) * w / h, 150), vh = vw * h / w, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, u = vw / w;
  svg.setAttribute('viewBox', `${cx - vw / 2} ${cy - vh / 2} ${vw} ${vh}`);
  const P = a => a.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
  const C = dark ? { bg: '#0b1f55', land: '#ffffff12', landS: '#ffffff30', dot: '#fff', dotO: .5, txt: '#fff', halo: '#0a1d52', stop: '#0d2a6b', stopS: '#fff', lg: '#0a1d52e6' } : { bg: '#eef2fb', land: '#dfe6f5', landS: '#b3bfdc', dot: '#6b7a99', dotO: .6, txt: '#14203f', halo: '#fff', stop: '#fff', stopS: '#0d2a6b', lg: '#ffffffe6' };
  let h_ = `<defs><filter id="${id}g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${3 * u}"/></filter></defs><rect x="${cx - vw / 2}" y="${cy - vh / 2}" width="${vw}" height="${vh}" fill="${C.bg}"/>`;
  if (o.outline) h_ += `<polygon points="${P(window.OUTLINE.map(([lo, la]) => [X(lo), Y(la)]))}" fill="${C.land}" stroke="${C.landS}" stroke-width="${1.4 * u}"/>`;
  if (o.spines && LINES.net.length) LINES.net.forEach(([n, p]) => { h_ += `<polyline points="${P(p.map(([lo, la]) => [X(lo), Y(la)]))}" fill="none" stroke="${colorOf(n)}" stroke-opacity="${o.spineOpacity}" stroke-width="${2.4 * u}" stroke-linecap="round" stroke-linejoin="round"/>`; });
  else if (o.spines) Object.values(window.SPINES).forEach(q => { h_ += `<polyline points="${P(q.s.map(pos))}" fill="none" stroke="${q.c}" stroke-opacity="${o.spineOpacity}" stroke-width="${3 * u}" stroke-linecap="round" stroke-linejoin="round"/>`; });
  if (o.bgStations) Object.keys(ST).forEach(k => { const [x, y] = pos(k); h_ += `<circle cx="${x}" cy="${y}" r="${2.3 * u}" fill="${C.dot}" fill-opacity="${C.dotO}"/>`; });
  const rw = o.routeWidth * u, cap = o.rounded ? 'round' : 'butt', byLine = o.routeColorMode === 'line', style = o.trackStyle || 'solid';
  const dash = style === 'dashed' ? ` stroke-dasharray="${16 * u} ${10 * u}"` : '';
  if (o.glow) h_ += `<polyline points="${P(all)}" fill="none" stroke="${o.markerColor}" stroke-opacity="${byLine ? .22 : .5}" stroke-width="${rw * 2}" stroke-linecap="${cap}" stroke-linejoin="round" filter="url(#${id}g)"/>`;
  const draw1 = (pp, col) => `<polyline points="${P(pp)}" fill="none" stroke="${col}" stroke-width="${style === 'rail' ? rw * 1.7 : rw}" stroke-linecap="${cap}" stroke-linejoin="round"${dash}/>` + (style === 'rail' ? `<polyline points="${P(pp)}" fill="none" stroke="${C.bg}" stroke-width="${rw * .7}" stroke-dasharray="${9 * u} ${9 * u}" stroke-linejoin="round"/>` : '');
  if (byLine) segs.forEach(g => g.parts.forEach(x => { if (x.pts.length > 1) h_ += draw1(x.pts, x.n ? colorOf(x.n) : o.routeColor); })); else h_ += draw1(all, o.routeColor);
  const passedFixed = o.passedColor.toLowerCase() === '#ffffff' ? '#6f84c4' : o.passedColor;
  h_ += `<polyline id="${id}p" points="" fill="none" stroke="${byLine ? o.passedColor : passedFixed}" stroke-width="${byLine ? rw * .3 : rw}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
  // 노선 이름(선 위에 직접 표기)
  const used = routeLines(stops), all_ = segs.flatMap(g => g.parts), longest = n => all_.filter(x => x.n === n).sort((a, b) => b.km - a.km)[0];
  const names = o.lineNames === 'all' ? [...new Set(LINES.net.map(x => x[0]))] : o.lineNames === 'route' ? used : [];
  names.forEach(n => { const own = longest(n), other = !own && LINES.net.filter(x => x[0] === n).sort((a, b) => b[1].length - a[1].length)[0], q = own ? own.pts : other && other[1].map(([lo, la]) => [X(lo), Y(la)]); if (!q) return; const mp = pointAt(q, .5).pt; if (mp[0] < cx - vw / 2 || mp[0] > cx + vw / 2 || mp[1] < cy - vh / 2 || mp[1] > cy + vh / 2) return; h_ += `<text class="ln" data-x="${mp[0]}" data-y="${mp[1]}" x="${mp[0] + 6 * u}" y="${mp[1] - 6 * u}" font-size="${12 * u}" font-weight="900" fill="${colorOf(n)}" stroke="${C.halo}" stroke-width="${3 * u}" paint-order="stroke" opacity=".95">${esc(lineLabel(n))}</text>`; });
  pts.forEach(([x, y]) => { h_ += `<circle cx="${x}" cy="${y}" r="${rw * .95}" fill="${C.stop}" stroke="${C.stopS}" stroke-width="${rw * .45}"/>`; });
  if (o.labels !== 'none') pts.forEach(([x, y], i) => {
    const right = x > cx + vw * .18, lab = o.showTimes ? `${stops[i].ko} ${hm(stops[i].sec)}` : stops[i].ko;
    h_ += `<text data-i="${i}" x="${x + (right ? -9 : 9) * u}" y="${y - 7 * u}" font-size="${o.labelSize * u}" font-weight="700" fill="${C.txt}" text-anchor="${right ? 'end' : 'start'}" stroke="${C.halo}" stroke-width="${3.6 * u}" paint-order="stroke" stroke-linejoin="round" opacity="${o.labels === 'all' ? 1 : 0}">${esc(lab)}</text>`;
  });
  if (o.legend && used.length) {   // 범례: 이 열차가 지나는 노선 이름과 색
    const lh = 19 * u, lw = 150 * u, bh = lh * used.length + 12 * u, L = cx - vw / 2 + 10 * u, R_ = cx + vw / 2 - 10 * u - lw, Tp = cy - vh / 2 + 10 * u, Bt = cy + vh / 2 - 10 * u - bh;
    const inside = (p, x, y) => p[0] > x - 8 * u && p[0] < x + lw + 8 * u && p[1] > y - 8 * u && p[1] < y + bh + 8 * u;
    const cost = ([x, y]) => all.filter(p => inside(p, x, y)).length + pts.filter(p => inside(p, x, y)).length * 50;
    const [bx, by] = [[L, Bt], [L, Tp], [R_, Tp], [R_, Bt - 18 * u]].sort((a, b) => cost(a) - cost(b))[0];
    h_ += `<rect class="lgd" x="${bx}" y="${by}" width="${lw}" height="${lh * used.length + 12 * u}" rx="${8 * u}" fill="${C.lg}"/>`;
    used.forEach((n, i) => { const yy = by + 6 * u + lh * i + lh / 2; h_ += `<line x1="${bx + 10 * u}" y1="${yy}" x2="${bx + 32 * u}" y2="${yy}" stroke="${colorOf(n)}" stroke-width="${4 * u}" stroke-linecap="round"/><text x="${bx + 40 * u}" y="${yy + 4.5 * u}" font-size="${13 * u}" font-weight="700" fill="${C.txt}">${esc(lineLabel(n))}</text>`; });
  }
  if (Object.keys(TRACKS).length) h_ += `<text x="${cx + vw / 2 - 16 * u}" y="${cy + vh / 2 - 9 * u}" font-size="${10 * u}" text-anchor="end" fill="${C.txt}" fill-opacity=".6">© OpenStreetMap contributors</text>`;
  h_ += `<g id="${id}m"><circle r="${18 * u}" fill="${o.markerColor}" opacity=".35"><animate attributeName="r" values="${9 * u};${26 * u};${9 * u}" dur="1.6s" repeatCount="indefinite"/></circle><circle r="${9 * u}" fill="${o.markerColor}" stroke="#fff" stroke-width="${3 * u}"/></g>`;
  svg.innerHTML = h_;
  const mk = svg.querySelector('#' + id + 'm'), ps = svg.querySelector('#' + id + 'p');
  // 보이는 역 이름이 서로(또는 범례와) 겹치지 않게 네 방향 중 빈 곳에 놓고, 자리가 없으면 숨김
  const declutter = cur => {
    if (!svg.querySelector('#' + id + 'm')) return;   // 그새 다시 그려진 지도
    const view = { x0: cx - vw / 2, x1: cx + vw / 2, y0: cy - vh / 2, y1: cy + vh / 2 }, taken = [], lg = svg.querySelector('rect.lgd');
    if (lg) taken.push(lg.getBBox());
    pts.forEach(([x, y]) => taken.push({ x: x - 6 * u, y: y - 6 * u, width: 12 * u, height: 12 * u }));
    const rank = i => i === cur ? 0 : i === pts.length - 1 ? 1 : i === 0 ? 2 : i === cur - 1 ? 3 : 4;
    [...svg.querySelectorAll('text[data-i]')].filter(t => t.getAttribute('opacity') !== '0').sort((a, b) => rank(+a.dataset.i) - rank(+b.dataset.i)).forEach(t => {
      const [x, y] = pts[+t.dataset.i], first = x > cx + vw * .18 ? 'end' : 'start', other = first === 'end' ? 'start' : 'end';
      const ok = [[first, -9], [other, -9], [first, 19], [other, 19], [first, -26], [other, 34]].some(([anchor, dy]) => {
        t.setAttribute('text-anchor', anchor); t.setAttribute('x', x + (anchor === 'end' ? -10 : 10) * u); t.setAttribute('y', y + dy * u);
        const q = t.getBBox(); if (!q.width) return true;
        if (q.x < view.x0 || q.x + q.width > view.x1 || q.y < view.y0 || q.y + q.height > view.y1) return false;
        if (taken.some(o2 => q.x < o2.x + o2.width && q.x + q.width > o2.x && q.y < o2.y + o2.height && q.y + q.height > o2.y)) return false;
        taken.push(q); return true;
      });
      if (!ok) t.setAttribute('opacity', 0);
    });
    // 노선 이름도 역 이름·서로와 겹치지 않는 자리로 옮김(자리가 없으면 숨기고 범례로 확인)
    svg.querySelectorAll('text.ln').forEach(t => {
      const x = +t.dataset.x, y = +t.dataset.y;
      const ok = [['start', 7, -7], ['end', -7, -7], ['start', 7, 17], ['end', -7, 17], ['middle', 0, -22], ['middle', 0, 30], ['start', 26, 5], ['end', -26, 5]].some(([anchor, dx, dy]) => {
        t.setAttribute('opacity', .95); t.setAttribute('text-anchor', anchor); t.setAttribute('x', x + dx * u); t.setAttribute('y', y + dy * u);
        const q = t.getBBox(); if (!q.width) return true;
        if (q.x < view.x0 || q.x + q.width > view.x1 || q.y < view.y0 || q.y + q.height > view.y1) return false;
        if (taken.some(o2 => q.x < o2.x + o2.width && q.x + q.width > o2.x && q.y < o2.y + o2.height && q.y + q.height > o2.y)) return false;
        taken.push(q); return true;
      });
      if (!ok) t.setAttribute('opacity', 0);
    });
  };
  return {
    // seg: 다음 정차역 인덱스, f: 0~1 (실제 경로 길이 기준으로 진행)
    at(seg, f) {
      let cur = segs[0].pts[0], passed = [];
      if (seg >= 1) { const g = segs[Math.min(seg, segs.length - 1)], r = pointAt(g.pts, f); cur = r.pt; passed = [segs[0].pts[0]]; for (let k = 1; k < seg; k++) passed.push(...segs[k].pts); passed.push(...g.pts.slice(0, r.idx), r.pt); }
      ps.setAttribute('points', passed.map(q => q.join(',')).join(' ')); mk.setAttribute('transform', `translate(${cur[0]},${cur[1]})`);
    },
    labels(cur, reached) {
      svg.querySelectorAll('text[data-i]').forEach(t => { const i = +t.dataset.i, key = i === 0 || i === pts.length - 1 || i === cur || i === cur - 1; t.setAttribute('opacity', o.labels === 'all' ? 1 : (reached != null ? (i <= reached || i === pts.length - 1 ? 1 : 0) : (key ? 1 : 0))); });
      requestAnimationFrame(() => declutter(cur));
    }
  };
}
let mini = null;
function buildMini() {
  const m = CFG.map, box = $('mapPanel'); if (!T || m.panel === 'off' || m.panel === 'depart') { box.style.display = 'none'; mini = null; $('stage').classList.remove('map-left', 'map-right', 'map-bottom'); return; }
  const sz = m.size, h = Math.round(sz * 1.05), st = $('stage').classList; $('stage').style.setProperty('--mapW', sz + 'px'); st.toggle('map-left', /l$/.test(m.panel)); st.toggle('map-right', /r$/.test(m.panel)); st.toggle('map-bottom', /^b/.test(m.panel)); box.style.cssText = 'display:block;width:' + sz + 'px;height:' + h + 'px;' + ({ tl: 'left:30px;top:30px', tr: 'right:540px;top:30px', bl: 'left:30px;bottom:30px', br: 'right:540px;bottom:30px' }[m.panel] || 'left:30px;top:30px') + (m.rounded ? '' : ';border-radius:0');
  mini = MapView($('miniMap'), sz, h, T.stops, m); mini.labels(S.p); updateMini();
}
function updateMini() { if (!mini) return; const m = motion(); mini.at(S.p, m); }

// ---------- 출발 애니메이션 + 안전요령 ----------
let depMap = null;
function startDeparture() {
  const c = CFG.depart; if (!c.enabled || !T || T.cat === 'gen') return;   // 일반열차 화면에는 출발 그래픽 없음
  const dest = T.stops[T.stops.length - 1], org = T.stops[0], tot = dest.sec - org.sec;
  S.dep = { el: 0, dur: c.duration, idx: -1, slide: -1 }; S.hold = Math.max(S.hold, c.duration + 1);
  $('depTitle').textContent = `${T.type} ${T.no}열차 · ${sp(dest.ko)}행`;
  $('depSub').textContent = `${sp(org.ko)} ${hm(org.sec)} 출발  →  ${sp(dest.ko)} ${hm(dest.sec)} 도착 (${Math.floor(tot / 3600)}시간 ${Math.round(tot / 60) % 60}분 소요 · 정차 ${T.stops.length - 2}개 역)`;
  $('depLines').textContent = routeLines(T.stops).length ? '노선: ' + routeLines(T.stops).map(lineLabel).join(' → ') : `노선: ${T.line}`;
  const n = T.stops.length;   // 역이 많으면 목록이 길어지므로 글자 크기는 고정하고 현재 역을 따라 자동 스크롤
  $('depList').innerHTML = c.showTimes ? T.stops.map((s, i) => `<div class="dt${i === n - 1 ? ' last' : ''}" data-i="${i}" style="font-size:40px"><span class="tm">${hm(s.sec)}</span><span class="dd"></span><span class="nm">${esc(s.ko)}${i === 0 ? ' <small>출발</small>' : i === n - 1 ? ' <small>도착</small>' : ''}</span></div>`).join('') : '';
  { const box = $('depTimes'); box.scrollTop = 0; const hold = () => { if (S.dep) S.dep.userUntil = performance.now() + 7000; }; box.onwheel = box.ontouchstart = box.ontouchmove = box.onpointerdown = hold; }
  $('depMapBox').style.display = c.showMap ? '' : 'none';
  if (c.showMap) { depMap = MapView($('depSvg'), 640, 640, T.stops, { ...CFG.map, theme: 'dark', labels: CFG.map.labels === 'none' ? 'none' : 'key' }); depMap.at(0, 0); depMap.labels(0, 0); }
  $('depSafe').classList.toggle('off', !c.showSafety); $('depDots').innerHTML = c.slides.map(() => '<i></i>').join('');
  $('depTimes').style.maxHeight = ''; document.body.classList.add('departing'); fitDepList(); updateDeparture(0);
}
function fitDepList() {   // 보이는 높이를 줄 높이의 배수로 맞춤
  const box = $('depTimes'), rows = $('depList').children; if (rows.length < 2) return;
  const step = rows[1].offsetTop - rows[0].offsetTop, h = box.clientHeight; if (step > 0 && box.scrollHeight > h) { box.style.maxHeight = Math.floor((h - 6) / step) * step + 6 + 'px'; box.style.alignSelf = 'flex-start'; box.style.width = '100%'; } else { box.style.alignSelf = ''; }
}
function updateDeparture(dt) {
  const d = S.dep; if (!d) return; d.el += dt;
  const u = Math.min(1, d.el / d.dur), t0 = T.stops[0].sec, t1 = T.stops[T.stops.length - 1].sec, n = T.stops.length;
  const tf = T.stops.map(s => (s.sec - t0) / Math.max(1, t1 - t0));
  let seg = 1; while (seg < n - 1 && u > tf[seg]) seg++;
  const f = Math.min(1, Math.max(0, (u - tf[seg - 1]) / Math.max(1e-6, tf[seg] - tf[seg - 1])));
  let reached = 0; for (let i = 0; i < n; i++) if (u >= tf[i] - 1e-6) reached = i;
  if (depMap) { const gap = Math.max(60, T.stops[seg].sec - T.stops[seg - 1].sec), m = progress(segLength(T.stops[seg - 1].ko, T.stops[seg].ko), gap, f * gap); depMap.at(seg, m); if (reached !== d.idx) depMap.labels(seg, reached); }
  if (reached !== d.idx) {
    d.idx = reached; document.querySelectorAll('#depList .dt').forEach(r => { const i = +r.dataset.i; r.classList.toggle('on', i <= reached); r.classList.toggle('cur', i === reached); });
    const box = $('depTimes'), row = $('depList').children[reached];   // 현재 역이 화면 중앙 부근에 오도록 자동 스크롤(손으로 넘기는 동안은 멈춤)
    const rows = $('depList').children, shown = row ? Math.max(1, Math.floor(box.clientHeight / (row.offsetHeight + 6))) : 1, first = rows[Math.max(0, Math.min(rows.length - shown, reached - Math.floor(shown / 2)))];
    if (first && !(performance.now() < (d.userUntil || 0))) box.scrollTo({ top: Math.max(0, first.offsetTop - rows[0].offsetTop), behavior: reached ? 'smooth' : 'auto' });
  }
  const sl = CFG.depart.slides; if (sl.length) { const k = Math.floor(d.el / CFG.depart.safetySec) % sl.length; if (k !== d.slide) { d.slide = k; const t = $('depText'); t.classList.add('hide'); setTimeout(() => { t.textContent = sl[k]; t.classList.remove('hide'); }, 250); $('depDots').querySelectorAll('i').forEach((e, i) => e.classList.toggle('on', i === k)); } }
  if (d.el >= d.dur + 2 && (!(performance.now() < (d.userUntil || 0)) || d.el >= d.dur + 90)) endDeparture();   // 목록을 보고 있으면 잠시 기다림
}
function endDeparture() { S.dep = null; document.body.classList.remove('departing'); }

// ---------- 화면 ----------
function fit(el, base, max) {   // 내용 폭(max-content) 기준으로만 줄이고, 보이지 않는 요소는 건드리지 않음
  el.style.fontSize = base + 'px'; if (!el.offsetParent) return;
  let s = base, guard = 40; while (el.scrollWidth > max && s > 28 && guard--) { s -= 4; el.style.fontSize = s + 'px'; }
}
let lastKey = '';
// 한 역의 이름은 언어가 바뀌어도 같은 비율로 줄임(긴 역 이름이 전환할 때마다 커졌다 작아지지 않게). 화면에 그리기 전에 한 번에 계산
function fitName(n, ko, li, base, k, max, stack) {
  if (stack) { fit(n, base[0] * k, max); return; }
  const text = l => (l === 1 && LCD_EN[ko]) || nameIn(ko, l), keep = text(li);
  if (!n.offsetParent) { n.textContent = keep; n.style.fontSize = base[li] * k + 'px'; return; }
  const langs = isGen() && CFG.audio.gen.lang === 'original' ? [0, 1] : [0, 1, 2, 3]; if (!langs.includes(li)) langs.push(li);
  let r = 1;
  for (const l of langs) { n.textContent = text(l); n.style.fontSize = base[l] * k + 'px'; const w = n.scrollWidth; if (w > max) r = Math.min(r, max / w); }
  n.textContent = keep; n.style.fontSize = Math.max(28, Math.floor(base[li] * k * r)) + 'px';
}
const isMobileView = () => document.body.classList.contains('m');
// 화면 위에 얹은 지도(미니맵)가 보이면 그 자리를 피해 글자 폭을 줄임
function mapRect() { const b = $('mapPanel'); if (!mini || !b.offsetParent) return null; return { l: b.offsetLeft, t: b.offsetTop, r: b.offsetLeft + b.offsetWidth, b: b.offsetTop + b.offsetHeight }; }
function nameMax(row) {
  const left = row.querySelector('.n').offsetLeft || 462, width = isMobileView() ? 1080 : 1446; let max = Math.min(940, width - left - 20);
  const m = mapRect(); if (m && m.l > left && row.offsetTop + 110 > m.t && row.offsetTop - 110 < m.b) max = Math.min(max, m.l - left - 24);
  return Math.max(240, max);
}
function arrMax() {
  const width = isMobileView() ? 1080 : 1446; let max = width - 120;
  const m = mapRect(); if (m && m.t < 700 && m.b > 380 && m.l > width / 2) max = Math.min(max, (m.l - width / 2 - 24) * 2);
  return Math.max(400, Math.min(1280, max));
}
const LCD_EN = { '광주송정': 'GwangjuSongjeong' };   // 화면 표기(실차 사진). 안내방송 문장은 그대로
function paintNames(animate) {
  if (!T) return;
  const pid = ++S.paintId;   // 오래된 지연 갱신(언어 전환 애니메이션)이 새 화면을 덮어쓰지 않도록
  const p = S.p, li = S.lang, ck = CFG.screen.curSize / 100, sk = CFG.screen.sideSize / 100, SZ = S.ver === 'old' ? { cur: [180, 112, 176, 128], side: [88, 56, 84, 68] } : { cur: [210, 188, 204, 156], side: [128, 117, 124, 102] };
  [['rPrev', p - 1, 'side', sk], ['rCur', p, 'cur', ck], ['rNext', p + 1, 'side', sk]].forEach(([id, i, kind, k]) => {
    const row = $(id), n = row.querySelector('.n'), t = row.querySelector('.t');
    const ok = i >= 0 && i < T.stops.length; row.classList.toggle('off', !ok); if (!ok) return;
    const apply = () => {
      if (pid !== S.paintId || !T || !T.stops[i]) return; const ko = T.stops[i].ko, stack = CFG.screen.langMode === 'stack';
      if (stack && kind === 'cur') n.innerHTML = esc(ko) + `<small>${esc(sp(en(ko)))} · ${esc(sp(zh(ko)))} · ${esc(sp(ja(ko)))}</small>`; else n.textContent = (!stack && li === 1 && LCD_EN[ko]) || nameIn(ko, stack ? 0 : li);
      t.textContent = hm(T.stops[i].sec); fitName(n, ko, stack ? 0 : li, SZ[kind], k, nameMax(row), stack); n.classList.remove('fade');
    };
    if (animate && CFG.screen.langFlash) { n.classList.add('fade'); setTimeout(apply, 200); } else { n.classList.remove('fade'); apply(); }
  });
  const cur = T.stops[p].ko; $('arrName').textContent = cur; $('arrSub').textContent = sp(en(cur)); fit($('arrName'), 240, arrMax());
  $('arrAlt').textContent = CFG.screen.langMode === 'stack' ? `${sp(zh(cur))}   ·   ${sp(ja(cur))}` : '';
}
function frac() { if (S.p < 1) return 0; const a = T.stops[S.p - 1].sec, b = T.stops[S.p].sec; return Math.min(1, Math.max(0, (S.vt - a) / Math.max(1, b - a))); }
function draw(force) {
  if (!T) return;
  const key = S.p + '|' + S.phase;
  if (key !== lastKey || force) {
    paintNames(false); weatherFor(T.stops[S.p].ko); lastKey = key;
    document.body.classList.toggle('arrived', S.phase === 'arrived' || S.phase === 'end');
    document.body.classList.toggle('going', S.phase === 'travel' || S.phase === 'announce');
    if (mini) mini.labels(S.p);
    if (S.phase === 'arrived') onArrive();
    $('statusNote').textContent = `${T.type} ${T.no} · ${S.p + 1}/${T.stops.length} ${T.stops[S.p].ko} · ${({ travel: S.hold > 0 ? '출발 안내 중' : '운행 중', announce: '도착 안내방송', arrived: '정차 중', end: '종착', idle: '' })[S.phase]}`;
  }
  $('num').textContent = T.no; $('dest').textContent = sp(T.stops[T.stops.length - 1].ko) + '행';
  const ck = CFG.screen.clockSource === 'real' && !S.live ? nowSec() : S.vt; $('digital').textContent = hm(ck); analog(ck); updateMini();
  if (genOrig()) { paintGen(); if (!S.running && S.gI < 0) { S.gI = 0; genCard(); } }
  setTv(!!(!genOrig() && CFG.tv.enabled && S.running && ((S.phase === 'travel' && !S.dep) || (S.phase === 'end' && CFG.end.mode === 'tv'))));
}
function analog(sec) {
  if (!CFG.screen.enhanced) {   // 원본 LCD 그대로: 흰 원판 + 12개 눈금 + 시침·분침 (초침 없음)
    const h = (sec / 3600) % 12, m = (sec / 60) % 60, nw = S.ver === 'new', ink = nw ? '#211c8c' : '#223';
    let g = nw ? `<circle r="102" fill="#fff"/>` : `<circle r="100" fill="#fff" stroke="#c4d0e0" stroke-width="5"/>`;
    for (let i = 0; i < 12; i++) g += `<line x1="0" y1="-90" x2="0" y2="${i % 3 ? -78 : -72}" stroke="${ink}" stroke-width="${nw ? (i % 3 ? 2.6 : 3.4) : (i % 3 ? 3 : 5)}" transform="rotate(${i * 30})"/>`;
    g += `<line x1="0" y1="3" x2="0" y2="-60" stroke="${ink}" stroke-width="${nw ? 7 : 8}" stroke-linecap="${nw ? 'butt' : 'round'}" transform="rotate(${h * 30})"/><line x1="0" y1="3" x2="0" y2="-77" stroke="${ink}" stroke-width="${nw ? 5.4 : 5}" stroke-linecap="${nw ? 'butt' : 'round'}" transform="rotate(${m * 6})"/><circle r="${nw ? 3.6 : 6}" fill="${ink}"/>`;
    $('analog').innerHTML = g; return;
  }
  // 실시간 아날로그 시계: 분·초침이 부드럽게 움직이고 눈금/숫자/그림자까지 그림
  const nw = S.ver === 'new', ink = nw ? '#14182e' : '#223', hS = (sec / 3600) % 12, m = (sec / 60) % 60, s_ = sec % 60;
  let g = `<defs><radialGradient id="cf" cx="45%" cy="40%" r="70%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${nw ? '#e9edf7' : '#eef3fa'}"/></radialGradient><filter id="cs" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-opacity=".35"/></filter></defs>`;
  g += `<circle r="102" fill="url(#cf)" filter="url(#cs)"/><circle r="98" fill="none" stroke="${nw ? '#c5cde4' : '#c4d0e0'}" stroke-width="2"/>`;
  for (let i = 0; i < 60; i++) { const big = i % 5 === 0; g += `<line x1="0" y1="-92" x2="0" y2="${big ? -80 : -86}" stroke="${ink}" stroke-width="${big ? 3.4 : 1.2}" stroke-linecap="round" transform="rotate(${i * 6})"/>`; }
  [[0, '12'], [3, '3'], [6, '6'], [9, '9']].forEach(([k, t]) => { const a = k * 30 * Math.PI / 180; g += `<text x="${Math.sin(a) * 62}" y="${-Math.cos(a) * 62 + 8}" font-size="22" font-weight="700" text-anchor="middle" fill="${ink}" font-family="Noto Sans KR,sans-serif">${t}</text>`; });
  g += `<g transform="rotate(${hS * 30})"><path d="M-5 10 L-3.2 -46 L0 -52 L3.2 -46 L5 10 Z" fill="${ink}"/></g>`;
  g += `<g transform="rotate(${m * 6})"><path d="M-3.6 12 L-2.2 -72 L0 -78 L2.2 -72 L3.6 12 Z" fill="${ink}"/></g>`;
  g += `<g transform="rotate(${s_ * 6})"><line x1="0" y1="20" x2="0" y2="-82" stroke="#e5262d" stroke-width="2.2" stroke-linecap="round"/><circle r="5.5" fill="#e5262d"/></g><circle r="2.4" fill="#fff"/>`;
  $('analog').innerHTML = g;
}
// ---------- 일반열차 객실 화면 (KTX 와 다른 원본 화면) ----------
const genOrig = () => !!(T && T.cat === 'gen' && CFG.screen.genStyle !== 'tv');   // 원본 일반열차 화면을 쓰는지
const genKind = () => /ITX/.test(T.type) ? 'itx' : 'cls';   // ITX-마음·새마을: 검은 화면 / 새마을·무궁화·누리로: 파란 화면
function applyGen() {
  const g = genOrig(); if (T) $('tvTag').textContent = `${T.type} · 객실 모니터`; document.body.classList.toggle('gen-itx', !!g && genKind() === 'itx'); document.body.classList.toggle('gen-cls', !!g && genKind() === 'cls');
  const im = $('cLogo'); im.hidden = !g; if (g) { const k = typeKey(T.type); im.src = (CFG.logo.types[k] || {}).custom || window.KTXLogos.uri(k, true); im.alt = T.type; im.classList.toggle('theme', KTXTexts.THEMES.some(x => x.type === k)); }   // 일반·테마열차 화면에 열차 CI 표시
  S.gT = 1e9; S.gI = -1;
}
function haversine(a, b) { const R = 6371, r = Math.PI / 180, dLa = (b[1] - a[1]) * r, dLo = (b[0] - a[0]) * r, h = Math.sin(dLa / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
// 지도 위 열차 위치: 앞 역 정차가 끝나는 시각에 출발해 가속 → 정속 → 감속 후 도착하는 모양으로 진행률(0~1)을 구함
const segKm = new Map();
function segLength(a, b) { const k = (T.cat === 'gen' ? 'g' : '') + a + '>' + b; if (!segKm.has(k)) { const tr = trackOf(a, b); segKm.set(k, tr ? geoKm(tr.pts) : ST[a] && ST[b] ? haversine(ST[a], ST[b]) * 1.12 : 0); } return segKm.get(k); }
function progress(L, total, t) {
  const ta = Math.min(150, total * .3), td = Math.min(120, total * .3), v = L / (total - (ta + td) / 2);
  if (t <= 0) return 0; if (t >= total) return 1; if (!L) return t / total;
  let d; if (t < ta) d = v * t * t / ta / 2; else if (t <= total - td) d = v * (t - ta / 2); else { const r = total - t; d = L - v * r * r / td / 2; }
  return d / L;
}
function motion() {
  if (S.p < 1) return 0;
  if (S.phase === 'arrived' || S.phase === 'end') return 1;
  const A = T.stops[S.p - 1], B = T.stops[S.p], gap = Math.max(60, B.sec - A.sec), wait = S.p > 1 ? Math.min(dwellSim(S.p - 1), gap * .35) : 0;
  return progress(segLength(A.ko, B.ko), gap - wait, S.vt - A.sec - wait);
}
const setText = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
function genCard() {   // ITX 화면 가운데 영역: 뉴스·날씨·다음 정차역이 돌아감
  const cards = [], next = T.stops[S.p];
  NEWS.forEach((n, i) => { cards.push(['뉴스', n.title, n.source]); if (i % 3 === 2) cards.push(['운행 정보', `다음 정차역 ${sp(next.ko)}`, `${hm(next.sec)} 도착 예정`]); });
  if (wxLast) cards.splice(1, 0, ['날씨', `${sp(next.ko)} ${wxLast.t}°${CFG.weather.unit}`, '실시간 기온(Open-Meteo)']);
  if (!cards.length) cards.push(['운행 정보', `다음 정차역 ${sp(next.ko)}`, `${hm(next.sec)} 도착 예정`]);
  const c = cards[Math.max(0, S.gI) % cards.length], h = $('gHead'); h.classList.add('out');
  setTimeout(() => { $('gCat').textContent = c[0]; h.textContent = c[1]; $('gSub').textContent = c[2]; h.classList.remove('out'); }, 300);
}
function paintGen() {
  const st = T.stops[S.p], dest = T.stops[T.stops.length - 1], clk = CFG.screen.clockSource === 'real' && !S.live ? nowSec() : S.vt;
  const talking = S.phase === 'announce' && S.voiced, arrived = S.phase === 'arrived' || S.phase === 'end';
  if (genKind() === 'itx') {
    const H = Math.floor(clk / 3600) % 24; setText('gTime', `${H < 12 ? '오전' : '오후'} ${H % 12 || 12}:${pad(Math.floor(clk / 60) % 60)}`);
    let html;
    if (arrived || (talking && S.lang === 0)) html = `<span class="y">이번역 :</span><span>${esc(sp(st.ko))}</span>`;
    else if (talking) html = `<span>${esc(sp(nameIn(st.ko, S.lang)))}</span>`;
    else html = `<span>${esc(sp(dest.ko))}행</span>`;
    const bot = $('gBot'); if (bot.dataset.h !== html) { bot.dataset.h = html; bot.innerHTML = html; }
  } else {
    const d = $('inDate').value ? new Date($('inDate').value + 'T00:00:00') : new Date();
    setText('cDate', `${d.getMonth() + 1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]})\n${hm(clk)}`);
    let l1, l2, l3, enMode = false, title = false;
    const org = T.stops[0], tyE = KTXTexts.TYPE_EN[T.type] || T.type;
    if (S.p === 0 || (!arrived && S.phase !== 'announce')) {   // 시발역·주행 중: 열차 번호와 구간 안내 화면
      title = true; enMode = S.lang === 1 || (!talking && Math.floor(S.gI / 1) % 2 === 1);
      l1 = enMode ? `${tyE} train No. ${T.no}` : `${T.type} 제 ${T.no} 열차`; l2 = enMode ? `${sp(en(org.ko))} » ${sp(en(dest.ko))}` : `${sp(org.ko)} » ${sp(dest.ko)}`; l3 = '';
    }
    else if ((talking || arrived) && S.lang === 1) { enMode = true; l1 = arrived ? 'This stop is' : 'We will soon be arriving at'; l2 = sp(en(st.ko)); l3 = 'Station'; }
    else if ((talking || arrived) && S.lang === 2) { l1 = arrived ? '本站是' : '即将到达'; l2 = sp(nameIn(st.ko, 2)) + '站'; l3 = ''; }
    else if ((talking || arrived) && S.lang === 3) { l1 = arrived ? 'この駅は' : 'まもなく'; l2 = sp(nameIn(st.ko, 3)) + '駅'; l3 = arrived ? 'です' : '到着します'; }
    else if (arrived) { l1 = '이번 역은'; l2 = sp(st.ko) + '역'; l3 = '입니다'; }
    else { l1 = '잠시후'; l2 = sp(st.ko) + '역에'; l3 = '도착하겠습니다'; }
    const key = l1 + '|' + l2 + '|' + l3; const m = $('cMain');
    if (m.dataset.k !== key) { m.dataset.k = key; m.classList.toggle('en', enMode); m.classList.toggle('title', title); $('c1').textContent = l1; $('c3').textContent = l3; const c2 = $('c2'); c2.innerHTML = esc(l2).replace(' » ', `<span class="kiArrows">${KI('forward')}</span>`); c2.classList.toggle('kiArrows', title); c2.style.fontSize = ''; let f = title ? 170 : enMode ? 190 : 232; c2.style.fontSize = f + 'px'; while (c2.scrollWidth > 1760 && f > 80) { f -= 8; c2.style.fontSize = f + 'px'; } }
  }
}
function genTick(dt) { S.gT += dt; if (S.gT >= CFG.tv.itemSec) { S.gT = 0; S.gI++; if (genKind() === 'itx') genCard(); else paintGen(); } }

// ---------- 테마·관광열차 ----------
// 별도 시간표가 없어 어울리는 일반열차 노선의 시간표를 빌려, 로고·열차 이름·출발 안내만 테마열차로 바꿈
function setTheme(type, move) {
  S.theme = type; try { sessionStorage.ktxTheme = type; } catch (e) { }
  $('selTheme').value = type;
  const th = KTXTexts.THEMES.find(x => x.type === type);
  if (!move) { if (T) loadTrain(); return; }
  setCat('gen', false);
  const li = th ? D.lines.findIndex(l => catOf(l) === 'gen' && l.name === th.line) : -1;
  if (li < 0) return;
  $('selLine').value = li; fillDirs();
  const now = nearby().find(x => x.rank === 0 && x.li === li); if (now && CFG.live.auto) goLive(now);
}
function buildThemeUi() {
  const themes = KTXTexts.THEMES, sel = $('selTheme');
  sel.add(new Option('사용 안 함 (시간표의 열차 종류)', '')); themes.forEach(t => sel.add(new Option(t.type, t.type)));
  sel.onchange = () => setTheme(sel.value, !!sel.value);
  $('stLogoT').innerHTML = themes.slice(0, 4).map(t => `<img src="${window.KTXLogos.uri(t.type, false)}" alt="${t.type}">`).join('');
  $('stThemeList').innerHTML = themes.map(t => `<button data-theme-train="${t.type}"><div class="stLogo"><img src="${window.KTXLogos.uri(t.type, false)}" alt=""></div><b>${t.type}</b></button>`).join('');
  const show = on => { $('stMain').hidden = on; $('stThemes').hidden = !on; };
  $('stThemeBtn').onclick = () => show(true); $('stBack').onclick = () => show(false);
  document.querySelectorAll('#start [data-theme-train]').forEach(b => b.onclick = () => { $('start').hidden = true; show(false); try { ac(); } catch (e) { } setTheme(b.dataset.themeTrain, true); });
}

// ---------- 열차 종류별 로고 ----------
function paintLogo() {
  document.body.classList.toggle('head-text', CFG.screen.headStyle !== 'logo' && !(T && T.cat === 'gen'));   // 실차처럼 '413 열차' 글자(설정에서 CI 로고로 변경 가능)
  const full = typeKey(T && T.type), key = !CFG.logo.showSuffix && full.startsWith('KTX') ? 'KTX' : full, c = CFG.logo.types[full] || {}, h = KTXTexts.THEMES.some(t => t.type === full) ? Math.round(CFG.logo.height * 2) : CFG.logo.height;
  const src = c.custom || window.KTXLogos.uri(key, S.ver === 'new');
  $('ktLogo').innerHTML = `<img src="${src}" style="height:${h}px;max-width:330px;object-fit:contain">`; $('num').style.fontSize = CFG.logo.numberSize + 'px';
}
// ---------- 날씨 ----------
const wxCache = {};
const ICO = {
  sun: '<circle cx="40" cy="40" r="15"/><path class="ray" d="M40 8v8M40 64v8M8 40h8M64 40h8M17 17l6 6M57 57l6 6M17 63l6-6M57 23l6-6" fill="none"/>',
  moon: '<path d="M52 14a26 26 0 1 0 14 40A22 22 0 0 1 52 14z"/>',
  part: '<circle cx="28" cy="28" r="11"/><path d="M28 6v5M6 28h5M12 12l4 4M44 12l-4 4" fill="none"/><path d="M26 66a12 12 0 0 1 0-24 17 17 0 0 1 32 3 10 10 0 0 1-2 21z"/>',
  partN: '<path d="M34 10a16 16 0 1 0 12 26A14 14 0 0 1 34 10z"/><path d="M26 66a12 12 0 0 1 0-24 17 17 0 0 1 32 3 10 10 0 0 1-2 21z"/>',
  cloud: '<path class="cld" d="M20 62a14 14 0 0 1 0-28 20 20 0 0 1 38 3 12 12 0 0 1-2 25z"/>',
  fog: '<path d="M20 44a14 14 0 0 1 0-20 20 20 0 0 1 38 3 12 12 0 0 1-2 17z"/><path d="M14 54h52M22 64h44" fill="none"/>',
  rain: '<path d="M20 46a14 14 0 0 1 0-28 20 20 0 0 1 38 3 12 12 0 0 1-2 25z"/><path class="drop" d="M26 56l-4 10M40 56l-4 10M54 56l-4 10" fill="none"/>',
  snow: '<path d="M20 46a14 14 0 0 1 0-28 20 20 0 0 1 38 3 12 12 0 0 1-2 25z"/><path d="M26 58v8M22 62h8M42 58v8M38 62h8M58 58v8M54 62h8" fill="none"/>',
  storm: '<path d="M20 44a14 14 0 0 1 0-26 20 20 0 0 1 38 3 12 12 0 0 1-2 23z"/><path d="M42 48l-9 12h8l-4 12 12-16h-8z"/>'
};
function wxIcon(c, day) {
  const k = c === 0 ? (day ? 'sun' : 'moon') : c <= 2 ? (day ? 'part' : 'partN') : c === 3 ? 'cloud' : c <= 48 ? 'fog' : c <= 67 || (c >= 80 && c <= 82) ? 'rain' : c <= 77 || c === 85 || c === 86 ? 'snow' : 'storm';
  const st = CFG.weather.icons === 'filled' ? 'fill="currentColor" stroke="currentColor" stroke-width="3"' : 'fill="none" stroke="currentColor" stroke-width="4"';
  return `<svg viewBox="0 0 80 80" ${st} stroke-linecap="round" stroke-linejoin="round">${ICO[k]}</svg>`;
}
async function weatherFor(ko) {
  const w = CFG.weather; $('wxrow').style.display = w.enabled ? '' : 'none'; if (!w.enabled) return;
  if (w.override !== '' && w.override != null) { $('wxi').innerHTML = wxIcon(0, true); $('wxt').textContent = w.override + (w.showDegree ? '°' : ''); return; }
  let lat, lon; if (w.mode === 'manual') { lat = w.lat; lon = w.lon; } else { const s = ST[w.mode === 'fixed' ? w.fixedStation : ko]; if (!s) return; lat = s[1]; lon = s[0]; }
  const key = `${lat},${lon},${w.unit}`; let c = wxCache[key];
  if (!c) { try { c = (JSON.parse(localStorage.getItem('ktxWx') || '{}'))[key]; if (c) wxCache[key] = c; } catch (e) { } }   // 호출 한도(무료) 절약용 저장 캐시
  const show = r => { wxLast = r; $('wxi').innerHTML = wxIcon(r.c, w.dayNight ? r.day : true); $('wxt').textContent = r.t + (w.showDegree ? '°' : ''); };
  if (c && Date.now() - c.at < w.refreshMin * 60000) { show(c); return; }
  try {
    const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day&temperature_unit=${w.unit === 'F' ? 'fahrenheit' : 'celsius'}`)).json();
    wxCache[key] = { t: Math.round(j.current.temperature_2m), c: j.current.weather_code, day: !!j.current.is_day, at: Date.now() }; show(wxCache[key]);
    try { const all = JSON.parse(localStorage.getItem('ktxWx') || '{}'); all[key] = wxCache[key]; localStorage.setItem('ktxWx', JSON.stringify(all)); } catch (e) { }
  } catch (e) { if (c) show(c); else $('wxt').textContent = '--°'; }
}

// ---------- 안내방송이 아닐 때: 뉴스·날씨가 계속 도는 객실 모니터 + 하단 파란 줄(전역/현재/다음역) ----------
let NEWS = [], newsAt = 0, newsSrc = '', newsRetry = 0, newsFail = 0;
async function loadNews(force) {
  const n = CFG.news; if (!n.enabled) { NEWS = []; return; }
  const key = n.source + '|' + n.url; if (!force && key === newsSrc && Date.now() - newsAt < n.refreshMin * 60000) return;
  newsSrc = key; newsAt = Date.now(); clearTimeout(newsRetry);
  let why = '';
  try {
    const r = await fetch(`/api/rail-news?src=${encodeURIComponent(n.source)}&url=${encodeURIComponent(n.url)}`, { signal: AbortSignal.timeout(25000) }), j = await r.json();
    if (j.items && j.items.length) {
      NEWS = j.items.slice(0, n.count).map(x => ({ title: x.title, source: j.source, pub: x.pub })); newsFail = 0;
      try { localStorage.setItem('ktxNews', JSON.stringify({ key, items: NEWS })); } catch (e) { }
      return;
    }
    why = '뉴스를 불러오지 못했습니다. 인터넷 연결과 설정의 뉴스 소스를 확인하세요.';
  } catch (e) { why = '뉴스 서버에 다시 연결하는 중입니다…'; }
  // 실패: 저장해 둔 직전 기사를 보여 주고 5초 → 최대 60초 간격으로 자동 재시도
  let old = null; try { old = JSON.parse(localStorage.getItem('ktxNews') || 'null'); } catch (e) { }
  if (old && old.key === key && old.items.length) NEWS = old.items; else if (!NEWS.length || !NEWS[0].source) NEWS = [{ title: why, source: '', pub: '' }];
  newsRetry = setTimeout(() => loadNews(true).then(() => { if (S.tv) chyronSet(true); }), Math.min(60000, 5000 * ++newsFail));
}
// 글자가 상자를 넘어 잘리지 않도록 크기를 줄여 맞춤(뉴스 카드 · 하단 뉴스 띠 · 파란 줄 역 이름)
function fitRows() {
  const map = $('mapPanel'), shown = map.style.display !== 'none' && map.offsetWidth;
  document.querySelectorAll('#left .row .n').forEach(n => {
    n.style.scale = ''; if (!n.offsetParent) return;
    const row = n.parentElement.offsetTop, h = n.offsetHeight, hit = shown && map.offsetLeft > 700 && row + h / 2 > map.offsetTop && row - h / 2 < map.offsetTop + map.offsetHeight;
    const avail = (hit ? map.offsetLeft - 24 : 1400) - n.offsetLeft, w = n.offsetWidth; if (w > avail) n.style.scale = String(Math.max(.4, avail / w));
  });
}
setInterval(fitRows, 500);
function fitCard() {
  const card = $('tvCard'), m = $('tvMain'); m.style.fontSize = ''; if (!card.offsetParent) return;
  let s = parseFloat(getComputedStyle(m).fontSize); while ((card.scrollHeight > card.clientHeight + 2 || m.scrollWidth > m.clientWidth + 2) && s > 34) { s -= 4; m.style.fontSize = s + 'px'; }
}
function fitLine(el, min) {
  el.style.fontSize = ''; if (!el.offsetParent) return true;
  let s = parseFloat(getComputedStyle(el).fontSize); while (el.scrollWidth > el.clientWidth + 1 && s > min) { s -= 2; el.style.fontSize = s + 'px'; }
  return el.scrollWidth <= el.clientWidth + 1;
}
function fitChyron() {   // 그래도 긴 제목은 옆으로 흘려서 끝까지 보여 줌
  const el = $('tvChyronText'); el.getAnimations().forEach(a => a.cancel()); el.style.textIndent = '';
  if (fitLine(el, 30)) return;
  const over = el.scrollWidth - el.clientWidth + 8, dur = Math.max(2000, (+CFG.tv.chyronSec || 6) * 1000 - 700);
  el.animate([{ textIndent: '0px', offset: 0 }, { textIndent: '0px', offset: .15 }, { textIndent: -over + 'px', offset: .85 }, { textIndent: -over + 'px', offset: 1 }], { duration: dur, fill: 'forwards' });
}
function tvCards() {
  const c = CFG.tv, out = []; const wc = T && Object.values(wxCache).slice(-1)[0];
  NEWS.forEach((n, i) => { out.push({ kind: 'news', n }); if (c.weatherCard && i % 3 === 2) out.push({ kind: 'wx' }); if (c.progressCard && i % 4 === 3) out.push({ kind: 'prog' }); });
  if (!out.length) { out.push({ kind: 'wx' }, { kind: 'prog' }); }
  return out;
}
function tvRender() {
  if (!T) return; const cards = tvCards(); const cd = cards[S.tvI % cards.length], el = $('tvCard');
  const next = T.stops[Math.min(S.p, T.stops.length - 1)];
  let cat = '', main = '', sub = '', ico = '';
  if (cd.kind === 'news') { cat = '뉴스'; main = cd.n.title; sub = cd.n.source + (cd.n.pub ? ' · ' + new Date(cd.n.pub).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''); }
  else if (cd.kind === 'wx') { const w = wxLast; cat = '날씨'; main = w ? `${sp(next.ko)} ${w.t}°${CFG.weather.unit}` : sp(next.ko) + ' 날씨'; sub = w ? '현재 기온 · 실시간(Open-Meteo)' : '불러오는 중…'; ico = w ? wxIcon(w.c, w.day) : ''; }
  else { cat = '운행 정보'; const rest = T.stops.length - 1 - S.p; main = `${sp(next.ko)}역 ${hm(next.sec)} 도착 예정`; sub = `${T.type.replace('KTX-', 'KTX ')} ${T.no}열차 · ${sp(T.stops[T.stops.length - 1].ko)}행 · 남은 정차역 ${Math.max(0, rest)}개`; }
  el.classList.add('out');
  setTimeout(() => { $('tvCat').textContent = cat; $('tvMain').textContent = main; $('tvSub').textContent = sub; $('tvIco').innerHTML = ico; fitCard(); el.classList.remove('out'); }, 350);
}
let wxLast = null;
function chyronSet(first) {
  const el = $('tvChyronText'); if (!NEWS.length) { el.textContent = ''; return; }
  const apply = () => { el.textContent = NEWS[S.chI % NEWS.length].title; fitChyron(); el.classList.remove('out'); };
  if (first) apply(); else { el.classList.add('out'); setTimeout(apply, 350); }
}
function tvTick(dt) {
  const c = CFG.tv; S.tvT += dt; S.barT += dt; S.chT += dt;
  if (S.tvT >= c.itemSec) { S.tvT = 0; S.tvI++; tvRender(); }
  if (S.chT >= (c.chyronSec || 6)) { S.chT = 0; S.chI++; chyronSet(false); }   // 하단 뉴스 띠는 본문 카드와 별도 속도로 넘어감
  if (c.blueBar) {
    const cyc = c.barEvery + c.barShow, ph = S.barT % cyc, show = ph >= c.barEvery;
    const langs = c.barLang === 'all' ? [0, 1, 2, 3] : c.barLang === 'ko' ? [0] : [0, 1], li = show ? langs[Math.min(langs.length - 1, Math.floor((ph - c.barEvery) / (c.barShow / langs.length)))] : 0;
    const bar = $('bar'), was = bar.classList.contains('show'); if (show && (!was || S.barLang !== li)) { S.barLang = li; paintBar(); } if (was !== show) bar.classList.toggle('show', show);
  }
}
function barName(ko, li) {   // 띠의 역 이름: ~역 / 영어 / ~站 / ~駅
  return li === 0 ? sp(ko) + '역' : li === 1 ? (LCD_EN[ko] || sp(en(ko))) : li === 2 ? sp(zh(ko)) + '站' : sp(ja(ko)) + '駅';
}
function paintBar() {   // 하단 노선 띠: 전역 · 현재역 · 다음역의 이름만 동그라미 아래에 표시
  const st = T.stops, p = S.p, li = S.barLang || 0, prev = st[p - 1], cur = st[p], nxt = st[p + 1];
  $('bPrev').textContent = prev ? barName(prev.ko, li) : ''; $('bCur').textContent = barName(cur.ko, li); $('bNext').textContent = nxt ? barName(nxt.ko, li) : '';
  $('bar').classList.toggle('no-prev', !prev); $('bar').classList.toggle('no-next', !nxt);
  for (const id of ['bPrev', 'bCur', 'bNext']) { const b = $(id); b.style.maxWidth = '100%'; b.style.whiteSpace = 'nowrap'; fitLine(b, 24); }
  const ch = $('barChev'); if (!ch.children.length) { let h = ''; for (let i = 0; i < 20; i++) h += `<i style="--i:${i}"></i>`; ch.innerHTML = h; }
}
function setTv(on) {
  if (on === S.tv) return; S.tv = on; document.body.classList.toggle('tv', on); $('bar').classList.remove('show');
  if (on) { S.tvT = 0; S.tvI = 0; S.barT = 0; S.chT = 0; S.chI = 1; loadNews().then(() => chyronSet(true)); tvRender(); }
}

// ---------- 설정 적용 ----------
function buildArrow() {
  // 모양 비율은 실차 사진에서 잰 값(몸통 굵기 38px 기준): 촉은 몸통 왼쪽으로 55px, 바깥 모서리 52px, 끝은 몸통 오른쪽 아래의 뾰족점
  const s = CFG.screen, w = s.arrowWidth, k = w / 38, b = 56 * k, W = Math.ceil(b + w), L = Math.max(s.arrowLen, 150 * k);
  const pts = [[b, 0], [W, 0], [W, L], [W - 3 * k, L], [0, L - 81 * k], [0, L - 133 * k], [b, L - 89 * k]].map(p => p.map(v => +v.toFixed(1)).join(',')).join(' ');
  const box = $('arrow'); box.innerHTML = `<svg width="${W}" height="${L}" viewBox="0 0 ${W} ${L}"><defs><linearGradient id="arrFade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${L}"><stop offset="0" stop-color="${s.arrowColor}" stop-opacity="0"/><stop offset=".34" stop-color="${s.arrowColor}" stop-opacity=".45"/><stop offset=".64" stop-color="${s.arrowColor}" stop-opacity="1"/></linearGradient></defs><polygon points="${pts}" fill="url(#arrFade)"/></svg>`;
  box.style.left = ((S.ver === 'old' ? 304 : 282) - s.lineWidth / 2 + 2 - W) + 'px';   // 노선과 2px 겹쳐 틈이 보이지 않게 box.style.display = s.arrowShow ? '' : 'none';
  const r = document.documentElement.style;
  const old = S.ver === 'old';   // 기존 LCD 는 위에서부터 내려오던 움직임 그대로
  r.setProperty('--arrowFrom', (old ? 0 : Math.round(300 - L)) + 'px'); r.setProperty('--arrowTravel', (old ? Math.max(0, Math.round(540 - L * .42 - 36)) : Math.round(470 - L)) + 'px');   // 촉 끝이 300px → 470px 로 '탁' 내려옴
}
function refreshSpeeds() {
  const sel = $('selSpeed'), cur = sel.value, list = [...new Set(String(CFG.timing.speeds).split(/[\s,]+/).map(Number).filter(n => n > 0))].sort((a, b) => a - b);
  sel.innerHTML = ''; list.forEach(n => sel.add(new Option(n + '배', n))); const want = cur || String(CFG.timing.speed);
  if (![...sel.options].some(o => +o.value === +want)) sel.add(new Option(want + '배', want)); sel.value = String([...sel.options].find(o => +o.value === +want).value);
}
const mqDark = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
function applyLcdTheme() { const t = CFG.screen.theme; document.body.classList.toggle('th-dark', t === 'dark' || (t === 'auto' && !!mqDark && mqDark.matches)); }
if (mqDark) mqDark.addEventListener('change', applyLcdTheme);
function applyCfg() {
  const s = CFG.screen, r = document.documentElement.style;
  r.setProperty('--chevSec', Math.max(1, +CFG.tv.chevSec || 4.6) + 's');
  r.setProperty('--panel', s.panelColor); r.setProperty('--dot', s.dotColor); r.setProperty('--line', s.lineColor); r.setProperty('--lineF', s.lineFutColor);
  r.setProperty('--lineW', s.lineWidth + 'px'); r.setProperty('--dotS', s.dotSize + 'px'); r.setProperty('--arrowC', s.arrowColor); r.setProperty('--arrowSpeed', s.arrowSpeed + 's');
  document.body.classList.toggle('arrScr', !!s.arrivalScreen); document.body.classList.toggle('enh', !!s.enhanced); $('arrLogoT').textContent = s.korailText; $('arrLbl').textContent = s.arrLabel;
  { const im = $('arrLogoImg'); if (s.korailLogo) { im.src = s.korailLogo; im.hidden = false; $('arrLogoT').hidden = true; } else { im.hidden = true; $('arrLogoT').hidden = false; } }
  const kr = s.palette === 'korail'; document.body.classList.toggle('pal-korail', kr); if (kr) { r.setProperty('--panel', '#005bac'); r.setProperty('--line', '#00366e'); }
  applyLcdTheme(); refreshSpeeds();
  $('clockBox').style.display = s.clockStyle === 'digital' ? 'none' : ''; $('digital').style.display = s.clockStyle === 'analog' ? 'none' : '';
  S.ver = s.ver; document.body.classList.remove('v-new', 'v-old'); document.body.classList.add('v-' + s.ver);
  if (T) applyGen(); buildArrow(); paintLogo(); buildMini(); lastKey = ''; if (T) draw(true);
}
async function refreshLib() {
  Object.keys(URLS).forEach(k => { try { URL.revokeObjectURL(URLS[k]); } catch (e) { } delete URLS[k]; });
  for (const f of CFG.audio.lib) { const u = await KS.libUrl(f.id); if (!u) continue; URLS[f.id] = u; const a = new Audio(); a.preload = 'metadata'; a.onloadedmetadata = () => { if (isFinite(a.duration)) { DUR[f.id] = a.duration; S.leadP = -1; } }; a.src = u; }
}
async function probeDefaults() { await WebMusic.ready; Object.assign(OFFS, {"KTX1_\uc2dc\ubc1c\uc5ed\ub300\uae30_\ubabd\uae08\ud3ec\ud0c0\ub839_\uac00\uc57c\uae08.mp3": 0.13, "KTX2_\uc2dc\ubc1c\uc5ed\ub300\uae30_\uad6c\ubc84\uc804_Kiss_the_Rain.mp3": 2.35, "KTX3_\uc2dc\ubc1c\uc5ed\ucd9c\ubc1c_Jesu_Joy_of_Mans_Desiring.mp3": 3.6, "KTX4_\uc815\ucc28\uc5ed_California_Vibes.mp3": 0.45, "KTX5_\uc885\ucc29\uc5ed\uc9c4\uc785_Same_Road_Same_Reason.mp3": 0.09, "KTX6_\uc885\ucc29\ud6c4_Happiness.mp3": 0.55, "KTX7_\uc885\ucc29\ud6c4_\uad6c\ubc84\uc804_Happiness.mp3": 1.92}); for (const p of WebMusic.paths()) DEFOK[p] = !!WebMusic.url(p); return; try { Object.assign(OFFS, await (await fetch('audio/offsets.json')).json()); } catch (e) { } for (const f of Object.values(DEFAULT_ALL)) { try { DEFOK[f] = (await fetch(f, { method: 'HEAD' })).ok; } catch (e) { DEFOK[f] = false; } } }

// ---------- 엔진 ----------
let last = performance.now();
function loop(ts) { const dt = Math.min(1, (ts - last) / 1000); last = ts; if (S.running && T) step(dt); }
function step(dt) { try { stepInner(dt); } catch (e) { console.error(e); KI.set($('statusNote'), 'warn', '오류: ' + e.message); } }
// 정차 시간(시뮬레이션 시각 기준): 종착 > 주요역 > 일반역. 시간표에는 정차 시각이 하나뿐이라 실제 운행과 비슷한 값으로 추정
function dwellSim(p) { const t = CFG.timing, ko = T.stops[p].ko; if (T.stops[p].dwell != null && p > 0 && p < T.stops.length - 1) return T.stops[p].dwell;   // 시간표의 도착·출발 시각이 설정값보다 우선
  return p === T.stops.length - 1 ? t.dwellTerm : (MAJOR.has(ko) ? t.dwellMajor : t.dwellMid); }
const speedNow = () => Math.max(0.1, +$('selSpeed').value || 1);
function stepInner(dt) {
  const st = T.stops[S.p];
  if (S.dep) updateDeparture(dt);
  if (S.tv) tvTick(dt);
  if (genOrig()) genTick(dt);
  if (S.phase === 'travel') {
    let k = speedNow(); if (S.hold > 0) { S.hold -= dt; k = 1; }
    S.vt += S.live ? Math.max(0, trainClock() - S.vt) : dt * k;
    const ld = leadFor(S.p);
    if (S.vt >= st.sec - ld && S.hold <= 0) { S.vt = Math.max(S.p ? T.stops[S.p - 1].sec : -1e9, st.sec - ld); S.phase = 'announce'; S.el = 0; S.voiced = false; onAnnounce(); }
  } else if (S.phase === 'announce') {
    const quiet = !S.live && CFG.timing.ffAnnounce && S.voiced && !S.voiceBusy;   // 방송이 끝난 뒤 도착까지 남은 시간은 배속으로 건너뜀
    S.vt += dt * (quiet ? speedNow() : 1); S.el += dt; if (!S.voiced && S.el >= ANN()) { S.voiced = true; onVoice(); }
    const speaking = S.plan.length && (!S.voiced || S.voiceBusy);   // 방송이 끝나기 전에는 도착 화면으로 넘어가지 않음
    if (S.vt >= st.sec) { S.vt = st.sec; if (!speaking || S.el > 600) { S.phase = 'arrived'; S.el = 0; } }
  } else if (S.phase === 'arrived') {
    const ds = dwellSim(S.p), real = S.live ? ds : Math.max(CFG.timing.minShow, ds / speedNow());   // 시뮬레이션에서는 정차 시간을 배속으로 줄이되 최소 minShow초는 보여 줌
    S.vt += dt * (ds / real); S.el += dt;
    if (S.el >= real && (!S.voiceBusy || S.el >= real + 120)) {
      if (S.p >= T.stops.length - 1) { S.phase = 'end'; S.endT = 0; onEnd(); if (CFG.end.mode === 'stop') { S.running = false; KI.set($('btnPlay'), 'play', '다시 재생'); } }
      else { S.p++; S.phase = 'travel'; onDepart(); }
    }
  } else if (S.phase === 'end') {   // 종착 후: 그대로 멈춰 있지 않고 설정에 따라 이어서 진행
    S.endT += dt; const m = CFG.end.mode;
    if (m !== 'tv' && S.endT >= CFG.end.delay) { if (m === 'next') autoNext(); else if (m === 'loop') { const l = S.live; loadTrain(); if (l) goLive({ li: T.li, di: T.di, ti: T.ti }); else playPause(); } }
  }
  draw();
}
function pickNextTrain() {   // 이 열차가 종착한 역에서 출발하는 다음 열차(반대 방향 우선)
  const last = T.stops[T.stops.length - 1], arr = last.sec % 86400, ds = $('inDate').value; let best = null;
  D.lines.forEach((l, li) => l.dirs.forEach((d, di) => d.trains.forEach((t, ti) => {
    if (!runsOn(t, ds) || d.stations[t.s[0][0]] !== last.ko || (li === T.li && di === T.di && ti === T.ti)) return;
    let gap = toSec(t.s[0][1]) - arr; if (gap < 300) gap += 86400;
    const score = gap + (li === T.li ? 0 : 600); if (!best || score < best.score) best = { li, di, ti, score };
  })));
  return best;
}
function setSelection(li, di, ti) { stopAll(); endDeparture(); ensureCat(li); $('selLine').value = li; fillDirSelect(D.lines[li], $('selDir')); $('selDir').value = di; fillTrains(ti); }
function autoNext() {
  const n = pickNextTrain(); if (!n) { S.running = false; KI.set($('btnPlay'), 'play', '다시 재생'); return; }
  const live = S.live; setSelection(n.li, n.di, n.ti); if (live) goLive(n); else { S.running = false; playPause(); }
}

// ---------- 제어 ----------
function playPause() {
  if (!T) return; ac(); if (S.phase === 'end') loadTrain();
  S.running = !S.running; KI.set($('btnPlay'), S.running ? 'pause' : 'play', S.running ? '일시정지' : '재생');
  const m = musicEl, v = voiceEl;
  if (!S.running) { if (window.speechSynthesis) speechSynthesis.pause(); if (m) m.pause(); if (v) v.pause(); } else { if (window.speechSynthesis) speechSynthesis.resume(); if (m) m.play().catch(() => { }); if (v) v.play().catch(() => { }); }
}
function skip() {
  if (!T) return; stopAll(); clearLang(); endDeparture();
  if (S.phase === 'announce' || S.phase === 'arrived' || S.phase === 'end') { if (S.p < T.stops.length - 1) S.p++; }
  S.phase = 'travel'; S.hold = 0; S.vt = Math.max(S.p ? T.stops[S.p - 1].sec : -1e9, T.stops[S.p].sec - leadFor(S.p) - 3); S.el = 0; S.live = false; lastKey = ''; draw(true);
}
function jump() { stopAll(); clearLang(); endDeparture(); S.live = false; S.p = +$('selJump').value; S.phase = 'travel'; S.hold = 0; S.vt = Math.max(S.p ? T.stops[S.p - 1].sec : -1e9, T.stops[S.p].sec - leadFor(S.p) - 4); lastKey = ''; draw(true); }
// 현재(또는 가상 현재) 시각 기준 가까운 열차 목록: 운행 중 → 곧 출발 순
function nearby(limit = 2000) {
  const ds = todayStr(), now = clockNow(), out = [], seen = new Set();
  D.lines.forEach((l, li) => catOf(l) === S.cat && l.dirs.forEach((d, di) => d.trains.forEach((t, ti) => {
    if (!runsOn(t, ds)) return; if (t.f) { const id = t.n + t.t; if (seen.has(id)) return; seen.add(id); } const ns = normSecs(t), a = ns[0], b = ns[ns.length - 1], nw = (b >= 86400 && now < a - 3600) ? now + 86400 : now;
    let state, rank; if (a <= nw && nw <= b) { state = '운행 중'; rank = 0; } else if (a > nw && a - nw <= 3600) { state = Math.round((a - nw) / 60) + '분 뒤 출발'; rank = 1000 + (a - nw); } else return;
    const k = ns.findIndex(v => v > nw), nxtName = k >= 0 ? d.stations[t.s[k][0]] : '';
    out.push({ li, di, ti, rank, label: `${state} · ${t.s[0][1]} ${(t.t || 'KTX').replace('_', '-')} ${t.n} ${d.stations[t.s[0][0]]}→${d.stations[t.s[t.s.length - 1][0]]}${state === '운행 중' && nxtName ? ' (다음 ' + nxtName + ')' : ''}`, a, b, dest: d.stations[t.s[t.s.length - 1][0]] }); })));
  out.sort((x, y) => x.rank - y.rank || x.a - y.a); return out.slice(0, limit);
}
function refreshNear() {
  const sel = $('selNear'), keep = sel.selectedIndex, list = nearby(); sel.innerHTML = ''; list.forEach((x, i) => sel.add(new Option(x.label, i))); sel._list = list; if (keep >= 0 && keep < list.length) sel.selectedIndex = keep;
  $('nearCount').textContent = `운행 중 ${list.filter(x => x.rank === 0).length}편`;
  if (!list.length) sel.add(new Option('지금 시각 근처에 운행 열차 없음 (설정에서 가상 시각 지정 가능)', -1));
}
function goLive(pick) {
  const d0 = new Date(); $('inDate').value = new Date(d0 - d0.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  if (pick && pick.li != null) ensureCat(pick.li);
  const list = nearby(); let best = pick && pick.li != null ? pick : null;
  if (!best) { const sel = $('selNear'); best = sel && sel._list && sel._list[sel.selectedIndex] || list[0]; }
  if (!best) { alert('현재 시각 근처에 운행하는 열차가 없습니다. 설정 → 실시간 운행에서 가상 현재시각을 지정해 보세요.'); return; }
  stopAll(); endDeparture();
  ensureCat(best.li); $('selLine').value = best.li; const l = D.lines[best.li], sel = $('selDir'); sel.innerHTML = '';
  fillDirSelect(l, sel); sel.value = best.di; fillTrains(best.ti);
  const now = trainClock(); S.live = true; S.vt = now; let p = T.stops.findIndex(s => s.sec > now); if (p < 0) p = T.stops.length - 1;
  S.p = p; S.phase = 'travel'; S.running = false; S.hold = 0; S.afterDone = false; lastKey = ''; draw(true); playPause();
}
// ---------- 지금 화면 공유 ----------
function shareState() {
  if (!T || !$('start').hidden) return null;
  return { c: T.cat, line: D.lines[T.li].name, dir: T.di, no: T.no, date: $('inDate').value, stop: S.p, t: Math.round(S.vt), spd: $('selSpeed').value, live: S.live ? 1 : 0, play: S.running ? 1 : 0, theme: S.theme && T.cat === 'gen' ? S.theme : '', ver: S.ver, lcd: CFG.screen.theme, lang: CFG.screen.langMode };
}
function toast(text) { const e = $('toast'); e.textContent = text; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); }
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { }
  const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } a.remove(); return ok;
}
async function shareScreen(copyOnly) {
  const st = shareState(), url = KShare.build(st || {});
  const title = st ? `${T.type} ${T.no}열차 · ${sp(T.stops[T.stops.length - 1].ko)}행` : '코레일 열차 안내';
  if (!copyOnly && navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  if (await copyText(url)) toast('링크를 복사했습니다'); else prompt('아래 링크를 복사하세요', url);
}
// 공유 링크로 들어온 경우 같은 열차·시각·배속으로 맞춤
function applyShare() {
  const q = KShare.read(); if (q.state !== 'ok') return false;
  const v = q.p, li = D.lines.findIndex(l => l.name === v.line && catOf(l) === (v.c || 'ktx')); if (li < 0) return false;
  const dir = D.lines[li].dirs[+v.dir || 0]; if (!dir) return false;
  const ds = /^\d{4}-\d\d-\d\d$/.test(v.date || '') ? v.date : todayStr();
  let ti = dir.trains.findIndex(t => String(t.n) === v.no && runsOn(t, ds)); if (ti < 0) ti = dir.trains.findIndex(t => String(t.n) === v.no); if (ti < 0) return false;
  if (v.ver === 'old' || v.ver === 'new') CFG.screen.ver = v.ver;
  if (['original', 'dark', 'auto'].includes(v.lcd)) CFG.screen.theme = v.lcd;
  if (['rotate', 'stack'].includes(v.lang)) CFG.screen.langMode = v.lang;
  S.theme = KTXTexts.THEMES.some(t => t.type === v.theme) ? v.theme : ''; $('selTheme').value = S.theme;
  $('inDate').value = ds; applyCfg(); setSelection(li, +v.dir || 0, ti); $('start').hidden = true;
  const spd = +v.spd; if (spd > 0 && spd <= 2000) { const sel = $('selSpeed'); if (![...sel.options].some(o => +o.value === spd)) sel.add(new Option(spd + '배', spd)); sel.value = String([...sel.options].find(o => +o.value === spd).value); }
  if (v.live === '1') { goLive({ li, di: +v.dir || 0, ti }); return true; }
  const p = Math.min(T.stops.length - 1, Math.max(0, Math.floor(+v.stop || 0))), t = +v.t;
  S.p = p; $('selJump').value = p; S.phase = 'travel'; S.hold = 0; S.vt = t > 0 && t <= T.stops[p].sec ? t : Math.max(p ? T.stops[p - 1].sec : -1e9, T.stops[p].sec - leadFor(p) - 3); lastKey = ''; draw(true);
  if (v.play === '1') playPause();
  return true;
}
// 시간표 페이지에서 보낸 "이 열차로 운행" 요청 처리
function handleLaunch(raw, src) {
  try { const m = JSON.parse(raw); if (!m || Date.now() - m.t > 60000 || !D) return; if (src === 'storage' && m.target === 'new') return; if (src === 'init' && m.target === 'existing') return; if (m.live) goLive(m); else { stopAll(); endDeparture(); ensureCat(m.li); $('selLine').value = m.li; const l = D.lines[m.li], sel = $('selDir'); sel.innerHTML = ''; fillDirSelect(l, sel); sel.value = m.di; fillTrains(m.ti); } localStorage.removeItem('ktxLaunch'); } catch (e) { }
}
// 휴대전화 세로 화면이면 세로 배치(위: 열차·시각, 아래: 역 안내). PC 화면 배치는 그대로. 주소에 ?view=pc 또는 ?view=m 으로 고정 가능
function wantMobile() {
  const v = new URLSearchParams(location.search).get('view'); if (v === 'pc') return false;
  if (innerHeight <= innerWidth) return false;
  return v === 'm' || /^m\./.test(location.hostname) || innerWidth <= 700 || (matchMedia('(pointer: coarse)').matches && innerWidth <= 900);
}
function fitStage() {
  const m = wantMobile(), was = document.body.classList.contains('m'); document.body.classList.toggle('m', m);
  const s = m ? Math.min(innerWidth / 1080, (innerHeight - 76) / 1500) : Math.min(innerWidth / 1920, innerHeight / 1080), st = $('stage');
  const tall = m ? Math.max(1500, Math.floor((innerHeight - 76) / s)) : 0;   // 긴 화면에서는 위아래 검은 띠 없이 채움
  st.style.height = m ? tall + 'px' : ''; st.style.setProperty('--mpad', m ? Math.floor((tall - 1500) / 2) + 'px' : '0px'); st.style.setProperty('--mfill', m ? tall - 420 + 'px' : '1080px');
  st.style.transform = `scale(${s})`;
  if (m !== was && T) { buildMini(); lastKey = ''; draw(true); }
}
function openSettings() { window.open('settings.html', 'ktxSettings', 'width=1180,height=860'); }

(async function init() {
  fitStage(); addEventListener('resize', fitStage);
  addEventListener('pointerdown', () => { try { ac(); } catch (e) { } if (S.blocked) { S.blocked = false; if (musicEl) musicEl.play().catch(() => { }); } });
  D = KS.expandThrough(await (await fetch('data/timetable.json')).json());
  try {   // data/geo.json: OpenStreetMap 역 좌표와 다국어 이름(© OpenStreetMap contributors)
    const g = await (await fetch('data/geo.json')).json();
    Object.entries(g.stations || {}).forEach(([k, v]) => { ST[k] = [v.lon, v.lat, (ST[k] && ST[k][2]) || v.ja || KTXTexts.hangulKana(k)]; const n = D.names[k] || (D.names[k] = {}); if (!n.en && v.en) n.en = v.en; if (!n.zh && v.zh) n.zh = v.zh; });
  } catch (e) { }
  MAJOR = new Set(['행신', '서울', '용산', '대전', '동대구', '부산', '마산', '진주', '익산', '목포', '청량리', '제천', '영주', '안동', '여수엑스포', '서대구']);
  const gl = D.lines.find(l => l.name === '강릉선'); if (gl) gl.dirs[0].stations.forEach(s => { if (s !== '정동진' && s !== '묵호') MAJOR.add(s); });
  const d0 = new Date(); $('inDate').value = new Date(d0 - d0.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  $('selSpeed').innerHTML = '';   // 기본 배속은 설정값(timing.speed)을 따름
  $('selLine').onchange = fillDirs; $('selDir').onchange = () => fillTrains(); $('inDate').onchange = () => fillTrains(); $('selTrain').onchange = pickTrain; $('selJump').onchange = jump; $('selCat').onchange = () => setCat($('selCat').value, true);
  $('btnPlay').onclick = playPause; $('btnReset').onclick = loadTrain; $('btnSkip').onclick = skip; $('btnSettings').onclick = openSettings; $('btnTable').onclick = () => window.open('timetable.html', 'ktxTable', 'width=1280,height=860');
  $('gear').onclick = () => $('drawer').classList.toggle('open');
  addEventListener('storage', async e => {
    if (e.key === 'ktxLaunch' && e.newValue) { handleLaunch(e.newValue, 'storage'); try { window.focus(); } catch (x) { } }
    if (e.key === KS.KEY) {
      const before = JSON.stringify(CFG.audio); CFG = KS.get(); await refreshLib();
      if (JSON.stringify(CFG.audio) !== before) { stopAll(); if (S.running && S.phase === 'announce') { S.voiced = false; S.el = 0; onAnnounce(); } }   // 음악·음성 설정이 바뀌면 소리를 깔끔히 다시 시작
      newsAt = 0; wxLast = null; S.leadP = -1; applyCfg(); refreshNear();
      loadNews(true).then(() => { if (S.tv) { S.tvI = 0; tvRender(); } });   // 뉴스 소스·개수가 바뀌면 즉시 다시 불러와 화면에 반영
    }
  });
  $('btnLive').onclick = () => goLive(); $('selNear').onfocus = refreshNear; setInterval(refreshNear, 60000);
  await probeDefaults(); await refreshLib(); await loadVoicePack(); await loadTracks();
  try { S.theme = sessionStorage.ktxTheme || ''; } catch (e) { S.theme = ''; }
  fillLines(); applyCfg(); refreshNear(); loadNews();
  const pending = localStorage.getItem('ktxLaunch'); handleLaunch(pending, 'init');
  // 시작 화면: 고속열차 / 일반열차 선택
  $('stLogoK').innerHTML = ['KTX', 'KTX-산천', 'KTX-이음', 'KTX-청룡'].map(t => `<img src="${window.KTXLogos.uri(t, false)}" alt="${t}">`).join('');
  $('stLogoG').innerHTML = ['ITX-새마을', 'ITX-마음', '새마을호', '무궁화호', '누리로'].map(t => `<img src="${window.KTXLogos.uri(t, false)}" alt="${t}">`).join('');
  document.querySelectorAll('#start [data-cat]').forEach(b => b.onclick = () => { $('start').hidden = true; try { ac(); } catch (e) { } S.theme = ''; $('selTheme').value = ''; try { sessionStorage.ktxTheme = ''; } catch (e) { } setCat(b.dataset.cat, true); });
  buildThemeUi();
  $('btnShare').onclick = $('btnShare2').onclick = () => shareScreen(false); $('btnCopy').onclick = $('btnCopy2').onclick = () => shareScreen(true);
  document.querySelectorAll('#mbar button').forEach(b => b.onclick = () => { try { ac(); } catch (e) { } $(b.dataset.m).click(); });
  const shared = applyShare();
  if (CFG.ui.askClass && !pending && !shared) $('start').hidden = false;
  setInterval(() => { try { localStorage.setItem('ktxMainAlive', String(Date.now())); } catch (e) { } }, 2000);   // 시간표 페이지가 '열려 있는 앱 창'을 찾을 수 있게 알림
  setInterval(() => loop(performance.now()), 50);
  setInterval(() => { if (T) weatherFor(T.stops[S.p].ko); }, 60000);   // 날씨 실시간 갱신(캐시 주기 이후 새로 호출)
  window.__ktx = { startMusic, get audioEl() { return musicEl; }, openSettings, openTable: () => window.open('timetable.html', 'ktxTable', 'width=1280,height=860'), reset: () => loadTrain(), live: () => goLive(), get pack() { return VOICEPACK; }, get voiceSrc() { return voiceEl ? voiceEl.src.split('/').slice(-2).join('/') : ''; }, get music() { return musicEl ? musicEl.src.split('/').pop() : (musicNode ? 'synth' : ''); }, S, get T() { return T; }, get CFG() { return CFG; }, playPause, skip, goLive, planFor, texts, startDeparture, updateDeparture };
})();

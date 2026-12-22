/* PALEnglish store: 학습 기록(진도·오답·단어 숙련·스트릭·XP)을 한 덩어리 문서로 관리해요. (PALMath store.js 와 같은 방식)
 * 저장 위치: ① 이 기기(localStorage) 항상  ② 로그인했다면 Realtime Database  edupalbank/english/users/{uid}/doc  (본인만 읽기·쓰기 — database.rules.all.json 참고)
 * 게스트는 ①만 사용해요. 로그인하면 기기 기록과 클라우드 기록 중 더 최근 것을 기준으로 합쳐요(오답은 합집합). */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const VERSION = 1;
  const LEITNER = [0, 1, 3, 7, 14, 30]; // stage 1..5 → 다음 복습까지 일수
  const MAX_WRONG = 150;
  const LS = (k) => 'edupalbank-en:v1:' + k;

  const pad = (n) => (n < 10 ? '0' + n : '' + n);
  const dayKey = (d) => { d = d || new Date(); return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

  function blank() {
    // words: 단어별 {s: 숙련 0~5, n: 푼 횟수, c: 맞힌 횟수, at: 마지막 시각}
    return { v: VERSION, updatedAt: 0, profile: {}, progress: {}, words: {}, wrong: [], streak: { cur: 0, best: 0, last: '', days: {} }, xp: 0, flags: {} };
  }

  const remotePath = (uid) => 'edupalbank/english/users/' + uid + '/doc';
  const S = { uid: null, doc: blank(), timer: null, listeners: [], remote: false, status: 'idle' };

  function readLocal(uid) { try { const t = localStorage.getItem(LS(uid)); return t ? Object.assign(blank(), JSON.parse(t)) : null; } catch (e) { return null; } }
  function writeLocal() { try { localStorage.setItem(LS(S.uid), JSON.stringify(S.doc)); } catch (e) { /* 저장 공간 부족 등 */ } }

  function merge(a, b) { // a: local, b: remote → 최신 기준 + 오답 합집합 + 기록은 큰 값 우선
    const [newer, older] = (a.updatedAt || 0) >= (b.updatedAt || 0) ? [a, b] : [b, a];
    const out = Object.assign(blank(), older, newer);
    out.progress = Object.assign({}, older.progress, newer.progress);
    Object.keys(older.progress || {}).forEach((k) => { const o = older.progress[k], n = (newer.progress || {})[k]; if (n && o && (o.last || 0) > (n.last || 0)) out.progress[k] = o; });
    out.words = Object.assign({}, older.words, newer.words);
    Object.keys(older.words || {}).forEach((k) => { const o = older.words[k], n = (newer.words || {})[k]; if (n && o && (o.at || 0) > (n.at || 0)) out.words[k] = o; });
    const seen = new Set(); out.wrong = (newer.wrong || []).concat(older.wrong || []).filter((w) => (seen.has(w.id) ? false : (seen.add(w.id), true))).slice(0, MAX_WRONG);
    out.streak = Object.assign({}, newer.streak); out.streak.days = Object.assign({}, (older.streak || {}).days, (newer.streak || {}).days);
    Object.keys((older.streak || {}).days || {}).forEach((d) => { const o = older.streak.days[d], n = (newer.streak.days || {})[d]; if (n && o) out.streak.days[d] = { n: Math.max(n.n || 0, o.n || 0), c: Math.max(n.c || 0, o.c || 0) }; });
    out.xp = Math.max(a.xp || 0, b.xp || 0);
    out.flags = Object.assign({}, older.flags, newer.flags);
    return out;
  }

  function emit() { S.listeners.forEach((f) => { try { f(S.doc); } catch (e) {} }); }

  async function pushRemote() {
    if (!S.remote || !g.palDb) return;
    try {
      const json = JSON.stringify(S.doc);
      if (json.length > 800000) return; // 규칙의 크기 제한(약 900KB)을 넘지 않게
      S.status = 'saving';
      await g.palDb.set(remotePath(S.uid), { json, updatedAt: S.doc.updatedAt, v: VERSION });
      S.status = 'saved';
      // PAL 아카데미 학원에 연결(동의)해 둔 경우에만 학습 요약을 보내요 (js/pal-academy-share.js — 연결이 없으면 아무것도 보내지 않아요)
      if (typeof document !== 'undefined') { try { const go = () => g.PalAcademyShare && g.PalAcademyShare.push('english', S.doc, S.uid); if (g.PalAcademyShare) go(); else { const sc = document.createElement('script'); sc.src = '/js/pal-academy-share.js'; sc.onload = go; document.head.appendChild(sc); } } catch (e) { /* 공유는 학습과 상관없이 조용히 건너뛰어요 */ } }
    } catch (e) { S.status = 'offline'; }
    emit();
  }
  function save(immediate) {
    S.doc.updatedAt = Date.now();
    writeLocal();
    emit();
    if (!S.remote) return;
    clearTimeout(S.timer);
    if (immediate) pushRemote(); else S.timer = setTimeout(pushRemote, 1500);
  }
  g.addEventListener && g.addEventListener('pagehide', () => { if (S.remote && S.timer) { clearTimeout(S.timer); pushRemote(); } });

  /** uid: Firebase uid 또는 'guest' */
  async function init(uid) {
    S.uid = uid; S.remote = uid !== 'guest' && !!g.palDb;
    const local = readLocal(uid) || blank();
    S.doc = local;
    if (S.remote) {
      try {
        const r = await Promise.race([g.palDb.get(remotePath(uid)), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000))]);
        if (r && r.json) { S.doc = merge(local, JSON.parse(r.json)); writeLocal(); S.status = 'saved'; }
        else if ((local.updatedAt || 0) > 0) { pushRemote(); }
      } catch (e) { S.status = 'offline'; }
    }
    // 게스트 기록을 계정으로 가져오기(최초 로그인 시 한 번)
    if (S.remote && !S.doc.flags.guestImported) {
      const guest = readLocal('guest');
      if (guest && (guest.updatedAt || 0) > 0) { S.doc = merge(S.doc, guest); }
      S.doc.flags.guestImported = true; save(true);
    }
    emit();
    return S.doc;
  }

  /* ---------- 학습 기록 ---------- */
  function touchStreak(correct) {
    const today = dayKey(), st = S.doc.streak;
    const d = st.days[today] || (st.days[today] = { n: 0, c: 0 });
    d.n++; if (correct) d.c++;
    if (st.last !== today) {
      const y = dayKey(addDays(new Date(), -1));
      st.cur = st.last === y ? st.cur + 1 : 1;
      st.last = today; st.best = Math.max(st.best || 0, st.cur);
      return true; // 오늘 첫 학습
    }
    return false;
  }
  const levelOf = (xp) => Math.floor(Math.sqrt((xp || 0) / 40)) + 1;
  const xpForLevel = (lv) => (lv - 1) * (lv - 1) * 40;
  const blankProg = () => ({ stage: 0, last: 0, next: 0, tries: 0, correct: 0, total: 0, best: 0 });

  /** 문제 한 개를 풀었을 때 호출. unit: {id, title, level, type}  반환: {xp, firstToday} */
  function recordAnswer(unit, q, correct, opts) {
    opts = opts || {};
    if (q._unit) unit = q._unit; // 오답 복습: 문제가 원래 속한 단원의 기록으로 남겨요
    const first = touchStreak(correct);
    const gain = correct ? 10 + (q.diff || 1) * 2 : 3;
    S.doc.xp += gain;
    const p = S.doc.progress[unit.id] || (S.doc.progress[unit.id] = blankProg());
    p.total++; if (correct) p.correct++; p.last = Date.now();
    if (q.word) { // 단어 숙련도: 맞히면 +1, 틀리면 -1 (0~5)
      const w = S.doc.words[q.word] || (S.doc.words[q.word] = { s: 0, n: 0, c: 0, at: 0 });
      w.n++; if (correct) w.c++; w.s = Math.max(0, Math.min(5, w.s + (correct ? 1 : -1))); w.at = Date.now();
    }
    const wid = hash(unit.id + '|' + q.stem + '|' + (q.answerText || ''));
    const idx = S.doc.wrong.findIndex((w) => w.id === wid);
    if (!correct) {
      if (idx >= 0) { S.doc.wrong[idx].n++; S.doc.wrong[idx].at = Date.now(); }
      else {
        const slim = { stem: q.stem, kind: q.kind, passage: q.passage || null, choices: q.choices || null, correct: q.correct, also: q.also || null, answerText: q.answerText, solution: q.solution, diff: q.diff, word: q.word || null, speak: q.speak || null, placeholder: q.placeholder || '' };
        S.doc.wrong.unshift({ id: wid, unit: { id: unit.id, title: unit.title, level: unit.level, type: unit.type }, q: slim, mine: opts.mine === undefined ? null : String(opts.mine), n: 1, at: Date.now() });
        if (S.doc.wrong.length > MAX_WRONG) S.doc.wrong.length = MAX_WRONG;
      }
    } else if (idx >= 0 && opts.fromReview) {
      S.doc.wrong.splice(idx, 1); // 오답노트에서 다시 풀어 맞히면 정리
    }
    save();
    return { xp: gain, firstToday: first };
  }

  /** 한 세션(연습)을 마쳤을 때 호출 → Leitner 복습 단계 갱신 */
  function finishSession(unit, res) {
    const p = S.doc.progress[unit.id] || (S.doc.progress[unit.id] = blankProg());
    const rate = res.total ? res.correct / res.total : 0;
    p.tries++; p.best = Math.max(p.best || 0, Math.round(rate * 100)); p.last = Date.now();
    const before = p.stage || 0;
    if (rate >= 0.8) p.stage = Math.min(5, before + 1); else if (rate < 0.5) p.stage = 1; else p.stage = Math.max(1, before);
    p.next = dayKey(addDays(new Date(), LEITNER[p.stage] || 1));
    p.unit = { id: unit.id, title: unit.title, level: unit.level, type: unit.type };
    if (rate >= 0.8) S.doc.xp += 20;
    if (rate === 1 && res.total >= 5) S.doc.xp += 30;
    save(true);
    return { stage: p.stage, before, next: p.next, rate, mastered: p.stage >= 5, days: LEITNER[p.stage] };
  }

  function removeWrong(id) { S.doc.wrong = S.doc.wrong.filter((w) => w.id !== id); save(); }
  function setProfile(p) { S.doc.profile = Object.assign({}, S.doc.profile, p); save(); }

  function due() {
    const today = dayKey();
    return Object.keys(S.doc.progress).map((k) => Object.assign({ key: k }, S.doc.progress[k])).filter((p) => p.unit && p.stage && p.stage < 5 && p.next && p.next <= today).sort((a, b) => String(a.next).localeCompare(String(b.next)));
  }
  function mastery(unitId) {
    const p = S.doc.progress[unitId];
    if (!p || !p.total) return { pct: 0, stage: 0, tries: 0, best: 0, due: false };
    const acc = p.correct / p.total, st = p.stage || 0;
    return { pct: Math.min(100, Math.round(acc * 55 + (st / 5) * 45)), stage: st, tries: p.tries || 0, best: p.best || 0, due: !!(p.next && p.next <= dayKey() && st < 5), next: p.next };
  }
  function wordLevel(w) { const x = S.doc.words[w]; return x ? x.s : 0; }
  function weekStats() {
    const out = []; for (let i = 6; i >= 0; i--) { const d = addDays(new Date(), -i), k = dayKey(d), v = S.doc.streak.days[k] || { n: 0, c: 0 }; out.push({ k, label: ['일', '월', '화', '수', '목', '금', '토'][d.getDay()], n: v.n, c: v.c }); }
    return out;
  }
  function badges() {
    const d = S.doc, total = Object.values(d.streak.days).reduce((a, x) => a + x.n, 0), cor = Object.values(d.streak.days).reduce((a, x) => a + x.c, 0);
    const mastered = Object.values(d.progress).filter((p) => p.stage >= 5).length;
    const perfect = Object.values(d.progress).some((p) => p.best === 100);
    const known = Object.values(d.words).filter((w) => w.s >= 4).length;
    return [
      { id: 'first', icon: 'leaf', name: '첫 걸음', desc: '첫 문제를 풀었어요', ok: total >= 1 },
      { id: 'q50', icon: 'edit', name: '연습 벌레', desc: '문제 50개 풀기', ok: total >= 50 },
      { id: 'q300', icon: 'book', name: '문제 사냥꾼', desc: '문제 300개 풀기', ok: total >= 300 },
      { id: 'c100', icon: 'target', name: '정답 100', desc: '정답 100개 맞히기', ok: cor >= 100 },
      { id: 'w30', icon: 'layers', name: '단어 30', desc: '단어 30개 익히기(숙련 4 이상)', ok: known >= 30 },
      { id: 's3', icon: 'flame', name: '3일 연속', desc: '3일 연속 학습', ok: (d.streak.best || 0) >= 3 },
      { id: 's7', icon: 'trophy', name: '7일 연속', desc: '일주일 연속 학습', ok: (d.streak.best || 0) >= 7 },
      { id: 'perfect', icon: 'check', name: '만점', desc: '한 단원에서 100점', ok: perfect },
      { id: 'master', icon: 'trophy', name: '단원 마스터', desc: '복습 5단계 달성', ok: mastered >= 1 }
    ];
  }

  PAL.store = {
    init, save, get: () => S.doc, status: () => S.status, uid: () => S.uid, onChange: (f) => S.listeners.push(f),
    dayKey, recordAnswer, finishSession, removeWrong, setProfile, due, mastery, wordLevel, weekStats, badges, levelOf, xpForLevel, LEITNER, addDays
  };
})(typeof window !== 'undefined' ? window : globalThis);

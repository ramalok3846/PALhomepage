/* PAL 학습 현황 공유 — 학생이 PAL 아카데미 학원에 "연결(동의)"한 경우에만, 수학·영어·과학 학습 요약을 그 학원에 보내요.
 *  · 보내는 것: 푼 문제 수·정답률·연속 학습일·XP·약한 단원·최근 학습 단원·지난 7일 푼 수 (문제 내용·답·개인정보는 보내지 않아요)
 *  · 받는 곳:   palacademy/plink/summary/{학원}/{학생}/{과목}   (그 학원 구성원만 읽어요)
 *  · 연결은 학생이 /palacademy/link/ 에서 동의해야 생기고, 언제든 끊을 수 있어요(끊으면 요약도 지워요).
 * 사용: PalAcademyShare.push('math'|'english'|'science', 학습문서(doc), uid)  — 각 서비스 store.js 가 저장할 때마다 불러요(5분에 한 번만 실제로 보내요). */
(function (g) {
  'use strict';
  var SUBJECTS = ['math', 'english', 'science'];
  var DOC = { math: 'palmath/users/', english: 'edupalbank/english/users/', science: 'palscience/users/' };
  var MIN_GAP = 5 * 60 * 1000, last = {};

  /** 학습 문서 → 요약 (순수 함수 · 문제 내용은 담지 않아요) */
  function summarize(doc) {
    doc = doc || {};
    var prog = doc.progress || {}, solved = 0, correct = 0, rows = [];
    Object.keys(prog).forEach(function (k) {
      var p = prog[k]; if (!p || !p.info || !p.total) return;
      solved += p.total; correct += p.correct || 0;
      rows.push({ ch: String(p.info.chapter || '').slice(0, 40), lv: p.info.level || '', gr: p.info.grade || 0, rate: Math.round(((p.correct || 0) / p.total) * 100), n: p.total, last: p.last || 0 });
    });
    var weak = rows.filter(function (r) { return r.n >= 5; }).sort(function (a, b) { return a.rate - b.rate; }).slice(0, 5).map(function (r) { return { ch: r.ch, lv: r.lv, gr: r.gr, rate: r.rate, n: r.n }; });
    var recent = rows.slice().sort(function (a, b) { return b.last - a.last; }).slice(0, 5).map(function (r) { return { ch: r.ch, lv: r.lv, gr: r.gr, rate: r.rate, n: r.n, at: r.last }; });
    var days = (doc.streak && doc.streak.days) || {}, week = [], now = new Date();
    for (var i = 6; i >= 0; i--) { var d = new Date(now.getTime() - i * 86400000), k = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); var v = days[k] || { n: 0, c: 0 }; week.push([v.n || 0, v.c || 0]); }
    return { at: Date.now(), xp: doc.xp || 0, streak: { cur: (doc.streak && doc.streak.cur) || 0, best: (doc.streak && doc.streak.best) || 0 }, solved: solved, correct: correct, wrong: (doc.wrong || []).length, weak: weak, recent: recent, week: week };
  }

  function db() { return g.palDb || null; }
  /** 내가 연결한 학원 목록 {aid: {sid, aname, name, scopes}} — 10분 동안 기억해요 */
  async function mine(uid) {
    var k = 'pal_plink_' + uid;
    try { var c = JSON.parse(sessionStorage.getItem(k) || 'null'); if (c && Date.now() - c.t < 600000) return c.v; } catch (e) { /* 저장소가 막힌 브라우저 */ }
    var v = (db() && (await db().get('palacademy/plink/mine/' + uid))) || {};
    try { sessionStorage.setItem(k, JSON.stringify({ t: Date.now(), v: v })); } catch (e) { /* 무시 */ }
    return v;
  }
  async function push(subject, doc, uid, force) {
    try {
      if (!db() || !uid || SUBJECTS.indexOf(subject) < 0) return;
      var key = uid + ':' + subject; if (!force && last[key] && Date.now() - last[key] < MIN_GAP) return; last[key] = Date.now();
      var links = await mine(uid), aids = Object.keys(links); if (!aids.length) return;
      var sum = summarize(doc);
      for (var i = 0; i < aids.length; i++) { var L = links[aids[i]]; if (L.scopes && L.scopes[subject] === false) continue; await db().set('palacademy/plink/summary/' + aids[i] + '/' + L.sid + '/' + subject, sum); }
    } catch (e) { /* 공유가 안 돼도 학습에는 영향이 없어요 */ }
  }
  /** 연결 직후·"지금 보내기": 세 과목의 학습 문서를 읽어 한꺼번에 보내요 */
  async function pushAll(uid) {
    try { sessionStorage.removeItem('pal_plink_' + uid); } catch (e) { /* 무시 */ }
    for (var i = 0; i < SUBJECTS.length; i++) {
      try { var r = await db().get(DOC[SUBJECTS[i]] + uid + '/doc'); if (r && r.json) await push(SUBJECTS[i], JSON.parse(r.json), uid, true); } catch (e) { /* 그 과목은 건너뛰어요 */ }
    }
  }
  /** 연결을 끊을 때 보냈던 요약도 지워요 */
  async function clear(uid, aid, sid) {
    try { sessionStorage.removeItem('pal_plink_' + uid); } catch (e) { /* 무시 */ }
    for (var i = 0; i < SUBJECTS.length; i++) { try { await db().set('palacademy/plink/summary/' + aid + '/' + sid + '/' + SUBJECTS[i], null); } catch (e) { /* 이미 없어요 */ } }
  }

  var api = { SUBJECTS: SUBJECTS, summarize: summarize, push: push, pushAll: pushAll, clear: clear };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.PalAcademyShare = api;
})(typeof window !== 'undefined' ? window : globalThis);

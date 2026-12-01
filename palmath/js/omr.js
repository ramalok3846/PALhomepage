/* PALMath OMR: 시험지 QR → 휴대폰 답안 전송 → 원격 채점
 *   palmath/omr/{코드}/meta     시험지 화면이 올림: 제목·문항 수·문항 유형(정답은 없음)  (+ cfg: 단원 출제 시험이면 휴대폰이 같은 시험지를 다시 만들 수 있는 설정)
 *   palmath/omr/{코드}/answers  휴대폰이 올림: {name, a: JSON 문자열, at}   (한 번만 쓸 수 있어요)
 *   palmath/omr/{코드}/result   채점한 쪽이 올림: {score, correct, total, marks: '1011…'}
 * 로그인 없이 쓸 수 있게 코드가 열쇠예요(6~16자 영숫자). 보안 규칙은 루트 database.rules.all.json 의 palmath 노드. */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const makeCode = () => { let s = ''; const a = new Uint32Array(8); (g.crypto || {}).getRandomValues ? g.crypto.getRandomValues(a) : a.forEach((_, i) => (a[i] = Math.random() * 4294967296)); a.forEach((v) => (s += CHARS[v % CHARS.length])); return s; };
  const b64 = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = (s) => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
  const db = () => g.palDb;
  const node = (code, k) => `palmath/omr/${code}${k ? '/' + k : ''}`;

  /** 휴대폰이 열 주소: 코드만 담아 QR 을 작게 유지해요(설정은 DB 의 meta.cfg 에서 읽어요) */
  function link(base, code) { const u = new URL('omr/', base); u.searchParams.set('c', code); return u.href; }
  function qrSvg(text) {
    if (typeof g.qrcode !== 'function') return '';
    for (let t = 0; t <= 40; t++) { try { const qr = g.qrcode(t, 'M'); qr.addData(text, 'Byte'); qr.make(); return qr.createSvgTag({ scalable: true, margin: 2 }); } catch (e) { if (t === 40) return ''; } }
    return '';
  }
  async function publish(code, meta, cfg) {
    if (!db()) return false;
    try { const m = Object.assign({ at: Date.now() }, meta); if (cfg) { const j = JSON.stringify(cfg); if (j.length <= 6000) m.cfg = j; } await db().set(node(code, 'meta'), m); return true; } catch (e) { return false; }
  }
  /** 시험 코드로 설정 불러오기 → cfg | null */
  async function lookup(code) { try { const m = await db().get(node(code, 'meta')); if (m && m.cfg) return JSON.parse(m.cfg); } catch (e) { /* 없음 */ } return null; }
  const fetchMeta = async (code) => { try { return await db().get(node(code, 'meta')); } catch (e) { return null; } };
  async function submit(code, name, answers) { await db().set(node(code, 'answers'), { name: String(name || '').slice(0, 20), a: JSON.stringify(answers).slice(0, 4000), at: Date.now() }); }
  const fetchAnswers = async (code) => { try { const r = await db().get(node(code, 'answers')); if (!r) return null; return { name: r.name || '', at: r.at, answers: JSON.parse(r.a) }; } catch (e) { return null; } };
  async function publishResult(code, res) { try { await db().set(node(code, 'result'), { score: res.score, correct: res.correct, total: res.total, marks: res.marks.map((m) => (m === 1 ? '1' : m === -1 ? '2' : '0')).join(''), earned: res.earned, gradable: res.gradable, essays: res.essays }); } catch (e) { /* 이미 있으면 첫 결과가 유지돼요 */ } }
  const fetchResult = async (code) => { try { const r = await db().get(node(code, 'result')); return r ? { score: r.score, correct: r.correct, total: r.total, marks: String(r.marks).split('').map((x) => (x === '1' ? 1 : x === '2' ? -1 : 0)), earned: r.earned, gradable: r.gradable, essays: r.essays } : null; } catch (e) { return null; } };

  /** items: [{q, pts}] , answers: 응답 배열 → {score(%), earned, gradable, correct, total, essays, marks:[1 정답 / 0 오답 / -1 서술형(채점 제외)]} */
  function grade(items, answers) {
    let earned = 0, gradable = 0, correct = 0, essays = 0;
    const marks = items.map((it, i) => {
      if (it.q.kind === 'essay') { essays++; return -1; }
      const pts = it.pts === undefined ? 1 : it.pts; gradable += pts;
      const r = answers[i]; if (r === null || r === undefined || r === '' || (Array.isArray(r) && !r.length)) return 0;
      if (PAL.check(it.q, r)) { earned += pts; correct++; return 1; } return 0;
    });
    return { score: gradable ? Math.round((earned / gradable) * 100) : 0, earned: Math.round(earned * 2) / 2, gradable: Math.round(gradable * 2) / 2, correct, total: items.length, essays, marks };
  }

  PAL.omr = { makeCode, link, qrSvg, publish, lookup, fetchMeta, submit, fetchAnswers, publishResult, fetchResult, grade, b64, unb64 };
})(typeof window !== 'undefined' ? window : globalThis);

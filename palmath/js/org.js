/* PALMath 단체(학교·학원·기관) 기능: 단체 · 학급 · 학생 하위 계정 · 과제 · 제출 · 진도
 * 데이터 (palmath/ 아래)
 *   orgs/{org}                 {name, kind, owner, createdAt}                    — 단체 관리자(PAL 로그인)만
 *   orgs/{org}/classes/{id}    {name}
 *   orgs/{org}/roster/{sid}    {name, cls, no, shash}                            — 학생 명단(코드 자체는 저장하지 않아요)
 *   userorgs/{uid}/{org}       true                                              — 내 단체 목록
 *   students/{shash}           {org, sid, name, cls, no}                         — 학생 코드의 SHA-256 이 열쇠. 코드를 아는 사람만 읽을 수 있어요
 *   stu/{shash}/doc            학생의 학습 기록(store.js 와 같은 형식)
 *   orgassign/{org}/{aid}      {title, code, due, cls, rev, createdAt}           — 학생 화면의 과제 목록
 *   codes/{code}               {owner, org}                                      — 이 시험 코드의 결과를 볼 수 있는 사람
 *   sub/{code}/{shash}         {name, a, at, score, earned, gradable, correct, total, marks, teacher}   — 학생 제출(한 번만)
 * 학생은 PAL 계정 없이 "학생 코드"(예: K7M2-9QXA)로 들어와요. 코드는 교사 화면에서 한 번만 보여 주고 서버에는 해시만 남겨요. */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const db = () => g.palDb;
  const rid = (n) => { const a = new Uint32Array(n); g.crypto.getRandomValues(a); return Array.from(a, (v) => CH[v % CH.length]).join(''); };
  const norm = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  async function sha(str) { const b = await g.crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)); return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join(''); }
  const fmtCode = (c) => c.slice(0, 4) + '-' + c.slice(4);
  const KINDS = { school: '학교', academy: '학원', institute: '교육 기관', studyroom: '공부방·교습소', etc: '기타 단체' };

  async function listMine(uid) {
    const m = await db().get(`palmath/userorgs/${uid}`); if (!m) return [];
    const out = []; for (const id of Object.keys(m)) { const o = await db().get(`palmath/orgs/${id}`); if (o) out.push(Object.assign({ id }, o)); } return out;
  }
  async function create(uid, name, kind) {
    const id = rid(10);
    await db().set(`palmath/orgs/${id}`, { name: String(name).slice(0, 60), kind: KINDS[kind] ? kind : 'etc', owner: uid, createdAt: Date.now() });
    await db().set(`palmath/userorgs/${uid}/${id}`, true);
    return id;
  }
  const getOrg = (id) => db().get(`palmath/orgs/${id}`);
  async function addClass(org, name) { const id = rid(6); await db().set(`palmath/orgs/${org}/classes/${id}`, { name: String(name).slice(0, 30) }); return id; }
  async function removeClass(org, id) { await db().set(`palmath/orgs/${org}/classes/${id}`, null); }
  /** list: [{name, cls, no}] → [{sid,name,cls,no,code}] — 코드는 이 반환값에서만 볼 수 있어요 */
  async function addStudents(org, list) {
    const out = [];
    for (const s of list) {
      const sid = rid(8), code = rid(8), shash = await sha(code);
      const rec = { name: String(s.name).slice(0, 30), cls: s.cls || '', no: s.no || 0 };
      await db().set(`palmath/students/${shash}`, Object.assign({ org, sid }, rec));
      await db().set(`palmath/orgs/${org}/roster/${sid}`, Object.assign({ shash }, rec));
      out.push(Object.assign({ sid, code: fmtCode(code) }, rec));
    }
    return out;
  }
  async function reissue(org, sid) {
    const r = await db().get(`palmath/orgs/${org}/roster/${sid}`); if (!r) return null;
    await db().set(`palmath/students/${r.shash}`, null);
    const code = rid(8), shash = await sha(code);
    await db().set(`palmath/students/${shash}`, { org, sid, name: r.name, cls: r.cls || '', no: r.no || 0 });
    await db().set(`palmath/orgs/${org}/roster/${sid}`, Object.assign({}, r, { shash }));
    return fmtCode(code);
  }
  async function removeStudent(org, sid) { const r = await db().get(`palmath/orgs/${org}/roster/${sid}`); if (r) await db().set(`palmath/students/${r.shash}`, null); await db().set(`palmath/orgs/${org}/roster/${sid}`, null); }
  const roster = async (org) => { const r = await db().get(`palmath/orgs/${org}/roster`); return r ? Object.keys(r).map((sid) => Object.assign({ sid }, r[sid])) : []; };
  const classes = async (org) => { const r = await db().get(`palmath/orgs/${org}/classes`); return r ? Object.keys(r).map((id) => Object.assign({ id }, r[id])) : []; };

  /** 학생 코드 확인 → {sh, org, sid, name, cls, no} | null */
  async function lookupStudent(code) {
    const c = norm(code); if (c.length !== 8) return null;
    const sh = await sha(c); const r = await db().get(`palmath/students/${sh}`);
    return r ? Object.assign({ sh }, r) : null;
  }
  /** 과제 배포: 시험 코드(이미 meta/cfg 가 올라간 상태) → 단체 과제 */
  async function createAssign(uid, org, a) {
    const id = rid(8);
    await db().set(`palmath/codes/${a.code}`, { owner: uid, org });
    await db().set(`palmath/orgassign/${org}/${id}`, { title: String(a.title).slice(0, 80), code: a.code, due: a.due || 0, cls: a.cls || '', rev: JSON.stringify(a.rev || {}), n: a.n || 0, createdAt: Date.now() });
    return id;
  }
  const listAssign = async (org) => { const r = await db().get(`palmath/orgassign/${org}`); return r ? Object.keys(r).map((id) => Object.assign({ id }, r[id])).sort((x, y) => y.createdAt - x.createdAt) : []; };
  const removeAssign = (org, id) => db().set(`palmath/orgassign/${org}/${id}`, null);
  const listSubs = async (code) => { const r = await db().get(`palmath/sub/${code}`); return r ? Object.keys(r).map((sh) => Object.assign({ sh }, r[sh])) : []; };
  const getSub = (code, sh) => db().get(`palmath/sub/${code}/${sh}`);
  async function submit(code, sh, rec) { await db().set(`palmath/sub/${code}/${sh}`, rec); }
  async function studentDoc(sh) { try { const r = await db().get(`palmath/stu/${sh}/doc`); return r && r.json ? JSON.parse(r.json) : null; } catch (e) { return null; } }
  const setTeacherPts = (code, sh, pts) => db().set(`palmath/sub/${code}/${sh}/teacher`, pts);

  PAL.org = { KINDS, rid, norm, sha, fmtCode, listMine, create, getOrg, addClass, removeClass, addStudents, reissue, removeStudent, roster, classes, lookupStudent, createAssign, listAssign, removeAssign, listSubs, getSub, submit, studentDoc, setTeacherPts };
})(typeof window !== 'undefined' ? window : globalThis);

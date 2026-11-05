// /api/ranking, /api/national-ranking(+/settings), /api/class-houses
const crypto = require('crypto');
const C = require('./core.js');
const { E, U, P } = C;

const MAX_LEARNING = 130; // 화면의 "레시피 130개"와 같은 기준

// 현재 요청자가 학생인지/교사(해당 학급 담당)인지 판별
async function viewer(ctx, classIdParam) {
  if (classIdParam) {
    const s = await C.teacherSession(ctx);
    await C.teacherRole(ctx, s.tid, classIdParam);
    const meta = await ctx.store.get(P.meta(classIdParam));
    if (!meta) throw U.notFound('학급을 찾지 못했어요.');
    return { role: 'teacher', cid: classIdParam, meta, tid: s.tid, teacher: s.rec };
  }
  const s = await C.studentSession(ctx);
  return { role: 'student', cid: s.cid, meta: s.meta, sid: s.sid };
}

async function classPeople(ctx, cid) {
  const [studs, plays, members] = await Promise.all([ctx.store.get(P.students(cid)), ctx.store.get(`birye/classes/${cid}/teacherPlay`), ctx.store.get(P.members(cid))]);
  const students = Object.entries(studs || {}).filter(([, r]) => !r.suspended).map(([sid, r]) => ({ sid, name: r.name, state: C.parseState(r) })).filter((x) => x.state);
  const teachers = [];
  for (const [tid, r] of Object.entries(plays || {})) {
    if (!members || !members[tid]) continue;
    const t = await ctx.store.get(P.teacher(tid));
    const st = C.parseState(r);
    if (t && st) teachers.push({ tid, username: t.username, state: st });
  }
  return { students, teachers };
}

// ---------------------------------------------------------------- 학급 랭킹
async function rankingHandler(ctx) {
  const v = await viewer(ctx, ctx.query.classId);
  if (C.settingsOf(v.meta).ranking === false) return { status: 200, json: { enabled: false, rows: [] } };
  const { students, teachers } = await classPeople(ctx, v.cid);
  const rows = [];
  for (const x of students) {
    rows.push({
      id: x.sid, nickname: E.ya(x.state, x.sid), registeredName: x.name, ...E.lc(x.state), ...E.uc(x.state),
      isMe: v.role === 'student' && v.sid === x.sid, isTeacher: false,
    });
  }
  for (const t of teachers) {
    rows.push({
      id: 'teacher-' + t.tid, nickname: t.state.nickname || t.username, ...E.lc(t.state), ...E.uc(t.state),
      isMe: v.role === 'teacher' && v.tid === t.tid, isTeacher: true,
    });
  }
  return { status: 200, json: { enabled: true, rows } };
}

// ---------------------------------------------------------------- 전국 랭킹
const ADJ = ['반짝', '든든', '방긋', '말랑', '쫀득', '포근', '새콤', '달콤', '고소', '폭신', '싱그러운', '씩씩한'];
const ANI = ['토끼', '고양이', '햄스터', '여우', '곰돌이', '다람쥐', '펭귄', '수달', '부엉이', '강아지', '사슴', '판다'];
const hash = (s) => crypto.createHash('sha256').update('birye-nat|' + s).digest();
const pseudo = (id, suffix) => { const h = hash(id); return `${ADJ[h[0] % ADJ.length]} ${ANI[h[1] % ANI.length]} ${String(h[2] * 256 + h[3]).slice(-3).padStart(3, '0')}${suffix || ''}`; };
const publicId = (id) => hash(id).toString('hex').slice(0, 12);
const score = (metric, state) => (metric === 'outfits' ? E.lc(state).outfits : E._a(state));

function rankRows(rows) { // 같은 점수는 같은 순위(점수 0 이하는 순위 없음)
  const sorted = [...rows].sort((a, b) => b.score - a.score || String(a.displayName).localeCompare(String(b.displayName), 'ko'));
  let rank = 0;
  return sorted.map((r, i, arr) => { if (i === 0 || r.score !== arr[i - 1].score) rank = i + 1; return { ...r, rank: r.score > 0 ? rank : null }; });
}

const natCache = { at: 0, data: null };
async function nationalSnapshot(ctx) {
  if (natCache.data && ctx.now() - natCache.at < 60000) return natCache.data;
  const all = (await ctx.store.get('birye/classes')) || {};
  const snap = [];
  for (const [cid, node] of Object.entries(all)) {
    const meta = node.meta;
    if (!meta || C.classExpired(meta, ctx.now() - 30 * C.DAY)) continue; // 종료 후 30일 지난 학급은 제외
    const enabled = !meta.national || meta.national.enabled !== false;
    if (!enabled) continue;
    const students = Object.entries(node.students || {}).map(([sid, r]) => ({ sid, name: r.name, suspended: !!r.suspended, state: C.parseState(r) })).filter((x) => x.state);
    const teachers = [];
    for (const [tid, r] of Object.entries(node.teacherPlay || {})) {
      if (node.members && node.members[tid]) { const st = C.parseState(r); if (st) teachers.push({ tid, state: st }); }
    }
    snap.push({ cid, meta, students, teachers });
  }
  natCache.at = ctx.now(); natCache.data = snap;
  return snap;
}

async function nationalHandler(ctx) {
  if (ctx.method !== 'GET') throw new U.HttpError(405, '지원하지 않는 요청이에요.');
  const scope = ctx.query.scope === 'individual' ? 'individual' : 'class';
  const metric = ctx.query.metric === 'outfits' ? 'outfits' : 'learning';
  const v = await viewer(ctx, ctx.query.classId);
  const snap = await nationalSnapshot(ctx);
  const enabledMine = !v.meta.national || v.meta.national.enabled !== false;

  const people = [];   // 개인
  const classRows = []; // 학급
  let participants = 0;
  for (const c of snap) {
    const active = c.students.filter((s) => !s.suspended);
    participants += active.length;
    const label = (c.meta.national && c.meta.national.publicName) || pseudo(c.cid, ' 반');
    let total = 0, best = null;
    for (const s of active) {
      const sc = score(metric, s.state);
      total += sc;
      if (!best || sc > best.sc) best = { sc, state: s.state };
      const mine = v.role === 'student' && v.sid === s.sid;
      const sameClass = c.cid === v.cid;
      people.push({
        publicId: publicId(c.cid + ':' + s.sid), score: sc, displayName: sameClass ? s.name : pseudo(s.sid),
        avatarId: E.Mr(s.state), className: sameClass ? c.meta.name : label, isMe: mine, isMyClass: sameClass && !mine, isTeacher: false,
      });
    }
    for (const t of c.teachers) {
      const mine = v.role === 'teacher' && v.tid === t.tid;
      people.push({
        publicId: publicId(c.cid + ':t:' + t.tid), score: score(metric, t.state), displayName: c.cid === v.cid ? (t.state.nickname || '선생님') : pseudo('t' + t.tid),
        avatarId: E.Mr(t.state), className: c.cid === v.cid ? c.meta.name : label, isMe: mine, isMyClass: c.cid === v.cid && !mine, isTeacher: true,
      });
    }
    if (active.length) {
      classRows.push({
        publicId: publicId(c.cid), score: Math.round((total / active.length) * 100) / 100, participants: active.length, total,
        displayName: label, avatarId: best ? E.Mr(best.state) : null, isMe: false, isMyClass: c.cid === v.cid,
      });
    }
  }
  const rows = rankRows(scope === 'class' ? classRows : people);
  const mine = rows.find((r) => (scope === 'class' ? r.isMyClass : r.isMe)) || null;
  return {
    status: 200,
    json: {
      scope, metric, enabled: enabledMine, updatedAt: new Date(natCache.at || ctx.now()).toISOString(), refreshing: false, pending: 0,
      participants, classes: snap.length, maxLearning: MAX_LEARNING, rows: rows.slice(0, 50), mine, viewerRole: v.role,
    },
  };
}

async function nationalSettingsHandler(ctx) {
  const cid = String(ctx.method === 'GET' ? ctx.query.classId : ctx.body.classId) || '';
  const s = await C.teacherSession(ctx);
  const role = await C.teacherRole(ctx, s.tid, cid);
  const meta = await ctx.store.get(P.meta(cid));
  if (!meta) throw U.notFound('학급을 찾지 못했어요.');
  const view = (m) => ({ classId: cid, enabled: !m.national || m.national.enabled !== false, publicName: (m.national && m.national.publicName) || '', canManage: role === 'owner' });
  if (ctx.method === 'GET') return { status: 200, json: view(meta) };
  if (ctx.method !== 'POST') throw new U.HttpError(405, '지원하지 않는 요청이에요.');
  if (role !== 'owner') throw U.forbidden('학급 소유 선생님만 바꿀 수 있어요.');
  const publicName = U.nfkc(ctx.body.publicName);
  if (publicName && !/^[가-힣a-zA-Z0-9 _-]{2,30}$/.test(publicName)) throw U.bad('공개 학급 별명은 한글·영문·숫자·공백·밑줄·붙임표로 2~30자 입력해 주세요.');
  const national = { enabled: ctx.body.enabled !== false, publicName };
  await ctx.store.set(`${P.meta(cid)}/national`, national);
  natCache.data = null;
  return { status: 200, json: view({ ...meta, national }) };
}

// ---------------------------------------------------------------- 우리 반 친구 집 구경
async function housesHandler(ctx) {
  const v = await viewer(ctx, ctx.query.classId);
  const studs = (await ctx.store.get(P.students(v.cid))) || {};
  const list = Object.entries(studs).filter(([, r]) => !r.suspended).map(([sid, r]) => ({ sid, name: r.name, state: C.parseState(r) })).filter((x) => x.state);
  const pub = (x) => ({ id: x.sid, name: x.name, avatarId: E.Mr(x.state), isMe: v.role === 'student' && v.sid === x.sid });
  const sid = ctx.query.studentId;
  if (!sid) return { status: 200, json: { className: v.meta.name, viewerRole: v.role, students: list.slice(0, 50).map(pub) } };
  const x = list.find((i) => i.sid === sid);
  if (!x) throw U.notFound('이 학급에서 친구를 찾지 못했어요.');
  const props = E.uc(x.state).characterProps;
  return {
    status: 200,
    json: { className: v.meta.name, viewerRole: v.role, student: pub(x), house: E.xn(x.state.house), characterProps: Array.isArray(props) ? props : [] },
  };
}

module.exports = { rankingHandler, nationalHandler, nationalSettingsHandler, housesHandler };

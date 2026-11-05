// /api/teacher-entry, /api/teacher-account, /api/teacher, /api/teacher-play
const crypto = require('crypto');
const C = require('./core.js');
const { E, U, P } = C;
const { applyAction } = require('./student.js');

const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9._\-]{3,31}$/;
const CODE_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-){3,15}$/;
const WEAK = new Set(['12345678', '123456789', '1234567890', 'password', 'password1', 'qwertyui', '11111111', '00000000', 'abcd1234', 'iloveyou']);
const MAX_FAILS = 8;
const LOCK_MS = 10 * 60 * 1000;
const MAX_STUDENTS = 50;
const MAX_CLASSES = 20;
const ENTRY_TTL = 8 * 3600 * 1000;
const SESSION_TTL = 12 * 3600 * 1000;
const entryFails = { n: 0, until: 0 }; // 인스턴스 단위 간단한 무차별 대입 방지

// ============================================================ 교사 메뉴 진입 비밀번호
async function entryHandler(ctx) {
  if (ctx.method === 'GET') return { status: 200, json: { allowed: C.entryAllowed(ctx) } };
  if (ctx.method !== 'POST') throw new U.HttpError(405, '지원하지 않는 요청이에요.');
  if (ctx.body.action === 'lock') {
    ctx.clearCookie(C.ENTRY_COOKIE); ctx.clearCookie(C.TEACHER_COOKIE);
    return { status: 200, json: { ok: true } };
  }
  const expected = ctx.env.BIRYE_TEACHER_ENTRY_PASSWORD;
  if (!expected) throw new U.HttpError(503, '교사 메뉴 진입 비밀번호가 아직 설정되지 않았어요. (Vercel 환경변수 BIRYE_TEACHER_ENTRY_PASSWORD)');
  if (entryFails.until > ctx.now()) throw new U.HttpError(429, '시도가 너무 많아요. 잠시 후 다시 해 주세요.');
  const pw = typeof ctx.body.password === 'string' ? ctx.body.password : '';
  if (!pw || !U.safeEqual(pw, expected)) {
    entryFails.n += 1;
    if (entryFails.n >= 10) { entryFails.n = 0; entryFails.until = ctx.now() + LOCK_MS; }
    throw U.unauthorized('진입 비밀번호가 맞지 않아요. 다시 확인해 주세요.');
  }
  entryFails.n = 0;
  ctx.setCookie(C.ENTRY_COOKIE, { k: 'e' }, ENTRY_TTL);
  return { status: 200, json: { allowed: true } };
}

// ============================================================ 교사 계정
const makeRecovery = () => {
  const raw = crypto.randomBytes(15).toString('hex').toUpperCase(); // 30자
  return raw.match(/.{1,5}/g).join('-');
};
function checkPassword(ctx, pw, username) {
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 72) throw U.bad('비밀번호는 8~72자로 입력해 주세요.');
  if (WEAK.has(pw.toLowerCase()) || (username && pw.toLowerCase() === String(username).toLowerCase())) throw U.bad('쉽게 추측되는 비밀번호는 사용할 수 없어요.');
  const entry = ctx.env.BIRYE_TEACHER_ENTRY_PASSWORD;
  if (entry && U.safeEqual(pw, entry)) throw U.bad('공통 진입 비밀번호는 개인 비밀번호로 사용할 수 없어요.');
}
async function findTeacher(ctx, username) {
  const key = U.keyOf(username);
  const tid = await ctx.store.get(P.teacherName(key));
  if (!tid) return null;
  const rec = await ctx.store.get(P.teacher(tid));
  return rec ? { tid, rec } : null;
}
const startSession = (ctx, tid, rec) => ctx.setCookie(C.TEACHER_COOKIE, { k: 't', tid, v: rec.tokenVersion }, SESSION_TTL);

async function guardLogin(ctx, tid, rec, ok, failMsg) {
  if (rec.lockUntil && rec.lockUntil > ctx.now()) throw new U.HttpError(429, '여러 번 틀렸어요. 잠시 후 다시 시도해 주세요.');
  if (!ok) {
    const fails = (rec.fails || 0) + 1;
    await ctx.store.update(P.teacher(tid), { fails: fails >= MAX_FAILS ? 0 : fails, lockUntil: fails >= MAX_FAILS ? ctx.now() + LOCK_MS : 0 });
    throw U.unauthorized(failMsg);
  }
  if (rec.fails || rec.lockUntil) await ctx.store.update(P.teacher(tid), { fails: 0, lockUntil: 0 });
}

async function accountHandler(ctx) {
  if (ctx.method !== 'POST') throw new U.HttpError(405, '지원하지 않는 요청이에요.');
  C.requireEntry(ctx);
  const b = ctx.body;
  const action = b.action;
  const username = U.nfkc(b.username);

  if (action === 'register') {
    if (!USERNAME_RE.test(username)) throw U.bad('교사 아이디는 영문·숫자로 시작하는 4~32자(영문·숫자·마침표·밑줄·하이픈)로 입력해 주세요.');
    if (b.acceptedPolicy !== true) throw U.bad('개인정보 처리 안내에 동의해 주세요.');
    checkPassword(ctx, b.password, username);
    const tid = U.newId(9);
    const claim = await ctx.store.transaction(P.teacherName(U.keyOf(username)), (cur) => (cur === null ? tid : undefined));
    if (!claim.committed || claim.value !== tid) throw U.conflict('이미 사용 중인 아이디예요.');
    const recovery = makeRecovery();
    const rec = {
      username, pass: await U.hashSecret(b.password), recovery: await U.hashSecret(recovery),
      tokenVersion: 1, createdAt: ctx.now(),
    };
    await ctx.store.set(P.teacher(tid), rec);
    await C.bump(ctx.store, 'activeTeachers', 1);
    startSession(ctx, tid, rec);
    return { status: 200, json: { account: { username }, recoveryCode: recovery } };
  }

  if (action === 'login') {
    const t = await findTeacher(ctx, username);
    const msg = '아이디 또는 비밀번호가 맞지 않아요.';
    if (!t) { await U.hashSecret('x'); throw U.unauthorized(msg); }
    await guardLogin(ctx, t.tid, t.rec, await U.verifySecret(b.password, t.rec.pass), msg);
    startSession(ctx, t.tid, t.rec);
    return { status: 200, json: { account: { username: t.rec.username } } };
  }

  if (action === 'recover') {
    const t = await findTeacher(ctx, username);
    const msg = '아이디 또는 복구코드가 맞지 않아요.';
    if (!t) { await U.hashSecret('x'); throw U.unauthorized(msg); }
    const code = String(b.recoveryCode || '').trim().toUpperCase();
    await guardLogin(ctx, t.tid, t.rec, await U.verifySecret(code, t.rec.recovery), msg);
    checkPassword(ctx, b.password, t.rec.username);
    const recovery = makeRecovery();
    const next = { ...t.rec, pass: await U.hashSecret(b.password), recovery: await U.hashSecret(recovery), tokenVersion: (t.rec.tokenVersion || 0) + 1 };
    await ctx.store.set(P.teacher(t.tid), next);
    startSession(ctx, t.tid, next);
    return { status: 200, json: { account: { username: t.rec.username }, recoveryCode: recovery } };
  }

  if (action === 'logout') { ctx.clearCookie(C.TEACHER_COOKIE); return { status: 200, json: { ok: true } }; }

  const s = await C.teacherSession(ctx);
  const verifyCurrent = async () => {
    if (!(await U.verifySecret(b.current, s.rec.pass))) throw U.bad('현재 비밀번호가 맞지 않아요.');
  };
  if (action === 'changePassword') {
    await verifyCurrent();
    checkPassword(ctx, b.password, s.rec.username);
    const next = { ...s.rec, pass: await U.hashSecret(b.password), tokenVersion: (s.rec.tokenVersion || 0) + 1 };
    await ctx.store.set(P.teacher(s.tid), next);
    startSession(ctx, s.tid, next); // 이 기기는 계속 로그인, 다른 기기는 종료
    return { status: 200, json: { ok: true } };
  }
  if (action === 'rotateRecovery') {
    await verifyCurrent();
    const recovery = makeRecovery();
    await ctx.store.update(P.teacher(s.tid), { recovery: await U.hashSecret(recovery) });
    return { status: 200, json: { recoveryCode: recovery } };
  }
  if (action === 'deleteAccount') {
    await verifyCurrent();
    if (U.keyOf(b.confirm) !== U.keyOf(s.rec.username)) throw U.bad('탈퇴할 아이디를 정확히 입력해 주세요.');
    const classes = (await ctx.store.get(P.teacherClasses(s.tid))) || {};
    if (Object.values(classes).includes('owner')) throw U.bad('소유한 학급을 먼저 삭제하거나 다른 교사에게 이전해 주세요.');
    for (const cid of Object.keys(classes)) {
      await ctx.store.remove(`${P.members(cid)}/${s.tid}`);
      await ctx.store.remove(P.tplay(cid, s.tid));
    }
    await ctx.store.remove(P.teacherClasses(s.tid));
    await ctx.store.remove(P.teacherName(U.keyOf(s.rec.username)));
    await ctx.store.remove(P.teacher(s.tid));
    await C.bump(ctx.store, 'activeTeachers', -1);
    ctx.clearCookie(C.TEACHER_COOKIE);
    return { status: 200, json: { ok: true } };
  }
  throw U.bad('알 수 없는 요청이에요.');
}

// ============================================================ 학급 관리
function basisFrom(reg, teacherName, now) {
  const r = reg || {};
  const base = {
    version: 1, mode: r.mode, verifiedOn: r.verifiedOn, method: r.method || '', evidence: String(r.evidence || '').trim(),
    confirmed: r.confirmed === true, recordedBy: teacherName, policyVersion: 'birye-2026-1', recordedAt: new Date(now).toISOString(),
  };
  const json = JSON.stringify(base);
  if (!E.no(json)) throw U.bad('학생 등록 근거(확인 방법·날짜·내용·확인 체크)를 모두 입력해 주세요.');
  return json;
}
function validName(name) {
  const n = U.nfkc(name);
  if (!n || n.length > 40) throw U.bad('이름 또는 별명은 1~40자로 입력해 주세요.');
  return n;
}
function validStudentPw(pw) {
  if (typeof pw !== 'string' || !/^\d{4}$/.test(pw)) throw U.bad('학생 비밀번호는 숫자 4자리로 입력해 주세요.');
  return pw;
}
function validExpires(ctx, v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw U.bad('학급 이용 종료일을 입력해 주세요.');
  const today = U.kstDate(ctx.now());
  const max = U.kstDate(ctx.now() + 365 * C.DAY);
  if (v < today) throw U.bad('이용 종료일은 오늘 이후여야 해요.');
  if (v > max) throw U.bad('이용 종료일은 1년 안으로 정해 주세요.');
  return v;
}

async function listDashboard(ctx, s) {
  const mine = (await ctx.store.get(P.teacherClasses(s.tid))) || {};
  const classes = [], students = [], requests = [];
  await Promise.all(Object.entries(mine).map(async ([cid, role]) => {
    const [meta, studs, reqs] = await Promise.all([ctx.store.get(P.meta(cid)), ctx.store.get(P.students(cid)), ctx.store.get(P.requests(cid))]);
    if (!meta) return;
    classes.push({ id: cid, name: meta.name, code: meta.code, expires: meta.expires, role: role === 'owner' ? 'owner' : 'co', settings: C.settingsOf(meta), createdAt: meta.createdAt || 0 });
    for (const [sid, rec] of Object.entries(studs || {})) {
      students.push({ id: sid, name: rec.name, class_id: cid, state: C.parseState(rec), basis: rec.basis || '', suspended: !!rec.suspended, revision: rec.revision || 0 });
    }
    for (const [id, r] of Object.entries(reqs || {})) requests.push(C.publicRequest(id, r));
  }));
  classes.sort((a, b) => a.createdAt - b.createdAt);
  requests.sort((a, b) => String(b.created).localeCompare(String(a.created)));
  return { teacher: { id: s.tid, username: s.rec.username }, classes: classes.map(({ createdAt, ...c }) => c), students, requests };
}

async function loadStudent(ctx, cid, sid) {
  const rec = await ctx.store.get(P.student(cid, sid));
  if (!rec) throw U.notFound('학생을 찾지 못했어요.');
  return rec;
}

async function createStudent(ctx, s, cid, meta, { name, password, nickname, registration }, existing) {
  const nm = validName(name);
  validStudentPw(password);
  const key = U.keyOf(nm);
  if (existing.names.has(key)) throw U.bad(`이미 등록된 이름이에요: ${nm}`);
  const settings = C.settingsOf(meta);
  const state = C.newStudentState(settings);
  if (nickname) {
    const nick = E.va(nickname);
    if (existing.nicks.has(nick.toLowerCase())) throw U.bad(`이미 사용 중인 닉네임이에요: ${nick}`);
    state.nickname = nick;
    existing.nicks.add(nick.toLowerCase());
  }
  existing.names.add(key);
  const sid = U.newId(9);
  const rec = {
    name: nm, nameKey: key, pass: await U.hashSecret(password), stateJson: JSON.stringify(state), revision: 0,
    suspended: false, basis: basisFrom(registration, s.rec.username, ctx.now()), tokenVersion: 1, createdAt: ctx.now(),
  };
  return { sid, rec, key };
}

async function teacherHandler(ctx) {
  const s = await C.teacherSession(ctx);
  if (ctx.method === 'GET') return { status: 200, json: await listDashboard(ctx, s) };
  if (ctx.method !== 'POST') throw new U.HttpError(405, '지원하지 않는 요청이에요.');
  const b = ctx.body;
  const action = String(b.action || '');
  const now = ctx.now();

  // ---- 학급 생성 ----
  if (action === 'createClass') {
    const mine = (await ctx.store.get(P.teacherClasses(s.tid))) || {};
    if (Object.keys(mine).length >= MAX_CLASSES) throw U.bad('만들 수 있는 학급 수를 넘었어요.');
    const name = U.nfkc(b.name);
    if (!name || name.length > 40) throw U.bad('학급 이름은 1~40자로 입력해 주세요.');
    const code = U.nfkc(b.code).toUpperCase();
    if (!CODE_RE.test(code)) throw U.bad('학급 코드는 영문·숫자·하이픈 4~16자로 입력해 주세요.');
    const expires = validExpires(ctx, b.expires);
    const cid = U.newId(9);
    const claim = await ctx.store.transaction(P.code(code), (cur) => (cur === null ? cid : undefined));
    if (!claim.committed || claim.value !== cid) throw U.conflict('이미 사용 중인 학급 코드예요. 다른 코드를 정해 주세요.');
    await ctx.store.set(P.meta(cid), { name, code, expires, settings: { maxStage: 3, advanced: true, ranking: true }, ownerId: s.tid, createdAt: now, national: { enabled: true, publicName: '' } });
    await ctx.store.set(`${P.members(cid)}/${s.tid}`, 'owner');
    await ctx.store.set(`${P.teacherClasses(s.tid)}/${cid}`, 'owner');
    await C.bump(ctx.store, 'currentClasses', 1);
    await C.bump(ctx.store, 'classesCreatedTotal', 1);
    return { status: 200, json: { ok: true, id: cid } };
  }
  if (action === 'claimClass') {
    throw U.bad('이 서버에는 연결할 기존 학급이 없어요. 새 학급을 만들어 주세요.');
  }

  // ---- 이하 학급 단위 ----
  const cid = String(b.classId || '');
  const role = await C.teacherRole(ctx, s.tid, cid);
  const owner = role === 'owner';
  const meta = await ctx.store.get(P.meta(cid));
  if (!meta) throw U.notFound('학급을 찾지 못했어요.');

  switch (action) {
    case 'classDetails': {
      const name = U.nfkc(b.name);
      if (!name || name.length > 40) throw U.bad('학급 이름은 1~40자로 입력해 주세요.');
      const expires = validExpires(ctx, b.expires);
      await ctx.store.update(P.meta(cid), { name, expires });
      return { status: 200, json: { ok: true } };
    }
    case 'settings': {
      const next = {
        maxStage: C.clampInt(b.maxStage, 0, E.mi.length - 1, null),
        advanced: b.advanced === true,
        ranking: b.ranking === undefined ? C.settingsOf(meta).ranking : b.ranking !== false,
      };
      if (next.maxStage === null) throw U.bad('열어 둘 단계를 확인해 주세요.');
      await ctx.store.set(`${P.meta(cid)}/settings`, next);
      return { status: 200, json: { ok: true } };
    }
    case 'addStudent':
    case 'bulkAddStudents': {
      const studs = (await ctx.store.get(P.students(cid))) || {};
      const ex = { names: new Set(Object.values(studs).map((r) => r.nameKey)), nicks: new Set(Object.values(studs).map((r) => (C.parseState(r) || {}).nickname).filter(Boolean).map((n) => n.toLowerCase())) };
      const rows = action === 'addStudent' ? [{ name: b.name, password: b.password, nickname: b.nickname }] : Array.isArray(b.rows) ? b.rows : [];
      if (!rows.length) throw U.bad('등록할 학생이 없어요.');
      if (Object.keys(studs).length + rows.length > MAX_STUDENTS) throw U.bad(`학급 정원 ${MAX_STUDENTS}명을 넘어요.`);
      const made = [];
      for (const row of rows) made.push(await createStudent(ctx, s, cid, meta, { ...row, registration: b.registration }, ex));
      const upd = {};
      for (const m of made) { upd[`students/${m.sid}`] = m.rec; upd[`names/${U.encKey(m.key)}`] = m.sid; }
      await ctx.store.update(P.cls(cid), upd);
      await C.bump(ctx.store, 'currentStudents', made.length);
      return { status: 200, json: { ok: true, count: made.length } };
    }
    case 'deleteStudent': {
      const rec = await loadStudent(ctx, cid, b.studentId);
      if (U.keyOf(b.confirm) !== rec.nameKey) throw U.bad('삭제하려면 학생 이름을 정확히 입력해 주세요.');
      await removeStudent(ctx, cid, b.studentId, rec);
      return { status: 200, json: { ok: true } };
    }
    case 'resetPassword': {
      const rec = await loadStudent(ctx, cid, b.studentId);
      validStudentPw(b.password);
      await ctx.store.update(P.student(cid, b.studentId), { pass: await U.hashSecret(b.password), tokenVersion: (rec.tokenVersion || 0) + 1, fails: 0, lockUntil: 0 });
      return { status: 200, json: { ok: true } };
    }
    case 'rename': {
      const rec = await loadStudent(ctx, cid, b.studentId);
      const nm = validName(b.name);
      const key = U.keyOf(nm);
      if (key !== rec.nameKey) {
        const claim = await ctx.store.transaction(`${P.names(cid)}/${U.encKey(key)}`, (cur) => (cur === null ? b.studentId : undefined));
        if (!claim.committed || claim.value !== b.studentId) throw U.conflict('이미 등록된 이름이에요.');
        await ctx.store.remove(`${P.names(cid)}/${U.encKey(rec.nameKey)}`);
      }
      await ctx.store.update(P.student(cid, b.studentId), { name: nm, nameKey: key });
      return { status: 200, json: { ok: true } };
    }
    case 'nickname': {
      const nick = E.va(b.nickname);
      const studs = (await ctx.store.get(P.students(cid))) || {};
      for (const [id, r] of Object.entries(studs)) {
        if (id !== b.studentId && String((C.parseState(r) || {}).nickname || '').toLowerCase() === nick.toLowerCase()) throw U.bad('이미 사용 중인 닉네임이에요.');
      }
      await mutateStudentState(ctx, cid, b.studentId, (st) => { st.nickname = nick; });
      return { status: 200, json: { ok: true } };
    }
    case 'suspend': {
      await loadStudent(ctx, cid, b.studentId);
      await ctx.store.update(P.student(cid, b.studentId), { suspended: b.suspended === true });
      return { status: 200, json: { ok: true } };
    }
    case 'registrationBasis': {
      await loadStudent(ctx, cid, b.studentId);
      await ctx.store.update(P.student(cid, b.studentId), { basis: basisFrom(b.registration, s.rec.username, now) });
      return { status: 200, json: { ok: true } };
    }
    case 'downloadStudent': {
      const rec = await loadStudent(ctx, cid, b.studentId);
      const reqs = Object.entries((await ctx.store.get(P.requests(cid))) || {}).filter(([, r]) => r.studentId === b.studentId).map(([id, r]) => C.publicRequest(id, r, rec.name));
      return { status: 200, json: { record: { name: rec.name, className: meta.name, registeredAt: rec.createdAt, registrationBasis: rec.basis || '', state: C.parseState(rec), requests: reqs } } };
    }
    case 'resolveRequest': {
      const status = b.status === '처리 완료' ? '처리 완료' : '추가 확인';
      const response = String(b.response || '').trim();
      if (response.length < 4 || response.length > 500) throw U.bad('학생에게 안내할 내용을 4~500자로 적어 주세요.');
      const r = await ctx.store.get(`${P.requests(cid)}/${b.requestId}`);
      if (!r || r.studentId !== b.studentId) throw U.notFound('요청을 찾지 못했어요.');
      await ctx.store.update(`${P.requests(cid)}/${b.requestId}`, { status, response, resolved: new Date(now).toISOString() });
      return { status: 200, json: { ok: true } };
    }
    case 'members': {
      const members = (await ctx.store.get(P.members(cid))) || {};
      const list = [];
      for (const [tid, r] of Object.entries(members)) {
        const t = await ctx.store.get(P.teacher(tid));
        if (t) list.push({ id: tid, username: t.username, role: r === 'owner' ? 'owner' : 'co' });
      }
      list.sort((a, b2) => (a.role === 'owner' ? -1 : 1) - (b2.role === 'owner' ? -1 : 1));
      return { status: 200, json: { members: list } };
    }
    case 'addTeacher':
    case 'transferClass':
    case 'removeTeacher': {
      if (!owner) throw U.forbidden('학급 소유자만 할 수 있어요.');
      if (!(await U.verifySecret(b.current, s.rec.pass))) throw U.bad('내 계정의 현재 비밀번호가 맞지 않아요.');
      if (action === 'removeTeacher') {
        const target = String(b.teacherId || '');
        if ((await ctx.store.get(`${P.members(cid)}/${target}`)) !== 'co') throw U.bad('해제할 공동 교사를 확인해 주세요.');
        await ctx.store.remove(`${P.members(cid)}/${target}`);
        await ctx.store.remove(`${P.teacherClasses(target)}/${cid}`);
        await ctx.store.remove(P.tplay(cid, target));
        return { status: 200, json: { ok: true } };
      }
      const t = await findTeacher(ctx, b.username);
      if (!t) throw U.bad('가입한 교사 아이디를 찾지 못했어요.');
      if (t.tid === s.tid) throw U.bad('본인 계정은 선택할 수 없어요.');
      await ctx.store.set(`${P.members(cid)}/${t.tid}`, action === 'transferClass' ? 'owner' : 'co');
      await ctx.store.set(`${P.teacherClasses(t.tid)}/${cid}`, action === 'transferClass' ? 'owner' : 'co');
      if (action === 'transferClass') {
        await ctx.store.set(`${P.members(cid)}/${s.tid}`, 'co');
        await ctx.store.set(`${P.teacherClasses(s.tid)}/${cid}`, 'co');
        await ctx.store.update(P.meta(cid), { ownerId: t.tid });
      }
      return { status: 200, json: { ok: true } };
    }
    case 'leaveClass': {
      if (owner) throw U.bad('학급 소유자는 나갈 수 없어요. 소유권을 이전하거나 학급을 삭제해 주세요.');
      await ctx.store.remove(`${P.members(cid)}/${s.tid}`);
      await ctx.store.remove(`${P.teacherClasses(s.tid)}/${cid}`);
      await ctx.store.remove(P.tplay(cid, s.tid));
      return { status: 200, json: { ok: true } };
    }
    case 'deleteClass': {
      if (!owner) throw U.forbidden('학급 소유자만 삭제할 수 있어요.');
      if (U.nfkc(b.confirm) !== meta.name) throw U.bad('삭제하려면 학급 이름을 정확히 입력해 주세요.');
      const studs = (await ctx.store.get(P.students(cid))) || {};
      const members = (await ctx.store.get(P.members(cid))) || {};
      for (const tid of Object.keys(members)) await ctx.store.remove(`${P.teacherClasses(tid)}/${cid}`);
      await ctx.store.remove(P.code(meta.code));
      await ctx.store.remove(P.cls(cid));
      await C.bump(ctx.store, 'currentClasses', -1);
      await C.bump(ctx.store, 'currentStudents', -Object.keys(studs).length);
      return { status: 200, json: { ok: true } };
    }
    default:
      throw U.bad('알 수 없는 요청이에요.');
  }
}

async function mutateStudentState(ctx, cid, sid, fn) {
  const r = await ctx.store.transaction(P.student(cid, sid), (cur) => {
    if (cur === null) return null;
    const st = C.parseState(cur);
    fn(st);
    return { ...cur, stateJson: JSON.stringify(st), revision: (cur.revision || 0) + 1 };
  });
  if (!r.committed) throw U.notFound('학생을 찾지 못했어요.');
}

async function removeStudent(ctx, cid, sid, rec) {
  await ctx.store.remove(P.student(cid, sid));
  await ctx.store.remove(`${P.names(cid)}/${U.encKey(rec.nameKey)}`);
  const reqs = (await ctx.store.get(P.requests(cid))) || {};
  for (const [id, r] of Object.entries(reqs)) if (r.studentId === sid) await ctx.store.remove(`${P.requests(cid)}/${id}`);
  await C.bump(ctx.store, 'currentStudents', -1);
}

// ============================================================ 교사 플레이 (교사도 셰프로 플레이)
async function teacherPlayHandler(ctx) {
  const s = await C.teacherSession(ctx);
  const cid = String(ctx.method === 'GET' ? ctx.query.classId : ctx.body.classId) || '';
  await C.teacherRole(ctx, s.tid, cid);
  const meta = await ctx.store.get(P.meta(cid));
  if (!meta) throw U.notFound('학급을 찾지 못했어요.');
  const settings = C.settingsOf(meta);
  const path = P.tplay(cid, s.tid);
  const info = { id: s.tid, classId: cid, username: s.rec.username, className: meta.name };

  if (ctx.method === 'GET') {
    let rec = await ctx.store.get(path);
    if (!rec) {
      rec = { stateJson: JSON.stringify(C.newStudentState(settings)), revision: 0, createdAt: ctx.now() };
      await ctx.store.set(path, rec);
    }
    return { status: 200, json: { teacher: info, state: C.parseState(rec), settings, revision: rec.revision || 0 } };
  }
  if (ctx.method !== 'POST') throw new U.HttpError(405, '지원하지 않는 요청이에요.');
  if (!(await ctx.store.get(path))) await ctx.store.set(path, { stateJson: JSON.stringify(C.newStudentState(settings)), revision: 0, createdAt: ctx.now() });
  const rev = Number.isInteger(ctx.body.revision) ? ctx.body.revision : undefined;
  const out = await applyAction(ctx, path, rev, settings, ctx.body.action);
  return { status: 200, json: out };
}

module.exports = { entryHandler, accountHandler, teacherHandler, teacherPlayHandler };

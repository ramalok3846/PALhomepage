// 만 14세 미만 회원의 외부 메일 — 법정대리인이 허용하고, 허용한 주소하고만 주고받아요. (lib/palmail-core.js 가 불러요)
//   보호자 확인: 가입 때와 같은 이메일 링크 로그인. ID 토큰의 인증된 이메일이 minors/{아동}.guardian.email 과 같고, 30분 안에 로그인해야 해요.
//   저장(서버 전용): palmail/guardian/{아동 uid} = { external, allow:{키:{a,label}}, v, at, by, name } · palmail/guardianLog/{아동 uid}/{번호}
const minor = require('./minor.js');
const kids = require('./paldrive-guardian.js');

const VERSION = '2026-12-25';
const MAX_ALLOW = 20;
const FRESH_SEC = 30 * 60;
const UID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const keyOf = (a) => encodeURIComponent(a).replace(/\./g, '%2E');
const val = async (db, p) => (await db.ref(p).get()).val();

/** 아동의 외부 메일 허용 상태 → { ok, allow:[{address,label}] } */
async function permit(db, uid) {
  const g = (await val(db, `palmail/guardian/${uid}`)) || {};
  return { ok: g.external === true && g.v === VERSION, allow: Object.values(g.allow || {}).map((x) => ({ address: x.a, label: x.label || '' })) };
}

/** ctx: { admin, db, me, t, b, action, domain, HttpError, parseList } */
async function run({ admin, db, me, t, b, action, domain, HttpError, parseList }) {
  if (action === 'guardianList') return list({ db, me, t, HttpError });
  const child = String(b.child || '');
  if (!UID_RE.test(child)) throw new HttpError(400, 'bad_id');
  const rec = await val(db, `minors/${child}`);
  const email = String(me.email || '').toLowerCase();
  // 없는 요청과 남의 아이는 같은 답을 줘요
  if (!rec || !rec.guardian || me.email_verified !== true || !email || rec.guardian.email !== email || me.uid === child) throw new HttpError(403, 'not_guardian', '이 아이의 보호자 이메일로 확인된 로그인이 필요해요.');
  if (!(Number(me.auth_time) > t / 1000 - FRESH_SEC)) throw new HttpError(401, 'reauth_required', '보안을 위해 보호자 이메일로 다시 확인해 주세요.');
  let account = null; try { account = await admin.auth().getUser(child); } catch (e) { account = null; }
  if (account && String(account.email || '').toLowerCase() === email) throw new HttpError(403, 'self_guardian', '아이 계정과 보호자 이메일이 같아서 관리할 수 없어요. 고객지원으로 문의해 주세요.');
  const mi = await minor.minorInfo(db, child, t);
  if (action === 'guardianRelease') return release({ db, t, b, child, rec, mi, email, HttpError });
  if (mi.status !== 'approved') throw new HttpError(409, 'not_approved', '먼저 가입 동의를 마쳐 주세요.');

  if (action === 'guardianSet') {
    const on = b.external === true;
    if (on && (b.agree !== true || String(b.version || '') !== VERSION)) throw new HttpError(400, 'agree_required', '약관과 국외 이전 내용에 동의해 주세요.');
    const name = String(b.name || '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 60);
    if (on && name.length < 2) throw new HttpError(400, 'name_required', '보호자 이름을 적어 주세요.');
    const drive = b.drive && typeof b.drive === 'object' ? kids.normalize(b.drive) : null;
    if (drive && kids.needsAgree(drive) && (b.agree !== true || String(b.version || '') !== VERSION)) throw new HttpError(400, 'agree_required', '약관과 국외 이전 내용에 동의해 주세요.');
    if (drive && kids.needsAgree(drive) && name.length < 2) throw new HttpError(400, 'name_required', '보호자 이름을 적어 주세요.');
    const list = Array.isArray(b.allow) ? b.allow : [];
    if (list.length > MAX_ALLOW) throw new HttpError(400, 'too_many_allowed', `허용 주소는 ${MAX_ALLOW}개까지예요.`);
    const allow = {};
    for (const x of list) {
      const { list: one, bad } = parseList(String((x && x.address) || ''), domain);
      if (bad.length || one.length !== 1) throw new HttpError(400, 'bad_address', '주소를 확인해 주세요: ' + String((x && x.address) || '').slice(0, 80));
      if (one[0].endsWith('@' + domain)) continue; // PAL 회원끼리는 원래 주고받을 수 있어요
      allow[keyOf(one[0])] = { a: one[0], label: String((x && x.label) || '').trim().slice(0, 20) };
    }
    const next = { external: on, allow: Object.keys(allow).length ? allow : null, v: VERSION, at: t, by: email, name };
    await db.ref(`palmail/guardian/${child}`).set(next);
    if (drive) await db.ref(`paldrive/guardian/${child}`).set({ ...drive, friends: drive.friends.length ? drive.friends : null, at: t, by: email, v: VERSION });
    await db.ref(`palmail/guardianLog/${child}`).push({ at: t, by: email, name, external: on, allow: Object.values(allow).map((x) => x.a), ...(drive ? { drive: drive.mode } : {}), v: VERSION });
  }
  const p = await permit(db, child);
  return { child: { id: (await val(db, `users/${child}/username`)) || '', underAge: mi.underAge }, external: p.ok, allow: p.allow, drive: kids.normalize(await kids.read(db, child)), version: VERSION, max: MAX_ALLOW };
}

// 이 보호자 이메일에 연결된 아이 목록
async function list({ db, me, t, HttpError }) {
  const email = String(me.email || '').toLowerCase();
  if (me.email_verified !== true || !email) throw new HttpError(403, 'not_guardian', '보호자 이메일로 확인된 로그인이 필요해요.');
  if (!(Number(me.auth_time) > t / 1000 - FRESH_SEC)) throw new HttpError(401, 'reauth_required', '보안을 위해 보호자 이메일로 다시 확인해 주세요.');
  const all = (await val(db, 'minors')) || {};
  const children = [];
  for (const [uid, rec] of Object.entries(all)) {
    if (!rec || !rec.guardian || rec.guardian.email !== email || uid === me.uid) continue;
    const age = minor.ageOn(rec.birth, t);
    const status = rec.status === 'approved' || rec.status === 'rejected' ? rec.status : 'pending';
    children.push({ uid, id: (await val(db, `users/${uid}/username`)) || '', age, status, canRelease: status === 'approved' && age != null && age >= 14 });
  }
  return { children };
}

// 자녀 독립: 만 14세 이상이 된 아이의 보호자 연결과 보호 설정, 생년월일·보호자 정보를 지워요 (되돌릴 수 없어요)
async function release({ db, t, b, child, rec, mi, email, HttpError }) {
  if (mi.status !== 'approved') throw new HttpError(409, 'not_approved', '가입 동의가 끝난 아이만 독립 처리할 수 있어요.');
  const age = minor.ageOn(rec.birth, t);
  if (age == null || age < 14) throw new HttpError(409, 'too_young', '만 14세가 되면 독립 처리할 수 있어요.');
  if (b.confirm !== true) throw new HttpError(400, 'confirm_required', '확인이 필요해요.');
  await db.ref(`palmail/guardianLog/${child}`).push({ at: t, by: email, released: true });
  if (await val(db, `users/${child}/consent`)) await db.ref(`users/${child}/consent`).update({ minor: false, age14: true });
  await db.ref(`palmail/guardian/${child}`).remove();
  await db.ref(`paldrive/guardian/${child}`).remove();
  await db.ref(`minors/${child}`).remove();
  return { released: true };
}

module.exports = { run, permit, keyOf, VERSION };

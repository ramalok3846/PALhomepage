// PAL 통합 요금제 · 크레딧 · 쿠폰 API (Vercel Node 함수, firebase-admin)
//
// 필요한 환경변수는 api/admin-accounts.js 와 같습니다: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
// 결제(카드 등)를 실제로 받으려면 결제사 키가 더 필요해요 (아래 checkout 참고) — 지금은 "준비 중" 응답만 합니다.
//
// 저장 위치(Realtime Database)
//   plans/{id}                 요금제 정의 (누구나 읽기, 요금 담당만 쓰기)         — 규칙으로 보호
//   billing/{uid}              { plan, planUntil, credits, updatedAt }             — 본인만 읽기, 서버만 쓰기
//   billingLedger/{uid}/{key}  { ts, delta, reason, by }                           — 본인만 읽기, 서버만 쓰기
//   coupons/{CODE}             { type, credits, plan, days, maxUses, used, expiresAt, active, note } — 요금 담당만
//   couponUses/{CODE}/{uid}    사용 기록(1인 1회)                                  — 서버만
//   benefitConfig/{kind}       { enabled, credits, windowDays } kind = birthday | anniversary (누구나 읽기, 요금 담당만 쓰기)
//   benefits/{uid}/{kind}/{year}  받은 기록(해마다 1회)                            — 본인만 읽기, 서버만 쓰기
//   creditConfig/expiryDays    크레딧 기본 유효기간(일, 기본 365, 0=만료 없음)  (누구나 읽기, 요금 담당만 쓰기)
//   billingLots/{uid}/{id}     크레딧 묶음 { amount, remaining, at, exp, reason }    — 서버만
//   benefitEvents/{id}         관리자가 지정한 기념일 이벤트 (서버와 요금 담당만 읽기·쓰기)
//   benefitGrants/{batch}/{uid} 한꺼번에 지급한 기록(같은 사람에게 두 번 지급 방지)  — 서버만
//   profiles/{uid}/birthday    { md:'MM-DD', agreed:true, at, v }  선택 동의로 받은 생일(월·일)  — 본인만 읽기·쓰기
//
// 호출: POST /api/billing  Authorization: Bearer <Firebase ID 토큰>  본문 { action, ... }
//   일반 회원: me · redeem · spend · checkout · benefits · claimBenefit (생일·가입 기념일 혜택)
//   결제: pay (Google Pay 토큰으로 결제 — 테스트/실제 구분)
//   요금 담당(billing 권한): lookup · grant · setPlan · bulkGrant (선택/전체 회원에게 한꺼번에 지급)
const base = require('./admin-accounts-core.js');
const Roles = require('../js/pal-roles.js');

const minorLib = require('./minor.js');
class HttpError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
const CODE_RE = /^[A-Z0-9][A-Z0-9-]{3,31}$/;
const UID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const int = (v, min, max) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
const DEF = { plan: 'free', planUntil: 0, credits: 0, updatedAt: 0 };
const DAY = 86400000;
const KINDS = ['birthday', 'anniversary'];
const KST = 9 * 3600e3;

// ---- 생일·가입 기념일 혜택 ----
// 해마다 기념일 당일부터 windowDays 일(기본 7일) 동안 한 번 받을 수 있어요. 한국 시간 기준이고, 2월 29일은 평년엔 2월 28일로 봐요.
function occurrence(year, month, day) { // 그 해의 기념일 날짜(한국 시간 0시, UTC 밀리초)
  let d = day; if (month === 2 && day === 29 && !(year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) d = 28;
  return Date.UTC(year, month - 1, d) - KST;
}
function benefitWindow(month, day, windowDays, nowMs) { // 지금 받을 수 있는 기념일이 있으면 { year, start, end }
  const y = new Date(nowMs + KST).getUTCFullYear();
  for (const year of [y, y - 1]) {
    const start = occurrence(year, month, day), end = start + windowDays * DAY;
    if (nowMs >= start && nowMs < end) return { year, start, end };
  }
  return null;
}

// ---- 관리자가 지정하는 기념일 이벤트 (benefitEvents/{id}) ----
// { name, enabled, from:'YYYY-MM-DD', to:'YYYY-MM-DD'(포함, 한국 시간), yearly, credits, planId, planDays, audience:'all'|'selected', uids:{uid:true}, excludeMinors, note }
// yearly=true 면 해마다 같은 월·일 기간에 한 번씩, 아니면 그 기간에 딱 한 번 받을 수 있어요.
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
function eventWindow(ev, nowMs) {
  const a = DATE_RE.exec(String(ev.from || '')), z = DATE_RE.exec(String(ev.to || ev.from || ''));
  if (!a || !z) return null;
  const y = new Date(nowMs + KST).getUTCFullYear();
  if (ev.yearly === true) {
    const start = Date.UTC(y, Number(a[2]) - 1, Number(a[3])) - KST, end = Date.UTC(y, Number(z[2]) - 1, Number(z[3])) - KST + DAY;
    return nowMs >= start && nowMs < end ? { key: String(y), start, end } : null;
  }
  const start = Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3])) - KST, end = Date.UTC(Number(z[1]), Number(z[2]) - 1, Number(z[3])) - KST + DAY;
  return nowMs >= start && nowMs < end ? { key: 'once', start, end } : null;
}
async function eventStates(db, uid, nowMs, minorBlocked) {
  const evs = (await db.ref('benefitEvents').get()).val() || {};
  const got = (await db.ref(`benefits/${uid}/events`).get()).val() || {};
  const out = [];
  for (const id of Object.keys(evs)) {
    const ev = evs[id]; if (!ev || ev.enabled !== true) continue;
    const win = eventWindow(ev, nowMs); if (!win) continue;
    if (ev.audience === 'selected' && !(ev.uids && ev.uids[uid] === true)) continue;
    const credits = int(ev.credits, 0, 10000000) || 0, planId = ev.planId ? String(ev.planId) : '', planDays = int(ev.planDays, 0, 3650) || 0;
    if (!credits && !planId) continue;
    const claimed = !!(got[id] && got[id][win.key]);
    const minorOff = ev.excludeMinors !== false && minorBlocked;
    out.push({ id, name: String(ev.name || '이벤트').slice(0, 60), note: String(ev.note || '').slice(0, 200), credits, planId, planDays, until: win.end, claimed, available: !claimed && !minorOff, blocked: minorOff ? 'minor' : '', _key: win.key });
  }
  return out;
}

async function benefitState(db, auth, uid, nowMs) {
  const [cfgRaw, prof, got, minor] = await Promise.all([db.ref('benefitConfig').get(), db.ref(`profiles/${uid}/birthday`).get(), db.ref(`benefits/${uid}`).get(), minorLib.minorInfo(db, uid, nowMs)]);
  const cfg = cfgRaw.val() || {}, bday = prof.val() || null, rec = got.val() || {};
  let created = null; try { const u = await auth.getUser(uid); const c = u && u.metadata && u.metadata.creationTime; const t = typeof c === 'number' ? c : Date.parse(c); created = Number.isFinite(t) ? t : null; } catch (e) {}
  const out = { blocked: minorLib.isRestricted(minor) ? 'minor' : '', kinds: {} };
  for (const kind of KINDS) {
    const c = cfg[kind] || {}, credits = int(c.credits, 0, 10000000) || 0, windowDays = int(c.windowDays, 1, 30) || 7;
    const open = c.enabled === true && credits > 0;
    let md = null, why = '';
    if (kind === 'birthday') { if (bday && bday.agreed === true && /^\d{2}-\d{2}$/.test(String(bday.md || ''))) md = [Number(bday.md.slice(0, 2)), Number(bday.md.slice(3, 5))]; else why = 'no_birthday'; }
    else if (created) { const k = new Date(created + KST); md = [k.getUTCMonth() + 1, k.getUTCDate()]; } else why = 'no_created';
    let win = null; if (md) win = benefitWindow(md[0], md[1], windowDays, nowMs);
    if (win && kind === 'anniversary' && win.year <= new Date(created + KST).getUTCFullYear()) win = null; // 가입한 해에는 기념일이 아니에요
    const claimed = win ? !!(rec[kind] && rec[kind][win.year]) : false;
    out.kinds[kind] = { open, credits, windowDays, why, available: !!(open && win && !claimed && !out.blocked), claimable: win ? { year: win.year, until: win.end } : null, claimed };
  }
  out.events = (await eventStates(db, uid, nowMs, minorLib.isRestricted(minor))).map(({ _key, ...e }) => e);
  return out;
}

function createHandler(getAdmin, getEnv, now) {
  const envOf = getEnv || (() => process.env);
  const clock = now || (() => Date.now());
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const send = (s, b) => res.status(s).json(b);
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
      const env = envOf();
      const missing = base.missingEnv(env);
      if (missing.length) return send(500, { error: 'server_misconfigured', missing });
      const m = /^Bearer (.+)$/.exec((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
      if (!m) throw new HttpError(401, 'missing_token');
      const admin = getAdmin(env), auth = admin.auth(), db = admin.database();
      let caller;
      try { caller = await auth.verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
      const b = (req.body && typeof req.body === 'object') ? req.body : {};
      const out = await run(String(b.action || ''), b, { auth, db, caller, now: clock, env });
      send(200, { ok: true, ...out });
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
      console.error('billing error:', err && err.code, err && err.message);
      send(500, { error: 'server_error' });
    }
  };
}

// ---- 크레딧 유효기간 ----
// 크레딧은 "묶음(lot)"으로 쌓여요: billingLots/{uid}/{id} = { amount, remaining, at, exp(0=만료 없음), reason }
// 기본 유효기간은 creditConfig/expiryDays (없으면 365일, 0 = 만료 없음). 요금제(creditDays)·쿠폰·이벤트·지급마다 따로 정할 수도 있어요.
// 쓸 때는 먼저 만료되는 묶음부터 차감하고, 만료된 묶음은 settleCredits 가 소멸 처리해요 (내역에 "크레딧 유효기간 만료"로 남아요).
const DEFAULT_EXPIRY_DAYS = 365;
const cdays = (v) => (v === undefined || v === null || v === '' ? undefined : (int(v, 0, 3650) === null ? undefined : int(v, 0, 3650)));
async function expiryDaysFor(db, override) {
  if (override !== undefined) return override;
  const c = (await db.ref('creditConfig').get()).val() || {};
  const d = int(c.expiryDays, 0, 3650);
  return d === null ? DEFAULT_EXPIRY_DAYS : d;
}

async function settleCredits(db, uid, now) {
  const t = now();
  const lots = (await db.ref(`billingLots/${uid}`).get()).val() || {};
  let active = 0, expired = 0; const dead = [];
  for (const k of Object.keys(lots)) {
    const rem = Number(lots[k] && lots[k].remaining) || 0; if (rem <= 0) continue;
    if (lots[k].exp && lots[k].exp <= t) { expired += rem; dead.push(k); } else active += rem;
  }
  const cur = (await db.ref(`billing/${uid}`).get()).val();
  let bal = Number(cur && cur.credits) || 0;
  if (expired > 0) {
    for (const k of dead) await db.ref(`billingLots/${uid}/${k}`).update({ remaining: 0, expiredAt: t });
    await db.ref(`billing/${uid}`).transaction((c) => { if (!c) return c; const n = { ...DEF, ...c }; n.credits = Math.max(0, (Number(n.credits) || 0) - expired); n.updatedAt = t; return n; });
    await db.ref(`billingLedger/${uid}`).push({ ts: t, delta: -expired, reason: '크레딧 유효기간 만료', by: 'system' });
    bal = Math.max(0, bal - expired);
  }
  // 묶음이 없는 기존 크레딧(이 기능 이전에 받은 것)은 지금부터 기본 유효기간을 적용한 묶음으로 만들어요
  const legacy = bal - active;
  if (legacy > 0) {
    const d = await expiryDaysFor(db);
    await db.ref(`billingLots/${uid}`).push({ amount: legacy, remaining: legacy, at: t, exp: d > 0 ? t + d * DAY : 0, reason: '기존 크레딧' });
  }
}

async function myBilling(db, uid, now) {
  await settleCredits(db, uid, now);
  const v = (await db.ref(`billing/${uid}`).get()).val() || {};
  const b = { ...DEF, ...v };
  // 기간이 끝난 요금제는 무료로 봅니다 (크레딧은 그대로 유지)
  if (b.plan !== 'free' && b.planUntil && b.planUntil < now()) { b.expired = b.plan; b.plan = 'free'; }
  const lots = (await db.ref(`billingLots/${uid}`).get()).val() || {};
  b.lots = Object.keys(lots).map((k) => lots[k]).filter((l) => Number(l.remaining) > 0).map((l) => ({ remaining: Number(l.remaining), exp: Number(l.exp) || 0, reason: String(l.reason || '').slice(0, 60) })).sort((x, y) => (x.exp || 9e15) - (y.exp || 9e15)).slice(0, 10);
  return b;
}

async function addCredits(db, uid, delta, reason, by, now, expDays) {
  if (delta < 0) await settleCredits(db, uid, now); // 만료된 크레딧은 먼저 빼고 계산해요
  let exp = 0, lotRef = null;
  if (delta > 0) {
    // 묶음을 먼저 만들고 잔액을 올려요 (그 사이에 조회가 끼어도 "기존 크레딧"으로 잘못 묶이지 않아요)
    const d = await expiryDaysFor(db, expDays); exp = d > 0 ? now() + d * DAY : 0;
    lotRef = await db.ref(`billingLots/${uid}`).push({ amount: delta, remaining: delta, at: now(), exp, reason: String(reason || '').slice(0, 80) });
  }
  let after = 0;
  const r = await db.ref(`billing/${uid}`).transaction((cur) => {
    if ((cur === null || cur === undefined) && delta < 0) return null; // 처음 추측값일 수 있어 서버 값으로 다시 실행돼요
    const c = { ...DEF, ...(cur || {}) };
    const next = (Number(c.credits) || 0) + delta;
    if (next < 0) return; // 부족하면 중단
    c.credits = next; c.updatedAt = now(); after = next;
    return c;
  });
  if (!r.committed || !r.snapshot.val()) {
    if (lotRef && lotRef.key) { try { await db.ref(`billingLots/${uid}/${lotRef.key}`).remove(); } catch (e) {} }
    throw new HttpError(402, 'insufficient_credits', '크레딧이 부족해요.');
  }
  if (delta < 0) {
    // 먼저 만료되는 묶음부터 차감
    const lots = (await db.ref(`billingLots/${uid}`).get()).val() || {};
    const order = Object.keys(lots).filter((k) => Number(lots[k].remaining) > 0).sort((x, y) => ((lots[x].exp || 9e15) - (lots[y].exp || 9e15)) || ((lots[x].at || 0) - (lots[y].at || 0)));
    let need = -delta;
    for (const k of order) {
      if (need <= 0) break;
      const take = Math.min(Number(lots[k].remaining), need);
      const tx = await db.ref(`billingLots/${uid}/${k}/remaining`).transaction((c) => (Number(c) >= take ? Number(c) - take : undefined));
      if (tx.committed) need -= take;
    }
  }
  await db.ref(`billingLedger/${uid}`).push({ ts: now(), delta, reason: String(reason || '').slice(0, 80), by: by || 'system', ...(exp ? { exp } : {}) });
  return after;
}

async function setPlan(db, uid, plan, days, now) {
  await db.ref(`billing/${uid}`).transaction((cur) => {
    const c = { ...DEF, ...(cur || {}) };
    const startFrom = c.plan === plan && c.planUntil > now() ? c.planUntil : now(); // 같은 요금제면 기간을 이어 붙입니다
    c.plan = plan; c.planUntil = days > 0 ? startFrom + days * DAY : 0; c.updatedAt = now();
    return c;
  });
}

// 요금제를 주면 그 요금제의 크레딧(plans/{id}.credits)도 함께 줘요. 쿠폰·결제·관리자 지급·이벤트 모두 같은 규칙이에요.
async function grantPlan(db, uid, planId, days, why, by, now, opts) {
  await setPlan(db, uid, planId, days, now);
  const p = (await db.ref(`plans/${planId}`).get()).val() || {};
  const cr = opts && opts.credits === false ? 0 : Math.max(0, Math.floor(Number(p.credits) || 0));
  if (cr) await addCredits(db, uid, cr, `${why} · ${p.name || planId} 크레딧`, by, now, cdays(opts && opts.creditDays !== undefined ? opts.creditDays : p.creditDays));
  await db.ref(`billingLedger/${uid}`).push({ ts: now(), delta: 0, reason: `요금제: ${p.name || planId}${days ? ` ${days}일` : ''}`.slice(0, 80), by: by || 'system' });
  return cr;
}

async function planExists(db, id) { return !!id && (id === 'free' || (await db.ref(`plans/${id}`).get()).exists()); }

async function run(action, b, ctx) {
  const { auth, db, caller, now } = ctx;
  const uid = caller.uid;

  switch (action) {
    case 'me': {
      const billing = await myBilling(db, uid, now);
      const led = (await db.ref(`billingLedger/${uid}`).limitToLast(15).get()).val() || {};
      const ledger = Object.keys(led).sort().reverse().map((k) => led[k]);
      return { billing, ledger };
    }

    case 'benefits': return { benefits: await benefitState(db, auth, uid, now()) };

    case 'claimBenefit': {
      const kind = String(b.kind || '');
      if (kind === 'event') {
        // 관리자가 지정한 기념일 이벤트
        const id = String(b.id || '');
        if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw new HttpError(400, 'invalid_event');
        const minorNow = await minorLib.minorInfo(db, uid, now());
        const ev = (await eventStates(db, uid, now(), minorLib.isRestricted(minorNow))).find((e) => e.id === id);
        if (!ev) throw new HttpError(409, 'event_closed', '지금은 받을 수 없는 이벤트예요.');
        if (ev.blocked === 'minor') throw new HttpError(403, 'minor_benefit_blocked', '만 14세 미만 회원은 혜택을 받을 수 없어요.');
        if (ev.claimed) throw new HttpError(409, 'already_claimed', '이미 받은 혜택이에요.');
        const slot = db.ref(`benefits/${uid}/events/${id}/${ev._key}`);
        const claim = await slot.transaction((cur) => (cur ? undefined : now()));
        if (!claim.committed) throw new HttpError(409, 'already_claimed', '이미 받은 혜택이에요.');
        try {
          if (ev.credits) await addCredits(db, uid, ev.credits, `이벤트: ${ev.name}`.slice(0, 80), 'event', now, cdays(ev.creditDays));
          if (ev.planId && (await planExists(db, ev.planId))) await grantPlan(db, uid, ev.planId, ev.planDays, `이벤트: ${ev.name}`, 'event', now);
        } catch (e) { await slot.remove(); throw e; }
        return { credits: ev.credits, plan: ev.planId || '', billing: await myBilling(db, uid, now), benefits: await benefitState(db, auth, uid, now()) };
      }
      if (!KINDS.includes(kind)) throw new HttpError(400, 'invalid_kind');
      const st = await benefitState(db, auth, uid, now());
      if (st.blocked) throw new HttpError(403, 'minor_benefit_blocked', '만 14세 미만 회원은 혜택을 받을 수 없어요.');
      const k = st.kinds[kind];
      if (!k.open) throw new HttpError(409, 'benefit_closed', '지금은 이 혜택을 진행하지 않아요.');
      if (kind === 'birthday' && k.why === 'no_birthday') throw new HttpError(409, 'birthday_required', '내 계정 > 개인정보·혜택에서 생일 등록과 동의를 먼저 해 주세요.');
      if (!k.claimable) throw new HttpError(409, 'not_in_window', '아직 받을 수 있는 기간이 아니에요.');
      // 해마다 1회: 받은 칸을 먼저 차지해요
      const claim = await db.ref(`benefits/${uid}/${kind}/${k.claimable.year}`).transaction((cur) => (cur ? undefined : now()));
      if (!claim.committed) throw new HttpError(409, 'already_claimed', '이미 받은 혜택이에요.');
      try { await addCredits(db, uid, k.credits, kind === 'birthday' ? '생일 선물' : '가입 기념일 선물', 'benefit', now, cdays(((await db.ref(`benefitConfig/${kind}`).get()).val() || {}).creditDays)); }
      catch (e) { await db.ref(`benefits/${uid}/${kind}/${k.claimable.year}`).remove(); throw e; }
      return { credits: k.credits, billing: await myBilling(db, uid, now), benefits: await benefitState(db, auth, uid, now()) };
    }

    case 'bulkGrant': {
      // 요금 담당 관리자: 선택한 회원(이메일 목록) 또는 전체 회원에게 크레딧·요금제를 한꺼번에 지급해요.
      // 한 번에 200명씩 처리하고 nextPageToken 을 돌려줘요(화면이 이어서 부르고, batchId 로 같은 사람에게 두 번 지급되지 않게 해요).
      const role = (await db.ref(`adminRoles/${uid}`).get()).val() || null;
      const isAdmin = (await db.ref(`admins/${uid}`).get()).val() === true;
      if (!isAdmin || !Roles.resolve(role).perms.billing) throw new HttpError(403, 'forbidden', '요금·크레딧 관리 권한이 없어요.');
      const aud = b.audience && typeof b.audience === 'object' ? b.audience : {};
      const credits = b.credits === undefined || b.credits === null || b.credits === '' ? 0 : int(b.credits, 1, 1000000);
      if (b.credits !== undefined && b.credits !== null && b.credits !== '' && !credits) throw new HttpError(400, 'invalid_amount', '크레딧은 1 이상 1,000,000 이하로 정해 주세요.');
      const planId = b.planId ? String(b.planId) : '', planDays = int(b.planDays, 0, 3650) || 0;
      if (!credits && !planId) throw new HttpError(400, 'nothing_to_grant', '지급할 크레딧이나 요금제를 정해 주세요.');
      if (planId && !(await planExists(db, planId))) throw new HttpError(400, 'invalid_plan', '없는 요금제예요.');
      const reason = String(b.reason || '').trim().slice(0, 80);
      if (!reason) throw new HttpError(400, 'reason_required', '지급 사유를 적어 주세요.');
      const dry = b.dryRun === true, excludeMinors = b.excludeMinors !== false;
      const batchId = String(b.batchId || '');
      if (!dry && !/^[A-Za-z0-9_-]{8,64}$/.test(batchId)) throw new HttpError(400, 'batch_required');
      if (!dry && aud.type === 'all' && b.confirm !== '전체지급') throw new HttpError(400, 'confirm_required', '전체 지급은 확인 문구가 필요해요.');
      let users = [], next, missing = [];
      if (aud.type === 'list') {
        const emails = Array.from(new Set((Array.isArray(aud.emails) ? aud.emails : []).map((e) => String(e || '').trim().toLowerCase()).filter(Boolean))).slice(0, 200);
        if (!emails.length) throw new HttpError(400, 'target_required', '지급할 회원을 정해 주세요.');
        for (const em of emails) { try { users.push(await auth.getUserByEmail(em)); } catch (e) { missing.push(em); } }
      } else if (aud.type === 'all') {
        const page = await auth.listUsers(200, typeof b.pageToken === 'string' && b.pageToken ? b.pageToken : undefined);
        users = page.users || []; next = page.pageToken || undefined;
      } else throw new HttpError(400, 'target_required', '지급 대상을 정해 주세요.');
      const res = { processed: users.length, granted: 0, skippedMinor: 0, skippedDisabled: 0, skippedDone: 0, failed: 0, missing };
      for (const u of users) {
        if (u.disabled) { res.skippedDisabled++; continue; }
        if (excludeMinors && minorLib.isRestricted(await minorLib.minorInfo(db, u.uid, now()))) { res.skippedMinor++; continue; }
        if (dry) { res.granted++; continue; }
        try {
          const claim = await db.ref(`benefitGrants/${batchId}/${u.uid}`).transaction((cur) => (cur ? undefined : now()));
          if (!claim.committed) { res.skippedDone++; continue; }
          if (credits) await addCredits(db, u.uid, credits, reason, caller.email || uid, now, cdays(b.creditDays));
          if (planId) await grantPlan(db, u.uid, planId, planDays, reason, caller.email || uid, now, { credits: b.planCredits !== false });
          res.granted++;
        } catch (e) { res.failed++; try { await db.ref(`benefitGrants/${batchId}/${u.uid}`).remove(); } catch (e2) {} }
      }
      if (!dry) await base.logAudit(db, caller, 'billing.bulkGrant', aud.type === 'all' ? '*' : `${users.length}명`, `${reason} · 크레딧 ${credits || 0}${planId ? ` · ${planId}` : ''} · 지급 ${res.granted}명`);
      return { ...res, nextPageToken: next, done: !next, dryRun: dry };
    }

    case 'redeem': {
      const code = String(b.code || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!CODE_RE.test(code)) throw new HttpError(400, 'invalid_code', '쿠폰 번호 형식이 올바르지 않아요.');
      const cRef = db.ref(`coupons/${code}`);
      const first = (await cRef.get()).val();
      if (!first) throw new HttpError(404, 'coupon_not_found', '없는 쿠폰이에요.');
      // 1인 1회: 먼저 내 사용 칸을 차지합니다
      const claim = await db.ref(`couponUses/${code}/${uid}`).transaction((cur) => (cur ? undefined : now()));
      if (!claim.committed) throw new HttpError(409, 'already_used', '이미 사용한 쿠폰이에요.');
      let why = '';
      const tx = await cRef.transaction((cur) => {
        if (cur === null || cur === undefined) return null; // 처음 추측값(null)일 수 있어요 — 서버 값으로 다시 한 번 실행됩니다
        if (cur.active === false) { why = 'coupon_inactive'; return; }
        if (cur.expiresAt && cur.expiresAt < now()) { why = 'coupon_expired'; return; }
        const max = Number(cur.maxUses) || 0;
        if (max && (Number(cur.used) || 0) >= max) { why = 'coupon_exhausted'; return; }
        cur.used = (Number(cur.used) || 0) + 1;
        return cur;
      });
      if (tx.committed && !tx.snapshot.val()) why = 'coupon_not_found';
      if (!tx.committed || !tx.snapshot.val()) {
        await db.ref(`couponUses/${code}/${uid}`).remove(); // 못 쓴 쿠폰은 사용 기록을 돌려놓습니다
        const msg = { coupon_inactive: '사용이 중지된 쿠폰이에요.', coupon_expired: '기간이 지난 쿠폰이에요.', coupon_exhausted: '사용 가능 횟수가 모두 찼어요.' }[why] || '쓸 수 없는 쿠폰이에요.';
        throw new HttpError(409, why || 'coupon_failed', msg);
      }
      const c = tx.snapshot.val();
      const gift = [];
      if (c.type === 'credits' || Number(c.credits) > 0) {
        const n = int(c.credits, 1, 10000000);
        if (n) { await addCredits(db, uid, n, `쿠폰 ${code}`, 'coupon', now, cdays(c.creditDays)); gift.push(`크레딧 ${n}`); }
      }
      if (c.type === 'plan' && (await planExists(db, c.plan))) {
        const pc = await grantPlan(db, uid, c.plan, int(c.days, 0, 3650) || 0, `쿠폰 ${code}`, 'coupon', now); gift.push(`요금제 ${c.plan}${c.days ? ` ${c.days}일` : ''}`); if (pc) gift.push(`크레딧 ${pc}`);
      }
      return { applied: gift, billing: await myBilling(db, uid, now) };
    }

    case 'spend': {
      const n = int(b.amount, 1, 1000000);
      if (!n) throw new HttpError(400, 'invalid_amount');
      const left = await addCredits(db, uid, -n, `${String(b.service || '서비스').slice(0, 30)} 사용`, 'spend', now);
      return { credits: left };
    }

    case 'pay': {
      { const mi = await minorLib.minorInfo(db, uid, now()); if (minorLib.isRestricted(mi)) throw new HttpError(403, 'minor_payment_blocked', '만 14세 미만 회원은 유료 결제를 이용할 수 없어요.'); }
      // Google Pay 결제. 금액은 항상 서버가 plans 에서 읽어요 (클라이언트가 보낸 금액은 쓰지 않아요).
      const plan = String(b.plan || '');
      const p = plan && plan !== 'free' ? (await db.ref(`plans/${plan}`).get()).val() : null;
      if (!p || p.visible === false && !b.test) throw new HttpError(400, 'invalid_plan', '없는 요금제예요.');
      const token = typeof b.token === 'string' ? b.token : '';
      if (!token || token.length > 30000) throw new HttpError(400, 'invalid_token', '결제 정보가 올바르지 않아요.');
      const cfg = (await db.ref('paymentConfig').get()).val() || {};
      const amount = Math.max(0, Math.floor(Number(p.price) || 0));
      const orderRef = db.ref(`orders/${uid}`);

      if (b.test === true) {
        // 테스트 결제: 요금 담당 관리자만. 돈은 청구되지 않고, 본인 계정에 요금제·크레딧이 적용돼 흐름을 확인할 수 있어요.
        const role = (await db.ref(`adminRoles/${uid}`).get()).val() || null;
        const isAdmin = (await db.ref(`admins/${uid}`).get()).val() === true;
        if (!isAdmin || !Roles.resolve(role).perms.billing) throw new HttpError(403, 'forbidden', '테스트 결제는 요금 담당 관리자만 할 수 있어요.');
        const days = int(p.periodDays, 1, 3650) || 30;
        await grantPlan(db, uid, plan, days, '테스트 결제', 'test-pay', now);
        const rec = { ts: now(), plan, amount, mode: 'test', status: 'test_ok' };
        await orderRef.push(rec);
        await base.logAudit(db, caller, 'billing.testpay', uid, `테스트 결제 ${plan} ${amount}원 (청구 없음)`);
        return { mode: 'test', charged: false, order: rec, billing: await myBilling(db, uid, now) };
      }

      // 실제 결제
      if (cfg.mode !== 'live') throw new HttpError(409, 'live_disabled', '실제 결제는 아직 열리지 않았어요.');
      const env = ctx.env || {};
      if (!cfg.gateway || !cfg.gatewayMerchantId || !(env.PAY_GATEWAY_SECRET_KEY || env.STRIPE_SECRET_KEY || env.TOSS_SECRET_KEY)) {
        throw new HttpError(501, 'payment_gateway_not_configured', '결제대행사(게이트웨이) 연결이 아직 안 끝났어요.');
      }
      // 게이트웨이별 청구 코드는 어떤 결제대행사를 쓸지 정해진 뒤 여기에 연결해요. (연결 전에는 절대 성공 처리하지 않아요)
      throw new HttpError(501, 'payment_not_implemented', '실제 결제 연동 코드가 아직 연결되지 않았어요.');
    }

    case 'checkout': {
      // 결제사(토스페이먼츠·Stripe 등) 연동 자리입니다. 환경변수에 결제사 키가 없으면 "준비 중"으로 답해요.
      const env = ctx.env || {};
      if (!(env.TOSS_SECRET_KEY || env.STRIPE_SECRET_KEY)) throw new HttpError(501, 'payment_not_configured', '결제 연동이 아직 준비 중이에요.');
      throw new HttpError(501, 'payment_not_implemented', '결제 연동 코드가 아직 연결되지 않았어요.');
    }

    case 'lookup': case 'grant': case 'setPlan': {
      const role = (await db.ref(`adminRoles/${uid}`).get()).val() || null;
      const isAdmin = (await db.ref(`admins/${uid}`).get()).val() === true;
      if (!isAdmin || !Roles.resolve(role).perms.billing) throw new HttpError(403, 'forbidden', '요금·크레딧 관리 권한이 없어요.');
      let target = null;
      if (b.email) { try { target = await auth.getUserByEmail(String(b.email).trim().toLowerCase()); } catch (e) { throw new HttpError(404, 'user_not_found', '그 이메일의 회원이 없어요.'); } }
      else if (UID_RE.test(String(b.uid || ''))) { try { target = await auth.getUser(b.uid); } catch (e) { throw new HttpError(404, 'user_not_found', '그 계정이 없어요.'); } }
      if (!target) throw new HttpError(400, 'target_required');
      const t = target.uid;
      if (action === 'grant') {
        const n = int(b.credits, -10000000, 10000000);
        if (!n) throw new HttpError(400, 'invalid_amount');
        await addCredits(db, t, n, String(b.reason || (n > 0 ? '관리자 지급' : '관리자 회수')).slice(0, 80), caller.email || uid, now, cdays(b.creditDays));
      }
      if (action === 'setPlan') {
        const plan = String(b.plan || '');
        if (!(await planExists(db, plan))) throw new HttpError(400, 'invalid_plan', '없는 요금제예요.');
        await grantPlan(db, t, plan, int(b.days, 0, 3650) || 0, '관리자 요금제 변경', caller.email || uid, now, { credits: b.withCredits !== false });
      }
      await base.logAudit(db, caller, action === 'grant' ? 'billing.grant' : 'billing.setPlan', t, action === 'grant' ? `크레딧 ${b.credits}${b.reason ? ' · ' + String(b.reason).slice(0, 60) : ''}` : `요금제 ${b.plan} ${b.days || 0}일`);
      return { user: { uid: t, email: target.email || '', displayName: target.displayName || '' }, billing: await myBilling(db, t, now) };
    }

    default: throw new HttpError(400, 'unknown_action');
  }
}

module.exports = { createHandler };

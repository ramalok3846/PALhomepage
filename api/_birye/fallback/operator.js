// /api/operator(+reconciliation)  — "최종 관리자 현황". 자체 백엔드에서는 Firebase(pal-inte-db) 관리자 로그인으로 보호합니다.
const C = require('./core.js');
const { E, U } = C;

async function requireAdmin(ctx) {
  const token = ctx.bearer();
  const need = () => U.unauthorized('관리자 계정(PAL 통합 로그인)으로 로그인해 주세요.', { firebaseLoginRequired: true });
  if (!token) throw need();
  if (ctx.env.BIRYE_STORE === 'memory') { // 로컬 테스트 전용: "test-admin:<uid>" 토큰
    if (/^test-admin:/.test(token)) return { uid: token.slice(11) };
    throw need();
  }
  const { realAdmin } = require('../../admin-accounts.js');
  const admin = realAdmin(ctx.env);
  let decoded;
  try { decoded = await admin.auth().verifyIdToken(token, true); } catch { throw need(); }
  const isAdmin = (await admin.database().ref(`admins/${decoded.uid}`).get()).val() === true;
  if (!isAdmin) throw U.forbidden('관리자로 등록된 계정만 볼 수 있어요.', { firebaseLoginRequired: true });
  return { uid: decoded.uid };
}

async function metrics(ctx) {
  const m = (await ctx.store.get('birye/meta')) || {};
  return {
    classesCreatedTotal: Number(m.classesCreatedTotal) || 0,
    currentClasses: Number(m.currentClasses) || 0,
    currentStudents: Number(m.currentStudents) || 0,
    activeTeacherAccounts: Number(m.activeTeachers) || 0,
  };
}

async function operatorHandler(ctx) {
  if (ctx.method === 'POST' && ctx.body.action === 'logout') return { status: 200, json: { ok: true } };
  await requireAdmin(ctx);
  if (ctx.method === 'GET' || ctx.method === 'POST') return { status: 200, json: { metrics: await metrics(ctx) } };
  throw new U.HttpError(405, '지원하지 않는 요청이에요.');
}

// 과거(원본) 데이터 정산 도구: 자체 백엔드에는 정산할 과거 기록이 없어 항상 비어 있어요.
async function reconciliationHandler(ctx, kind) {
  await requireAdmin(ctx);
  if (ctx.method === 'GET') {
    return { status: 200, json: { ...(kind === 'answer-reconciliation' ? { policy: E.Eo } : {}), rows: [], nextCursor: null } };
  }
  throw U.conflict('정산할 기록이 없어요.');
}

module.exports = { operatorHandler, reconciliationHandler, requireAdmin };

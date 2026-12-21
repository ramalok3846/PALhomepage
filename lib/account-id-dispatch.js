// /api/account 하나로 "회원 탈퇴"와 "아이디"를 함께 처리해요.
// (Vercel 무료 플랜은 서버 함수 12개까지라 새 함수를 늘리지 않고, 요청의 action 이 id_ 로 시작하면 아이디 기능(lib/id-core.js)으로 보내요)
//   { action:'id_check' | 'id_get' | 'id_set' | 'id_remove' | 'id_login', ... }  → id-core 의 check · get · set · remove · login
const accountCore = require('./account-core.js');
const idCore = require('./id-core.js');

function createHandler(getAdmin, getEnv, now, opts) {
  const acc = accountCore.createHandler(getAdmin, getEnv, now, opts);
  const idh = idCore.createHandler(getAdmin, getEnv, now, opts);
  return function handler(req, res) {
    const a = req && req.body && typeof req.body === 'object' ? String(req.body.action || '') : '';
    if (a.startsWith('id_')) return idh({ ...req, body: { ...req.body, action: a.slice(3) } }, res);
    return acc(req, res);
  };
}
module.exports = { createHandler };

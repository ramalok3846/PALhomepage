// 새 약관 대상 서비스(PAL Mail · PAL Drive)는 이전 버전에만 동의한 회원이 새 약관에 동의하기 전까지 쓸 수 없어요 (유예 기간이어도).
// 동의 기록이 아예 없는 계정은 여기서 막지 않아요(가입·로그인 동의 창이 맡아요). VERSION 은 js/consent.js 와 같아야 해요(scripts/minor-test.mjs 가 확인).
const VERSION = '2026-12-31';

async function needsAgree(db, uid) {
  const c = (await db.ref(`users/${uid}/consent`).get()).val();
  return !!(c && c.terms === true && c.privacy === true && (c.age14 === true || c.minor === true) && c.version !== VERSION);
}
const MESSAGE = '바뀐 이용약관과 개인정보처리방침에 동의한 뒤에 이 서비스를 쓸 수 있어요.';

module.exports = { VERSION, needsAgree, MESSAGE };

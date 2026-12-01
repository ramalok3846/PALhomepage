// 만 14세 미만 회원(법정대리인 동의) 확인 — 서버 기능(Vercel·Cloudflare Worker 공용)이 같이 써요.
// 저장 위치: minors/{uid} = { status:'pending'|'approved'|'rejected', birth:'YYYY-MM-DD', guardian:{ name, relation, email }, requestedAt, approvedAt, ... }
//  - 가입 때 만 14세 미만으로 확인된 계정만 이 기록이 생겨요. (만 14세 이상은 생년월일을 저장하지 않아요)
//  - status 가 approved 가 아니면 통합 로그인 이어받기(sso-exchange)가 막혀요. 만 14세 미만은 유료 결제도 막아요.
function ageOn(birth, now) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birth || ''));
  if (!m) return null;
  const k = new Date(now + 9 * 3600e3); // 한국 시간 기준 오늘
  const ky = k.getUTCFullYear(), km = k.getUTCMonth() + 1, kd = k.getUTCDate();
  let age = ky - Number(m[1]);
  if (km < Number(m[2]) || (km === Number(m[2]) && kd < Number(m[3]))) age -= 1;
  return age;
}

// 반환: null(아동 기록 없음) | { status, age, underAge }
async function minorInfo(db, uid, now) {
  const v = (await db.ref(`minors/${uid}`).get()).val();
  if (!v || typeof v !== 'object') {
    // 가입 때 만 14세 미만으로 기록됐는데 동의 요청 기록(minors)이 없으면(저장 실패 등) 안전하게 "동의 대기"로 봐요
    const flag = (await db.ref(`users/${uid}/consent/minor`).get()).val();
    return flag === true ? { status: 'pending', age: null, underAge: true, missing: true } : null;
  }
  const age = ageOn(v.birth, now == null ? Date.now() : now);
  return { status: v.status === 'approved' || v.status === 'rejected' ? v.status : 'pending', age, underAge: age != null && age < 14 };
}

// 혜택·결제 같은 제한을 걸어야 하는 회원인지: 동의가 끝나지 않았거나, 동의가 끝났어도 아직 만 14세 미만
// (동의가 끝난 아동이 만 14세가 되면 제한이 풀려요)
const isRestricted = (mi) => !!(mi && (mi.status !== 'approved' || mi.underAge));

module.exports = { ageOn, minorInfo, isRestricted };

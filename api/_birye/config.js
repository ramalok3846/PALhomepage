// 비례식당 백엔드 설정 (Vercel > Settings > Environment Variables 로 바꿀 수 있어요)
//
//   BIRYE_ORIGIN  원본 백엔드 주소 (기본: 지금 운영 중인 Cloudflare Worker)
//   BIRYE_MODE    auto(기본) | origin | firebase
//                   auto     원본에 먼저 연결, 원본이 죽어 있을 때만 자체 Firebase 백엔드 사용
//                   origin   항상 원본만 사용 (자체 백엔드 끔)
//                   firebase 항상 자체 Firebase 백엔드만 사용 (원본 끔)
//   BIRYE_ORIGIN_TIMEOUT_MS  원본 응답 대기 시간 (기본 6000)
//   BIRYE_FAILOVER_SECONDS   원본 장애 후 자체 백엔드로 머무는 시간 (기본 30)
const DEFAULT_ORIGIN = 'https://birye-sikdang.kjh0413kjh.workers.dev';

function read(env = process.env) {
  const mode = ['auto', 'origin', 'firebase'].includes(env.BIRYE_MODE) ? env.BIRYE_MODE : 'auto';
  const origin = String(env.BIRYE_ORIGIN || DEFAULT_ORIGIN).replace(/\/+$/, '');
  return {
    mode,
    origin,
    timeoutMs: Math.max(1000, Number(env.BIRYE_ORIGIN_TIMEOUT_MS) || 6000),
    failoverMs: Math.max(0, (Number.isFinite(Number(env.BIRYE_FAILOVER_SECONDS)) ? Number(env.BIRYE_FAILOVER_SECONDS) : 30) * 1000),
  };
}

module.exports = { read, DEFAULT_ORIGIN };

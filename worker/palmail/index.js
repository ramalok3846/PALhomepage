// PAL Mail 받기 — Cloudflare Email Routing 이 *@ramalok.kr 로 온 메일을 이 Worker 에 넘기면, 원문 그대로 /api/palmail 로 전달해요.
// 메일 해석·저장은 서버(lib/palmail-core.js)가 해요. 홈페이지 Worker(worker/index.js)와는 따로 배포해요. (설정 방법: docs/PALMAIL.md)
//   비밀값: PALMAIL_INBOUND_SECRET (Vercel 의 같은 이름 환경변수와 같은 값)
const MAX = 4 * 1024 * 1024; // Vercel 이 받을 수 있는 요청 크기 안쪽

export default {
  async email(message, env) {
    if (message.rawSize > MAX) { message.setReject('Message too large'); return; }
    const raw = await new Response(message.raw).arrayBuffer();
    const r = await fetch(env.PALMAIL_API || 'https://palhomepage.vercel.app/api/palmail', {
      method: 'POST', redirect: 'manual', body: raw,
      headers: { 'content-type': 'application/octet-stream', 'x-palmail-secret': env.PALMAIL_INBOUND_SECRET, 'x-palmail-to': message.to },
    });
    if (r.status === 200) return;
    if (r.status === 422) { const j = await r.json().catch(() => ({})); message.setReject(j.reject || 'Rejected'); return; }
    throw new Error('palmail inbound failed: ' + r.status); // 일시 오류 → 보낸 서버가 나중에 다시 보내요
  },
};

// PAL PurpleTalk — 유해 단어 · 도배 감지 (공간 관리자 점검 도구와 PAL 관리자 화면이 같이 써요)
import { DEFAULT_BADWORDS } from './env.js';
/** msgs: [{id,u,n,t,img,file,ts}] 시간순 → [{...msg, why:[…]}] */
export function detect(msgs, words) {
  const bad = (words && words.length ? words : DEFAULT_BADWORDS).filter(Boolean); const hit = new Map();
  const add = (m, why) => { const e = hit.get(m.id) || Object.assign({}, m, { why: [] }); if (!e.why.includes(why)) e.why.push(why); hit.set(m.id, e); };
  for (const m of msgs) if (m.t && bad.some((w) => m.t.includes(w))) add(m, '🚨 욕설·유해 단어');
  for (let i = 2; i < msgs.length; i++) { // 같은 사람이 같은 내용(또는 사진·파일)을 연달아 3번 → 도배
    const a = msgs[i - 2], b = msgs[i - 1], c = msgs[i];
    if (a.u && a.u === b.u && b.u === c.u && ((a.t && a.t === b.t && b.t === c.t) || (a.img && b.img && c.img) || (a.file && b.file && c.file))) [a, b, c].forEach((m) => add(m, '⚠️ 연속 3회 도배'));
  }
  // 아주 짧은 시간에 쏟아내기: 같은 사람이 10초 안에 6개 이상
  for (let i = 0; i + 5 < msgs.length; i++) { const w = msgs.slice(i, i + 6); if (w.every((m) => m.u === w[0].u) && (w[5].ts - w[0].ts) < 10000) w.forEach((m) => add(m, '⚠️ 짧은 시간에 연속 전송')); }
  return Array.from(hit.values());
}

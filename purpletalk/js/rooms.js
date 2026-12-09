// PAL PurpleTalk — 방(채널 · 오픈채팅 · 1:1 · 그룹채팅) 공통: 메시지 보내기 · 읽음 · 마지막 글
import { S } from './session.js';
import { R, TS, set, newKey, now } from './db.js';

export const dmPair = (a, b) => [a, b].sort().join('~');
export const lastTexts = { img: '[사진]', file: '[파일]' };
export function preview(m) {
  if (m.k === 'call' || m.k === 'sys') return m.t || '';
  if (m.po) return '[투표] ' + (m.po.q || '').slice(0, 60);
  if (m.t) return m.t.replace(/\s+/g, ' ').slice(0, 80);
  if (m.img) return lastTexts.img;
  if (m.file) return lastTexts.file + ' ' + (m.file.name || '');
  return '';
}
const timers = new Map();
export async function touchLast(room, m) {
  const last = { u: S.me, n: m.n, t: preview(m), ts: TS() };
  if (room.type === 'dm') { await Promise.all([set(R('dms/' + S.me + '/' + room.other), last), set(R('dms/' + room.other + '/' + S.me), last)]); }
  else if (room.lastPath) await set(R(room.lastPath), last);
}
/** 메시지 보내기. data: { t, img, file, re, fw, sched, k } → 메시지 id */
export async function postMessage(room, data) {
  const id = newKey(room.path);
  const m = { u: S.me, n: String((room.myName ? room.myName() : S.prof.name) || '나').slice(0, 30), ts: TS() };
  if (data.t) m.t = String(data.t).slice(0, 2000);
  for (const k of ['img', 'file', 're', 'fw', 'k', 'po']) if (data[k]) m[k] = data[k];
  if (data.sched && data.sched > now() + 5000) m.sched = data.sched;
  await set(R(room.path + '/' + id), m);
  if (m.sched) { // 예약: 시간이 되면 마지막 글(목록·알림)을 갱신해요 (이 창이 열려 있을 때)
    clearTimeout(timers.get(id)); timers.set(id, setTimeout(() => { touchLast(room, m).catch(() => {}); timers.delete(id); }, m.sched - now() + 400));
  } else await touchLast(room, m);
  return id;
}
const rrTimers = new Map();
/** 읽음 처리: 목록용 시각(reads) + 안 읽은 개수용 마지막 메시지 키(readkeys) + 방 참여자에게 보이는 읽음 표시(rr, 설정에서 끌 수 있어요) */
export function markRead(room, lastKey) {
  const w = [set(R('reads/' + S.me + '/' + room.readKey), TS()).catch(() => {})];
  if (lastKey) w.push(set(R('readkeys/' + S.me + '/' + room.readKey), lastKey).catch(() => {}));
  if (room.rrPath && S.prof.rcpt !== false) { // 너무 자주 쓰지 않게 1.5초에 한 번
    const k = room.rrPath; const write = () => { rrTimers.delete(k); set(R(k + '/' + S.me), TS()).catch(() => {}); };
    if (!rrTimers.has(k)) { write(); rrTimers.set(k, setTimeout(() => { rrTimers.delete(k); }, 1500)); } else { clearTimeout(rrTimers.get(k)); rrTimers.set(k, setTimeout(write, 1500)); }
  }
  return Promise.all(w);
}
export const isUnread = (last, reads, key) => !!(last && last.u !== S.me && last.ts && last.ts > ((reads && reads[key]) || 0));

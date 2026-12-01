// PAL PurpleTalk — 투표 (메시지의 po = { q 질문, o 보기(줄바꿈으로 구분), m 복수선택, a 익명, e 마감 시각 } · 표는 메시지 아래 pv/{uid} = "0,2")
import { h, icon, sheet, toast, fmtDay, fmtTime, confirmBox } from './ui.js';
import { S, nameOf, userOf, trackUsers } from './session.js';
import { R, set, remove, now } from './db.js';
import { postMessage } from './rooms.js';

const parse = (v) => String(v || '').split(',').filter((x) => x !== '').map(Number);
export const pollClosed = (m) => !!(m.po && m.po.e && m.po.e <= now());

/** 메시지 안에 그리는 투표 상자 */
export function pollNode(room, m) {
  const po = m.po, opts = String(po.o || '').split('\n').filter(Boolean), votes = m.pv || {}, closed = pollClosed(m);
  const counts = opts.map(() => 0), mine = parse(votes[S.me]);
  Object.values(votes).forEach((v) => parse(v).forEach((i) => { if (i >= 0 && i < counts.length) counts[i]++; }));
  const voters = Object.keys(votes).length, top = Math.max(0, ...counts);
  const vote = async (i) => {
    if (closed) { toast('마감된 투표예요.', 'err'); return; }
    let next; if (po.m) { next = mine.includes(i) ? mine.filter((x) => x !== i) : mine.concat(i); } else next = mine.length === 1 && mine[0] === i ? [] : [i];
    const p = R(room.path + '/' + m.id + '/pv/' + S.me);
    try { next.length ? await set(p, next.sort((a, b) => a - b).join(',')) : await remove(p); } catch (_) { toast('투표하지 못했어요.', 'err'); }
  };
  const rows = opts.map((o, i) => {
    const pct = voters ? Math.round(counts[i] / voters * 100) : 0, on = mine.includes(i);
    return h('button', { type: 'button', class: 'poll-o' + (on ? ' on' : '') + (counts[i] === top && top > 0 ? ' top' : ''), disabled: closed, onclick: () => vote(i), 'aria-pressed': on },
      h('span', { class: 'poll-bar', style: { width: pct + '%' } }), h('span', { class: 'poll-t' }, on ? icon('check', 14) : null, o), h('span', { class: 'poll-c', text: counts[i] + '표 · ' + pct + '%' }));
  });
  const end = po.e ? (closed ? '마감됨' : fmtDay(po.e) + ' ' + fmtTime(po.e) + ' 마감') : '마감 없음';
  const foot = h('div', { class: 'poll-f' }, h('span', { text: voters + '명 참여 · ' + end + (po.m ? ' · 복수 선택' : '') + (po.a ? ' · 익명' : '') }),
    (!po.a && voters) ? h('button', { type: 'button', class: 'btn sm', onclick: () => votersSheet(m, opts, votes) }, '투표한 사람') : null,
    (m.u === S.me && !closed) ? h('button', { type: 'button', class: 'btn sm danger', onclick: async () => { if (await confirmBox('투표를 지금 마감할까요?', '마감하면 더 이상 투표할 수 없어요.', '마감')) set(R(room.path + '/' + m.id + '/po/e'), now()).catch(() => toast('마감하지 못했어요.', 'err')); } }, '투표 마감') : null);
  return h('div', { class: 'poll' + (closed ? ' closed' : '') }, h('div', { class: 'poll-q' }, icon('list', 16), h('b', { text: po.q })), h('div', { class: 'poll-os' }, rows), foot);
}
function votersSheet(m, opts, votes) {
  trackUsers(Object.keys(votes));
  const by = opts.map(() => []); Object.entries(votes).forEach(([uid, v]) => parse(v).forEach((i) => { if (by[i]) by[i].push(uid); }));
  sheet('투표한 사람', h('div', { class: 'stack' }, opts.map((o, i) => h('div', null, h('b', { text: o + ' (' + by[i].length + ')' }), h('div', { class: 'muted small', text: by[i].map((u) => (userOf(u) && userOf(u).name) || nameOf(u)).join(', ') || '-' })))));
}

/** 투표 만들기 */
export function createPoll(room) {
  const q = h('input', { class: 'inp', maxlength: 200, placeholder: '질문 (예: 점심 뭐 먹을까요?)', 'aria-label': '투표 질문' });
  const list = h('div', { class: 'stack' }); const inputs = [];
  const add = () => { if (inputs.length >= 8) { toast('보기는 8개까지예요.', 'err'); return; } const i = h('input', { class: 'inp', maxlength: 40, placeholder: '보기 ' + (inputs.length + 1), 'aria-label': '보기 ' + (inputs.length + 1) }); inputs.push(i); list.appendChild(i); };
  add(); add();
  const multi = h('input', { type: 'checkbox', class: 'switch' }), anon = h('input', { type: 'checkbox', class: 'switch' });
  const due = h('select', { class: 'inp', 'aria-label': '마감' }, [[0, '마감 없음'], [1, '1시간 뒤'], [6, '6시간 뒤'], [24, '1일 뒤'], [72, '3일 뒤']].map(([v, t]) => h('option', { value: v, text: t })));
  let L; const ok = h('button', { type: 'button', class: 'btn pri', onclick: async () => {
    const qq = q.value.trim(), os = [...new Set(inputs.map((i) => i.value.trim()).filter(Boolean))];
    if (!qq) { toast('질문을 입력해 주세요.', 'err'); return; } if (os.length < 2) { toast('서로 다른 보기를 2개 이상 입력해 주세요.', 'err'); return; }
    ok.disabled = true;
    try { await postMessage(room, { po: { q: qq, o: os.join('\n'), m: multi.checked, a: anon.checked, e: Number(due.value) ? now() + Number(due.value) * 3600e3 : 0 } }); L.close(); toast('투표를 올렸어요.'); }
    catch (_) { toast('투표를 올리지 못했어요.', 'err'); ok.disabled = false; }
  } }, '투표 올리기');
  L = sheet('투표 만들기', h('div', { class: 'stack' }, q, list, h('button', { type: 'button', class: 'btn sm', onclick: add }, icon('plus', 14), ' 보기 추가'),
    h('label', { class: 'srow' }, h('div', null, h('b', { text: '복수 선택' }), h('small', { class: 'muted', text: '여러 보기를 고를 수 있어요' })), multi), h('label', { class: 'srow' }, h('div', null, h('b', { text: '익명 투표' }), h('small', { class: 'muted', text: '누가 투표했는지 보이지 않아요' })), anon),
    h('label', { class: 'fld' }, h('span', { text: '마감' }), due), ok));
  setTimeout(() => q.focus(), 60);
}

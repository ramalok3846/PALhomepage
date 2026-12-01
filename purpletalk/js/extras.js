// PAL PurpleTalk — 방 공지 · 예약 메시지 상세
import { h, icon, sheet, toast, fmtDay, fmtTime, fmtAgo, richText, confirmBox, dialog } from './ui.js';
import { S, userOf } from './session.js';
import { R, update, remove, now } from './db.js';
import { preview, touchLast } from './rooms.js';

// ---------- 공지 ----------
export function noticeSheet(room, pin, jump) {
  let L; const body = h('div', { class: 'stack' });
  const draw = (p) => {
    body.replaceChildren(
      p ? h('div', { class: 'notice-box' }, h('div', { class: 'notice-t' }, richText(p.t || '')), h('small', { class: 'muted', text: (p.n || '') + (p.ts ? ' · ' + fmtDay(p.ts) + ' ' + fmtTime(p.ts) : '') }))
        : h('div', { class: 'empty-s', text: '등록된 공지가 없어요' }),
      h('div', { class: 'row-end' },
        (p && p.id && p.id !== '-' && jump) ? h('button', { type: 'button', class: 'btn', onclick: () => { L.close(); jump(p.id); } }, '원문으로 이동') : null,
        room.canPin ? h('button', { type: 'button', class: 'btn', onclick: () => editNotice(room, p, L) }, icon('edit', 14), p ? ' 수정' : ' 공지 쓰기') : null,
        (room.canPin && p) ? h('button', { type: 'button', class: 'btn danger', onclick: async () => { if (await confirmBox('공지를 내릴까요?', '', '내리기', true)) { room.unpin().then(() => L.close()).catch(() => toast('내리지 못했어요.', 'err')); } } }, '내리기') : null),
      !room.canPin ? h('p', { class: 'muted small', text: '공지는 방장·관리자가 등록할 수 있어요.' }) : h('p', { class: 'muted small', text: '메시지를 길게 눌러(또는 ⋯ 메뉴) 「공지로 고정」으로도 등록할 수 있어요.' }));
  };
  L = sheet('공지', body); draw(pin);
}
function editNotice(room, p, parent) {
  const ta = h('textarea', { class: 'inp', rows: 5, maxlength: 600, placeholder: '공지 내용을 입력하세요' }); ta.value = p ? p.t : '';
  let L; const ok = h('button', { type: 'button', class: 'btn pri', onclick: async () => { const t = ta.value.trim(); if (!t) { toast('내용을 입력해 주세요.', 'err'); return; } try { await room.setNotice(t); L.close(); parent.close(); toast('공지를 등록했어요.'); } catch (_) { toast('등록하지 못했어요.', 'err'); } } }, '등록');
  L = sheet(p ? '공지 수정' : '공지 쓰기', h('div', { class: 'stack' }, ta, ok)); setTimeout(() => ta.focus(), 60);
}

// ---------- 예약 메시지 상세 ----------
/** getMsgs(): 지금 불러온 메시지 Map 값들 · pickTime(): Promise<시각|0> */
export function scheduledSheet(room, getMsgs, pickTime) {
  let L; const body = h('div', { class: 'stack' });
  const mineList = () => getMsgs().filter((m) => m.u === S.me && m.sched && m.sched > now()).sort((a, b) => a.sched - b.sched);
  const draw = () => {
    const list = mineList();
    body.replaceChildren(list.length ? h('div', { class: 'sch-list' }, list.map((m) => {
      const left = m.sched - now(), mins = Math.max(1, Math.round(left / 60000));
      return h('div', { class: 'sch-i' },
        h('div', { class: 'sch-h' }, icon('clock', 16), h('b', { text: fmtDay(m.sched) + ' ' + fmtTime(m.sched) }), h('small', { class: 'muted', text: (mins >= 60 ? Math.floor(mins / 60) + '시간 ' + (mins % 60) + '분' : mins + '분') + ' 뒤 전송' })),
        h('div', { class: 'sch-t' }, preview(m) || '(내용 없음)'), h('small', { class: 'muted', text: '작성 ' + fmtDay(m.ts || now()) + ' ' + fmtTime(m.ts || now()) + ' · ' + (room.titleText || (typeof room.title === 'function' ? room.title() : room.title)) + (m.img ? ' · 사진' : '') + (m.file ? ' · 파일' : '') }),
        h('div', { class: 'row-end' },
          h('button', { type: 'button', class: 'btn sm', onclick: async () => { const t = await pickTime(); if (!t) return; update(R(room.path + '/' + m.id), { sched: t }).then(() => { toast('전송 시각을 바꿨어요.'); }).catch(() => toast('바꾸지 못했어요.', 'err')); } }, '시간 변경'),
          h('button', { type: 'button', class: 'btn sm', onclick: async () => { try { await remove(R(room.path + '/' + m.id + '/sched')); await touchLast(room, m); toast('지금 보냈어요.'); } catch (_) { toast('보내지 못했어요.', 'err'); } } }, '지금 보내기'),
          h('button', { type: 'button', class: 'btn sm danger', onclick: async () => { if (await confirmBox('예약 메시지를 취소할까요?', '취소하면 메시지가 삭제돼요.', '예약 취소', true)) remove(R(room.path + '/' + m.id)).catch(() => toast('취소하지 못했어요.', 'err')); } }, '예약 취소')));
    })) : h('div', { class: 'empty-s', text: '이 대화방에 예약된 메시지가 없어요' }), h('p', { class: 'muted small', text: '예약 시각이 되면 상대 화면에 보여요. 이 창이 열려 있어야 대화 목록의 마지막 글과 알림이 갱신돼요.' }));
  };
  L = sheet('예약 메시지', body, { wide: true }); draw();
  const iv = setInterval(() => { if (!body.isConnected) clearInterval(iv); else draw(); }, 5000); return { redraw: draw };
}

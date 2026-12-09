// PAL PurpleTalk — 채팅 화면 (채널 · 오픈채팅 · 1:1 · 그룹채팅 공통)
// 기능: 실시간 메시지 · 날짜 구분선 · 사진/파일(자동 축소) · 답장 · 전달(공유) · 리액션 · 수정 · 삭제 · 선택 삭제 · 예약 전송 · 멘션
//       입력 중 표시 · 검색 · 공지 고정 · 신고 · 통화 연결 · 이전 메시지 더 보기 · 붙여넣기/끌어놓기 업로드
import { h, icon, iconBtn, avatar, toast, menu, sheet, confirmBox, fmtTime, fmtDay, fmtSize, dayKey, richText, maskBad, readFile, shrinkImage, debounce, ding, norm } from './ui.js';
import { EMOJIS, EMOJI_PICK, DEFAULT_BADWORDS, viewMode } from './env.js';
import { S, userOf, trackUser, trackUsers, nameOf, on } from './session.js';
import { R, TS, watchChildren, query, limitToLast, set, update, remove, now, onValue, onDisconnect } from './db.js';
import { postMessage, markRead } from './rooms.js';
import { Calls } from './calls.js';
import { pollNode, createPoll } from './poll.js';
import { noticeSheet, scheduledSheet } from './extras.js';
import { openBoard } from './board.js';

const PAGE = 50;

export function createChat(room, ctx) {
  const msgs = new Map(); // id → msg
  const nodes = new Map(); // id → { el, sig }
  let limit = PAGE, unsub = null, destroyed = false, selecting = false, selected = new Set(), reply = null, editing = null, sched = 0, filter = '', loadedOnce = false;
  let stick = true, newCount = 0, typingOff = null, typingT = 0, schedTimer = 0, readT = 0, lastDay = '';
  const offs = [];
  // ---------- 읽음 표시: 아직 안 읽은 사람 수 · 누가 읽었는지 ----------
  const rcptOn = () => !!room.rrPath && S.prof.rcpt !== false;
  let rrMap = {}; const rrRender = debounce(() => scheduleRender(false), 200);
  const latestKey = () => { let k = ''; for (const m of msgs.values()) { if (m.sched && m.sched > now() && m.u !== S.me) continue; if (m.id > k) k = m.id; } return k; };
  const markNow = () => markRead(room, latestKey());
  if (rcptOn()) { offs.push(onValue(R(room.rrPath), (sn) => { rrMap = sn.val() || {}; trackUsers(Object.keys(rrMap)); rrRender(); }, () => {})); if (room.watchMemberList) offs.push(room.watchMemberList(() => rrRender())); }
  function readState(m) {
    if (!rcptOn() || m.k || (m.sched && m.sched > now())) return null;
    const ids = (room.memberUids ? room.memberUids() : []).filter((u) => u !== m.u && u !== S.me); const read = [], unread = [];
    for (const u of ids) ((rrMap[u] || 0) >= (m.ts || 0) ? read : unread).push(u);
    return { read, unread };
  }
  function readSheet(m) {
    const rs = readState(m) || { read: [], unread: [] }, who = (u) => (room.nickOf ? room.nickOf(u, nameOf(u)) : nameOf(u));
    const row = (u, t) => h('div', { class: 'mrow' }, h('button', { type: 'button', class: 'mr-main', onclick: () => ctx.openProfile(u) }, avatar(userOf(u) || { name: who(u) }, 36), h('span', { class: 'grow' }, h('b', { text: who(u) }), t ? h('small', { class: 'muted', text: t }) : null)));
    const sec = (title, ids, tf) => h('div', null, h('div', { class: 'lbl', text: title + ' ' + ids.length + '명' }), h('div', { class: 'mlist' }, ids.length ? ids.map((u) => row(u, tf ? tf(u) : '')) : [h('div', { class: 'muted small', style: { padding: '4px 14px' }, text: '없어요' })]));
    const prev = (m.t || (m.img ? '[사진]' : m.file ? '[파일] ' + m.file.name : m.po ? '[투표] ' + m.po.q : '')).slice(0, 80);
    sheet('읽음 확인', h('div', { class: 'stack' }, h('div', { class: 'notice-box' }, h('div', { class: 'notice-t', text: prev || '메시지' }), h('small', { class: 'muted', text: fmtDay(m.ts || Date.now()) + ' ' + fmtTime(m.ts || Date.now()) })),
      (!rs.read.length && !rs.unread.length) ? h('p', { class: 'muted', text: '내가 읽지 않았거나, 대화 상대가 나뿐인 메시지예요.' }) : null,
      rs.read.length || rs.unread.length ? [sec('읽은 사람', rs.read, (u) => '마지막으로 읽은 시각 ' + fmtTime(rrMap[u])), sec('아직 안 읽은 사람', rs.unread)] : null,
      h('p', { class: 'muted small', text: '읽음 표시를 끈 사람은 읽어도 「안 읽음」으로 보여요. 오픈채팅은 읽음 표시가 없어요.' })));
  }

  // ---------- 뼈대 ----------
  const list = h('div', { class: 'msgs', role: 'log', 'aria-live': 'polite', tabindex: '0' });
  const more = h('button', { type: 'button', class: 'loadmore', onclick: () => { limit += PAGE; subscribe(true); } }, '이전 메시지 더 보기');
  const toBottom = h('button', { type: 'button', class: 'to-bottom', hidden: true, onclick: () => scrollBottom(true) }, icon('back', 16, 'rot'), h('span', { text: '새 메시지' }));
  const typingEl = h('div', { class: 'typing', 'aria-live': 'polite' });
  const pinBar = h('div', { class: 'pinbar', hidden: true });
  const callBar = h('div', { class: 'callbar', hidden: true });
  const blockBar = h('div', { class: 'banner', hidden: true });
  const selBar = h('div', { class: 'selbar', hidden: true });
  const replyBar = h('div', { class: 'replybar', hidden: true });
  const schedChip = h('div', { class: 'chip-sched', hidden: true });
  const ta = h('textarea', { class: 'composer-ta', rows: 1, maxlength: 2000, placeholder: room.canPost ? '메시지를 입력하세요' : (room.muted ? '채팅이 금지된 상태예요' : '이 방에는 권한이 있는 사람만 쓸 수 있어요'), 'aria-label': '메시지 입력', disabled: !room.canPost });
  const sendBtn = h('button', { type: 'button', class: 'send', 'aria-label': '보내기', onclick: () => submit(), disabled: true }, icon('send', 20));
  const file = h('input', { type: 'file', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f) attach(f, false); } });
  const photo = h('input', { type: 'file', accept: 'image/*', hidden: true, multiple: true, onchange: () => { Array.from(photo.files).slice(0, 5).forEach((f) => attach(f, true)); photo.value = ''; } });
  const mentionBox = h('div', { class: 'mention-box', hidden: true });
  const emojiBox = h('div', { class: 'emoji-box', hidden: true }, EMOJI_PICK.map((e) => h('button', { type: 'button', class: 'em', text: e, onclick: () => { insert(e); } })));

  const head = buildHead();
  const comp = h('div', { class: 'composer' + (room.canPost ? '' : ' locked') },
    replyBar, schedChip, mentionBox, emojiBox,
    h('div', { class: 'composer-row' },
      iconBtn('plus', '첨부', (e) => attachMenu(e.currentTarget), 'comp-btn'), iconBtn('smile', '이모지', () => { emojiBox.hidden = !emojiBox.hidden; }, 'comp-btn'),
      ta, sendBtn, file, photo));
  const el = h('section', { class: 'chat', 'data-type': room.type }, head, pinBar, callBar, blockBar, h('div', { class: 'msgs-wrap' }, list, toBottom), typingEl, selBar, comp);

  // ---------- 머리말 ----------
  function buildHead() {
    const titleBox = h('div', { class: 'ch-title' }, h('b', { class: 'ch-name' }), h('small', { class: 'ch-sub' }));
    const actions = h('div', { class: 'ch-act' });
    const back = iconBtn('back', '뒤로', () => ctx.back(), 'only-m');
    const left = h('div', { class: 'ch-left' }, back, h('div', { class: 'ch-av' }), titleBox);
    const hd = h('header', { class: 'chat-head' }, left, actions);
    const paint = () => {
      const t = typeof room.title === 'function' ? room.title() : room.title; titleBox.querySelector('.ch-name').textContent = t;
      titleBox.querySelector('.ch-sub').textContent = (room.sub && room.sub()) || '';
      const av = left.querySelector('.ch-av'); av.replaceChildren(room.headAvatar ? room.headAvatar() : h('span'));
      actions.replaceChildren();
      if (room.call) {
        actions.appendChild(iconBtn('phone', room.type === 'ch' ? '음성 허들' : '음성 통화', () => startCall('voice'), 'act'));
        actions.appendChild(iconBtn('video', room.type === 'ch' ? '영상 허들' : '영상 통화', () => startCall('video'), 'act'));
      }
      actions.appendChild(iconBtn('search', '대화 검색', toggleSearch, 'act'));
      actions.appendChild(iconBtn('info', '정보', () => ctx.openInfo(room), 'act'));
      actions.appendChild(iconBtn('more', '더보기', (e) => roomMenu(e.currentTarget), 'act'));
    };
    hd.paint = paint; paint(); return hd;
  }
  function startCall(kind) {
    const t = room.callTarget(); if (!t) return;
    if (room.type === 'dm' && S.blocks[room.other]) { toast('차단한 사용자에게는 전화할 수 없어요. 먼저 차단을 풀어 주세요.', 'err'); return; }
    Calls.start(t, kind);
  }
  function roomMenu(a) {
    const nSched = Array.from(msgs.values()).filter((m) => m.u === S.me && m.sched && m.sched > now()).length;
    menu(a, [
      room.watchPin ? { label: '공지', icon: 'megaphone', onclick: () => noticeSheet(room, curPin, jumpTo) } : null,
      (room.canPost && room.canPoll !== false) ? { label: '투표 만들기', icon: 'list', onclick: () => createPoll(room) } : null,
      room.boardPath ? { label: '톡게시판', icon: 'book', onclick: () => openBoard(room) } : null,
      { label: '예약 메시지' + (nSched ? ' (' + nSched + ')' : ''), icon: 'clock', onclick: () => scheduledSheet(room, () => Array.from(msgs.values()), askTime) },
      { label: '초대하기', icon: 'userPlus', onclick: () => ctx.invite(room) },
      { sep: true },
      { label: '대화 검색', icon: 'search', onclick: toggleSearch },
      { label: '메시지 선택 · 삭제', icon: 'check', onclick: () => setSelecting(true) },
      room.type === 'dm' ? { label: S.blocks[room.other] ? '차단 풀기' : '이 사용자 차단', icon: 'ban', onclick: () => ctx.toggleBlock(room.other) } : null,
      { label: '이 채팅방 정보', icon: 'info', onclick: () => ctx.openInfo(room) },
      room.type !== 'dm' ? { label: '대화방 신고', icon: 'flag', onclick: () => ctx.reportRoom(room) } : null,
      { sep: true },
      { label: room.type === 'ch' ? '공간 나가기' : '채팅방 나가기', icon: 'logout', danger: true, onclick: () => ctx.leave(room) }
    ]);
  }
  let searchBar = null;
  function toggleSearch() {
    if (searchBar) { searchBar.remove(); searchBar = null; filter = ''; render(); return; }
    const inp = h('input', { type: 'search', class: 'search-in', placeholder: '이 대화에서 검색', 'aria-label': '대화 검색', oninput: debounce(() => { filter = norm(inp.value); render(); }, 150) });
    searchBar = h('div', { class: 'searchbar' }, icon('search', 16), inp, iconBtn('x', '검색 닫기', toggleSearch));
    head.after(searchBar); inp.focus();
  }

  // ---------- 구독 ----------
  function subscribe(keepScroll) {
    if (unsub) unsub();
    const q = query(R(room.path), limitToLast(limit));
    const prevH = list.scrollHeight;
    msgs.clear();
    unsub = watchChildren(q, (kind, id, v) => {
      if (kind === 'remove') { msgs.delete(id); selected.delete(id); }
      else { msgs.set(id, Object.assign({ id }, v)); if (v && v.u) trackUser(v.u); }
      scheduleRender(kind === 'add' && loadedOnce, keepScroll ? prevH : 0);
    });
    setTimeout(() => { loadedOnce = true; }, 1200);
  }
  let raf = 0;
  function scheduleRender(isNew, keepH) { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { render(isNew, keepH); }); }

  // ---------- 그리기 ----------
  const bad = () => (S.site && Array.isArray(S.site.badwords) ? S.site.badwords : (typeof (S.site && S.site.badwords) === 'string' ? S.site.badwords.split(',') : DEFAULT_BADWORDS));
  function visible(m) { if (room.hiddenTs && m.ts && m.ts <= room.hiddenTs()) return false; if (!m.sched || m.sched <= now()) return true; return m.u === S.me; }
  function sigOf(m, first, rs) { return [rs ? rs.unread.length : -1, m.t, m.ed, m.img ? m.img.length : 0, m.sched, JSON.stringify(m.rx || 0), m.pv ? JSON.stringify(m.pv) : 0, m.po ? m.po.e : 0, first, selected.has(m.id), selecting, S.blocks[m.u] ? 1 : 0, (userOf(m.u) || {}).photo ? 1 : 0, (userOf(m.u) || {}).name, filter].join('|'); }
  function render(isNew, keepH) {
    if (destroyed) return;
    const atBottom = stick;
    const all = Array.from(msgs.values()).filter(visible).sort((a, b) => (a.ts || 0) - (b.ts || 0) || (a.id < b.id ? -1 : 1));
    const shown = filter ? all.filter((m) => norm((m.t || '') + ' ' + ((m.file && m.file.name) || '') + ' ' + m.n).includes(filter)) : all;
    const frag = []; let prev = null, prevDay = '', fresh = 0;
    for (const m of shown) {
      const dk = dayKey(m.ts || Date.now());
      if (dk !== prevDay) { frag.push(h('div', { class: 'divider', 'data-d': dk }, h('span', { text: fmtDay(m.ts || Date.now()) }))); prevDay = dk; prev = null; }
      const first = !prev || prev.u !== m.u || (m.ts - prev.ts) > 5 * 60000 || m.k || prev.k;
      const rs = readState(m); const sig = sigOf(m, first, rs);
      let n = nodes.get(m.id);
      if (!n || n.sig !== sig) { n = { el: buildMsg(m, first, rs), sig }; nodes.set(m.id, n); }
      frag.push(n.el); prev = m;
    }
    for (const id of Array.from(nodes.keys())) if (!msgs.has(id)) nodes.delete(id);
    const hasMore = msgs.size >= limit;
    list.replaceChildren(hasMore ? more : h('div', { class: 'start-note', text: room.startNote || '대화의 시작이에요' }), ...frag);
    if (!shown.length && filter) list.appendChild(h('div', { class: 'empty-s', text: '검색 결과가 없어요' }));
    if (keepH) list.scrollTop = list.scrollHeight - keepH + list.scrollTop;
    else if (atBottom || !loadedOnce) scrollBottom(false);
    else if (isNew) { const last = all[all.length - 1]; if (last && last.u !== S.me) { newCount++; toBottom.hidden = false; toBottom.querySelector('span').textContent = newCount + '개의 새 메시지'; } }
    // 새 메시지 알림음 / 읽음 처리
    const last = all[all.length - 1];
    if (isNew && last && last.u !== S.me && !document.hidden) { if (S.prof.presence !== 'dnd' && S.sound !== false) ding(); }
    if (!document.hidden) { clearTimeout(readT); readT = setTimeout(markNow, 400); }
    armSched(all);
  }
  function armSched(all) {
    clearTimeout(schedTimer);
    // 남의 예약 메시지는 도착 시각에 나타나요 (내 예약 메시지는 처음부터 보여요)
    const nextAll = Array.from(msgs.values()).filter((m) => m.sched && m.sched > now() && m.u !== S.me).map((m) => m.sched).sort((a, b) => a - b)[0];
    if (nextAll) schedTimer = setTimeout(() => { render(true); }, Math.max(300, nextAll - now() + 300));
  }
  function scrollBottom(smooth) { list.scrollTo({ top: list.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }); stick = true; newCount = 0; toBottom.hidden = true; }
  list.addEventListener('scroll', () => { stick = list.scrollHeight - list.scrollTop - list.clientHeight < 80; if (stick) { newCount = 0; toBottom.hidden = true; } }, { passive: true });

  function buildMsg(m, first, rs) {
    const mine = m.u === S.me, u = userOf(m.u) || { uid: m.u, name: m.n };
    if (m.k) return h('div', { class: 'sysmsg', 'data-id': m.id }, h('span', null, icon(m.k === 'call' ? 'phone' : 'info', 14), ' ', m.t || ''), h('small', { text: fmtTime(m.ts || Date.now()) }));
    if (S.blocks[m.u] && !mine) return h('div', { class: 'sysmsg', 'data-id': m.id }, h('span', { class: 'muted', text: '차단한 사용자의 메시지' }));
    const bubble = h('div', { class: 'bubble' + (m.img && !m.t ? ' media' : '') + (m.po ? ' poll-b' : '') });
    if (m.fw) bubble.appendChild(h('div', { class: 'fw', text: '↪ ' + m.fw + '님의 메시지 전달' }));
    if (m.re) bubble.appendChild(h('button', { type: 'button', class: 're', onclick: () => jumpTo(m.re.id) }, h('b', { text: m.re.n || '' }), h('span', { text: m.re.t || '' })));
    if (m.img) bubble.appendChild(h('img', { class: 'pic', src: m.img, alt: '보낸 사진', loading: 'lazy', onclick: () => lightbox(m.img, m.n) }));
    if (m.file) bubble.appendChild(fileCard(m.file));
    if (m.po) bubble.appendChild(pollNode(room, m));
    if (m.t) { const t = h('div', { class: 'txt' }); t.appendChild(richText(maskBad(m.t, bad()), (S.prof.name || '').replace(/\s+/g, ''))); bubble.appendChild(t); }
    const meta = h('span', { class: 'meta' }, m.sched ? h('span', { class: 'sch', title: '예약 메시지' }, icon('clock', 12), ' ' + fmtTime(m.sched)) : fmtTime(m.ts || Date.now()), m.ed ? h('em', { text: ' · 수정됨' }) : null);
    const more = h('button', { type: 'button', class: 'm-more', 'aria-label': '메시지 메뉴', onclick: (e) => { e.stopPropagation(); msgMenu(m, e.currentTarget); } }, icon('more', 16));
    const rx = reactions(m);
    const check = h('input', { type: 'checkbox', class: 'm-check', 'aria-label': '선택', checked: selected.has(m.id), disabled: !(mine || room.canModerate), onchange: (e) => { e.target.checked ? selected.add(m.id) : selected.delete(m.id); updSel(); } });
    const body = h('div', { class: 'm-body' }, (!mine && first) ? h('div', { class: 'm-name' }, room.nickOf ? room.nickOf(m.u, m.n) : (u.name || m.n), u.plus ? h('i', { class: 'plus-b', title: 'PAL 요금제 회원' }, icon('star', 12)) : null) : null, h('div', { class: 'm-row' }, bubble, (rs && rs.unread.length) ? h('button', { type: 'button', class: 'unread-n', title: '아직 안 읽은 사람 ' + rs.unread.length + '명 · 눌러서 읽음 확인', 'aria-label': '안 읽은 사람 ' + rs.unread.length + '명, 읽음 확인', onclick: (e) => { e.stopPropagation(); readSheet(m); } }, String(rs.unread.length)) : null, meta, more), rx);
    const row = h('div', { class: 'msg ' + (mine ? 'me' : 'other') + (first ? ' first' : '') + (m.sched && m.sched > now() ? ' pending' : ''), 'data-id': m.id },
      selecting ? check : null,
      mine ? null : (first ? h('button', { type: 'button', class: 'm-av', 'aria-label': (u.name || m.n) + ' 프로필', onclick: () => ctx.openProfile(m.u) }, avatar(u, 34)) : h('span', { class: 'm-av ph' })), body);
    row.addEventListener('contextmenu', (e) => { e.preventDefault(); msgMenu(m, more); });
    let lp = 0; row.addEventListener('touchstart', () => { lp = setTimeout(() => msgMenu(m, more), 480); }, { passive: true });
    ['touchend', 'touchmove', 'touchcancel'].forEach((ev) => row.addEventListener(ev, () => clearTimeout(lp), { passive: true }));
    row.addEventListener('dblclick', () => { if (room.canPost) setReply(m); });
    return row;
  }
  function fileCard(f) {
    return h('a', { class: 'filecard', href: f.data, download: f.name || 'file', rel: 'noopener' }, icon('download', 18), h('span', null, h('b', { text: f.name || '파일' }), h('small', { text: f.size ? fmtSize(f.size) : '' })));
  }
  function reactions(m) {
    if (!m.rx) return null;
    const wrap = h('div', { class: 'rx' });
    for (const [e, who] of Object.entries(m.rx)) {
      const ids = Object.keys(who || {}); if (!ids.length) continue; const mineR = ids.includes(S.me);
      wrap.appendChild(h('button', { type: 'button', class: 'rx-i' + (mineR ? ' mine' : ''), title: ids.map((i) => nameOf(i)).join(', '), onclick: () => toggleRx(m, e) }, h('span', { text: e }), h('b', { text: String(ids.length) })));
    }
    return wrap.children.length ? wrap : null;
  }
  const toggleRx = (m, e) => { const p = R(room.path + '/' + m.id + '/rx/' + e + '/' + S.me); return ((m.rx && m.rx[e] && m.rx[e][S.me]) ? remove(p) : set(p, true)).catch(() => toast('리액션을 남길 수 없어요.', 'err')); };
  function lightbox(src, who) {
    const L = sheet(who ? who + '님의 사진' : '사진', h('div', { class: 'lb' }, h('img', { src, alt: '' }), h('a', { class: 'btn', href: src, download: 'purpletalk-' + Date.now() + '.jpg' }, icon('download', 16), ' 저장')), { wide: true });
  }
  function jumpTo(id) { const n = nodes.get(id); if (n) { n.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); n.el.classList.add('flash'); setTimeout(() => n.el.classList.remove('flash'), 1400); } else toast('이전 메시지를 더 불러와야 볼 수 있어요.'); }

  // ---------- 메시지 메뉴 ----------
  function msgMenu(m, anchor) {
    if (selecting) return;
    const mine = m.u === S.me, canDel = mine || room.canModerate, canTxt = !!m.t;
    const emojiRow = { node: (close) => h('div', { class: 'menu-emojis' }, EMOJIS.map((e) => h('button', { type: 'button', class: 'em', text: e, onclick: () => { close(); toggleRx(m, e); } }))) };
    menu(anchor, [
      room.canPost ? emojiRow : null,
      room.canPost ? { label: '답장', icon: 'reply', onclick: () => setReply(m) } : null,
      canTxt ? { label: '복사', icon: 'copy', onclick: () => navigator.clipboard && navigator.clipboard.writeText(m.t).then(() => toast('복사했어요.')) } : null,
      (rcptOn() && !m.k) ? { label: '읽음 확인', icon: 'eye', onclick: () => readSheet(m) } : null,
      { label: '다른 방으로 전달', icon: 'forward', onclick: () => forward(m) },
      (m.img || m.file) ? { label: '저장', icon: 'download', onclick: () => { const a = h('a', { href: m.img || m.file.data, download: (m.file && m.file.name) || 'image.jpg' }); document.body.appendChild(a); a.click(); a.remove(); } } : null,
      (mine && canTxt && !m.sched) ? { label: '수정', icon: 'edit', onclick: () => startEdit(m) } : null,
      (room.canPin && canTxt) ? { label: '공지로 고정', icon: 'pin', onclick: () => room.pin(m) } : null,
      { sep: true },
      !mine ? { label: '신고', icon: 'flag', onclick: () => ctx.reportMsg(room, m) } : null,
      canDel ? { label: m.sched && mine ? '예약 취소' : '삭제', icon: 'trash', danger: true, onclick: async () => { if (await confirmBox('메시지를 삭제할까요?', '삭제하면 모두에게서 사라져요.', '삭제', true)) remove(R(room.path + '/' + m.id)).catch(() => toast('삭제하지 못했어요.', 'err')); } } : null
    ]);
  }
  async function forward(m) {
    const to = await ctx.pickRoom(room); if (!to) return;
    try { await postMessage(to, { t: m.t, img: m.img, file: m.file, fw: m.fw || m.n }); toast((to.titleText || '선택한 방') + '으로 전달했어요.'); } catch (e) { toast('전달하지 못했어요. 권한을 확인해 주세요.', 'err'); }
  }

  // ---------- 선택 삭제 ----------
  function setSelecting(on) { selecting = on; selected.clear(); selBar.hidden = !on; updSel(); render(); }
  function updSel() {
    selBar.replaceChildren(h('span', { text: selected.size + '개 선택' }), h('div', { class: 'grow' }),
      h('button', { type: 'button', class: 'btn danger sm', disabled: !selected.size, onclick: async () => {
        if (!(await confirmBox(selected.size + '개 메시지를 삭제할까요?', '', '삭제', true))) return;
        await Promise.all(Array.from(selected).map((id) => remove(R(room.path + '/' + id)).catch(() => {}))); setSelecting(false);
      } }, '삭제'), h('button', { type: 'button', class: 'btn sm', onclick: () => setSelecting(false) }, '취소'));
  }

  // ---------- 작성 ----------
  function setReply(m) { reply = { id: m.id, n: m.n, t: (m.t || (m.img ? '[사진]' : m.file ? '[파일] ' + m.file.name : '')).slice(0, 120) }; editing = null; paintBars(); ta.focus(); }
  function startEdit(m) { editing = m; reply = null; ta.value = m.t; autosize(); paintBars(); ta.focus(); }
  function paintBars() {
    replyBar.hidden = !(reply || editing);
    replyBar.replaceChildren();
    if (reply) replyBar.append(h('div', { class: 'rb' }, h('b', { text: reply.n + '에게 답장' }), h('span', { text: reply.t })), iconBtn('x', '답장 취소', () => { reply = null; paintBars(); }));
    if (editing) replyBar.append(h('div', { class: 'rb' }, h('b', { text: '메시지 수정' }), h('span', { text: editing.t.slice(0, 80) })), iconBtn('x', '수정 취소', () => { editing = null; ta.value = ''; autosize(); paintBars(); }));
    schedChip.hidden = !sched; schedChip.replaceChildren(); if (sched) schedChip.append(icon('clock', 14), ' ' + fmtDay(sched) + ' ' + fmtTime(sched) + '에 보내요 ', iconBtn('x', '예약 취소', () => { sched = 0; paintBars(); }));
    sendBtn.disabled = !(ta.value.trim());
  }
  function autosize() { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; }
  function insert(txt) { const s = ta.selectionStart || ta.value.length, e = ta.selectionEnd || s; ta.value = ta.value.slice(0, s) + txt + ta.value.slice(e); ta.focus(); ta.selectionStart = ta.selectionEnd = s + txt.length; autosize(); paintBars(); }
  async function submit(extra) {
    if (!room.canPost) return;
    const text = ta.value.trim();
    if (!text && !extra) return;
    if (room.type === 'dm' && S.blocks[room.other]) { toast('차단한 사용자예요. 차단을 풀어야 보낼 수 있어요.', 'err'); return; }
    if (editing) {
      const m = editing; editing = null;
      try { await update(R(room.path + '/' + m.id), { t: text.slice(0, 2000), ed: TS() }); } catch (_) { toast('수정하지 못했어요.', 'err'); }
      ta.value = ''; autosize(); paintBars(); return;
    }
    const data = Object.assign({ t: text }, extra || {}); if (reply) data.re = reply; if (sched) data.sched = sched;
    ta.value = ''; reply = null; const wasSched = sched; sched = 0; autosize(); paintBars(); stopTyping(); emojiBox.hidden = true;
    try { await postMessage(room, data); if (wasSched) toast('예약했어요. 정해진 시간에 상대에게 보여요.'); scrollBottom(true); if (window.PalAnalytics) try { window.PalAnalytics.event('pt-send-' + room.type); } catch (_) {} }
    catch (e) { console.warn(e); ta.value = text; autosize(); paintBars(); toast(e && /PERMISSION/i.test(String(e.code || e.message)) ? '메시지를 보낼 수 없어요. (차단되었거나 권한이 없어요)' : '보내지 못했어요. 연결을 확인해 주세요.', 'err'); }
  }
  async function attach(f, asImage) {
    if (!room.canPost || room.canMedia === false) return;
    try {
      if (asImage || /^image\//.test(f.type)) {
        let img;
        if (f.type === 'image/gif' && f.size < 220 * 1024) img = await readFile(f);
        else { img = await shrinkImage(f, S.limits.imgPx, 0.82); for (let q = 0.7; img.length > 290000 && q > 0.3; q -= 0.1) img = await shrinkImage(f, Math.round(S.limits.imgPx * 0.75), q); }
        if (img.length > 295000) { toast('사진이 너무 커요. 더 작은 사진을 골라 주세요.', 'err'); return; }
        await submit({ img });
      } else {
        if (f.size > S.limits.fileKB * 1024) { toast(`파일은 ${S.limits.fileKB}KB 까지 보낼 수 있어요.${S.plus ? '' : ' (유료 요금제는 더 큰 파일도 보낼 수 있어요)'}`, 'err'); return; }
        const data = await readFile(f); await submit({ file: { name: f.name.slice(0, 120), type: (f.type || '').slice(0, 100), size: f.size, data } });
      }
    } catch (e) { console.warn(e); toast('첨부하지 못했어요.', 'err'); }
  }
  function attachMenu(a) {
    menu(a, [
      room.canMedia !== false ? { label: '사진', icon: 'image', onclick: () => photo.click() } : null, room.canMedia !== false ? { label: '파일', icon: 'clip', onclick: () => file.click() } : null,
      { label: '예약 전송', icon: 'clock', onclick: () => askTime().then((t) => { if (t) { sched = t; paintBars(); } }) },
      (room.canPost && room.canPoll !== false) ? { label: '투표', icon: 'list', onclick: () => createPoll(room) } : null,
      { label: '이모지', icon: 'smile', onclick: () => { emojiBox.hidden = false; } }
    ]);
  }
  /** 전송 시각 고르기 → Promise<시각(ms) | 0> */
  function askTime() {
    return new Promise((resolve) => {
      const t = now(), d = new Date(t); const tomorrow9 = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 9, 0, 0).getTime();
      const loc = h('input', { type: 'datetime-local', class: 'inp', 'aria-label': '직접 시각 입력' });
      const opts = [['10분 뒤', t + 10 * 60000], ['30분 뒤', t + 30 * 60000], ['1시간 뒤', t + 3600000], ['내일 오전 9시', tomorrow9]]; let L, done = false;
      const pick = (v) => { done = true; L.close(); resolve(v); };
      const body = h('div', { class: 'stack' }, h('div', { class: 'chips' }, opts.map(([l, v]) => h('button', { type: 'button', class: 'btn', onclick: () => pick(v) }, l))), h('label', { class: 'fld' }, h('span', { text: '직접 정하기' }), loc),
        h('button', { type: 'button', class: 'btn pri', onclick: () => { const v = loc.value ? new Date(loc.value).getTime() : 0; if (!v || v < t + 30000) { toast('지금보다 뒤의 시각을 골라 주세요.', 'err'); return; } pick(v); } }, '이 시각으로 정하기'));
      L = sheet('전송 시각', body, { onClose: () => { if (!done) resolve(0); } });
    });
  }
  ta.addEventListener('input', () => { autosize(); paintBars(); typing(); mentionCheck(); });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !viewMode().mobile) { e.preventDefault(); submit(); }
    if (e.key === 'Escape') { if (!mentionBox.hidden) mentionBox.hidden = true; else if (reply || editing) { reply = null; editing = null; ta.value = ''; autosize(); paintBars(); } }
  });
  ta.addEventListener('paste', (e) => { const it = Array.from((e.clipboardData && e.clipboardData.items) || []).find((x) => x.kind === 'file'); if (it) { e.preventDefault(); attach(it.getAsFile(), /^image\//.test(it.type)); } });
  ['dragover', 'drop'].forEach((ev) => el.addEventListener(ev, (e) => { if (ev === 'dragover') { e.preventDefault(); return; } e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) attach(f, /^image\//.test(f.type)); }));
  function mentionCheck() {
    const pos = ta.selectionStart, before = ta.value.slice(0, pos), m = /(^|\s)@([\w가-힣._-]{0,20})$/.exec(before);
    if (!m || !room.members) { mentionBox.hidden = true; return; }
    const q = norm(m[2]); const cand = room.members().filter((x) => x.uid !== S.me && norm(x.name).includes(q)).slice(0, 6);
    if (!cand.length) { mentionBox.hidden = true; return; }
    mentionBox.hidden = false; mentionBox.replaceChildren(...cand.map((c) => h('button', { type: 'button', onclick: () => {
      const nm = c.name.replace(/\s+/g, ''); const start = pos - m[2].length - 1; ta.value = ta.value.slice(0, start) + '@' + nm + ' ' + ta.value.slice(pos); mentionBox.hidden = true; ta.focus(); autosize(); paintBars();
    } }, avatar(userOf(c.uid) || c, 22), ' ' + c.name)));
  }

  // ---------- 입력 중 ----------
  function typing() {
    if (!room.canPost || !ta.value) return; const t = Date.now(); if (t - typingT < 2800) return; typingT = t;
    const p = R('typing/' + room.key + '/' + S.me); set(p, t).catch(() => {}); onDisconnect(p).remove();
  }
  function stopTyping() { typingT = 0; remove(R('typing/' + room.key + '/' + S.me)).catch(() => {}); }
  offs.push(onValue(R('typing/' + room.key), (s) => {
    const v = s.val() || {}, t = Date.now(); const who = Object.keys(v).filter((u) => u !== S.me && t - v[u] < 6000);
    who.forEach(trackUser); typingEl.textContent = who.length ? (who.length > 2 ? '여러 명이 입력 중…' : who.map(nameOf).join(', ') + ' 입력 중…') : '';
    clearTimeout(typingOff); if (who.length) typingOff = setTimeout(() => { typingEl.textContent = ''; }, 6200);
  }, () => {}));

  // ---------- 상태줄들: 공지 · 통화 · 차단 ----------
  let curPin = null;
  function paintPin(p) {
    curPin = p; pinBar.hidden = !p; pinBar.replaceChildren(); if (!p) return;
    pinBar.append(icon('megaphone', 16), h('button', { type: 'button', class: 'pin-t', onclick: () => noticeSheet(room, curPin, jumpTo), title: '공지 보기' }, h('b', { text: '공지 ' }), p.t), room.canPin ? iconBtn('x', '공지 내리기', () => room.unpin().catch(() => toast('내리지 못했어요.', 'err'))) : null);
  }
  if (room.watchPin) offs.push(room.watchPin(paintPin));
  if (room.call) offs.push(Calls.watchRoom(room.callTarget(), (st) => {
    callBar.hidden = !(st.active && !st.joined); callBar.replaceChildren();
    if (!callBar.hidden) callBar.append(icon(st.kind === 'video' ? 'video' : 'phone', 16), h('span', { text: ` ${st.by || '누군가'}님이 ${st.kind === 'video' ? '영상' : '음성'} 통화를 하고 있어요 · ${st.count}명 ` }), h('button', { type: 'button', class: 'btn pri sm', onclick: () => startCall(st.kind) }, '참여'));
  }));
  function paintBlock() {
    const b = room.type === 'dm' && S.blocks[room.other]; blockBar.hidden = !b; blockBar.replaceChildren();
    if (b) blockBar.append(icon('ban', 16), ' 차단한 사용자예요 ', h('button', { type: 'button', class: 'btn sm', onclick: () => ctx.toggleBlock(room.other) }, '차단 풀기'));
  }
  paintBlock();
  offs.push(on('hid', () => scheduleRender(false)), on('users', () => { head.paint(); scheduleRender(false); }), on('prof', () => scheduleRender(false)), on('blocks', () => { paintBlock(); scheduleRender(false); }));
  const vis = () => { if (!document.hidden) markNow(); };
  document.addEventListener('visibilitychange', vis); offs.push(() => document.removeEventListener('visibilitychange', vis));

  subscribe(false); markNow();
  paintBars();
  return {
    el, head, repaint() { head.paint(); },
    focus() { if (!viewMode().mobile) ta.focus(); },
    destroy() { destroyed = true; markNow(); if (unsub) unsub(); offs.forEach((f) => { try { f(); } catch (_) {} }); clearTimeout(schedTimer); clearTimeout(typingOff); stopTyping(); markRead(room); },
    jumpTo
  };
}

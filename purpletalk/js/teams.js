// PAL PurpleTalk — 팀 공간(채널) · 그룹채팅 · 오픈채팅 만들기·참여·관리
import { h, icon, iconBtn, avatar, roomIcon, GLYPHS, sheet, dialog, confirmBox, toast, menu, rid, norm, fmtAgo, fmtTime, debounce } from './ui.js';
import { DEFAULT_BADWORDS } from './env.js';
import { S, on, userOf, nameOf, trackUsers, presenceState, presenceText } from './session.js';
import { R, TS, val, get, set, patch, remove, newKey, query, limitToLast, orderByChild, watch, onValue, shallowKeys } from './db.js';
import { confirmDestroy, impactLines } from './danger.js';
import { D, watchMembers, isSpaceMod, mySpaceRole, myGroupRole, channelList, roomMgr, roomHas, roomCan } from './store.js';
import { roomAdmin, memberActions } from './roomadmin.js';
import { go, fld, origin, copyText, shareLink, pickPeople, profileCard } from './panels.js';
import { detect } from './mod.js';

const COLORS = ['#7C5CFC', '#E8588C', '#2FA7A0', '#F08A24', '#3F7AE0', '#8A5A44', '#5B8C2A', '#C0392B'];
const clip = (s, n) => String(s || '').trim().slice(0, n);
const ownedCount = (obj, key = 'owner') => Object.values(obj).filter((x) => x[key] === S.me || (x.me && x.me.role === 'owner')).length;

// ---------- 공통: 이름·아이콘·색 폼 ----------
function identityForm(init) {
  let icon_ = (GLYPHS.includes(init.icon) ? init.icon : GLYPHS[0]), color = init.color || COLORS[0];
  const name = h('input', { class: 'inp', maxlength: 40, value: init.name || '', placeholder: init.ph || '이름', 'aria-label': '이름' });
  const desc = h('textarea', { class: 'inp', rows: 2, maxlength: 200, placeholder: '설명 (선택)', 'aria-label': '설명' }); desc.value = init.desc || '';
  const pv = h('div', { class: 'id-prev' }), paint = () => { pv.replaceChildren(roomIcon({ icon: icon_, color, name: name.value }, 56)); iconRow.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === icon_)); colRow.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === color)); };
  const iconRow = h('div', { class: 'swatches' }, GLYPHS.map((e) => h('button', { type: 'button', 'data-v': e, class: 'sw-i', 'aria-label': '아이콘 ' + e, onclick: () => { icon_ = e; paint(); } }, icon(e, 22))));
  const colRow = h('div', { class: 'swatches' }, COLORS.map((c) => h('button', { type: 'button', 'data-v': c, class: 'sw-c', style: { background: c }, 'aria-label': '색 ' + c, onclick: () => { color = c; paint(); } })));
  name.addEventListener('input', paint);
  const el = h('div', { class: 'stack' }, h('div', { class: 'id-top' }, pv, fld('이름', name)), fld('설명', desc), fld('아이콘', iconRow), fld('색', colRow));
  paint(); return { el, get: () => ({ name: clip(name.value, 40), desc: clip(desc.value, 200), icon: icon_, color }) };
}

// ============ 팀 공간 ============
export async function createSpace() {
  const owned = Object.values(D.spaces).filter((s) => s.owner === S.me).length;
  if (owned >= S.limits.spaces) { toast(`팀 공간은 ${S.limits.spaces}개까지 만들 수 있어요.${S.plus ? '' : ' 유료 요금제로 더 늘릴 수 있어요.'}`, 'err'); return; }
  const form = identityForm({ ph: '예: 스터디 모임, 동아리' }); let L;
  const ok = h('button', { type: 'button', class: 'btn pri', onclick: async () => {
    const v = form.get(); if (!v.name) { toast('공간 이름을 입력해 주세요.', 'err'); return; }
    ok.disabled = true;
    try {
      const sid = newKey('spaces'), code = rid(8);
      await set(R('spaces/' + sid), { name: v.name, desc: v.desc, icon: v.icon, color: v.color, owner: S.me, code, ts: TS() });
      await set(R('members/' + sid + '/' + S.me), { role: 'owner', ts: TS() });
      await set(R('mine/' + S.me + '/' + sid), true);
      await set(R('codes/' + code), { sid, name: v.name, icon: v.icon, color: v.color });
      await set(R('channels/' + sid + '/notice'), { name: '공지', desc: '관리자만 글을 쓸 수 있어요', kind: 'announce', ts: TS(), ord: 0 });
      await set(R('channels/' + sid + '/general'), { name: '일반', desc: '자유롭게 이야기해요', kind: 'text', ts: TS(), ord: 1 });
      L.close(); toast('공간을 만들었어요! 초대 코드를 친구에게 알려 주세요.'); go('#/s/' + sid + '/general');
      setTimeout(() => spaceInfo(sid, 'invite'), 600);
      if (window.PalAnalytics) try { window.PalAnalytics.event('pt-space-create'); } catch (_) {}
    } catch (e) { console.warn(e); toast('공간을 만들지 못했어요. 잠시 후 다시 시도해 주세요.', 'err'); ok.disabled = false; }
  } }, '공간 만들기');
  L = sheet('새 팀 공간', h('div', { class: 'stack' }, h('p', { class: 'muted', text: '학급·동아리·팀처럼 함께하는 사람들의 공간이에요. 공지와 일반 채널이 기본으로 만들어져요.' }), form.el, ok));
}
export async function joinByCode(code) {
  code = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 6) { toast('초대 코드를 확인해 주세요.', 'err'); return false; }
  let c = null; try { c = await val('codes/' + code); } catch (_) {}
  if (!c) { toast('없는 초대 코드이거나 만료됐어요.', 'err'); return false; }
  if (D.spaces[c.sid] && D.spaces[c.sid].me) { toast('이미 참여 중인 공간이에요.'); go('#/s/' + c.sid); return true; }
  const ok = await dialog({ title: '공간에 참여할까요?', body: h('div', { class: 'join-prev' }, roomIcon(c, 64), h('b', { text: c.name })), ok: '참여하기' });
  if (!ok) return false;
  try {
    await set(R('members/' + c.sid + '/' + S.me), { role: 'member', code, ts: TS() });
    await set(R('mine/' + S.me + '/' + c.sid), true);
    toast(c.name + ' 공간에 참여했어요!'); go('#/s/' + c.sid); return true;
  } catch (e) { console.warn(e); toast('참여하지 못했어요. 사용할 수 없는 코드이거나 제한된 계정이에요.', 'err'); return false; }
}
export function joinDialog() {
  const code = h('input', { class: 'inp code-in', maxlength: 12, placeholder: '초대 코드 8자리', autocapitalize: 'characters', autocomplete: 'off', 'aria-label': '초대 코드' });
  let L; const go_ = async () => { if (await joinByCode(code.value)) L.close(); };
  code.addEventListener('keydown', (e) => { if (e.key === 'Enter') go_(); });
  L = sheet('초대 코드로 참여', h('div', { class: 'stack' }, h('p', { class: 'muted', text: '받은 초대 코드나 링크를 입력해 주세요.' }), code, h('button', { type: 'button', class: 'btn pri', onclick: go_ }, '참여하기'))); setTimeout(() => code.focus(), 50);
}
const inviteUrl = (code) => origin() + 'app/#/join/' + code;

export function spaceInfo(sid, tab0) {
  const sp = D.spaces[sid]; if (!sp) return; let tab = tab0 || 'members', L, unsubM = null;
  const body = h('div', { class: 'space-info' }), tabs = h('div', { class: 'tabs' });
  const mod = () => isSpaceMod(sid), owner = () => mySpaceRole(sid) === 'owner';
  const T = [['members', '멤버'], ['channels', '채널'], ['invite', '초대'], ['mine', '내 설정']]; 
  const draw = () => {
    const sp2 = D.spaces[sid]; if (!sp2) { L.close(); return; }
    const list = T.slice(); if (mod()) { list.push(['settings', '공간 설정']); list.push(['tools', '점검']); }
    tabs.replaceChildren(...list.map(([k, t]) => h('button', { type: 'button', class: tab === k ? 'on' : '', onclick: () => { tab = k; draw(); } }, t)));
    body.replaceChildren(h('div', { class: 'si-head' }, roomIcon(sp2, 48), h('div', { class: 'grow' }, h('b', { text: sp2.name }), h('small', { class: 'muted', text: (sp2.desc || '') })), roomMgr('sp', sid) ? h('button', { type: 'button', class: 'btn sm', onclick: () => roomAdmin('sp', sid) }, icon('shield', 14), ' 방 관리') : null), tabs, ({ members, channels, invite, mine, settings, tools }[tab] || members)(sp2));
  };
  const members = () => {
    const m = D.members[sid] || {}, ids = Object.keys(m).sort((a, b) => ({ owner: 0, admin: 1, member: 2 }[m[a].role] - { owner: 0, admin: 1, member: 2 }[m[b].role]) || nameOf(a).localeCompare(nameOf(b)));
    return h('div', { class: 'stack' }, h('small', { class: 'muted', text: ids.length + '명' }), h('div', { class: 'mlist' }, ids.map((uid) => {
      const mm = m[uid], u = userOf(uid) || { uid, name: '…' }, me = uid === S.me, canAct = !me && mm.role !== 'owner' && (mod() || roomHas('sp', sid, 'kick') || roomHas('sp', sid, 'mute'));
      return h('div', { class: 'mrow' }, h('button', { type: 'button', class: 'mr-main', onclick: () => profileCard(uid) }, avatar(u, 38, { dot: presenceState(u), star: mm.star || u.plus }), h('span', { class: 'grow' }, h('b', { text: (mm.nick || u.name || '…') + (me ? ' (나)' : '') }), h('small', { class: 'muted', text: presenceText(u) }))),
        mm.role !== 'member' ? h('span', { class: 'pill ' + mm.role, text: mm.role === 'owner' ? '소유자' : '관리자' }) : null, mm.star ? h('span', { class: 'pill star' }, icon('star', 11), ' 멤버십') : null,
        canAct ? iconBtn('more', '관리', (e) => menu(e.currentTarget, [
          mod() ? { label: mm.star ? '멤버십 해제' : '멤버십 부여', icon: 'star', onclick: () => patch('members/' + sid + '/' + uid, { star: !mm.star }).then(() => toast(mm.star ? '해제했어요.' : '멤버십을 부여했어요.')).catch(() => toast('처리하지 못했어요.', 'err')) } : null,
          owner() ? { label: mm.role === 'admin' ? '관리자 해제' : '관리자로 지정', icon: 'shield', onclick: () => patch('members/' + sid + '/' + uid, { role: mm.role === 'admin' ? 'member' : 'admin' }).catch(() => toast('처리하지 못했어요.', 'err')) } : null,
          { sep: true }, ...memberActions('sp', sid, uid, mm)
        ].filter((x) => x && (mod() || !/멤버십|관리자/.test(x.label || '')))), 'sm') : null);
    })));
  };
  const channels = () => {
    const rows = channelList(sid).map((c) => h('div', { class: 'crow' }, h('button', { type: 'button', class: 'mr-main', onclick: () => { L.close(); go('#/s/' + sid + '/' + c.cid); } }, icon(c.kind === 'announce' ? 'megaphone' : 'hash', 18), h('span', { class: 'grow' }, h('b', { text: c.name }), h('small', { class: 'muted', text: c.desc || (c.kind === 'announce' ? '공지 전용' : '') }))),
      mod() ? iconBtn('edit', '채널 수정', () => channelEditor(sid, c)) : null));
    return h('div', { class: 'stack' }, h('div', { class: 'mlist' }, rows), mod() ? h('button', { type: 'button', class: 'btn', onclick: () => channelEditor(sid) }, icon('plus', 16), ' 채널 추가') : null);
  };
  const invite = (sp2) => {
    const url = inviteUrl(sp2.code);
    return h('div', { class: 'stack center' }, h('p', { class: 'muted', text: '아래 코드나 링크를 알려 주면 누구나 이 공간에 참여할 수 있어요. 아는 사람에게만 보내 주세요.' }), h('div', { class: 'bigcode', text: sp2.code }),
      h('div', { class: 'row-c' }, h('button', { type: 'button', class: 'btn', onclick: () => copyText(sp2.code, '초대 코드를 복사했어요.') }, icon('copy', 16), ' 코드 복사'), h('button', { type: 'button', class: 'btn pri', onclick: () => shareLink({ title: sp2.name + ' 초대', text: '"' + sp2.name + '" 공간에 초대해요! PAL PurpleTalk', url }) }, icon('share', 16), ' 링크 공유')),
      h('small', { class: 'muted break', text: url }),
      mod() ? h('button', { type: 'button', class: 'btn sm', onclick: async () => { if (!(await confirmBox('초대 코드를 새로 만들까요?', '이전 코드와 링크는 더 이상 쓸 수 없게 돼요. 이미 참여한 멤버는 그대로예요.', '새로 만들기'))) return;
        const old = sp2.code, nc = rid(8); try { await set(R('codes/' + nc), { sid, name: sp2.name, icon: sp2.icon || '', color: sp2.color || '#7C5CFC' }); await patch('spaces/' + sid, { code: nc }); await remove(R('codes/' + old)).catch(() => {}); toast('새 코드를 만들었어요.'); } catch (_) { toast('새로 만들지 못했어요.', 'err'); } } }, icon('refresh', 14), ' 코드 다시 만들기') : null);
  };
  const mine = () => {
    const my = (D.members[sid] || {})[S.me] || {}, nick = h('input', { class: 'inp', maxlength: 30, value: my.nick || '', placeholder: S.prof.name, 'aria-label': '이 공간에서 쓸 이름' });
    return h('div', { class: 'stack' }, fld('이 공간에서 쓸 이름', nick, '비우면 프로필 이름을 써요 (예: 학급에서는 실명, 다른 곳에서는 별명)'),
      h('button', { type: 'button', class: 'btn pri', onclick: () => patch('members/' + sid + '/' + S.me, { nick: clip(nick.value, 30) || null }).then(() => toast('저장했어요.')).catch(() => toast('저장하지 못했어요.', 'err')) }, '저장'),
      h('hr'), owner() ? h('p', { class: 'muted', text: '소유자는 공간을 나갈 수 없어요. 공간 설정에서 삭제할 수 있어요.' }) : h('button', { type: 'button', class: 'btn danger', onclick: () => leaveSpace(sid, () => L.close()) }, icon('logout', 16), ' 공간 나가기'));
  };
  const settings = (sp2) => {
    const form = identityForm({ name: sp2.name, desc: sp2.desc, icon: sp2.icon, color: sp2.color }); const notice = h('textarea', { class: 'inp', rows: 2, maxlength: 500, placeholder: '공간 공지 (선택)' }); notice.value = sp2.notice || '';
    return h('div', { class: 'stack' }, form.el, fld('공간 공지', notice), h('button', { type: 'button', class: 'btn pri', onclick: async () => { const v = form.get(); if (!v.name) { toast('이름을 입력해 주세요.', 'err'); return; }
      try { await patch('spaces/' + sid, { name: v.name, desc: v.desc, icon: v.icon, color: v.color, notice: clip(notice.value, 500) }); await set(R('codes/' + sp2.code), { sid, name: v.name, icon: v.icon, color: v.color }); toast('저장했어요.'); } catch (_) { toast('저장하지 못했어요.', 'err'); } } }, '저장'),
      owner() ? h('div', { class: 'danger-zone' }, h('b', { text: '위험 구역' }), h('button', { type: 'button', class: 'btn danger', onclick: () => deleteSpace(sid, () => L.close()) }, icon('trash', 16), ' 공간 삭제')) : null);
  };
  const tools = () => moderationTool(sid);
  let offData = () => {};
  L = sheet('팀 공간', h('div', null, body), { wide: true, onClose: () => { unsubM && unsubM(); offData(); } });
  unsubM = watchMembers(sid, () => { if (tab === 'members' || tab === 'mine') draw(); });
  offData = on('data', () => { if (tab !== 'settings' && tab !== 'tools') draw(); }); draw();
}
function channelEditor(sid, c) {
  const name = h('input', { class: 'inp', maxlength: 30, value: c ? c.name : '', placeholder: '채널 이름', 'aria-label': '채널 이름' }), desc = h('input', { class: 'inp', maxlength: 120, value: c ? (c.desc || '') : '', placeholder: '설명 (선택)', 'aria-label': '채널 설명' });
  const kind = h('select', { class: 'inp', 'aria-label': '채널 종류' }, [['text', '일반 채널 (모두 글쓰기)'], ['announce', '공지 채널 (관리자만 글쓰기)']].map(([v, t]) => h('option', { value: v, text: t, selected: c && c.kind === v })));
  let L; const save = h('button', { type: 'button', class: 'btn pri', onclick: async () => {
    const n = clip(name.value.replace(/^#/, ''), 30); if (!n) { toast('채널 이름을 입력해 주세요.', 'err'); return; }
    try { if (c) await patch('channels/' + sid + '/' + c.cid, { name: n, desc: clip(desc.value, 120), kind: kind.value }); else await set(R('channels/' + sid + '/' + newKey('channels/' + sid)), { name: n, desc: clip(desc.value, 120), kind: kind.value, ts: TS(), ord: Date.now() % 1e9 });
      L.close(); toast(c ? '채널을 수정했어요.' : '채널을 만들었어요.'); } catch (_) { toast('저장하지 못했어요.', 'err'); } } }, c ? '저장' : '만들기');
  const del = c ? h('button', { type: 'button', class: 'btn danger', onclick: async () => {
    if (channelList(sid).length <= 1) { toast('채널이 하나뿐이라 삭제할 수 없어요.', 'err'); return; }
    if (!(await confirmBox('# ' + c.name + ' 채널을 삭제할까요?', '채널의 모든 메시지가 사라져요.', '삭제', true))) return;
    try { await remove(R('cm/' + sid + '/' + c.cid)); await remove(R('channels/' + sid + '/' + c.cid)); L.close(); toast('삭제했어요.'); if (location.hash.includes(c.cid)) go('#/s/' + sid); } catch (_) { toast('삭제하지 못했어요.', 'err'); } } }, icon('trash', 16), ' 채널 삭제') : null;
  L = sheet(c ? '채널 수정' : '채널 추가', h('div', { class: 'stack' }, fld('이름', name), fld('설명', desc), fld('종류', kind), save, del));
}
const denied = (e) => !!e && /permission/i.test(String(e.code || e.message || ''));
/** 지우고 남은 것이 있는지 확인(권한이 없어 못 지운 기록 → PAL 관리자 정리 대상) */
async function leftovers(paths) { const left = []; for (const p of paths) { const k = await shallowKeys(p); if (k && k.length) left.push(p); } return left; }
async function deleteSpace(sid, done) {
  const sp = D.spaces[sid]; if (!sp) return; const chans = Object.keys(sp.channels || {});
  if (!(await confirmDestroy({ kind: '공간', name: sp.name, ownerUid: sp.owner, lines: () => impactLines('space', sid, { channels: chans }) }))) return;
  toast('삭제하는 중이에요. 창을 닫지 마세요.');
  try { await remove(R('spaces/' + sid)); } // 가장 먼저: 소유자 + 최근 본인 확인이 아니면 여기서 거부돼서 아무것도 지워지지 않아요
  catch (e) { toast(denied(e) ? '삭제할 수 없어요. 만든 사람인지, 방금 본인 확인을 마쳤는지 확인해 주세요.' : '삭제하지 못했어요.', 'err'); return; }
  try {
    const mem = (await shallowKeys('members/' + sid)) || [];
    for (const uid of mem) if (uid !== S.me) { await remove(R('mine/' + uid + '/' + sid)).catch(() => {}); await remove(R('members/' + sid + '/' + uid)).catch(() => {}); }
    for (const cid of chans) { await remove(R('cm/' + sid + '/' + cid)).catch(() => {}); await remove(R('bd/ch/' + sid + '/' + cid)).catch(() => {}); }
    await remove(R('channels/' + sid)).catch(() => {}); if (sp.code) await remove(R('codes/' + sp.code)).catch(() => {});
    const left = await leftovers(chans.map((c) => 'cm/' + sid + '/' + c).concat(chans.map((c) => 'bd/ch/' + sid + '/' + c))); // 내 멤버십을 지우기 전에 확인(그 뒤에는 읽기 권한이 없어요)
    await remove(R('members/' + sid + '/' + S.me)).catch(() => {}); await remove(R('mine/' + S.me + '/' + sid)).catch(() => {});
    toast(left.length ? '공간을 삭제했어요. 일부 기록이 남아 PAL 관리자 정리 대상이 됐어요.' : '공간을 삭제했어요. 관련 기록도 모두 정리했어요.'); done && done(); go('#/teams');
  } catch (e) { console.warn(e); toast('공간은 삭제됐지만 일부 기록을 정리하지 못했어요.', 'err'); done && done(); go('#/teams'); }
}
// 공간 관리자 점검 도구: 유해 단어 · 도배 감지 + 검색 + 삭제 (원래 '관리자 · 유해 채팅 관리' 기능)
function moderationTool(sid) {
  const chans = channelList(sid), sel = h('select', { class: 'inp', 'aria-label': '채널' }, chans.map((c) => h('option', { value: c.cid, text: '# ' + c.name }))), kw = h('input', { class: 'inp', type: 'search', placeholder: '검색어 또는 이름' }), out = h('div', { class: 'mod-list' });
  let msgs = [];
  const load = async () => { const sn = await get(query(R('cm/' + sid + '/' + sel.value), limitToLast(300))); msgs = []; sn.forEach((c) => { msgs.push(Object.assign({ id: c.key }, c.val())); }); msgs.sort((a, b) => (a.ts || 0) - (b.ts || 0)); return msgs; };
  const show = (list, spam) => out.replaceChildren(...(list.length ? list.slice().reverse().map((m) => h('div', { class: 'mod-i' + (m.why ? ' spam' : '') }, h('div', { class: 'mi-h' }, h('b', { text: m.n || nameOf(m.u) }), h('small', { class: 'muted', text: fmtTime(m.ts || 0) }), (m.why || []).map((w) => h('span', { class: 'pill bad', text: w }))), h('div', { class: 'mi-t', text: m.t || (m.img ? '[사진]' : m.file ? '[파일] ' + m.file.name : '') }),
    h('div', { class: 'row-end' }, h('button', { type: 'button', class: 'btn sm danger', onclick: async () => { await remove(R('cm/' + sid + '/' + sel.value + '/' + m.id)).catch(() => toast('삭제하지 못했어요.', 'err')); msgs = msgs.filter((x) => x.id !== m.id); show(list.filter((x) => x.id !== m.id), spam); } }, '삭제'),
      h('button', { type: 'button', class: 'btn sm', onclick: async () => { if (!(await confirmBox((m.n || '') + '님의 이 채널 글을 모두 삭제할까요?', '', '모두 삭제', true))) return; await Promise.all(msgs.filter((x) => x.u === m.u).map((x) => remove(R('cm/' + sid + '/' + sel.value + '/' + x.id)).catch(() => {}))); toast('삭제했어요.'); await load(); show(msgs.slice(-50), false); } }, '이 사람 글 모두 삭제')))) : [h('div', { class: 'empty-s', text: spam ? '감지된 유해·도배 내역이 없어요' : '결과가 없어요' })]));
  return h('div', { class: 'stack' }, h('p', { class: 'muted', text: '채널의 최근 300개 메시지에서 찾아요.' }), sel, h('div', { class: 'row-c' }, kw, h('button', { type: 'button', class: 'btn', onclick: async () => { await load(); const k = norm(kw.value); show(k ? msgs.filter((m) => norm((m.t || '') + ' ' + (m.n || '')).includes(k)) : msgs.slice(-50)); } }, '검색')),
    h('button', { type: 'button', class: 'btn warn', onclick: async () => { await load(); show(detect(msgs, DEFAULT_BADWORDS), true); } }, '유해 단어 · 도배 바로 찾기'), out);
}

// ============ 그룹채팅 ============
export async function createGroup(preselect) {
  const owned = Object.values(D.groups).filter((g) => g.owner === S.me).length;
  if (owned >= S.limits.groups) { toast(`그룹채팅은 ${S.limits.groups}개까지 만들 수 있어요.${S.plus ? '' : ' 유료 요금제로 더 늘릴 수 있어요.'}`, 'err'); return; }
  const people = preselect || await pickPeople({ title: '그룹에 초대할 사람', multi: true, ok: '다음' }); if (!people || !people.length) return;
  const form = identityForm({ ph: '그룹 이름', icon: 'chat' }); form.el.querySelector('input') && (form.el.querySelector('input').value = people.slice(0, 3).map(nameOf).join(', '));
  let L; const ok = h('button', { type: 'button', class: 'btn pri', onclick: async () => {
    const v = form.get(); if (!v.name) { toast('그룹 이름을 입력해 주세요.', 'err'); return; } ok.disabled = true;
    try {
      const gid = newKey('groups');
      await set(R('groups/' + gid), { name: v.name, desc: v.desc, icon: v.icon, color: v.color, owner: S.me, ts: TS() });
      await set(R('gm/' + gid + '/' + S.me), { role: 'owner', ts: TS() }); await set(R('mineG/' + S.me + '/' + gid), true);
      for (const uid of people.slice(0, S.limits.members)) { try { await set(R('gm/' + gid + '/' + uid), { role: 'member', by: S.me, ts: TS() }); await set(R('mineG/' + uid + '/' + gid), true); } catch (_) { toast(nameOf(uid) + '님은 초대할 수 없었어요.', 'err'); } }
      L.close(); toast('그룹을 만들었어요.'); go('#/g/' + gid);
      if (window.PalAnalytics) try { window.PalAnalytics.event('pt-group-create'); } catch (_) {}
    } catch (e) { console.warn(e); toast('그룹을 만들지 못했어요.', 'err'); ok.disabled = false; }
  } }, '그룹 만들기');
  L = sheet('새 그룹채팅', h('div', { class: 'stack' }, h('p', { class: 'muted', text: people.map(nameOf).join(', ') + ' (' + people.length + '명)' }), form.el, ok));
}
export function groupInfo(gid) {
  const g = D.groups[gid]; if (!g) return; let L; const body = h('div', { class: 'stack' });
  const role = () => myGroupRole(gid), mod = () => ['owner', 'admin'].includes(role());
  const draw = () => {
    const g2 = D.groups[gid]; if (!g2) { L.close(); return; }
    const ids = Object.keys(g2.members || {}).sort((a, b) => ({ owner: 0, admin: 1, member: 2 }[g2.members[a].role] - { owner: 0, admin: 1, member: 2 }[g2.members[b].role]));
    body.replaceChildren(h('div', { class: 'si-head' }, roomIcon(g2, 48), h('div', null, h('b', { text: g2.name }), h('small', { class: 'muted', text: ids.length + '명' }))),
      h('div', { class: 'row-c' }, roomHas('gr', gid, 'manage') ? h('button', { type: 'button', class: 'btn', onclick: () => renameGroup(gid) }, icon('edit', 14), ' 이름·아이콘') : null, roomCan('gr', gid, 'invite') ? h('button', { type: 'button', class: 'btn', onclick: () => inviteToGroup(gid) }, icon('userPlus', 14), ' 초대하기') : null, roomMgr('gr', gid) ? h('button', { type: 'button', class: 'btn', onclick: () => roomAdmin('gr', gid) }, icon('shield', 14), ' 방 관리') : null),
      h('div', { class: 'mlist' }, ids.map((uid) => { const u = userOf(uid) || { uid, name: '…' }, mm = g2.members[uid], me = uid === S.me;
        return h('div', { class: 'mrow' }, h('button', { type: 'button', class: 'mr-main', onclick: () => profileCard(uid) }, avatar(u, 38, { dot: presenceState(u) }), h('span', { class: 'grow' }, h('b', { text: u.name + (me ? ' (나)' : '') }), h('small', { class: 'muted', text: presenceText(u) }))),
          mm.role !== 'member' ? h('span', { class: 'pill ' + mm.role, text: mm.role === 'owner' ? '방장' : '관리자' }) : null,
          !me && mm.role !== 'owner' && (role() === 'owner' || memberActions('gr', gid, uid, mm).length) ? iconBtn('more', '관리', (e) => menu(e.currentTarget, [role() === 'owner' ? { label: mm.role === 'admin' ? '관리자 해제' : '관리자로 지정', icon: 'shield', onclick: () => patch('gm/' + gid + '/' + uid, { role: mm.role === 'admin' ? 'member' : 'admin' }).catch(() => toast('처리하지 못했어요.', 'err')) } : null,
            ...memberActions('gr', gid, uid, mm)].filter(Boolean)), 'sm') : null); })),
      role() === 'owner' ? h('button', { type: 'button', class: 'btn danger', onclick: () => deleteGroup(gid, () => L.close()) }, icon('trash', 16), ' 그룹 삭제') : h('button', { type: 'button', class: 'btn danger', onclick: () => leaveGroup(gid, () => L.close()) }, icon('logout', 16), ' 그룹 나가기'));
  };
  let offData = () => {};
  L = sheet('그룹채팅 정보', body, { wide: true, onClose: () => offData() }); draw(); offData = on('data', draw);
}
/** 그룹에 사람 초대 (멤버 누구나). 초대를 받지 않기로 한 사람은 초대되지 않아요 */
export async function inviteToGroup(gid, preset) {
  const g = D.groups[gid]; if (!g) return; const ids = Object.keys(g.members || {});
  const p = preset || await pickPeople({ title: '그룹에 초대할 사람', multi: true, exclude: ids, ok: '초대' }); if (!p || !p.length) return;
  if (ids.length + p.length > S.limits.members) { toast(`그룹은 ${S.limits.members}명까지예요.`, 'err'); return; }
  let okN = 0, denied = [];
  for (const uid of p) { try { await set(R('gm/' + gid + '/' + uid), { role: 'member', by: S.me, ts: TS() }); await set(R('mineG/' + uid + '/' + gid), true); okN++; } catch (_) { denied.push(nameOf(uid)); } }
  if (okN) toast(okN + '명을 초대했어요.'); if (denied.length) toast(denied.join(', ') + '님은 초대할 수 없어요. (초대를 받지 않거나 차단한 사용자예요)', 'err');
}
/** 그룹 나가기 — 「다시 초대받지 않기」 선택 가능 */
export async function leaveGroup(gid, done) {
  const g = D.groups[gid]; if (!g) return;
  if (myGroupRole(gid) === 'owner') { toast('방장은 나갈 수 없어요. 그룹을 삭제하거나, 관리자 지정 후 방장을 넘겨 주세요(삭제만 지원).', 'err'); return; }
  const no = h('input', { type: 'checkbox' });
  const ok = await dialog({ title: '그룹에서 나갈까요?', text: '"' + g.name + '" 그룹의 대화 목록에서 사라져요. 다시 들어오려면 초대를 받아야 해요.', body: h('label', { class: 'check' }, no, h('span', { text: '이 그룹에서 다시 초대받지 않기' })), ok: '나가기', danger: true });
  if (!ok) return;
  try {
    if (no.checked) await set(R('noinvite/' + S.me + '/' + gid), { n: String(g.name).slice(0, 40), ts: TS() });
    await remove(R('gm/' + gid + '/' + S.me)); await remove(R('mineG/' + S.me + '/' + gid)).catch(() => {});
    toast(no.checked ? '그룹을 나갔어요. 다시 초대받지 않아요.' : '그룹을 나갔어요.'); done && done(); go('#/');
  } catch (e) { console.warn(e); toast('나가지 못했어요.', 'err'); }
}
/** 1:1 대화방 나가기: 내 화면에서 대화 목록과 지난 대화를 지워요 (상대에게는 그대로) */
export async function leaveDm(other) {
  const blk = h('input', { type: 'checkbox' });
  const ok = await dialog({ title: '대화방을 나갈까요?', text: nameOf(other) + '님과의 대화 목록과 지난 대화가 내 화면에서 사라져요. 상대에게는 그대로 남아요.', body: h('label', { class: 'check' }, blk, h('span', { text: '이 사용자를 차단하기 (다시 메시지를 받지 않아요)' })), ok: '나가기', danger: true });
  if (!ok) return;
  try {
    await set(R('hid/' + S.me + '/d~' + other), TS()); await remove(R('dms/' + S.me + '/' + other)).catch(() => {});
    if (blk.checked) await set(R('blocks/' + S.me + '/' + other), true);
    toast('대화방을 나갔어요.'); go('#/');
  } catch (e) { toast('나가지 못했어요.', 'err'); }
}
export async function leaveSpace(sid, done) {
  const sp = D.spaces[sid]; if (!sp) return;
  if (mySpaceRole(sid) === 'owner') { toast('소유자는 공간을 나갈 수 없어요. 공간 설정에서 삭제할 수 있어요.', 'err'); return; }
  if (!(await confirmBox('이 공간에서 나갈까요?', '다시 들어오려면 초대 코드가 필요해요.', '나가기', true))) return;
  await remove(R('members/' + sid + '/' + S.me)).catch(() => {}); await remove(R('mine/' + S.me + '/' + sid)).catch(() => {}); done && done(); go('#/teams');
}
/** 대화방 나가기 (종류별) */
export async function leaveRoom(room) {
  if (room.type === 'dm') return leaveDm(room.other);
  if (room.type === 'gr') return leaveGroup(room.id);
  if (room.type === 'open') { if (room.canModerate) { toast('방장은 나갈 수 없어요. 방 정보에서 방을 삭제할 수 있어요.', 'err'); return; } if (await confirmBox('이 방에서 나갈까요?', '', '나가기', true)) { await leaveOpen(room.id); go('#/open'); } return; }
  if (room.type === 'ch') return leaveSpace(room.sid);
}
/** 대화방 초대하기 (종류별) */
export async function inviteToRoom(room) {
  if (room.type === 'gr') return inviteToGroup(room.id);
  if (room.type === 'ch') return spaceInfo(room.sid, 'invite');
  if (room.type === 'open') return shareLink({ title: room.titleText, text: '오픈채팅 "' + room.titleText + '" 에 놀러 오세요! PAL PurpleTalk', url: origin() + 'app/#/o/' + room.id });
  if (room.type === 'dm') { const more = await pickPeople({ title: nameOf(room.other) + '님과 함께 초대할 사람 (그룹채팅 만들기)', multi: true, exclude: [room.other], ok: '그룹 만들기' }); if (more) return createGroup([room.other].concat(more)); }
}
async function renameGroup(gid) {
  const g = D.groups[gid], form = identityForm({ name: g.name, desc: g.desc, icon: g.icon, color: g.color }); let L;
  L = sheet('그룹 이름·아이콘', h('div', { class: 'stack' }, form.el, h('button', { type: 'button', class: 'btn pri', onclick: async () => { const v = form.get(); if (!v.name) return; try { await patch('groups/' + gid, { name: v.name, desc: v.desc, icon: v.icon, color: v.color }); L.close(); toast('저장했어요.'); } catch (_) { toast('저장하지 못했어요.', 'err'); } } }, '저장')));
}
async function deleteGroup(gid, done) {
  const g = D.groups[gid]; if (!g) return;
  if (!(await confirmDestroy({ kind: '그룹', name: g.name, ownerUid: g.owner, lines: () => impactLines('group', gid) }))) return;
  toast('삭제하는 중이에요. 창을 닫지 마세요.');
  try { await remove(R('groups/' + gid)); }
  catch (e) { toast(denied(e) ? '삭제할 수 없어요. 만든 사람인지, 방금 본인 확인을 마쳤는지 확인해 주세요.' : '삭제하지 못했어요.', 'err'); return; }
  try {
    const mem = (await shallowKeys('gm/' + gid)) || [];
    for (const uid of mem) if (uid !== S.me) { await remove(R('mineG/' + uid + '/' + gid)).catch(() => {}); await remove(R('gm/' + gid + '/' + uid)).catch(() => {}); }
    await remove(R('gmsg/' + gid)).catch(() => {}); await remove(R('bd/gr/' + gid)).catch(() => {});
    const left = await leftovers(['gmsg/' + gid, 'bd/gr/' + gid]);
    await remove(R('gm/' + gid + '/' + S.me)).catch(() => {}); await remove(R('mineG/' + S.me + '/' + gid)).catch(() => {});
    toast(left.length ? '그룹을 삭제했어요. 일부 기록이 남아 PAL 관리자 정리 대상이 됐어요.' : '그룹을 삭제했어요. 관련 기록도 모두 정리했어요.'); done && done(); go('#/');
  } catch (e) { console.warn(e); toast('그룹은 삭제됐지만 일부 기록을 정리하지 못했어요.', 'err'); done && done(); go('#/'); }
}

// ============ 오픈채팅 ============
export async function createOpen() {
  if (S.minor) { toast('만 14세 미만 회원은 오픈채팅을 쓸 수 없어요.', 'err'); return; }
  const owned = Object.values(D.open).filter((o) => o.owner === S.me).length;
  if (owned >= S.limits.open) { toast(`오픈채팅은 ${S.limits.open}개까지 열 수 있어요.${S.plus ? '' : ' 유료 요금제로 더 늘릴 수 있어요.'}`, 'err'); return; }
  const form = identityForm({ ph: '오픈채팅방 이름', icon: 'globe' }), tags = h('input', { class: 'inp', maxlength: 80, placeholder: '#독서 #수학 처럼 쉼표나 공백으로 구분', 'aria-label': '태그' }); let L;
  const ok = h('button', { type: 'button', class: 'btn pri', onclick: async () => {
    const v = form.get(); if (!v.name) { toast('방 이름을 입력해 주세요.', 'err'); return; } ok.disabled = true;
    try {
      const oid = newKey('open'), tg = tags.value.split(/[\s,#]+/).filter(Boolean).slice(0, 5).join(' ');
      await set(R('open/' + oid), { name: v.name, desc: v.desc, tags: tg, icon: v.icon, color: v.color, owner: S.me, ts: TS() });
      await set(R('openMembers/' + oid + '/' + S.me), { ts: TS() }); await set(R('mineOpen/' + S.me + '/' + oid), true);
      L.close(); toast('오픈채팅방을 열었어요.'); go('#/o/' + oid);
      if (window.PalAnalytics) try { window.PalAnalytics.event('pt-open-create'); } catch (_) {}
    } catch (e) { console.warn(e); toast('방을 열지 못했어요.', 'err'); ok.disabled = false; }
  } }, '방 열기');
  L = sheet('오픈채팅방 열기', h('div', { class: 'stack' }, h('p', { class: 'muted', text: '누구나 찾아서 들어올 수 있는 공개 대화방이에요. 개인정보를 올리지 않도록 안내해 주세요.' }), form.el, fld('태그', tags), ok));
}
export async function joinOpen(oid) {
  if (S.minor) { toast('만 14세 미만 회원은 오픈채팅을 쓸 수 없어요.', 'err'); return false; }
  try {
    const ban = await get(R('obans/' + oid + '/' + S.me)); if (ban.exists()) { toast('이 방에는 들어갈 수 없어요.', 'err'); return false; }
    await set(R('openMembers/' + oid + '/' + S.me), { ts: TS() }); await set(R('mineOpen/' + S.me + '/' + oid), true); return true;
  } catch (e) { toast('입장하지 못했어요.', 'err'); return false; }
}
export async function leaveOpen(oid) { await remove(R('openMembers/' + oid + '/' + S.me)).catch(() => {}); await remove(R('mineOpen/' + S.me + '/' + oid)).catch(() => {}); }
export function openPreview(oid, o) {
  let L; const joined = !!D.open[oid];
  const body = h('div', { class: 'stack center' }, roomIcon(o, 72), h('h3', { text: o.name }), o.desc ? h('p', { class: 'muted', text: o.desc }) : null, o.tags ? h('div', { class: 'tags' }, o.tags.split(' ').map((t) => h('span', { class: 'tag', text: '#' + t }))) : null,
    h('small', { class: 'muted', text: '개설 ' + fmtAgo(o.ts) }), S.minor ? h('p', { class: 'err-line', text: '만 14세 미만 회원은 오픈채팅을 쓸 수 없어요.' }) : null,
    h('div', { class: 'row-c' }, h('button', { type: 'button', class: 'btn pri', disabled: S.minor, onclick: async () => { if (await joinOpen(oid)) { L.close(); go('#/o/' + oid); } } }, joined ? '들어가기' : '입장하기'),
      h('button', { type: 'button', class: 'btn', onclick: () => shareLink({ title: o.name, text: '오픈채팅 "' + o.name + '" 에 놀러 오세요! PAL PurpleTalk', url: origin() + 'app/#/o/' + oid }) }, icon('share', 16), ' 공유')));
  L = sheet('오픈채팅', body);
}
export function openInfo(oid) {
  const o = D.open[oid]; if (!o) return; let L, off = () => {}; const body = h('div', { class: 'stack' }); const isOwner = o.owner === S.me;
  const draw = (cnt, mem) => {
    const o2 = D.open[oid]; if (!o2) { L.close(); return; } const ids = Object.keys(mem || {});
    body.replaceChildren(h('div', { class: 'si-head' }, roomIcon(o2, 48), h('div', null, h('b', { text: o2.name }), h('small', { class: 'muted', text: (cnt != null ? cnt + '명 참여 중' : '') }))),
      o2.desc ? h('p', { class: 'muted', text: o2.desc }) : null, o2.tags ? h('div', { class: 'tags' }, o2.tags.split(' ').map((t) => h('span', { class: 'tag', text: '#' + t }))) : null,
      h('div', { class: 'row-c' }, h('button', { type: 'button', class: 'btn', onclick: () => shareLink({ title: o2.name, text: '오픈채팅 "' + o2.name + '" 에 놀러 오세요!', url: origin() + 'app/#/o/' + oid }) }, icon('share', 16), ' 링크 공유'), roomHas('op', oid, 'manage') ? h('button', { type: 'button', class: 'btn', onclick: () => editOpen(oid) }, icon('edit', 14), ' 방 정보 수정') : null, roomMgr('op', oid) ? h('button', { type: 'button', class: 'btn', onclick: () => roomAdmin('op', oid) }, icon('shield', 14), ' 방 관리') : null),
      h('div', { class: 'lbl', text: '참여자' }), h('div', { class: 'mlist' }, ids.slice(0, 100).map((uid) => { const u = userOf(uid) || { uid, name: '…' };
        return h('div', { class: 'mrow' }, h('button', { type: 'button', class: 'mr-main', onclick: () => profileCard(uid) }, avatar(u, 36, { dot: presenceState(u) }), h('span', { class: 'grow' }, h('b', { text: u.name + (uid === o2.owner ? ' (방장)' : '') }))),
          uid !== S.me && uid !== o2.owner && memberActions('op', oid, uid, (mem || {})[uid] || {}).length ? iconBtn('more', '관리', (e) => menu(e.currentTarget, memberActions('op', oid, uid, (mem || {})[uid] || {})), 'sm') : null); })),
      isOwner ? h('button', { type: 'button', class: 'btn danger', onclick: () => deleteOpen(oid, () => L.close()) }, icon('trash', 16), ' 방 삭제') : h('button', { type: 'button', class: 'btn danger', onclick: async () => { if (await confirmBox('이 방에서 나갈까요?', '', '나가기', true)) { await leaveOpen(oid); L.close(); go('#/open'); } } }, icon('logout', 16), ' 나가기'));
  };
  L = sheet('오픈채팅 정보', body, { wide: true, onClose: () => off() });
  off = watch('openMembers/' + oid, (v) => { trackUsers(Object.keys(v || {})); draw(v ? Object.keys(v).length : 0, v || {}); });
}
async function editOpen(oid) {
  const o = D.open[oid], form = identityForm({ name: o.name, desc: o.desc, icon: o.icon, color: o.color }), tags = h('input', { class: 'inp', maxlength: 80, value: o.tags || '', 'aria-label': '태그' }); let L;
  L = sheet('방 정보 수정', h('div', { class: 'stack' }, form.el, fld('태그', tags), h('button', { type: 'button', class: 'btn pri', onclick: async () => { const v = form.get(); if (!v.name) return; try { await patch('open/' + oid, { name: v.name, desc: v.desc, icon: v.icon, color: v.color, tags: tags.value.split(/[\s,#]+/).filter(Boolean).slice(0, 5).join(' ') }); L.close(); toast('저장했어요.'); } catch (_) { toast('저장하지 못했어요.', 'err'); } } }, '저장')));
}
async function deleteOpen(oid, done) {
  const o = D.open[oid]; if (!o) return;
  if (!(await confirmDestroy({ kind: '오픈채팅방', name: o.name, ownerUid: o.owner, lines: () => impactLines('open', oid) }))) return;
  toast('삭제하는 중이에요. 창을 닫지 마세요.');
  try {
    const mem = (await shallowKeys('openMembers/' + oid)) || [];
    for (const uid of mem) await remove(R('mineOpen/' + uid + '/' + oid)).catch(() => {});
    await remove(R('om/' + oid)).catch(() => {}); await remove(R('bd/op/' + oid)).catch(() => {}); await remove(R('openMembers/' + oid)).catch(() => {}); await remove(R('obans/' + oid)).catch(() => {});
    await remove(R('open/' + oid)); // 소유자 + 최근 본인 확인이 필요해요
    const left = await leftovers(['om/' + oid, 'bd/op/' + oid]);
    toast(left.length ? '방을 삭제했어요. 일부 기록이 남아 PAL 관리자 정리 대상이 됐어요.' : '방을 삭제했어요. 관련 기록도 모두 정리했어요.'); done && done(); go('#/open');
  } catch (e) { console.warn(e); toast(denied(e) ? '삭제할 수 없어요. 만든 사람인지, 방금 본인 확인을 마쳤는지 확인해 주세요.' : '삭제하지 못했어요.', 'err'); }
}
/** 오픈채팅 찾기 화면(사이드) */
export function openExplorer() {
  const q = h('input', { class: 'inp', type: 'search', placeholder: '오픈채팅 검색 (이름·태그)', 'aria-label': '오픈채팅 검색' }), list = h('div', { class: 'ox-list' });
  let all = [];
  const paint = () => {
    const k = norm(q.value), mine = Object.values(D.open);
    const rows = all.filter((o) => !k || norm(o.name + ' ' + (o.desc || '') + ' ' + (o.tags || '')).includes(k)).sort((a, b) => ((b.last && b.last.ts) || b.ts || 0) - ((a.last && a.last.ts) || a.ts || 0));
    list.replaceChildren(
      S.minor ? h('div', { class: 'banner' }, '만 14세 미만 회원은 오픈채팅을 쓸 수 없어요.') : null,
      !k && mine.length ? h('div', { class: 'lbl', text: '참여 중' }) : null, ...(!k ? mine.map((o) => row(o, true)) : []),
      h('div', { class: 'lbl', text: k ? '검색 결과' : '둘러보기' }), ...(rows.length ? rows.filter((o) => k || !D.open[o.oid]).map((o) => row(o, false)) : [h('div', { class: 'empty-s', text: '열려 있는 방이 아직 없어요. 첫 방을 열어 보세요!' })]));
  };
  const row = (o, joined) => h('button', { type: 'button', class: 'li', onclick: () => { joined ? go('#/o/' + o.oid) : openPreview(o.oid, o); } }, roomIcon(o, 42), h('span', { class: 'li-b' }, h('b', { text: o.name }), h('small', { class: 'muted', text: (o.last && o.last.t) ? o.last.t : (o.desc || (o.tags ? '#' + o.tags.split(' ').join(' #') : '')) })), joined && D.reads && o.last && o.last.u !== S.me && o.last.ts > ((D.reads['o~' + o.oid]) || 0) ? h('i', { class: 'ubadge' }) : null);
  q.addEventListener('input', debounce(paint, 150));
  const stop = onOpenList((v) => { all = Object.entries(v || {}).map(([oid, o]) => Object.assign({ oid }, o)); paint(); });
  return { el: h('div', { class: 'stack' }, q, list), repaint: paint, destroy: () => stop() };
}
function onOpenList(cb) { return onValue(query(R('open'), orderByChild('ts'), limitToLast(100)), (s) => { const o = {}; s.forEach((c) => { o[c.key] = c.val(); }); cb(o); }, () => cb({})); }

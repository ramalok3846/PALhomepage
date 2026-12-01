// PAL PurpleTalk — 방 관리 (소유자·관리자·등급·방 설정·내보내기·차단·채팅 금지·활동 기록)  팀 공간 sp · 그룹 gr · 오픈채팅 op 공통
import { h, icon, iconBtn, avatar, sheet, confirmBox, toast, menu, fmtAgo, fmtTime } from './ui.js';
import { S, userOf, nameOf, trackUsers } from './session.js';
import { R, TS, get, set, patch, remove, watch, newKey, query, limitToLast } from './db.js';
import { D, roomDoc, roomRec, roomHas, roomOwner } from './store.js';
import { PERMS, KIND_PERMS, KIND_CFG, CFG_LABEL, CFG_DEFAULT, ROLE_COLORS, ROLE_IDS, MUTE_OPTS, gradeOf } from './perms.js';

const KIND = {
  sp: { label: '팀 공간', base: (id) => 'spaces/' + id, mem: (id) => 'members/' + id, mine: (id, u) => 'mine/' + u + '/' + id, ban: (id) => 'ban/sp/' + id },
  gr: { label: '그룹', base: (id) => 'groups/' + id, mem: (id) => 'gm/' + id, mine: (id, u) => 'mineG/' + u + '/' + id, ban: (id) => 'ban/gr/' + id },
  op: { label: '오픈채팅', base: (id) => 'open/' + id, mem: (id) => 'openMembers/' + id, mine: (id, u) => 'mineOpen/' + u + '/' + id, ban: (id) => 'obans/' + id }
};
const clip = (s, n) => String(s || '').trim().slice(0, n);
const pill = (g) => h('span', { class: 'pill grade', style: { background: g.c + '22', color: g.c, borderColor: g.c + '55' }, text: g.n });
const ACT = { kick: '내보내기', ban: '차단 내보내기', unban: '차단 해제', mute: '채팅 금지', unmute: '금지 해제', grade: '등급 변경', role: '등급 편집', cfg: '방 설정 변경' };

/** 활동 기록 한 줄 (실패해도 조용히) */
async function logAct(kind, id, act, uid, note) {
  try { await set(R('rlog/' + kind + '/' + id + '/' + newKey('rlog/' + kind + '/' + id)), Object.assign({ by: S.me, n: clip(S.prof.name, 30), act, ts: TS() }, uid ? { tg: uid, tn: clip(nameOf(uid), 30) } : {}, note ? { note: clip(note, 120) } : {})); } catch (_) {}
}
/** 내가 이 사람에게 할 수 있는 일 */
export function caps(kind, id, uid, rec) {
  if (uid === S.me) return {}; const d = roomDoc(kind, id); if (!d || !rec || rec.role === 'owner' || d.owner === uid) return {};
  const own = roomOwner(kind, id), plain = rec.role !== 'admin' && !rec.rid;
  return { grade: own, kick: own || (roomHas(kind, id, 'kick') && plain), ban: roomHas(kind, id, 'ban'), mute: roomHas(kind, id, 'mute') };
}
/** 내보내기: 「그냥 내보내기」 / 「재진입 차단 내보내기」 중 고르기 */
export function kickDialog(kind, id, uid, done) {
  const c = caps(kind, id, uid, kind === 'op' ? { role: 'member' } : (kind === 'sp' ? (D.members[id] || {})[uid] : ((D.groups[id] || {}).members || {})[uid]) || {});
  const canBan = roomHas(kind, id, 'ban'); let L;
  const run = async (ban) => {
    L.close();
    try {
      if (ban) { await set(R(KIND[kind].ban(id) + '/' + uid), kind === 'op' ? true : { ts: TS(), by: S.me, n: clip(nameOf(uid), 30) }); }
      await remove(R(KIND[kind].mem(id) + '/' + uid)); await remove(R(KIND[kind].mine(id, uid))).catch(() => {});
      logAct(kind, id, ban ? 'ban' : 'kick', uid); toast(ban ? '내보내고 다시 못 들어오게 했어요.' : '내보냈어요. 초대 코드나 초대를 받으면 다시 들어올 수 있어요.'); done && done();
    } catch (e) { console.warn(e); toast('처리하지 못했어요. 권한을 확인해 주세요.', 'err'); }
  };
  L = sheet(nameOf(uid) + '님 내보내기', h('div', { class: 'stack' },
    h('button', { type: 'button', class: 'btn', disabled: !(c.kick || kind === 'op' && roomHas(kind, id, 'kick')), onclick: () => run(false) }, icon('logout', 16), ' 그냥 내보내기'),
    h('p', { class: 'muted small', text: '방에서만 내보내요. 초대 코드·링크·초대를 받으면 다시 들어올 수 있어요.' }),
    h('button', { type: 'button', class: 'btn danger', disabled: !canBan, onclick: () => run(true) }, icon('ban', 16), ' 재진입 차단 내보내기'),
    h('p', { class: 'muted small', text: canBan ? '내보내고 이 방에 다시 들어오지 못하게 막아요. 방 관리의 「차단·금지」 에서 풀 수 있어요.' : '재진입 차단은 차단 권한이 있는 사람만 할 수 있어요.' })));
}
function muteDialog(kind, id, uid, done) {
  let L; const go_ = async (ms) => { L.close(); try { await set(R('mute/' + kind + '/' + id + '/' + uid), { until: Date.now() + ms, by: S.me, n: clip(nameOf(uid), 30) }); logAct(kind, id, 'mute', uid, MUTE_OPTS.find((o) => o[1] === ms)[0]); toast('채팅을 금지했어요.'); done && done(); } catch (_) { toast('처리하지 못했어요.', 'err'); } };
  L = sheet(nameOf(uid) + '님 채팅 금지', h('div', { class: 'stack' }, h('p', { class: 'muted', text: '정해진 시간 동안 이 방에 글을 쓰지 못해요. 금지 목록에서 바로 풀 수 있어요.' }), ...MUTE_OPTS.map(([t, ms]) => h('button', { type: 'button', class: 'btn', onclick: () => go_(ms) }, t))));
}
/** 멤버 하나에 대한 관리 메뉴 항목 (정보 화면의 ⋯ 메뉴에서 써요) */
export function memberActions(kind, id, uid, rec, after) {
  const c = caps(kind, id, uid, rec); const out = [];
  if (c.mute) out.push({ label: '채팅 금지…', icon: 'mic', onclick: () => muteDialog(kind, id, uid, after) });
  if (c.kick || c.ban) out.push({ label: '내보내기…', icon: 'ban', danger: true, onclick: () => kickDialog(kind, id, uid, after) });
  return out;
}

export function roomAdmin(kind, id, tab0) {
  const K = KIND[kind]; if (!roomDoc(kind, id)) return; let tab = tab0 || 'members', L, mem = {}, offM = () => {}, bans = {}, mutes = {}, logs = [], loaded = {};
  const body = h('div', { class: 'stack' }), tabs = h('div', { class: 'tabs' }), own = () => roomOwner(kind, id);
  const doc = () => roomDoc(kind, id) || {}, roles = () => doc().roles || {};
  const T = () => { const t = [['members', '멤버']]; if (own()) { t.push(['roles', '등급·역할']); t.push(['cfg', '방 설정']); } if (roomHas(kind, id, 'ban') || roomHas(kind, id, 'mute')) t.push(['lists', '차단·금지']); t.push(['log', '활동 기록']); return t; };
  const redraw = () => { if (!roomDoc(kind, id)) { L.close(); return; } const list = T(); if (!list.some((x) => x[0] === tab)) tab = 'members';
    const g = gradeOf(doc(), roomRec(kind, id), own());
    tabs.replaceChildren(...list.map(([k, t]) => h('button', { type: 'button', class: tab === k ? 'on' : '', onclick: () => { tab = k; redraw(); } }, t)));
    body.replaceChildren(h('div', { class: 'row-c' }, h('b', { text: doc().name || K.label }), g ? pill(g) : null), tabs, ({ members, roles: rolesTab, cfg: cfgTab, lists, log }[tab])()); };

  // ---- 멤버 ----
  const setGrade = async (uid, v) => { // v: 'member' | 'admin' | 'r0'..'r7'
    try { const upd = v === 'member' ? { role: 'member', rid: null } : v === 'admin' ? { role: 'admin', rid: null } : { role: 'member', rid: v };
      await patch(K.mem(id) + '/' + uid, upd); logAct(kind, id, 'grade', uid, v === 'member' ? '일반' : v === 'admin' ? '관리자' : (roles()[v] || {}).n); toast('등급을 바꿨어요.'); } catch (_) { toast('바꾸지 못했어요.', 'err'); }
  };
  const members = () => {
    const ids = Object.keys(mem).sort((a, b) => ((a === doc().owner ? 0 : mem[a].role === 'admin' ? 1 : mem[a].rid ? 2 : 3) - (b === doc().owner ? 0 : mem[b].role === 'admin' ? 1 : mem[b].rid ? 2 : 3)) || nameOf(a).localeCompare(nameOf(b)));
    return h('div', { class: 'stack' }, h('small', { class: 'muted', text: ids.length + '명 · UID 는 프로필에서 볼 수 있어요' }), h('div', { class: 'mlist' }, ids.map((uid) => {
      const rec = mem[uid] || {}, u = userOf(uid) || { uid, name: '…' }, g = gradeOf(doc(), rec, uid === doc().owner), c = caps(kind, id, uid, rec), mu = mutes[uid] && mutes[uid].until > Date.now();
      const items = [];
      if (c.grade) { items.push({ label: '일반 멤버', icon: 'user', onclick: () => setGrade(uid, 'member') }, { label: '관리자 (모든 권한)', icon: 'shield', onclick: () => setGrade(uid, 'admin') });
        Object.keys(roles()).sort().forEach((r) => items.push({ label: '등급 · ' + roles()[r].n, icon: 'star', onclick: () => setGrade(uid, r) })); items.push({ sep: true }); }
      if (c.mute) items.push(mu ? { label: '채팅 금지 풀기', icon: 'mic', onclick: () => remove(R('mute/' + kind + '/' + id + '/' + uid)).then(() => { logAct(kind, id, 'unmute', uid); toast('풀었어요.'); }).catch(() => toast('처리하지 못했어요.', 'err')) } : { label: '채팅 금지…', icon: 'mic', onclick: () => muteDialog(kind, id, uid, loadLists) });
      if (c.kick || c.ban) items.push({ label: '내보내기…', icon: 'ban', danger: true, onclick: () => kickDialog(kind, id, uid, () => {}) });
      return h('div', { class: 'mrow' }, h('span', { class: 'mr-main' }, avatar(u, 38), h('span', { class: 'grow' }, h('b', { text: (u.name || '…') + (uid === S.me ? ' (나)' : '') }), h('small', { class: 'muted', text: mu ? '채팅 금지 중' : (g ? g.n : '멤버') }))),
        g ? pill(g) : null, items.some((x) => !x.sep) ? iconBtn('more', '관리', (e) => menu(e.currentTarget, items), 'sm') : null);
    })));
  };

  // ---- 등급·역할 ----
  const rolesTab = () => {
    const rs = roles(), used = (r) => Object.values(mem).filter((m) => m.rid === r).length;
    return h('div', { class: 'stack' }, h('p', { class: 'muted small', text: '등급마다 할 수 있는 일을 골라요. 멤버에게 등급을 주면 그 권한만 갖는 관리자가 돼요. 최대 8개까지 만들 수 있어요.' }),
      h('div', { class: 'mlist' }, Object.keys(rs).sort().map((r) => h('div', { class: 'crow' }, h('span', { class: 'mr-main' }, pill({ n: rs[r].n, c: rs[r].c || '#6B7280' }), h('small', { class: 'muted', text: ' ' + Object.keys(rs[r].p || {}).filter((k) => rs[r].p[k]).length + '개 권한 · ' + used(r) + '명' })),
        iconBtn('edit', '등급 수정', () => roleEditor(r)), iconBtn('trash', '등급 삭제', async () => { if (await confirmBox('"' + rs[r].n + '" 등급을 삭제할까요?', used(r) ? used(r) + '명은 일반 멤버처럼 돼요.' : '', '삭제', true)) { await remove(R(K.base(id) + '/roles/' + r)).then(() => logAct(kind, id, 'role', null, '삭제 ' + rs[r].n)).catch(() => toast('삭제하지 못했어요.', 'err')); } }))),
        !Object.keys(rs).length ? h('div', { class: 'empty-s', text: '등급이 아직 없어요' }) : null),
      Object.keys(rs).length < 8 ? h('button', { type: 'button', class: 'btn', onclick: () => roleEditor(null) }, icon('plus', 16), ' 등급 만들기') : null,
      h('div', { class: 'info-box' }, h('b', { text: '기본 등급' }), h('small', { class: 'muted', text: '소유자: 모든 권한 · 방 삭제 · 등급 지정 / 관리자: 위 권한 전부 (등급 지정·방 삭제는 못 해요)' })));
  };
  function roleEditor(rid0) {
    const cur = rid0 ? roles()[rid0] : null, free = ROLE_IDS.find((r) => !roles()[r]); const rid = rid0 || free; if (!rid) return;
    const name = h('input', { class: 'inp', maxlength: 20, value: cur ? cur.n : '', placeholder: '등급 이름 (예: 진행자, 서기)', 'aria-label': '등급 이름' }); let color = (cur && cur.c) || ROLE_COLORS[0]; const p = Object.assign({}, cur && cur.p);
    const sw = h('div', { class: 'swatches' }, ROLE_COLORS.map((c) => h('button', { type: 'button', class: 'sw-c' + (c === color ? ' on' : ''), style: { background: c }, 'aria-label': '색 ' + c, onclick: (e) => { color = c; sw.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } })));
    const list = KIND_PERMS[kind], chk = {};
    const rows = PERMS.filter((x) => list.includes(x[0])).map(([k, t, d]) => { chk[k] = h('input', { type: 'checkbox', checked: !!p[k] }); return h('label', { class: 'check perm' }, chk[k], h('span', null, h('b', { text: t }), h('small', { class: 'muted', text: ' ' + d }))); });
    let L2; L2 = sheet(cur ? '등급 수정' : '등급 만들기', h('div', { class: 'stack' }, name, sw, h('div', { class: 'lbl', text: '할 수 있는 일' }), h('div', { class: 'stack tight' }, rows),
      h('button', { type: 'button', class: 'btn pri', onclick: async () => { const n = clip(name.value, 20); if (!n) { toast('이름을 입력해 주세요.', 'err'); return; }
        const pp = {}; list.forEach((k) => { if (chk[k].checked) pp[k] = true; });
        try { await set(R(K.base(id) + '/roles/' + rid), Object.assign({ n, c: color }, Object.keys(pp).length ? { p: pp } : {})); logAct(kind, id, 'role', null, (cur ? '수정 ' : '추가 ') + n); L2.close(); toast('저장했어요.'); } catch (_) { toast('저장하지 못했어요.', 'err'); } } }, '저장')));
  }

  // ---- 방 설정 ----
  const cfgTab = () => {
    const c = doc().cfg || {}, sel = {};
    const rows = KIND_CFG[kind].map((k) => { const v = c[k] || CFG_DEFAULT[k]; sel[k] = h('select', { class: 'inp', 'aria-label': CFG_LABEL[k] }, [['all', '모두'], ['mod', '권한 있는 사람만']].map(([x, t]) => h('option', { value: x, text: t, selected: v === x }))); return h('div', { class: 'fld row-fld' }, h('label', { text: CFG_LABEL[k] }), sel[k]); });
    const preset = (o) => { KIND_CFG[kind].forEach((k) => { sel[k].value = o[k] || 'all'; }); };
    return h('div', { class: 'stack' }, h('p', { class: 'muted small', text: '「권한 있는 사람만」 이면 소유자·관리자와, 등급에 그 권한이 있는 사람만 할 수 있어요. 공지는 처음부터 권한 있는 사람만이에요.' }), ...rows,
      h('div', { class: 'row-c' }, h('button', { type: 'button', class: 'btn sm', onclick: () => preset({ notice: 'mod' }) }, '기본'), h('button', { type: 'button', class: 'btn sm', onclick: () => preset({ notice: 'mod', poll: 'mod', board: 'mod', invite: 'mod', call: 'mod' }) }, '운영진 중심'), h('button', { type: 'button', class: 'btn sm', onclick: () => preset({ notice: 'mod', post: 'mod', poll: 'mod', board: 'mod', media: 'mod' }) }, '공지방 (읽기 전용)')),
      h('button', { type: 'button', class: 'btn pri', onclick: async () => { const o = {}; KIND_CFG[kind].forEach((k) => { o[k] = sel[k].value; }); try { await set(R(K.base(id) + '/cfg'), o); logAct(kind, id, 'cfg'); toast('저장했어요.'); } catch (_) { toast('저장하지 못했어요.', 'err'); } } }, '저장'));
  };

  // ---- 차단·금지 목록 ----
  async function loadLists() {
    if (roomHas(kind, id, 'ban')) { try { bans = (await get(R(K.ban(id)))).val() || {}; } catch (_) { bans = {}; } }
    if (roomHas(kind, id, 'mute')) { try { mutes = (await get(R('mute/' + kind + '/' + id))).val() || {}; } catch (_) { mutes = {}; } }
    trackUsers(Object.keys(bans).concat(Object.keys(mutes))); loaded.lists = true; if (tab === 'lists' || tab === 'members') redraw();
  }
  const lists = () => {
    const bk = Object.keys(bans), mk = Object.keys(mutes).filter((u) => mutes[u] && mutes[u].until > Date.now());
    const nm = (uid, o) => (o && o.n) || nameOf(uid);
    return h('div', { class: 'stack' },
      roomHas(kind, id, 'ban') ? h('div', { class: 'stack' }, h('div', { class: 'lbl', text: '재진입 차단 (' + bk.length + ')' }), bk.length ? h('div', { class: 'mlist' }, bk.map((u) => h('div', { class: 'crow' }, h('span', { class: 'mr-main' }, h('b', { text: nm(u, bans[u]) }), h('small', { class: 'muted', text: typeof bans[u] === 'object' && bans[u].ts ? ' ' + fmtAgo(bans[u].ts) : '' })),
        h('button', { type: 'button', class: 'btn sm', onclick: async () => { try { await remove(R(K.ban(id) + '/' + u)); delete bans[u]; logAct(kind, id, 'unban', u); toast('차단을 풀었어요.'); redraw(); } catch (_) { toast('풀지 못했어요.', 'err'); } } }, '차단 해제')))) : h('div', { class: 'empty-s', text: '차단한 사람이 없어요' })) : null,
      roomHas(kind, id, 'mute') ? h('div', { class: 'stack' }, h('div', { class: 'lbl', text: '채팅 금지 중 (' + mk.length + ')' }), mk.length ? h('div', { class: 'mlist' }, mk.map((u) => h('div', { class: 'crow' }, h('span', { class: 'mr-main' }, h('b', { text: nm(u, mutes[u]) }), h('small', { class: 'muted', text: ' ' + fmtTime(mutes[u].until) + ' 까지' })),
        h('button', { type: 'button', class: 'btn sm', onclick: async () => { try { await remove(R('mute/' + kind + '/' + id + '/' + u)); delete mutes[u]; logAct(kind, id, 'unmute', u); toast('풀었어요.'); redraw(); } catch (_) { toast('풀지 못했어요.', 'err'); } } }, '금지 해제')))) : h('div', { class: 'empty-s', text: '금지 중인 사람이 없어요' })) : null);
  };

  // ---- 활동 기록 ----
  const log = () => h('div', { class: 'stack' }, h('p', { class: 'muted small', text: '관리자가 한 일이 최근 50건까지 남아요.' }), logs.length ? h('div', { class: 'mlist' }, logs.map((l) => h('div', { class: 'crow' }, h('span', { class: 'mr-main' }, h('span', { class: 'grow' }, h('b', { text: (l.n || nameOf(l.by)) + ' · ' + (ACT[l.act] || l.act) + (l.tn ? ' → ' + l.tn : '') }), h('small', { class: 'muted', text: (l.note ? l.note + ' · ' : '') + fmtTime(l.ts || 0) })))))) : h('div', { class: 'empty-s', text: loaded.log ? '아직 기록이 없어요' : '불러오는 중…' }));
  const loadLog = async () => { try { const sn = await get(query(R('rlog/' + kind + '/' + id), limitToLast(50))); logs = []; sn.forEach((c) => { logs.push(c.val()); }); logs.reverse(); } catch (_) { logs = []; } loaded.log = true; if (tab === 'log') redraw(); };

  L = sheet(K.label + ' 관리', body, { wide: true, onClose: () => offM() });
  offM = watch(K.mem(id), (v) => { mem = v || {}; trackUsers(Object.keys(mem)); if (tab === 'members') redraw(); });
  const offD = watch('mute/' + kind + '/' + id + '/' + S.me, () => {}); void offD;
  redraw(); loadLists(); loadLog(); if (roomHas(kind, id, 'mute')) watch('mute/' + kind + '/' + id, (v) => { mutes = v || {}; if (tab === 'members' || tab === 'lists') redraw(); });
}

// PAL PurpleTalk — 위험한 작업(방 영구 삭제) 보호: 영향 범위 경고 → 확인 입력 → 계정 재인증(비밀번호/Google)
//  · 만든 사람(소유자)만 지울 수 있어요.
//  · 재인증은 PAL 계정과 같은 방식: Google 연결 계정은 Google 로그인 창, 비밀번호 계정은 비밀번호.
//  · 화면에서만 막는 게 아니라 DB 규칙도 "최근 15분 안에 재인증한 토큰(auth_time)"이 아니면 소유자의 삭제를 거부해요.
import { h, icon, sheet, toast, num, sleep } from './ui.js';
import { S } from './session.js';
import { shallowKeys } from './db.js';

const P = () => window.palAuth;
function method() { const u = P() && P().currentUser(); const ids = ((u && u.providerData) || []).map((x) => x.providerId); return { google: ids.includes('google.com'), email: (u && u.email) || '', hasPw: ids.includes('password') || (!ids.length && !!(u && u.email)) }; }
function authTimeOf(idToken) { try { const b = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4))))).auth_time || 0; } catch (_) { return 0; } }
const ERR = { 'auth/wrong-password': '비밀번호가 맞지 않아요.', 'auth/invalid-credential': '비밀번호가 맞지 않아요.', 'auth/invalid-login-credentials': '비밀번호가 맞지 않아요.', 'auth/too-many-requests': '시도가 너무 많아요. 잠시 뒤에 다시 해 주세요.', 'auth/user-mismatch': '가입한 계정으로 인증해 주세요.', 'auth/popup-closed-by-user': '인증이 취소됐어요.', 'auth/cancelled-popup-request': '인증이 취소됐어요.', 'auth/popup-blocked': '팝업이 막혔어요. 팝업을 허용해 주세요.', 'auth/network-request-failed': '네트워크가 불안정해요. 다시 시도해 주세요.' };

/** 계정 재인증 → Promise<boolean>. why: 안내 문장 */
export function reauthenticate(why) {
  return new Promise((resolve) => {
    const m = method(), err = h('div', { class: 'err-line', role: 'alert' });
    const pw = m.hasPw && !m.google ? h('input', { class: 'inp', type: 'password', autocomplete: 'current-password', placeholder: '현재 비밀번호', 'aria-label': '현재 비밀번호' }) : null;
    let L, done = false; const fin = (v) => { if (done) return; done = true; L.close(); resolve(v); };
    const go = h('button', { type: 'button', class: 'btn pri' }, m.google ? 'Google 로 인증' : (pw ? '인증하기' : '다시 로그인해서 인증'));
    const run = async () => {
      err.textContent = ''; if (pw && !pw.value) { err.textContent = '비밀번호를 입력해 주세요.'; return; }
      go.disabled = true;
      try {
        if (m.google) await P().reauthenticateWithGoogle(m.email || ''); else if (pw) await P().reauthenticateWithPassword(pw.value);
        else if (window.PalSSO) await window.PalSSO.login({ popup: true, prompt: 'login', service: 'purpletalk' }); else throw new Error('no_method');
        const t = await P().getIdToken(true); const at = authTimeOf(t);
        if (!at || Date.now() / 1000 - at > 600) throw new Error('stale');
        await sleep(900); // 새 토큰이 데이터베이스 연결에 반영될 시간
        fin(true);
      } catch (e) { console.warn(e); err.textContent = ERR[e && e.code] || (e && e.message === 'stale' ? '인증 시간을 확인하지 못했어요. 다시 시도해 주세요.' : '인증하지 못했어요. 잠시 뒤 다시 시도해 주세요.'); go.disabled = false; }
    };
    go.addEventListener('click', run); if (pw) pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    L = sheet('본인 확인', h('div', { class: 'stack' }, h('p', { class: 'muted', text: why || '중요한 작업이에요. 본인인지 한 번 더 확인할게요.' }),
      m.google ? h('p', { class: 'muted small', text: 'Google 로그인 창에서 가입한 같은 계정(' + (m.email || '') + ')으로 인증해 주세요.' }) : (pw ? null : h('p', { class: 'muted small', text: '이 화면에서는 비밀번호 확인을 바로 할 수 없어요. PAL 로그인 창에서 다시 로그인해 주세요.' })),
      pw, err, h('div', { class: 'row-end' }, h('button', { type: 'button', class: 'btn', onclick: () => fin(false) }, '취소'), go)), { onClose: () => { if (!done) { done = true; resolve(false); } } });
    setTimeout(() => pw && pw.focus(), 80);
  });
}

/** 방 영구 삭제 확인 전체 과정 → Promise<boolean>
 *  o: { kind:'공간'|'그룹'|'오픈채팅방', name, ownerUid, lines:()=>Promise<[문장…]> (영향 범위 집계) } */
export function confirmDestroy(o) {
  return new Promise((resolve) => {
    if (o.ownerUid !== S.me) { toast('만든 사람(소유자)만 삭제할 수 있어요.', 'err'); return resolve(false); }
    const list = h('ul', { class: 'danger-list' }, h('li', { text: '영향 범위를 집계하는 중…' }));
    o.lines().then((ls) => list.replaceChildren(...ls.map((t) => h('li', { text: t })))).catch(() => list.replaceChildren(h('li', { text: '영향 범위를 집계하지 못했어요. 그래도 모든 대화와 기록이 삭제돼요.' })));
    const agree = h('input', { type: 'checkbox' }), word = h('input', { class: 'inp', placeholder: o.name, 'aria-label': '이름 확인', autocomplete: 'off' });
    const next = h('button', { type: 'button', class: 'btn danger', disabled: true }, '다음: 본인 확인');
    const upd = () => { next.disabled = !(agree.checked && word.value.trim() === o.name); };
    agree.addEventListener('change', upd); word.addEventListener('input', upd);
    let L, done = false; const fin = (v) => { if (done) return; done = true; L.close(); resolve(v); };
    next.addEventListener('click', async () => {
      next.disabled = true; L.el.style.visibility = 'hidden';
      const ok = await reauthenticate('"' + o.name + '" ' + o.kind + '을(를) 영구 삭제하려면 본인 확인이 필요해요.');
      done = true; L.close(); resolve(ok);
    });
    L = sheet(o.kind + ' 영구 삭제', h('div', { class: 'stack' },
      h('div', { class: 'danger-box' }, icon('info', 18), h('div', null, h('b', { text: '"' + o.name + '" ' + o.kind + '을(를) 삭제하면 아래 내용이 모두 사라지고 되돌릴 수 없어요.' }), list)),
      h('p', { class: 'muted small', text: '만든 사람(소유자)만 삭제할 수 있어요. 삭제는 모든 참여자에게 바로 반영돼요.' }),
      h('label', { class: 'check' }, agree, h('span', { text: '위 내용을 확인했고, 되돌릴 수 없다는 것을 알아요' })),
      h('label', { class: 'fld' }, h('span', { text: '확인을 위해 이름을 그대로 입력해 주세요' }), word),
      h('div', { class: 'row-end' }, h('button', { type: 'button', class: 'btn', onclick: () => fin(false) }, '취소'), next)), { onClose: () => { if (!done) { done = true; resolve(false); } } });
  });
}

/** 영향 범위 문장 만들기 (키 개수만 세요: 용량이 작아요) */
export async function impactLines(kind, id, extra = {}) {
  const cnt = async (p) => { const k = await shallowKeys(p); return k == null ? null : k.length; };
  const sum = async (paths) => { let t = 0; for (const p of paths) { const c = await cnt(p); if (c == null) return null; t += c; } return t; };
  const L = [];
  if (kind === 'space') {
    const mem = await cnt('members/' + id), chans = extra.channels || [], msgs = await sum(chans.map((c) => 'cm/' + id + '/' + c)), posts = await sum(chans.map((c) => 'bd/ch/' + id + '/' + c));
    L.push(`멤버 ${mem == null ? '?' : num(mem)}명이 이 공간에서 나가게 돼요 (모두의 목록에서 사라져요)`, `채널 ${chans.length}개와 메시지 ${msgs == null ? '?' : num(msgs)}개 (사진·파일·투표·공지 포함)`, `톡게시판 글 ${posts == null ? '?' : num(posts)}개와 댓글`, '초대 코드와 링크는 더 이상 쓸 수 없고, 진행 중인 통화가 끊겨요');
  } else if (kind === 'group') {
    const mem = await cnt('gm/' + id), msgs = await cnt('gmsg/' + id), posts = await cnt('bd/gr/' + id);
    L.push(`멤버 ${mem == null ? '?' : num(mem)}명의 대화 목록에서 이 그룹이 사라져요`, `메시지 ${msgs == null ? '?' : num(msgs)}개 (사진·파일·투표·공지 포함)`, `톡게시판 글 ${posts == null ? '?' : num(posts)}개와 댓글`, '진행 중인 통화가 끊겨요');
  } else {
    const mem = await cnt('openMembers/' + id), msgs = await cnt('om/' + id), posts = await cnt('bd/op/' + id);
    L.push(`참여자 ${mem == null ? '?' : num(mem)}명의 목록에서 이 방이 사라지고, 공유한 링크도 쓸 수 없어요`, `메시지 ${msgs == null ? '?' : num(msgs)}개 (사진·파일·투표·공지 포함)`, `톡게시판 글 ${posts == null ? '?' : num(posts)}개와 댓글`, '강퇴 목록과 공지도 함께 삭제돼요');
  }
  L.push('삭제된 내용은 PAL 에서도 복구할 수 없어요');
  return L;
}

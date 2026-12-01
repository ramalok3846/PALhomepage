// PAL PurpleTalk — 방 권한 (소유자 · 관리자 · 등급 · 방 설정). 서버 규칙(gen-rules.py)과 같은 규칙으로 계산해요
export const PERMS = [
  ['notice', '공지 등록', '공지를 쓰고 내려요'], ['poll', '투표 만들기', '투표를 올려요'], ['board', '톡게시판 글쓰기', '게시판에 글을 올려요'], ['invite', '초대하기', '사람을 초대해요'],
  ['media', '사진·파일 보내기', '사진과 파일을 보내요'], ['call', '통화 시작', '음성·영상 통화를 시작해요'], ['post', '대화 쓰기', '대화를 쓸 수 있어요 (제한 방에서도)'],
  ['kick', '내보내기', '일반 멤버를 내보내요'], ['ban', '재진입 차단', '차단 목록을 관리해요'], ['mute', '채팅 금지', '일정 시간 글을 못 쓰게 해요'],
  ['delmsg', '메시지 삭제', '남의 메시지를 지워요'], ['channels', '채널 관리', '채널을 만들고 지워요 (팀 공간)'], ['manage', '방 정보 수정', '이름·아이콘·설명을 바꿔요']
];
/** 방 종류별로 의미 있는 권한/설정 */
export const KIND_PERMS = {
  sp: ['notice', 'poll', 'board', 'media', 'call', 'kick', 'ban', 'mute', 'delmsg', 'channels', 'manage'],
  gr: ['notice', 'poll', 'board', 'invite', 'media', 'call', 'post', 'kick', 'ban', 'mute', 'delmsg', 'manage'],
  op: ['notice', 'poll', 'board', 'media', 'post', 'kick', 'ban', 'mute', 'delmsg', 'manage']
};
export const KIND_CFG = { sp: ['notice', 'poll', 'board', 'media', 'call'], gr: ['notice', 'poll', 'board', 'invite', 'media', 'call', 'post'], op: ['notice', 'poll', 'board', 'media', 'post'] };
export const CFG_LABEL = { notice: '공지 등록', poll: '투표 만들기', board: '톡게시판 글쓰기', invite: '초대하기', media: '사진·파일 보내기', call: '통화 시작', post: '대화 쓰기' };
export const CFG_DEFAULT = { notice: 'mod', poll: 'all', board: 'all', invite: 'all', media: 'all', call: 'all', post: 'all' };
export const ROLE_COLORS = ['#7C5CFC', '#E8588C', '#2FA7A0', '#F08A24', '#3F7AE0', '#5B8C2A', '#C0392B', '#6B7280'];
export const MAX_ROLES = 8;
export const ROLE_IDS = ['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'];
export const MUTE_OPTS = [['10분', 600000], ['1시간', 3600000], ['1일', 86400000], ['7일', 604800000]];

/** doc: 방 문서({owner, roles, cfg}), rec: 내 멤버 기록({role, rid}) */
export function has(doc, rec, uid, perm) {
  if (!doc) return false; if (doc.owner === uid) return true; if (!rec) return false;
  if (rec.role === 'owner' || rec.role === 'admin') return true;
  const r = rec.rid && doc.roles && doc.roles[rec.rid]; return !!(r && r.p && r.p[perm] === true);
}
/** 권한이 있거나, 방 설정이 「모두」 인 경우 */
export function can(doc, rec, uid, perm, member) {
  if (has(doc, rec, uid, perm)) return true; if (!doc || !member) return false;
  const c = doc.cfg && doc.cfg[perm]; return perm === 'notice' ? c === 'all' : c !== 'mod';
}
export const isManager = (doc, rec, uid) => !!doc && (doc.owner === uid || !!(rec && (rec.role === 'owner' || rec.role === 'admin' || (rec.rid && doc.roles && doc.roles[rec.rid]))));
export const gradeOf = (doc, rec, owner) => { if (!rec) return null; if (rec.role === 'owner' || owner) return { n: '소유자', c: '#7C5CFC', built: 'owner' }; if (rec.role === 'admin') return { n: '관리자', c: '#2FA7A0', built: 'admin' }; const r = rec.rid && doc && doc.roles && doc.roles[rec.rid]; return r ? { n: r.n, c: r.c || '#6B7280', rid: rec.rid } : null; };

/* PAL 관리자 등급(권한) 정의 — 관리자 화면(브라우저)과 서버 API(Node)가 같은 파일을 씁니다.
 *
 * 저장 위치: adminRoles/{uid} = { grade: 'owner'|'manager'|..., perms: { edit:true, ... } }
 *  - adminRoles 항목이 없는 기존 관리자(admins/{uid} === true)는 "최고관리자(owner)"로 봅니다. (기존 동작 유지)
 *  - 권한은 등급 기본값에 perms 로 개별 덮어쓰기(켜기/끄기)할 수 있습니다.
 *  - 최종 강제는 Firebase 규칙(database.rules.all.json)과 서버 API가 합니다. 화면의 버튼 숨김은 편의용입니다.
 */
(function (g) {
  'use strict';
  var PERMS = [
    { id: 'edit', label: '홈페이지 편집·임시저장', desc: '내용을 고치고 임시저장해요 (게시는 따로)' },
    { id: 'publish', label: '게시', desc: '편집한 내용을 실제 홈페이지에 올려요' },
    { id: 'hide', label: '숨김·공개', desc: '홈페이지를 점검 화면으로 숨기거나 다시 공개해요' },
    { id: 'history', label: '버전 관리', desc: '이전 버전을 불러오고 버전 메모를 봐요' },
    { id: 'accounts', label: '계정 관리', desc: '회원 계정 조회·수정·삭제 (관리자 지정은 최고관리자만)' },
    { id: 'consult', label: '상담 응대', desc: '홈페이지 상담 창으로 들어온 문의를 보고 답변해요' },
    { id: 'billing', label: '요금·크레딧·쿠폰', desc: '요금제, 크레딧 지급, 쿠폰을 관리해요' },
    { id: 'code', label: '코드 페이지 작성', desc: 'HTML·CSS·JS를 직접 작성한 홈페이지를 만들고 공개해요 (사이트 방문자 화면에서 실행되므로 신중하게 부여하세요)' },
    { id: 'notice', label: '통합 공지·팝업', desc: '홈페이지의 통합 안내 팝업·배너·공지·카운트다운(통합일·문구·색·로고)을 고쳐요' },
    { id: 'legal', label: '약관·정책 수정', desc: '이용약관·개인정보처리방침·요금/환불 정책을 고쳐 게시해요 (회원과의 약속이라 신중히 맡기세요)' },
    { id: 'security', label: '보안 설정', desc: '자동 로그아웃·로그인 방식 등 보안 설정을 바꾸고 전체 로그아웃을 실행해요' },
    { id: 'apikeys', label: 'PAL 콘솔 키 발급·관리', desc: 'PAL 콘솔에서 PAL API 키·Firebase 키를 발급하고 폐기해요 (서비스 연동에 쓰이니 신중히 맡기세요)' },
    { id: 'loginBypass', label: '로그인 통제 예외', desc: '회원 로그인을 막아 둔 동안에도 로그인할 수 있어요 (최고관리자는 항상 가능)' },
    { id: 'roles', label: '관리자 등급 관리', desc: '다른 관리자의 등급과 권한을 바꿔요 (최고관리자 전용)' }
  ];
  var ALL = PERMS.map(function (p) { return p.id; });
  var GRADES = {
    owner: { label: '최고관리자', perms: ALL },
    manager: { label: '관리자', perms: ['edit', 'publish', 'hide', 'history', 'accounts', 'billing', 'consult'] },
    publisher: { label: '게시 담당', perms: ['edit', 'publish', 'hide', 'history'] },
    editor: { label: '편집 담당', perms: ['edit', 'history'] },
    billing: { label: '요금 담당', perms: ['billing'] },
    support: { label: '회원 지원', perms: ['accounts', 'consult'] },
    viewer: { label: '보기 전용', perms: [] }
  };
  var DEFAULT_NEW = 'editor'; // 새로 관리자로 지정할 때 기본 등급(가장 낮은 편집 권한)

  // role: adminRoles/{uid} 값(없으면 null → 최고관리자). 반환: { grade, label, perms:{id:bool} }
  function resolve(role) {
    var gid = role && GRADES[role.grade] ? role.grade : (role ? 'viewer' : 'owner');
    var base = {};
    GRADES[gid].perms.forEach(function (p) { base[p] = true; });
    if (role && role.perms && typeof role.perms === 'object') {
      ALL.forEach(function (p) { if (role.perms[p] === true) base[p] = true; else if (role.perms[p] === false) base[p] = false; });
    }
    // 최고관리자는 항상 모든 권한
    if (gid === 'owner') ALL.forEach(function (p) { base[p] = true; });
    // roles 권한은 최고관리자만 가질 수 있어요 (개별 부여 불가)
    if (gid !== 'owner') base.roles = false;
    return { grade: gid, label: GRADES[gid].label, perms: base };
  }

  // 저장용으로 정리: 등급 기본값과 다른 항목만 perms 에 남깁니다.
  function sanitize(input) {
    var gid = input && GRADES[input.grade] && input.grade !== 'owner' ? input.grade : (input && input.grade === 'owner' ? 'owner' : DEFAULT_NEW);
    var out = { grade: gid };
    if (gid === 'owner') return out;
    var def = {}; GRADES[gid].perms.forEach(function (p) { def[p] = true; });
    var diff = {};
    ALL.forEach(function (p) {
      if (p === 'roles') return;
      var want = input && input.perms && input.perms[p];
      if (typeof want === 'boolean' && want !== !!def[p]) diff[p] = want;
    });
    if (Object.keys(diff).length) out.perms = diff;
    return out;
  }

  var api = { PERMS: PERMS, ALL: ALL, GRADES: GRADES, DEFAULT_NEW: DEFAULT_NEW, resolve: resolve, sanitize: sanitize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.PalRoles = api;
})(typeof window !== 'undefined' ? window : globalThis);

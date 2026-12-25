// PAL 메일 모양 만들기 — 관리자 미리보기(브라우저)와 서버 발송(Node/Worker)이 같은 코드를 써요.
// 글자는 모두 이스케이프하고, 주소는 / 또는 https:// 만 허용해요. 이미지·스크립트는 넣을 수 없어요.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PalMail = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var SITE = 'https://www.ramalok.kr';

  // 메일 종류 — pref: 회원이 계정에서 끄고 켜는 알림 항목, needConsent: 소식 메일 수신 동의(마케팅) 필요
  var CATS = {
    must: { label: '필수 안내 (약관 · 보안) · 모든 회원', required: true, pref: 'nSvc', def: true, needConsent: false, minorOk: true, why: '약관·보안처럼 꼭 알려야 하는 안내라 알림 설정과 상관없이 모든 회원에게 보냈어요.' },
    notice: { label: '서비스 공지 · 업데이트', pref: 'nSvc', def: true, needConsent: false, minorOk: true, why: '서비스 공지·업데이트 알림을 켜 두셔서 보내 드렸어요.' },
    event: { label: '이벤트 · 혜택', pref: 'nEvent', def: false, needConsent: true, minorOk: false, why: '이벤트·혜택 알림(선택)에 동의하셔서 보내 드렸어요.' },
    tips: { label: '새 기능 · 사용 팁', pref: 'nTips', def: false, needConsent: true, minorOk: false, why: '새 기능·사용 팁 알림(선택)에 동의하셔서 보내 드렸어요.' }
  };
  var DEFAULT_LAYOUT = { brand: 'PAL', color: '#6C5BD0', logo: '', headerText: '', footer: '이 메일은 PAL 계정으로 가입하신 분께 보내는 안내예요.', signature: 'PAL 팀 드림', replyTo: '' };
  var DEFAULT_TEMPLATES = {
    must: { name: '필수 안내 (약관 · 보안)', subject: '[PAL] 이용약관·개인정보처리방침 변경 안내 (2026년 12월 31일 적용)', heading: '이용약관과 개인정보처리방침이 바뀌어요', body: '안녕하세요, {name}님.\n\n**2026년 12월 31일 0시(한국 시간)**부터 바뀐 이용약관과 개인정보처리방침이 적용돼요.\n\n· PAL이 LAGO AI를 흡수 통합해요. LAGO AI는 PAL의 서비스가 되고, LAGO 회원 정보는 PAL로 이전돼요.\n· PAL Mail(외부 메일) · PAL Drive 이용과 국외 이전 안내가 추가됐어요.\n· 만 14세 미만 자녀 보호(보호자 설정) 내용이 추가됐어요.\n\n**2027년 1월 29일까지** 로그인해서 동의해 주세요. 그때까지 동의하지 않으면 서비스 이용이 제한되고, 미리 알린 뒤 탈퇴 처리될 수 있어요. PAL Mail · PAL Drive · LAGO AI는 동의하기 전까지 이용할 수 없어요. 동의하지 않는 경우 언제든 탈퇴할 수 있어요.\n\n[이용약관 보기](/terms) · [개인정보처리방침 보기](/privacy)', button: '로그인하고 동의하기', url: '/account' },
    notice: { name: '서비스 공지 · 업데이트', subject: '[PAL] {title}', heading: '{title}', body: '안녕하세요, {name}님.\n\nPAL의 새로운 소식을 알려 드려요.\n\n**여기에 내용을 적어 주세요.**', button: '자세히 보기', url: '/notice' },
    event: { name: '이벤트 · 혜택', subject: '[PAL] {title}', heading: '{title}', body: '안녕하세요, {name}님.\n\n이번에 진행하는 혜택을 알려 드려요.\n\n**여기에 내용을 적어 주세요.**', button: '혜택 보러 가기', url: '/services' },
    tips: { name: '새 기능 · 사용 팁', subject: '[PAL] {title}', heading: '{title}', body: '안녕하세요, {name}님.\n\n새로 나온 기능과 쓰는 방법을 알려 드려요.\n\n**여기에 내용을 적어 주세요.**', button: '써 보기', url: '/services' }
  };

  // 자주 쓰는 중요 안내 — 관리자 > 메일에서 버튼 한 번으로 채워요. 【 】 칸은 채운 뒤에만 보낼 수 있어요.
  var HI = '안녕하세요, {name}님.\n\n';
  function q(label, cat, subject, heading, body, button, url) { return { label: label, msg: { cat: cat, mode: 'text', title: '', subject: '[PAL] ' + subject, heading: heading, body: HI + body, button: button, url: url } }; }
  var QUICK = [
    { label: '약관 개정 · 재동의 (12/31)', msg: { cat: 'must', mode: 'text', title: '', subject: DEFAULT_TEMPLATES.must.subject, heading: DEFAULT_TEMPLATES.must.heading, body: DEFAULT_TEMPLATES.must.body, button: DEFAULT_TEMPLATES.must.button, url: DEFAULT_TEMPLATES.must.url } },
    q('재동의 마감 임박', 'must', '약관 동의 마감이 다가와요 (2027년 1월 29일)', '바뀐 약관에 아직 동의하지 않으셨다면', '**2027년 1월 29일까지** 바뀐 이용약관과 개인정보처리방침에 동의해 주세요.\n\n그때까지 동의하지 않으면 서비스 이용이 제한되고, 미리 알린 뒤 탈퇴 처리될 수 있어요. 이미 동의하셨다면 이 메일은 지나치셔도 돼요.\n\n[이용약관 보기](/terms) · [개인정보처리방침 보기](/privacy)', '로그인하고 동의하기', '/account'),
    q('약관 · 처리방침 변경 (일반)', 'must', '이용약관·개인정보처리방침 변경 안내', '약관이 바뀌어요', '**【적용일】**부터 바뀐 이용약관·개인정보처리방침이 적용돼요.\n\n바뀌는 내용: 【바뀌는 내용】\n\n동의하지 않으시면 적용일 전에 탈퇴할 수 있어요.\n\n[이용약관 보기](/terms) · [개인정보처리방침 보기](/privacy)', '내용 확인하기', '/terms'),
    q('보안 안내', 'must', '계정 보안을 위해 확인해 주세요', '계정 보안 안내', '【무슨 일이 있었는지】\n\n안전을 위해 비밀번호를 바꿔 주세요. 다른 사이트에서 같은 비밀번호를 쓰셨다면 그곳도 함께 바꾸시길 권해요.\n\nPAL은 메일로 비밀번호를 묻지 않아요.', '계정 확인하기', '/account'),
    q('서비스 점검', 'notice', '서비스 점검 안내', '서비스 점검이 있어요', '**【점검 일시】**에 【서비스 이름】 점검을 진행해요.\n\n점검하는 동안에는 이용할 수 없어요. 불편을 드려 죄송해요.', '공지 보기', '/notice'),
    q('장애 · 복구 안내', 'notice', '서비스 장애와 복구 안내', '이용에 불편을 드려 죄송해요', '**【발생 시간】**에 【서비스 이름】에 장애가 있었어요.\n\n원인: 【원인】\n현재 상태: 【현재 상태】', '공지 보기', '/notice'),
    q('서비스 변경 · 종료', 'must', '서비스 변경 안내', '서비스가 바뀌어요', '**【적용일】**부터 【서비스 이름】이 다음과 같이 바뀌어요.\n\n【바뀌는 내용】\n\n필요한 자료는 그 전에 내려받아 주세요.', '자세히 보기', '/notice')
  ];

  // 기본 HTML 모음 — 어드민 > 메일 > "기본 HTML 불러오기"에서 골라 고쳐 써요. {color} 는 메일 모양의 대표 색이에요.
  var HTML_PRESETS = {
    notice: { name: '공지 (제목 + 본문 + 버튼)', html: '<h1 style="margin:0 0 16px;font-size:22px;line-height:1.4;font-weight:800;color:#1b2030">{title}</h1>\n<p style="margin:0 0 14px;font-size:15px;line-height:1.8;color:#2c3347">안녕하세요, {name}님.</p>\n<p style="margin:0 0 14px;font-size:15px;line-height:1.8;color:#2c3347">여기에 공지 내용을 적어 주세요. 필요한 만큼 문단을 더하면 돼요.</p>\n<p style="margin:22px 0 6px"><a href="/notice" style="display:inline-block;background:{color};color:#ffffff;text-decoration:none;font-weight:800;font-size:15px;padding:13px 26px;border-radius:999px">자세히 보기</a></p>' },
    update: { name: '업데이트 (바뀐 점 목록)', html: '<h1 style="margin:0 0 6px;font-size:22px;line-height:1.4;font-weight:800;color:#1b2030">{title}</h1>\n<p style="margin:0 0 18px;font-size:13px;color:#7a8196">{brand} 업데이트 소식</p>\n<p style="margin:0 0 14px;font-size:15px;line-height:1.8;color:#2c3347">안녕하세요, {name}님. 이번에 달라진 점을 알려 드려요.</p>\n<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr><td style="padding:14px 16px;background:#f7f8fb;border-radius:12px;border-left:4px solid {color}"><b style="font-size:15px;color:#1b2030">새로워진 점</b><ul style="margin:8px 0 0;padding-left:18px;font-size:14px;line-height:1.9;color:#2c3347"><li>첫 번째 바뀐 점</li><li>두 번째 바뀐 점</li><li>세 번째 바뀐 점</li></ul></td></tr></table>\n<p style="margin:0 0 6px"><a href="/services" style="display:inline-block;background:{color};color:#ffffff;text-decoration:none;font-weight:800;font-size:15px;padding:13px 26px;border-radius:999px">써 보러 가기</a></p>' },
    event: { name: '이벤트 · 혜택 (강조 상자)', html: '<h1 style="margin:0 0 16px;font-size:22px;line-height:1.4;font-weight:800;color:#1b2030">{title}</h1>\n<p style="margin:0 0 16px;font-size:15px;line-height:1.8;color:#2c3347">안녕하세요, {name}님. 놓치기 아까운 혜택이 있어요.</p>\n<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td align="center" style="padding:24px 16px;background:{color};border-radius:16px;color:#ffffff"><div style="font-size:13px;opacity:.85;margin-bottom:6px">이번 혜택</div><div style="font-size:26px;font-weight:800;line-height:1.3">혜택 내용을 크게 적어요</div><div style="font-size:13px;opacity:.85;margin-top:8px">기간: 0월 0일 ~ 0월 0일</div></td></tr></table>\n<p style="margin:0 0 6px"><a href="/services" style="display:inline-block;background:#1b2030;color:#ffffff;text-decoration:none;font-weight:800;font-size:15px;padding:13px 26px;border-radius:999px">혜택 받으러 가기</a></p>' },
    simple: { name: '간단한 글 (꾸밈 없이)', html: '<p style="margin:0 0 14px;font-size:15px;line-height:1.8;color:#2c3347">안녕하세요, {name}님.</p>\n<p style="margin:0 0 14px;font-size:15px;line-height:1.8;color:#2c3347">여기에 내용을 적어 주세요.</p>' },
    full: { name: '전체 직접 쓰기용 (모양 틀 없이)', html: '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f8"><tr><td align="center" style="padding:28px 14px"><table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:18px;border:1px solid #e4e6ee"><tr><td style="padding:30px 28px;font-family:-apple-system,BlinkMacSystemFont,\'Malgun Gothic\',sans-serif;color:#1b2030"><h1 style="margin:0 0 16px;font-size:22px">{title}</h1><p style="font-size:15px;line-height:1.8;color:#2c3347">안녕하세요, {name}님.<br>여기에 내용을 적어 주세요.</p><p style="margin:20px 0 0"><a href="/notice" style="display:inline-block;background:{color};color:#ffffff;text-decoration:none;font-weight:800;padding:13px 26px;border-radius:999px">자세히 보기</a></p></td></tr></table></td></tr></table>' }
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function str(x, n) { return (typeof x === 'string' ? x : '').slice(0, n || 2000); }
  function hex(x, d) { return /^#[0-9a-f]{6}$/i.test(x || '') ? x : d; }
  function abs(u) {
    u = String(u || '').trim();
    if (/^\/(?!\/)/.test(u)) return SITE + u;
    if (/^https:\/\/[^\s"'<>]+$/i.test(u)) return u;
    return '';
  }
  function fill(t, vars) { return String(t || '').replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? String(vars[k]) : m; }); }
  function normLayout(l) {
    l = l && typeof l === 'object' ? l : {};
    return { brand: str(l.brand, 30) || DEFAULT_LAYOUT.brand, color: hex(l.color, DEFAULT_LAYOUT.color), logo: abs(l.logo), headerText: str(l.headerText, 80),
      footer: 'footer' in l ? str(l.footer, 300) : DEFAULT_LAYOUT.footer, signature: 'signature' in l ? str(l.signature, 120) : DEFAULT_LAYOUT.signature,
      replyTo: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l.replyTo || '') ? String(l.replyTo).slice(0, 120) : '' };
  }
  function normMsg(m) {
    m = m && typeof m === 'object' ? m : {};
    return { cat: CATS[m.cat] ? m.cat : 'notice', mode: m.mode === 'html' || m.mode === 'raw' ? m.mode : 'text', html: str(m.html, 40000), title: str(m.title, 80), subject: str(m.subject, 150), heading: str(m.heading, 150), body: str(m.body, 6000), button: str(m.button, 30), url: str(m.url, 300) };
  }
  // **굵게**, [글자](주소), 빈 줄로 문단 나누기
  function inline(s, color) {
    return esc(s).replace(/\[([^\]\n]{1,80})\]\(([^)\s]{1,300})\)/g, function (m, t, u) {
      u = abs(u.replace(/&amp;/g, '&'));
      return u ? '<a href="' + esc(u) + '" style="color:' + color + ';text-decoration:underline">' + t + '</a>' : t;
    }).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
  }
  // 직접 쓴 HTML 정리: 실행되는 것(스크립트·프레임·폼·이벤트 속성·javascript: 주소)과 외부 스타일 불러오기를 지워요.
  // (메일 프로그램도 같은 것을 막고, 받은 메일함·미리보기는 스크립트가 막힌 상자 안에서만 보여줘요)
  function cleanHtml(src) {
    var t = String(src == null ? '' : src).slice(0, 40000);
    t = t.replace(/<!--[\s\S]*?-->/g, '');
    t = t.replace(/<\s*(script|iframe|object|embed|form|input|button|textarea|select|meta|base|link|applet|frame|frameset|svg|math)\b[\s\S]*?(<\s*\/\s*\1\s*>|$)/gi, '');
    t = t.replace(/<\s*\/?\s*(script|iframe|object|embed|form|input|button|textarea|select|meta|base|link|applet|frame|frameset|svg|math|html|head|body)\b[^>]*>/gi, '');
    t = t.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    t = t.replace(/\s(href|src|action|formaction|xlink:href|background|poster)\s*=\s*("|')?\s*(javascript|vbscript|data):[^"'>\s]*\2?/gi, '');
    t = t.replace(/@import[^;]*;?/gi, '').replace(/expression\s*\(/gi, '').replace(/url\(\s*['"]?\s*(javascript|vbscript|data):[^)]*\)/gi, '');
    t = t.replace(/(href|src)\s*=\s*"(\/(?!\/)[^"]*)"/gi, function (m, a, u) { return a + '="' + SITE + u + '"'; });
    return t;
  }
  function plain(s) { return String(s || '').replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, function (m, t, u) { return t + ' (' + (abs(u) || '') + ')'; }); }

  function render(layoutRaw, msgRaw, vars) {
    var L = normLayout(layoutRaw), M = normMsg(msgRaw), cat = CATS[M.cat];
    vars = Object.assign({ name: '회원', title: M.title, brand: L.brand, color: L.color }, vars || {});
    var subject = fill(M.subject || '[' + L.brand + '] {title}', vars).replace(/[\r\n]+/g, ' ').trim() || L.brand;
    var heading = fill(M.heading, vars), body = fill(M.body, vars);
    var paras = body.split(/\n{2,}/).map(function (p) { return p.trim(); }).filter(Boolean);
    var custom = M.mode !== 'text' ? cleanHtml(fill(M.html, vars)) : '';
    var foot = '<div style="padding:18px 28px;background:#f7f8fb;border-top:1px solid #e4e6ee;font-size:12px;line-height:1.7;color:#7a8196;font-family:sans-serif">' + (L.footer ? esc(L.footer) + '<br>' : '') + esc(cat.why) +
      '<br><a href="' + SITE + '/account#notify" style="color:#7a8196">수신 설정 바꾸기</a> · <a href="' + SITE + '/privacy" style="color:#7a8196">개인정보처리방침</a></div>';
    if (M.mode === 'raw') {
      var htmlRaw = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(subject) + '</title></head><body style="margin:0">' + custom + foot + '</body></html>';
      return { subject: subject, html: htmlRaw, text: plain(custom.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h\d|li|tr)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n')).trim() + '\n\n— ' + L.footer + '\n' + cat.why + '\n수신 설정: ' + SITE + '/account#notify' };
    }
    var btnUrl = abs(M.url);
    var c = L.color;
    var html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(subject) + '</title></head>' +
      '<body style="margin:0;background:#f3f4f8;font-family:-apple-system,BlinkMacSystemFont,\'Apple SD Gothic Neo\',\'Malgun Gothic\',sans-serif;color:#1b2030">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f8"><tr><td align="center" style="padding:28px 14px">' +
      '<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e4e6ee">' +
      '<tr><td style="background:' + c + ';padding:22px 28px;color:#fff;font-size:18px;font-weight:800">' +
      (L.logo ? '<img src="' + esc(L.logo) + '" alt="" height="28" style="vertical-align:middle;margin-right:8px;border-radius:6px">' : '') + esc(L.brand) +
      (L.headerText ? '<span style="font-weight:500;font-size:13px;opacity:.85;margin-left:10px">' + esc(L.headerText) + '</span>' : '') + '</td></tr>' +
      '<tr><td style="padding:30px 28px 8px">' + (M.mode === 'html' ? custom : '') + (M.mode === 'html' ? '' : heading ? '<h1 style="margin:0 0 16px;font-size:22px;line-height:1.4;font-weight:800">' + inline(heading, c) + '</h1>' : '') +
      (M.mode === 'html' ? [] : paras).map(function (p) { return '<p style="margin:0 0 14px;font-size:15px;line-height:1.8;color:#2c3347">' + inline(p, c).replace(/\n/g, '<br>') + '</p>'; }).join('') + '</td></tr>' +
      (M.button && btnUrl ? '<tr><td style="padding:6px 28px 22px"><a href="' + esc(btnUrl) + '" style="display:inline-block;background:' + c + ';color:#fff;text-decoration:none;font-weight:800;font-size:15px;padding:13px 26px;border-radius:999px">' + esc(M.button) + '</a></td></tr>' : '') +
      (L.signature ? '<tr><td style="padding:0 28px 26px;font-size:14px;color:#5b6378">' + esc(L.signature) + '</td></tr>' : '') +
      '<tr><td style="padding:18px 28px;background:#f7f8fb;border-top:1px solid #e4e6ee;font-size:12px;line-height:1.7;color:#7a8196">' + (L.footer ? esc(L.footer) + '<br>' : '') + esc(cat.why) +
      '<br><a href="' + SITE + '/account#notify" style="color:#7a8196">수신 설정 바꾸기</a> · <a href="' + SITE + '/privacy" style="color:#7a8196">개인정보처리방침</a></td></tr>' +
      '</table></td></tr></table></body></html>';
    var customText = M.mode === 'html' ? custom.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h\d|li|tr)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim() : '';
    var text = (M.mode === 'html' ? [customText] : [plain(heading), ''].concat(paras.map(plain))).concat(M.button && btnUrl ? ['', M.button + ': ' + btnUrl] : []).concat(L.signature ? ['', L.signature] : [])
      .concat(['', '— ' + L.footer, cat.why, '수신 설정: ' + SITE + '/account#notify']).join('\n');
    return { subject: subject, html: html, text: text };
  }

  return { QUICK: QUICK, HTML_PRESETS: HTML_PRESETS, CATS: CATS, DEFAULT_LAYOUT: DEFAULT_LAYOUT, DEFAULT_TEMPLATES: DEFAULT_TEMPLATES, normLayout: normLayout, normMsg: normMsg, render: render, esc: esc, abs: abs };
});

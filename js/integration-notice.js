/* PAL·LAGO 통합 안내 — 상단 배너 · 팝업 · 공지 카드 · 카운트다운 (+ 통합 안내 전용 페이지 /integration 의 데이터)
 * 관리자 화면(관리자 > 통합 공지)에서 고친 내용(settings/integration)을 읽어 홈페이지(PC·모바일)에 보여줘요.
 * 저장된 설정이 없으면 아래 DEFAULTS 로 보여주고, 관리자가 "사용 안 함"으로 저장하면 모두 숨겨요.
 * 시간은 항상 한국 시간(KST, +09:00)으로 적고, 카운트다운은 접속한 기기의 시계를 기준으로 줄어들어요.
 * 디자인은 일부러 차분하게: 단색, 얇은 선, 이모지·그라데이션·움직임 없음.
 * 관리자 미리보기와 /integration 페이지도 같은 코드를 써요: PalIntegration.build.{banner|notice|popup}(cfg), PalIntegration.load(cb)
 */
(function (g) {
  'use strict';
  var DB = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/';
  var CACHE = 'pal_integration_v3', POPKEY = 'pal_int_pop2', POPKEY_OLD = 'pal_int_pop';
  var BUILTIN = ['integration', 'bbald-open', 'palmath-open', 'new-logo']; // 기본으로 들어 있는 공지 (관리자가 고치면 그 내용으로, 안 고치면 기본 문구로)
  function validId(id) { return /^[a-z0-9][a-z0-9-]{1,30}$/.test(String(id || '')); }

  // ---------- 기본값 ----------
  var DEFAULTS = {
    enabled: true, version: 1, showFrom: '', showUntil: '',
    name: 'PAL·LAGO 통합', kicker: '통합 안내', cdLabel: '통합까지 남은 시간', brand: 'LAGO',
    title: 'PAL·LAGO 통합 안내',
    subtitle: 'PAL과 LAGO AI가 하나의 계정과 데이터로 통합됩니다.',
    body: [
      '- PAL과 LAGO AI의 계정·로그인 정보는 같은 Firebase 데이터베이스로 **통합이 완료**되었습니다.',
      '- 통합 운영과 약관 개정은 **한국 시간 {{통합일}}**부터 시작합니다.',
      '- PAL·LAGO 로그인 시 **구글 또는 이메일 중 한 가지**로 로그인합니다.',
      '- 통합 약관과 개인정보처리방침은 두 서비스에 함께 적용되며, 처음 접속할 때 **한 번만** 동의하면 됩니다.'
    ].join('\n'),
    milestones: [{ label: '통합 · 약관 개정 · 정식 운영 시작', at: '2026-12-31T00:00:00', note: '한국 시간 기준' }],
    // 글 안에 {{통합일}} (또는 {{일정}}) 을 쓰면 첫 번째 일정의 날짜·시간(한국 시간)으로 바뀌어요. 통합일을 바꿔도 글을 따로 고치지 않아도 돼요.
    progress: [
      { label: '계정·로그인 정보(데이터베이스) 통합', done: true, note: 'PAL과 LAGO AI가 같은 계정 정보를 사용합니다.' },
      { label: '통합 로그인(SSO) 적용', done: true, note: '한 번 로그인하면 두 서비스에서 이어집니다.' },
      { label: '개정 약관 시행', done: false, note: '{{통합일}}' },
      { label: '통합 정식 운영', done: false, note: '{{통합일}}' }
    ],
    changes: [
      { title: '로그인', desc: '구글 또는 이메일 중 한 가지로 로그인하며, PAL과 LAGO AI에서 로그인 상태가 함께 이어집니다.' },
      { title: '개인정보', desc: '개인정보와 계정 정보는 PAL과 LAGO AI에서 공유되며, 통합된 개인정보처리방침이 적용됩니다.' },
      { title: '약관', desc: '개정 약관은 {{통합일}}부터 시행됩니다. 처음 접속하는 서비스에서 약관 동의를 한 번 받습니다.' }
    ],
    faq: [
      { q: '언제부터 통합되나요?', a: '한국 시간 {{통합일}}부터 통합 운영과 개정 약관이 시행됩니다. 계정·로그인 정보(데이터베이스) 통합은 이미 완료되었습니다.' },
      { q: '기존 PAL 계정을 그대로 쓸 수 있나요?', a: '네. 기존 PAL 계정과 이용 내역은 그대로 유지되며 따로 옮기거나 다시 가입하실 필요가 없습니다.' },
      { q: 'LAGO AI 계정은 어떻게 되나요?', a: 'LAGO AI와 PAL은 같은 계정 정보를 사용하므로, 같은 구글 계정이나 이메일로 로그인하시면 됩니다.' },
      { q: '로그인은 어떻게 하나요?', a: '구글 또는 이메일 중 한 가지 방식으로 로그인합니다. 한 번 로그인하면 PAL과 LAGO AI에서 로그인이 이어집니다.' },
      { q: '약관 동의는 어떻게 되나요?', a: '통합 약관과 개인정보처리방침은 PAL과 LAGO AI에 함께 적용됩니다. 시행일 이후 처음 접속할 때 한 번 동의를 받고, 그 뒤에는 두 서비스에서 다시 묻지 않습니다.' },
      { q: '구글과 이메일 로그인을 둘 다 쓰면 어떻게 되나요?', a: '로그인 방식마다 별도 계정으로 인식될 수 있으니, 사용하시던 한 가지 방식으로 계속 로그인해 주세요.' },
      { q: '문의는 어디로 하나요?', a: '홈페이지 왼쪽 아래 상담 창이나 고객지원 페이지에 남겨 주시면 확인 후 답변드립니다.' }
    ],
    theme: { preset: 'purple', c1: '#7B6CDA', c2: '#7B6CDA', fg: 'light' },
    logo: { src: '', alt: 'PAL', show: true },
    link: { label: '자세히 보기', url: '/integration' },
    link2: { label: '개정 약관 확인', url: '/terms' },
    countdown: { enabled: true, target: 'next', doneText: '통합이 완료되었습니다. 이제 PAL·LAGO를 하나의 계정으로 이용하세요.', hideAfterDays: 7 },
    popup: { enabled: true, frequency: 'daily', delay: 1, closable: true, showHideToday: true, confirmLabel: '확인', showLink: true },
    banner: { enabled: true, style: 'line', speed: 70, text: 'PAL과 LAGO AI가 하나로 통합됩니다', dismissible: true, showCountdown: true, showLink: true },
    notice: { enabled: true, showTimeline: true }
  };
  // 빨드 AI 그랜드 오픈 (정식 오픈 전까지 점검·보수가 있을 수 있다는 안내)
  var BBALD = {
    enabled: true, version: 1, showFrom: '', showUntil: '',
    name: '빨드 AI 그랜드 오픈', kicker: '오픈 안내', cdLabel: '정식 오픈까지 남은 시간', brand: '빨드 AI',
    title: '빨드 AI 그랜드 오픈',
    subtitle: '빨드 AI가 {{일정}} 정식 오픈합니다.',
    body: [
      '- 빨드 AI가 **한국 시간 {{일정}}** 정식 오픈합니다.',
      '- 정식 오픈 전까지는 **점검·보수**가 이어질 수 있어요. 이때 일부 기능이 잠시 멈추거나 접속이 원활하지 않을 수 있습니다.',
      '- 점검이나 일정이 바뀌면 이 페이지와 홈페이지 공지로 먼저 알려 드릴게요.'
    ].join('\n'),
    milestones: [{ label: '빨드 AI 정식 오픈', at: '2026-11-28T10:00:00', note: '한국 시간 기준' }],
    progress: [
      { label: '서비스 준비 · 시험 운영', done: true, note: '정식 오픈 전까지 이어집니다.' },
      { label: '정식 오픈 전 점검 · 보수', done: false, note: '이 기간에는 서비스가 잠시 멈추거나 느려질 수 있어요.' },
      { label: '정식 오픈', done: false, note: '{{일정}}' }
    ],
    changes: [
      { title: '오픈 전', desc: '정식 오픈 전까지는 점검·보수가 있을 수 있습니다. 이용 중 오류나 불편이 있으면 고객지원으로 알려 주세요.' },
      { title: '점검 · 보수', desc: '점검이 필요하면 가능한 한 미리 안내합니다. 긴급 보수는 사전 안내 없이 진행될 수 있어요.' },
      { title: '정식 오픈 후', desc: '{{일정}}부터 정식으로 운영합니다. 오픈 후 달라지는 내용은 이 페이지에 이어서 안내해요.' }
    ],
    faq: [
      { q: '정식 오픈은 언제인가요?', a: '한국 시간 {{일정}}에 정식 오픈합니다.' },
      { q: '오픈 전에도 이용할 수 있나요?', a: '이용할 수 있지만 정식 오픈 전까지 점검·보수가 있을 수 있어, 일부 기능이 잠시 멈추거나 접속이 원활하지 않을 수 있습니다.' },
      { q: '점검 일정은 어디서 확인하나요?', a: '이 페이지와 홈페이지 상단 배너·공지로 안내합니다.' },
      { q: '문의는 어디로 하나요?', a: '홈페이지 왼쪽 아래 상담 창이나 고객지원 페이지에 남겨 주시면 확인 후 답변드립니다.' }
    ],
    theme: { preset: 'indigo', c1: '#5A49BC', c2: '#5A49BC', fg: 'light' },
    logo: { src: '', alt: '빨드 AI', show: true },
    link: { label: '오픈 안내 보기', url: '/notice?id=bbald-open' },
    link2: { label: '빨드 AI 바로가기', url: '/bbald_ai' },
    countdown: { enabled: true, target: 'next', doneText: '빨드 AI가 정식 오픈했어요. 지금 바로 이용해 보세요.', hideAfterDays: 3 },
    popup: { enabled: true, frequency: 'daily', delay: 1, closable: true, showHideToday: true, confirmLabel: '확인', showLink: true },
    banner: { enabled: true, style: 'line', speed: 70, text: '빨드 AI 정식 오픈 · 오픈 전까지 점검·보수가 있을 수 있어요', dismissible: true, showCountdown: true, showLink: true },
    notice: { enabled: true, showTimeline: true }
  };
  // PALMath(맞춤 수학 학습) 공개 안내 — ramalok.kr/notice?id=palmath-open
  var PALMATH = {
    enabled: true, version: 1, showFrom: '', showUntil: '',
    name: 'PALMath 안내', kicker: '서비스 안내', cdLabel: '', brand: 'PALMath',
    title: 'PALMath — 맞춤 수학 학습을 시작했어요',
    subtitle: '초등 1학년부터 고등 3학년까지, 전 단원의 개념·문제·시험·복습을 한곳에서 만나 보세요.',
    body: [
      '- **PALMath**는 PAL 통합 계정으로 이용하는 수학 학습 서비스예요. 주소는 **ramalok.kr/palmath** 입니다.',
      '- 초·중·고 전 단원(2015·2022 개정)의 **개념 카드와 예제**, 난이도 5단계(기본·표준·심화·최상·킬러) 문제, 정답과 해설을 제공합니다.',
      '- **시험지 만들기**: 여러 학기·단원을 골라 문항 수·난이도·배점·여백·워터마크까지 정하고, 시험 코드로 같은 시험을 함께 칠 수 있어요. 시험지의 QR로 휴대폰 OMR 답안을 제출하면 바로 채점돼요.',
      '- **단체 이용**: 학교·학원·교육 기관은 학급과 학생 계정을 만들고 과제·성적·진도를 관리할 수 있어요. 학생은 PAL 계정 없이 교사가 준 학생 코드로 들어옵니다.',
      '- 로그인과 회원가입은 PAL 통합 로그인(SSO)으로 진행돼요. 가입 없이 **게스트로 둘러보기**도 할 수 있습니다.'
    ].join('\n'),
    milestones: [],
    progress: [
      { label: '개념 학습 · 문제 · 시험 · 복습', done: true, note: '지금 바로 이용할 수 있어요.' },
      { label: '시험지 QR · OMR 채점', done: true, note: '인쇄 시험지의 QR로 휴대폰 답안 제출' },
      { label: '단체(학교·학원) 관리', done: true, note: '학급·학생 계정·과제·성적·진도' },
      { label: '검증된 문제은행', done: false, note: '독립 계산으로 다시 확인한 문제만 모아 공개할 예정이에요.' }
    ],
    changes: [
      { title: '이용 방법', desc: 'ramalok.kr/palmath 에서 PAL 계정으로 로그인하거나 게스트로 둘러보세요. 폰에서는 m.ramalok.kr 화면으로 자동 연결돼요.' },
      { title: '학습 기록', desc: '로그인하면 학습 기록이 계정에 저장돼 어느 기기에서든 이어 할 수 있어요. 게스트 기록은 그 기기에만 남아요.' },
      { title: '문제 신뢰성', desc: '문제는 단원별 생성기로 만들고 정답·해설을 함께 계산해요. 오류를 발견하면 PALMath 안의 건의함이나 고객지원으로 알려 주세요.' }
    ],
    faq: [
      { q: 'PALMath는 어떻게 시작하나요?', a: 'ramalok.kr/palmath 에서 PAL 계정으로 로그인(또는 회원가입)하거나, 게스트로 바로 둘러볼 수 있어요.' },
      { q: '학교나 학원에서 쓸 수 있나요?', a: '네. 단체를 만들어 학급과 학생 계정, 과제와 성적을 관리할 수 있어요. 학생은 교사가 나눠 준 학생 코드로 로그인합니다.' },
      { q: '시험지는 어떻게 만드나요?', a: '시험 메뉴에서 여러 학기·단원과 문항 수·난이도를 정해 만들어요. 인쇄용 시험지와 정답과 해설을 따로 인쇄할 수 있고, 시험 코드로 같은 시험을 함께 칠 수 있어요.' },
      { q: '문제 오류를 발견했어요.', a: '문제 화면의 건의함이나 고객지원으로 문제 번호(또는 시험 코드)와 함께 알려 주시면 확인 후 고쳐요.' }
    ],
    theme: { preset: 'indigo', c1: '#5B3FD9', c2: '#5B3FD9', fg: 'light' },
    logo: { src: '', alt: 'PALMath', show: true },
    link: { label: 'PALMath 안내 보기', url: '/notice?id=palmath-open' },
    link2: { label: 'PALMath 바로가기', url: '/palmath/' },
    countdown: { enabled: false, target: 'next', doneText: '', hideAfterDays: 3 },
    popup: { enabled: false, frequency: 'daily', delay: 1, closable: true, showHideToday: true, confirmLabel: '확인', showLink: true },
    banner: { enabled: false, style: 'line', speed: 70, text: 'PALMath 맞춤 수학 학습 — 초·중·고 전 단원', dismissible: true, showCountdown: false, showLink: true },
    notice: { enabled: true, showTimeline: true }
  };
  // 새 로고·디자인 적용 예고 — ramalok.kr/notice?id=new-logo  (적용이 확정되면 관리자 > 통합 공지에서 일정과 문구를 고치고 "다시 보여주기"를 눌러요)
  var NEWLOGO = {
    enabled: true, version: 2, showFrom: '', showUntil: '',
    name: '새 로고 적용', kicker: '로고 변경 안내', cdLabel: '새 로고 적용까지 남은 시간', brand: 'PAL',
    title: '새 PAL 로고를 적용했어요',
    subtitle: '{{일정}}, 모든 PAL 사이트에 새 로고를 한꺼번에 적용했어요.',
    body: [
      '- **한국 시간 {{일정}}**부터 PAL 홈페이지와 모든 PAL 사이트(PC·모바일)의 로고가 새 로고로 바뀌었어요. 예전 화면이 보이면 새로 고침(강력 새로 고침)을 한 번 해 주세요.',
      '- 바뀌는 것: 홈페이지·로그인·내 계정 같은 PAL 화면의 **로고**와 브라우저 탭 아이콘(**파비콘**)이에요.',
      '- 그대로인 것: **계정, 이용 내역, 로그인 방법, 요금과 크레딧**은 달라지지 않아요. 따로 하실 일은 없어요.',
      '- 홈페이지와 내 계정 등 일부 화면의 디자인은 이어서 순서대로 다듬을 예정이에요.',
      '- 구 로고와 신 로고를 나란히 보는 안내는 [연말 정리 페이지](/test)에서 볼 수 있어요.'
    ].join('\n'),
    milestones: [{ label: '새 로고 전체 적용', at: '2026-12-16T17:00:00', note: '한국 시간 기준' }],
    progress: [
      { label: '새 로고 시안 제작', done: true, note: '시안과 서비스별 로고를 만들었어요.' },
      { label: '적용 일정 확정 · 안내', done: true, note: '{{일정}} 적용으로 확정했어요.' },
      { label: '모든 PAL 사이트에 새 로고 적용', done: false, note: '{{일정}}에 한꺼번에 바뀌어요.' }
    ],
    changes: [
      { title: '로고 · 아이콘', desc: '{{일정}}부터 홈페이지와 PAL 화면의 로고, 브라우저 탭 아이콘이 새 로고로 바뀌어요.' },
      { title: '화면 디자인', desc: '홈페이지와 내 계정 등 일부 화면의 모양은 새 로고에 맞춰 순서대로 다듬어요.' },
      { title: '그대로인 것', desc: '계정, 이용 내역, 로그인 방법, 요금과 크레딧은 달라지지 않아요.' }
    ],
    faq: [
      { q: '새 로고는 언제부터 적용되나요?', a: '한국 시간 {{일정}}에 모든 PAL 사이트에 한꺼번에 적용돼요.' },
      { q: '서비스 이용에 영향이 있나요?', a: '없어요. 로고와 화면 모양만 바뀌고, 계정과 이용 내역, 로그인 방법은 그대로예요.' },
      { q: '앱(PAL 모니터, PALbrowser 등) 아이콘도 바뀌나요?', a: '사이트의 로고와 탭 아이콘이 먼저 바뀌어요. 설치형 앱의 아이콘은 업데이트로 순서대로 바뀔 수 있어요.' },
      { q: '의견이 있어요.', a: '홈페이지 왼쪽 아래 상담 창이나 고객지원 페이지에 남겨 주세요.' }
    ],
    theme: { preset: 'purple', c1: '#7B6CDA', c2: '#7B6CDA', fg: 'light' },
    logo: { src: '/brand/pal-logo.svg', alt: 'PAL 새 로고', show: true },
    link: { label: '자세히 보기', url: '/notice?id=new-logo' },
    link2: { label: '구·신 로고 보기', url: '/test' },
    countdown: { enabled: true, target: 'next', doneText: '새 로고가 적용됐어요.', hideAfterDays: 3 },
    popup: { enabled: true, frequency: 'once', delay: 1.5, closable: true, showHideToday: true, confirmLabel: '확인', showLink: true },
    banner: { enabled: true, style: 'marquee', speed: 70, text: '새 PAL 로고를 적용했어요|모든 PAL 사이트에 한꺼번에 바뀌었어요|예전 화면이 보이면 새로 고침 해 주세요|계정과 이용 내역은 그대로예요', dismissible: true, showCountdown: true, showLink: true },
    notice: { enabled: true, showTimeline: true }
  };
  // 관리자가 새로 만드는 공지의 시작값 (팝업·배너는 꺼 둔 채로 시작해요)
  function blank(id) {
    return {
      enabled: true, version: 1, showFrom: '', showUntil: '',
      name: '새 공지', kicker: '공지', cdLabel: '남은 시간', brand: '',
      title: '새 공지', subtitle: '', body: '',
      milestones: [], progress: [], changes: [], faq: [],
      theme: { preset: 'purple', c1: '#7B6CDA', c2: '#7B6CDA', fg: 'light' },
      logo: { src: '', alt: 'PAL', show: true },
      link: { label: '자세히 보기', url: '/notice?id=' + id }, link2: { label: '', url: '' },
      countdown: { enabled: false, target: 'next', doneText: '일정이 끝났어요.', hideAfterDays: 7 },
      popup: { enabled: false, frequency: 'daily', delay: 1, closable: true, showHideToday: true, confirmLabel: '확인', showLink: true },
      banner: { enabled: false, style: 'line', speed: 70, text: '', dismissible: true, showCountdown: true, showLink: true },
      notice: { enabled: true, showTimeline: true }
    };
  }
  function defaultsFor(id) { return id === 'bbald-open' ? BBALD : id === 'palmath-open' ? PALMATH : id === 'new-logo' ? NEWLOGO : (id && id !== 'integration') ? blank(id) : DEFAULTS; }
  var PRESETS = {
    purple: { name: '연보라', c1: '#7B6CDA' },
    ink: { name: '잉크', c1: '#1B2030' },
    indigo: { name: '남보라', c1: '#5A49BC' },
    teal: { name: '청록', c1: '#0F5C5A' },
    wine: { name: '와인', c1: '#7A2237' }
  };
  var FREQ = { always: '열 때마다', session: '브라우저를 켠 동안 한 번', daily: '하루에 한 번', once: '한 번 닫으면 다시 안 보임' };

  // ---------- 값 정리 ----------
  function str(v, d, max) { return typeof v === 'string' ? v.slice(0, max || 500) : d; }
  function ts(v, d, max) { return str(v, d, max).trim(); }
  function bool(v, d) { return typeof v === 'boolean' ? v : d; }
  function num(v, d, lo, hi) { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; }
  function color(v, d) { return /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? v : d; }
  function safeUrl(u) { u = String(u || '').trim(); return (/^\/(?!\/)/.test(u) || /^https:\/\//i.test(u)) ? u.slice(0, 500) : ''; }
  function safeImg(u) {
    u = String(u || '').trim();
    if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(u) && u.length <= 120000) return u;
    return safeUrl(u);
  }
  // "2026-12-01T00:00" / "2026-12-01 00:00:00" (항상 한국 시간으로 봐요) → 밀리초, 잘못되면 NaN
  function parseAt(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(s || '').trim());
    if (!m) return NaN;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5], +(m[6] || 0));
  }
  function toInput(ms) {
    var d = new Date(ms + 9 * 3600e3), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + 'T' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds());
  }
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function kst(ms) { // "2026.12.01(화) 0시" · 분·초가 있으면 "0시 30분 15초"
    var d = new Date(ms + 9 * 3600e3), p = function (n) { return String(n).padStart(2, '0'); };
    var t = d.getUTCHours() + '시' + (d.getUTCMinutes() || d.getUTCSeconds() ? ' ' + d.getUTCMinutes() + '분' : '') + (d.getUTCSeconds() ? ' ' + d.getUTCSeconds() + '초' : '');
    return d.getUTCFullYear() + '.' + p(d.getUTCMonth() + 1) + '.' + p(d.getUTCDate()) + '(' + DOW[d.getUTCDay()] + ') ' + t;
  }
  function list(v, d, n, fn) { return (Array.isArray(v) ? v : d).slice(0, n).map(function (x) { return fn(x || {}); }); }

  function normalize(raw, id) {
    var r = raw && typeof raw === 'object' ? raw : {}, D = defaultsFor(id), isInt = !id || id === 'integration';
    var th = r.theme || {}, lg = r.logo || {}, lk = r.link || {}, l2 = r.link2 || {}, cd = r.countdown || {}, po = r.popup || {}, ba = r.banner || {}, no = r.notice || {};
    var preset = PRESETS[th.preset] ? th.preset : (th.preset === 'custom' ? 'custom' : D.theme.preset);
    var c1 = preset === 'custom' ? color(th.c1, D.theme.c1) : PRESETS[preset].c1;
    var out = {
      enabled: bool(r.enabled, D.enabled), version: num(r.version, D.version || 1, 1, 1e9),
      showFrom: str(r.showFrom, '', 30), showUntil: str(r.showUntil, '', 30),
      name: ts(r.name, D.name, 60), kicker: ts(r.kicker, D.kicker, 20), cdLabel: ts(r.cdLabel, D.cdLabel, 40), brand: ts(r.brand, D.brand, 30),
      title: str(r.title, D.title, 120), subtitle: str(r.subtitle, D.subtitle, 200), body: str(r.body, D.body, 4000),
      milestones: list(r.milestones, D.milestones, 8, function (m) { return { label: str(m.label, '', 120), at: str(m.at, '', 30), note: str(m.note, '', 200) }; }).filter(function (m) { return !isNaN(parseAt(m.at)); }),
      progress: list(r.progress, D.progress, 12, function (x) { return { label: ts(x.label, '', 120), done: x.done === true, note: ts(x.note, '', 200) }; }).filter(function (x) { return x.label; }),
      changes: list(r.changes, D.changes, 8, function (x) { return { title: ts(x.title, '', 60), desc: ts(x.desc, '', 400) }; }).filter(function (x) { return x.title; }),
      faq: list(r.faq, D.faq, 30, function (x) { return { q: ts(x.q, '', 200), a: ts(x.a, '', 1500) }; }).filter(function (x) { return x.q && x.a; }),
      theme: { preset: preset, c1: c1, c2: c1, fg: th.fg === 'dark' ? 'dark' : 'light' },
      logo: { src: 'src' in lg ? safeImg(lg.src) : safeImg(D.logo.src), alt: str(lg.alt, D.logo.alt || 'PAL', 60), show: bool(lg.show, true) },
      link: { label: str(lk.label, D.link.label, 40), url: safeUrl(lk.url) },
      link2: { label: str(l2.label, D.link2.label, 40), url: safeUrl(l2.url) },
      countdown: { enabled: bool(cd.enabled, D.countdown.enabled), target: cd.target === 'next' || cd.target === undefined ? 'next' : String(num(cd.target, 0, 0, 7)), doneText: str(cd.doneText, D.countdown.doneText, 300), hideAfterDays: num(cd.hideAfterDays, D.countdown.hideAfterDays, 0, 365) },
      popup: { enabled: bool(po.enabled, D.popup.enabled), frequency: FREQ[po.frequency] ? po.frequency : 'daily', delay: num(po.delay, 1, 0, 30), closable: bool(po.closable, true), showHideToday: bool(po.showHideToday, true), confirmLabel: str(po.confirmLabel, D.popup.confirmLabel, 30), showLink: bool(po.showLink, true) },
      banner: { enabled: bool(ba.enabled, D.banner.enabled), style: ba.style === 'marquee' || ba.style === 'line' ? ba.style : (D.banner.style || 'line'), speed: num(ba.speed, D.banner.speed || 70, 20, 200), text: str(ba.text, D.banner.text, 200), dismissible: bool(ba.dismissible, true), showCountdown: bool(ba.showCountdown, true), showLink: bool(ba.showLink, true) },
      notice: { enabled: bool(no.enabled, D.notice.enabled), showTimeline: bool(no.showTimeline, true) }
    };
    // {{통합일}} 치환
    var first = out.milestones.slice().sort(function (a, b) { return parseAt(a.at) - parseAt(b.at); })[0];
    var dateText = first ? kst(parseAt(first.at)) : '(일정 미정)';
    var fill = function (t) { return typeof t === 'string' ? t.split('{{통합일}}').join(dateText).split('{{일정}}').join(dateText) : t; };
    out.subtitle = fill(out.subtitle); out.body = fill(out.body); out.countdown.doneText = fill(out.countdown.doneText); out.banner.text = fill(out.banner.text);
    out.progress.forEach(function (x) { x.label = fill(x.label); x.note = fill(x.note); });
    out.changes.forEach(function (x) { x.desc = fill(x.desc); });
    out.faq.forEach(function (x) { x.q = fill(x.q); x.a = fill(x.a); });
    // 예전 기본값(개정 약관 확인 → /terms)이 그대로 저장돼 있으면 새 기본값(통합 안내 페이지)으로 봐요. 직접 바꿔 둔 값은 건드리지 않아요.
    if (isInt && lk.url === '/terms' && lk.label === '개정 약관 확인') { out.link = { label: D.link.label, url: D.link.url }; if (!('link2' in r)) out.link2 = { label: D.link2.label, url: D.link2.url }; }
    if (!('link' in r) && !out.link.url) out.link.url = D.link.url;
    if (!('link2' in r) && !out.link2.url) out.link2.url = D.link2.url;
    if (!Array.isArray(r.milestones)) out.milestones = D.milestones.slice();
    out.milestones.sort(function (a, b) { return parseAt(a.at) - parseAt(b.at); });
    out.id = id || 'integration';
    return out;
  }

  // ---------- 시간 계산 ----------
  function state(cfg, now) {
    now = now == null ? Date.now() : now;
    var ms = cfg.milestones.map(function (m) { return { label: m.label, note: m.note, at: parseAt(m.at) }; });
    var target = null, idx = -1;
    if (cfg.countdown.target === 'next') { for (var i = 0; i < ms.length; i++) if (ms[i].at > now) { target = ms[i]; idx = i; break; } }
    else { var k = Number(cfg.countdown.target); if (ms[k]) { target = ms[k]; idx = k; if (target.at <= now) target = null; } }
    var last = ms.length ? ms[ms.length - 1].at : NaN;
    return { ms: ms, target: target, idx: idx, done: !!ms.length && !target, last: last, now: now };
  }
  function visible(cfg, now) {
    if (!cfg.enabled) return false;
    now = now == null ? Date.now() : now;
    var f = parseAt(cfg.showFrom), u = parseAt(cfg.showUntil);
    if (!isNaN(f) && now < f) return false;
    if (!isNaN(u) && now > u) return false;
    var st = state(cfg, now);
    if (st.done && cfg.countdown.hideAfterDays > 0 && now > st.last + cfg.countdown.hideAfterDays * 86400e3) return false;
    return true;
  }
  function parts(diff) {
    var s = Math.max(0, Math.floor(diff / 1000));
    return { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
  }
  var pad = function (n) { return String(n).padStart(2, '0'); };

  // ---------- DOM 도우미 ----------
  var X_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function css() {
    if (document.getElementById('pal-int-css')) return;
    var s = document.createElement('style'); s.id = 'pal-int-css';
    s.textContent = [
      '.pal-int{--pi-ac:#7B6CDA;--pi-fg:#fff;--pi-card:#fff;--pi-ink:#1b2030;--pi-mut:#5b6376;--pi-line:#e1e5ee;--pi-soft:#f3f5fa;font-family:inherit;line-height:1.55}',
      '@media (prefers-color-scheme:dark){.pal-int{--pi-card:#171b25;--pi-ink:#e9ecf4;--pi-mut:#a6aec2;--pi-line:#2a3040;--pi-soft:#1e2330}}',
      '.pal-int.dark{--pi-fg:#1b2030}',
      '.pal-int-banners{position:relative;z-index:30}',
      /* 배너: 얇은 한 줄 */
      '.pal-int-banner{position:relative;z-index:30;display:flex;align-items:center;gap:6px 16px;flex-wrap:wrap;justify-content:center;padding:9px 44px 9px 16px;background:var(--pi-ac);color:var(--pi-fg);font-size:13px}',
      '.pal-int-banner .pi-lab{font-weight:700;opacity:.8;letter-spacing:.02em}',
      '.pal-int-banner .pi-txt{font-weight:600}',
      '.pal-int-banner .pi-sep{opacity:.35}',
      '.pal-int-banner a{color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px;white-space:nowrap}',
      '.pal-int-banner .pi-x{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:28px;height:28px;border:0;background:none;color:inherit;display:grid;place-items:center;cursor:pointer;opacity:.8}',
      '.pal-int-logo{height:20px;max-width:90px;object-fit:contain;flex:none}',
      '.pi-chip{font-variant-numeric:tabular-nums;font-weight:700;white-space:nowrap}',
      /* 큰 배너: 글씨가 왼쪽으로 계속 흘러가요 (banner.style = marquee) */
      '.pal-int-banner.big{display:flex;flex-wrap:nowrap;align-items:stretch;justify-content:flex-start;gap:0;padding:0;min-height:78px;overflow:hidden;font-size:inherit}',
      '.pi-mq{flex:1;min-width:0;overflow:hidden;display:flex;align-items:center}',
      '.pi-mq-track{display:flex;flex:none;width:max-content;animation:pi-mq var(--pi-dur,30s) linear infinite;will-change:transform}',
      '.pi-mq-g{display:flex;flex:none;align-items:center}',
      '.pi-mq-i{display:inline-flex;align-items:center;gap:16px;padding-right:40px;font-size:clamp(19px,2.5vw,30px);font-weight:700;letter-spacing:-.02em;white-space:nowrap;line-height:1}',
      '.pi-mq-k{font-size:12px;font-weight:800;letter-spacing:.04em;padding:5px 11px;border:1.5px solid currentColor;border-radius:999px;opacity:.85}',
      '.pi-mq-logo{height:34px;width:auto;max-width:none;flex:none}',
      '.pi-mq-sep{flex:none;width:13px;height:13px;border:2.5px solid currentColor;border-radius:3px;opacity:.5;transform:rotate(-12deg)}',
      '.pal-int-banner.big:hover .pi-mq-track,.pal-int-banner.big:focus-within .pi-mq-track,.pal-int-banner.big.paused .pi-mq-track{animation-play-state:paused}',
      '.pi-mq-cap{flex:none;position:relative;z-index:1;display:flex;align-items:center;gap:8px;padding:0 12px 0 16px;background:var(--pi-ac);border-left:1px solid rgba(255,255,255,.22)}',
      '.pal-int-banner.big.dark .pi-mq-cap{border-left-color:rgba(0,0,0,.18)}',
      '.pal-int-banner.big .pi-mq-btn{display:inline-flex;align-items:center;height:38px;padding:0 16px;border-radius:8px;background:var(--pi-fg);color:var(--pi-ac);font-size:14px;font-weight:800;text-decoration:none;white-space:nowrap}',
      '.pal-int-banner.big.dark .pi-mq-btn{background:var(--pi-ac);color:var(--pi-fg);box-shadow:inset 0 0 0 2px var(--pi-fg)}',
      '.pal-int-banner.big .pi-mq-ctl{position:static;transform:none;width:34px;height:34px;border:1.5px solid currentColor;border-radius:50%;background:none;color:inherit;display:grid;place-items:center;cursor:pointer;opacity:.85;padding:0}',
      '.pal-int-banner.big .pi-mq-ctl:hover{opacity:1}',
      '.pal-int-banner.big:not(.dark) .pi-mono{filter:brightness(0) invert(1)}',
      '.pal-int-dlg .pi-logo.pi-mono{height:46px;max-width:none}.pal-int-notice .pal-int-logo.pi-mono{height:34px;max-width:none}',
      '@media (prefers-color-scheme:dark){.pal-int-dlg .pi-mono,.pal-int-notice .pi-mono{filter:brightness(0) invert(1)}}',
      '@keyframes pi-mq{to{transform:translateX(-50%)}}',
      '@media (prefers-reduced-motion:reduce){.pi-mq-track{animation:none;width:auto}.pi-mq-g{flex-wrap:wrap;row-gap:8px}.pi-mq-g[aria-hidden="true"]{display:none}.pi-mq{padding:12px 16px}.pi-mq-pause{display:none}}',
      '@media (max-width:560px){.pal-int-banner.big{min-height:64px}.pi-mq-i{gap:12px;padding-right:28px}.pi-mq-logo{height:26px}.pi-mq-cap{padding:0 8px 0 10px;gap:6px}.pal-int-banner.big .pi-mq-btn{height:34px;padding:0 11px;font-size:13px}.pal-int-banner.big .pi-mq-ctl{width:30px;height:30px}}',
      /* 카운트다운: 숫자 칸 */
      '.pi-cd{display:flex;gap:8px}',
      '.pi-cd>div{min-width:64px;padding:8px 6px 6px;border:1px solid var(--pi-line);border-radius:8px;background:var(--pi-card);color:var(--pi-ink);text-align:center;font-variant-numeric:tabular-nums}',
      '.pi-cd b{display:block;font-size:26px;line-height:1.15;font-weight:700}',
      '.pi-cd small{font-size:11px;color:var(--pi-mut)}',
      '.pi-cd.sm>div{min-width:52px;padding:6px 4px 4px}.pi-cd.sm b{font-size:19px}',
      '.pi-done{padding:10px 12px;border:1px solid var(--pi-line);border-radius:8px;background:var(--pi-soft);color:var(--pi-ink);font-size:14px}',
      /* 팝업 */
      '.pal-int-ov{position:fixed;inset:0;z-index:2147482000;display:grid;place-items:center;padding:16px;background:rgba(15,18,25,.55)}',
      '.pal-int-dlg{width:min(560px,100%);max-height:calc(100dvh - 32px);overflow:auto;border-radius:12px;border:1px solid var(--pi-line);border-top:4px solid var(--pi-ac);background:var(--pi-card);color:var(--pi-ink);box-shadow:0 12px 40px rgba(0,0,0,.28)}',
      '.pal-int-dlg .pi-head{position:relative;padding:22px 24px 6px}',
      '.pal-int-dlg .pi-kicker{font-size:12px;font-weight:700;color:var(--pi-ac);letter-spacing:.03em}',
      '@media (prefers-color-scheme:dark){.pal-int-dlg .pi-kicker{color:var(--pi-ink);opacity:.7}}',
      '.pal-int-dlg .pi-head h2{margin:6px 0 4px;font-size:clamp(20px,4.6vw,24px);line-height:1.3;font-weight:700}',
      '.pal-int-dlg .pi-head p{margin:0;color:var(--pi-mut);font-size:14px}',
      '.pal-int-dlg .pi-logo{height:30px;max-width:150px;object-fit:contain;display:block;margin:0 0 12px}',
      '.pal-int-dlg .pi-cdw{padding:14px 24px 0}',
      '.pal-int-dlg .pi-when{margin-top:10px;font-size:13px;color:var(--pi-mut)}',
      '.pal-int-dlg .pi-x{position:absolute;right:12px;top:14px;width:32px;height:32px;border:0;background:none;color:var(--pi-mut);display:grid;place-items:center;cursor:pointer}',
      '.pal-int-dlg .pi-bodywrap{padding:12px 24px 4px}',
      '.pi-body{font-size:14.5px;line-height:1.75}',
      '.pi-body p{margin:8px 0}.pi-body ul,.pi-body ol{margin:8px 0 8px 1.2em;display:grid;gap:6px}.pi-body ul{list-style:disc}.pi-body strong{font-weight:700}',
      '.pi-body h3{margin:14px 0 4px;font-size:15px}.pi-body a{color:var(--pi-ac);text-decoration:underline}',
      '.pi-tl{margin:14px 0 4px;padding:12px 14px;border:1px solid var(--pi-line);border-radius:8px;background:var(--pi-soft);font-size:13.5px}',
      '.pi-tl h4{margin:0 0 6px;font-size:12px;color:var(--pi-mut);font-weight:700}.pi-tl ol{margin:0;padding:0;list-style:none;display:grid;gap:8px}',
      '.pi-tl li{display:flex;gap:10px;align-items:flex-start}.pi-tl .dot{flex:none;width:8px;height:8px;border-radius:50%;margin-top:7px;background:var(--pi-ac)}.pi-tl li.past{color:var(--pi-mut)}.pi-tl li.past .dot{background:#9aa3b5}',
      '.pi-tl small{display:block;color:var(--pi-mut)}',
      '.pal-int-dlg .pi-foot{padding:14px 24px 20px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
      '.pal-int-dlg .pi-btn{display:inline-flex;align-items:center;justify-content:center;height:42px;padding:0 20px;border:1px solid var(--pi-ac);border-radius:8px;font:600 14px inherit;cursor:pointer;text-decoration:none}',
      '.pal-int-dlg .pi-btn.pri{background:var(--pi-ac);color:var(--pi-fg)}',
      '.pal-int-dlg .pi-btn.sec{background:transparent;color:var(--pi-ink);border-color:var(--pi-line)}',
      '.pal-int-dlg .pi-hide{margin-left:auto;border:0;background:none;color:var(--pi-mut);font-size:12.5px;cursor:pointer;text-decoration:underline;padding:4px}',
      /* 공지 카드 */
      '.pal-int-notices{display:grid;gap:12px;padding:0 0}',
      '.pal-int-notice{margin:18px auto;max-width:1080px;border:1px solid var(--pi-line);border-radius:10px;background:var(--pi-card);color:var(--pi-ink);padding:18px 20px}',
      '.pal-int-notice .pi-nh{display:flex;gap:14px 20px;align-items:flex-start;flex-wrap:wrap;justify-content:space-between}',
      '.pal-int-notice .pi-kicker{font-size:12px;font-weight:700;color:var(--pi-mut)}',
      '.pal-int-notice h3{margin:4px 0 2px;font-size:18px;line-height:1.35}',
      '.pal-int-notice .pi-sub{margin:0;font-size:13.5px;color:var(--pi-mut)}',
      '.pal-int-notice .pi-nb{margin-top:10px}',
      '.pal-int-notice .pi-cta{margin-top:12px;display:flex;gap:14px;flex-wrap:wrap}',
      '.pal-int-notice .pi-cta a{font-weight:700;font-size:14px;color:var(--pi-ac);text-decoration:underline;text-underline-offset:3px}',
      '@media (prefers-color-scheme:dark){.pal-int-notice .pi-cta a{color:var(--pi-ink)}}',
      '.pi-hide-today{margin-left:auto;border:0;background:none;color:var(--pi-mut);font:inherit;font-size:12.5px;cursor:pointer;text-decoration:underline;text-underline-offset:3px;padding:4px 0}',
      '.pal-int-banner .pi-hide-today{margin-left:0;color:inherit;opacity:.85;white-space:nowrap}',
      '@media (max-width:560px){.pal-int-banner{padding:9px 38px 9px 12px;font-size:12.5px}.pi-cd>div{min-width:54px}.pi-cd b{font-size:22px}.pal-int-notice{margin:12px 10px}.pal-int-dlg .pi-head,.pal-int-dlg .pi-cdw,.pal-int-dlg .pi-bodywrap,.pal-int-dlg .pi-foot{padding-left:18px;padding-right:18px}}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function wrapTheme(cfg, node) {
    node.classList.add('pal-int'); if (cfg.theme.fg === 'dark') node.classList.add('dark');
    node.style.setProperty('--pi-ac', cfg.theme.c1);
    return node;
  }
  function logo(cfg, cls) { if (!cfg.logo.show || !cfg.logo.src) return null; var i = el('img', cls + (/^\/brand\//.test(cfg.logo.src) ? ' pi-mono' : '')); i.src = cfg.logo.src; i.alt = cfg.logo.alt || 'PAL'; i.decoding = 'async'; return i; }
  function linkEl(l, cls) { if (!l.url || !l.label) return null; var a = el('a', cls, l.label); a.href = l.url; if (/^https:/i.test(l.url)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; }
  function bodyEl(cfg) {
    var box = el('div', 'pi-body');
    if (g.PalLegal && g.PalLegal.parseBody) {
      g.PalLegal.parseBody(cfg.body).forEach(function (s) { if (s.title) box.appendChild(el('h3', null, s.title)); s.nodes.forEach(function (n) { box.appendChild(n); }); });
    } else cfg.body.split(/\n+/).forEach(function (l) { if (l.trim()) box.appendChild(el('p', null, l.replace(/^[-*]\s+/, '').replace(/\*\*/g, ''))); });
    return box;
  }
  function timeline(cfg, st) {
    var w = el('div', 'pi-tl'); w.appendChild(el('h4', null, '일정 (한국 시간)'));
    var ol = el('ol');
    st.ms.forEach(function (m) {
      var li = el('li', m.at <= st.now ? 'past' : ''); li.appendChild(el('i', 'dot')); var t = el('div');
      t.appendChild(el('b', null, kst(m.at) + (m.label ? ' — ' + m.label : '') + (m.at <= st.now ? ' (완료)' : '')));
      if (m.note) t.appendChild(el('small', null, m.note));
      li.appendChild(t); ol.appendChild(li);
    });
    w.appendChild(ol); return w;
  }
  // 카운트다운 (data-pi-cd 요소는 1초마다 갱신)
  var tickers = [];
  function cdBox(cfg, small) { var w = el('div'); w.setAttribute('data-pi-cd', small ? 'box-sm' : 'box'); w.__cfg = cfg; tickers.push(w); paintCd(w); startTick(); return w; }
  function cdChip(cfg) { var c = el('span', 'pi-chip'); c.setAttribute('data-pi-cd', 'chip'); c.__cfg = cfg; tickers.push(c); paintCd(c); startTick(); return c; }
  function paintCd(node) {
    var cfg = node.__cfg, st = state(cfg), kind = node.getAttribute('data-pi-cd');
    if (!cfg.countdown.enabled) { node.hidden = true; return; }
    node.hidden = false;
    if (!st.target) {
      if (node.__k === 'done') return; node.__k = 'done'; node.textContent = '';
      if (kind === 'chip') node.appendChild(document.createTextNode(st.ms.length ? '일정 완료' : ''));
      else if (st.ms.length) { node.className = 'pi-done'; node.textContent = cfg.countdown.doneText; }
      else node.hidden = true;
      return;
    }
    var p = parts(st.target.at - st.now);
    if (kind === 'chip') {
      var t = '남은 시간 ' + (p.d > 0 ? p.d + '일 ' : '') + pad(p.h) + ':' + pad(p.m) + ':' + pad(p.s);
      if (node.__t !== t) { node.__t = t; node.textContent = t; }
      return;
    }
    if (node.__k !== 'run') {
      node.__k = 'run'; node.textContent = ''; node.className = 'pi-cd' + (kind === 'box-sm' ? ' sm' : '');
      [['d', '일'], ['h', '시간'], ['m', '분'], ['s', '초']].forEach(function (u) { var d = el('div'); d.appendChild(el('b', null, '00')); d.appendChild(el('small', null, u[1])); d.setAttribute('data-u', u[0]); node.appendChild(d); });
    }
    ['d', 'h', 'm', 's'].forEach(function (u) { var b = node.querySelector('[data-u="' + u + '"] b'); var v = u === 'd' ? String(p.d) : pad(p[u]); if (b && b.textContent !== v) b.textContent = v; });
  }
  var timer = 0;
  function startTick() {
    if (timer) return;
    timer = setInterval(function () {
      tickers = tickers.filter(function (n) { return n.isConnected; });
      tickers.forEach(paintCd);
      if (!tickers.length) { clearInterval(timer); timer = 0; }
    }, 1000);
  }

  // ---------- 구성 요소 ----------
  var PAUSE_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  var PLAY_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
  // 글씨가 왼쪽으로 계속 흘러가는 큰 배너. 문구는 "|" 로 나누면 차례로 이어져요. 마우스를 올리거나 일시정지를 누르면 멈추고, "동작 줄이기" 설정에서는 흐르지 않아요.
  function bigBanner(cfg, opts) {
    var b = wrapTheme(cfg, el('div', 'pal-int-banner big')); b.setAttribute('role', 'region'); b.setAttribute('aria-label', cfg.kicker || '안내');
    var phrases = (cfg.banner.text || cfg.title).split('|').map(function (t) { return t.trim(); }).filter(Boolean);
    var st = state(cfg), vp = el('div', 'pi-mq'), track = el('div', 'pi-mq-track'), g1 = el('div', 'pi-mq-g'), g2 = el('div', 'pi-mq-g');
    g2.setAttribute('aria-hidden', 'true');
    function item(t, first) {
      var it = el('span', 'pi-mq-i');
      if (first) { var lg = logo(cfg, 'pal-int-logo pi-mq-logo'); if (lg) it.appendChild(lg); if (cfg.kicker) it.appendChild(el('span', 'pi-mq-k', cfg.kicker)); }
      it.appendChild(el('span', null, t));
      if (first && st.target) it.appendChild(el('span', null, kst(st.target.at)));
      if (first && cfg.banner.showCountdown && cfg.countdown.enabled) it.appendChild(cdChip(cfg));
      it.appendChild(el('i', 'pi-mq-sep'));
      return it;
    }
    function fillGroup(grp, reps) { grp.textContent = ''; for (var r = 0; r < reps; r++) phrases.forEach(function (t, i) { grp.appendChild(item(t, i === 0)); }); }
    fillGroup(g1, 1); fillGroup(g2, 1);
    track.appendChild(g1); track.appendChild(g2); vp.appendChild(track); b.appendChild(vp);
    function layout() { // 한 묶음이 화면보다 넓어질 때까지 문구를 반복하고, 흐르는 속도(초)를 맞춰요
      var vw = vp.clientWidth; if (!vw || !b.isConnected) return false;
      var reps = 1; fillGroup(g1, reps);
      while (g1.scrollWidth < vw && reps < 24) { reps++; fillGroup(g1, reps); }
      fillGroup(g2, reps);
      track.style.setProperty('--pi-dur', Math.max(6, g1.scrollWidth / cfg.banner.speed).toFixed(1) + 's');
      return true;
    }
    var tries = 0, lastW = 0;
    (function wait() { if (layout()) { lastW = vp.clientWidth; if (g.ResizeObserver) new ResizeObserver(function () { if (Math.abs(vp.clientWidth - lastW) > 40) { lastW = vp.clientWidth; layout(); } }).observe(vp); return; } if (++tries < 120) requestAnimationFrame(wait); })();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (b.isConnected) layout(); });
    var cap = el('div', 'pi-mq-cap');
    if (cfg.banner.showLink) { var a = linkEl(cfg.link, 'pi-mq-btn'); if (a) cap.appendChild(a); }
    var pz = el('button', 'pi-mq-ctl pi-mq-pause'); pz.type = 'button'; pz.setAttribute('aria-label', '움직임 멈추기'); pz.innerHTML = PAUSE_SVG;
    pz.addEventListener('click', function () { var on = b.classList.toggle('paused'); pz.innerHTML = on ? PLAY_SVG : PAUSE_SVG; pz.setAttribute('aria-label', on ? '움직임 다시 시작' : '움직임 멈추기'); });
    cap.appendChild(pz);
    if (cfg.banner.dismissible && !(opts && opts.preview)) {
      var x = el('button', 'pi-x pi-mq-ctl'); x.innerHTML = X_SVG; x.type = 'button'; x.setAttribute('aria-label', '배너 닫기');
      x.addEventListener('click', function () { try { sessionStorage.setItem('pal_int_bx_' + cfg.id, String(cfg.version)); } catch (e) {} b.remove(); });
      cap.appendChild(x);
    }
    b.appendChild(cap); return b;
  }
  function banner(cfg, opts) {
    opts = opts || {}; css();
    if (cfg.banner.style === 'marquee') return bigBanner(cfg, opts);
    var b = wrapTheme(cfg, el('div', 'pal-int-banner')); b.setAttribute('role', 'region'); b.setAttribute('aria-label', cfg.kicker || '안내');
    var lg = logo(cfg, 'pal-int-logo'); if (lg) b.appendChild(lg);
    if (cfg.kicker) b.appendChild(el('span', 'pi-lab', cfg.kicker));
    b.appendChild(el('span', 'pi-txt', (cfg.banner.text || cfg.title).replace(/\s*\|\s*/g, ' · ')));
    var st = state(cfg);
    if (st.target) { b.appendChild(el('span', 'pi-sep', '|')); b.appendChild(el('span', null, kst(st.target.at))); }
    if (cfg.banner.showCountdown && cfg.countdown.enabled) { b.appendChild(el('span', 'pi-sep', '|')); b.appendChild(cdChip(cfg)); }
    if (cfg.banner.showLink) { var a = linkEl(cfg.link, ''); if (a) b.appendChild(a); }
    if (opts.live) b.appendChild(hideBtn(cfg, b));
    if (cfg.banner.dismissible && !opts.preview) {
      var x = el('button', 'pi-x'); x.innerHTML = X_SVG; x.type = 'button'; x.setAttribute('aria-label', '배너 닫기');
      x.addEventListener('click', function () { try { sessionStorage.setItem('pal_int_bx_' + cfg.id, String(cfg.version)); } catch (e) {} b.remove(); });
      b.appendChild(x);
    }
    return b;
  }
  function notice(cfg, opts) {
    opts = opts || {}; css();
    var n = wrapTheme(cfg, el('section', 'pal-int-notice')); n.setAttribute('aria-label', cfg.kicker || '공지');
    var h = el('div', 'pi-nh'); var l = el('div');
    var lg = logo(cfg, 'pal-int-logo'); if (lg) { lg.style.display = 'block'; lg.style.marginBottom = '8px'; l.appendChild(lg); }
    l.appendChild(el('div', 'pi-kicker', cfg.kicker || '공지')); l.appendChild(el('h3', null, cfg.title)); if (cfg.subtitle) l.appendChild(el('p', 'pi-sub', cfg.subtitle));
    h.appendChild(l);
    if (cfg.countdown.enabled) h.appendChild(cdBox(cfg, true));
    n.appendChild(h);
    var b = el('div', 'pi-nb'); b.appendChild(bodyEl(cfg));
    var st = state(cfg);
    if (cfg.notice.showTimeline && st.ms.length) b.appendChild(timeline(cfg, st));
    var a = linkEl(cfg.link, ''), a2 = linkEl(cfg.link2, '');
    if (a || a2 || opts.live) { var c = el('div', 'pi-cta'); if (a) c.appendChild(a); if (a2) c.appendChild(a2); if (opts.live) c.appendChild(hideBtn(cfg, n)); b.appendChild(c); }
    n.appendChild(b); return n;
  }
  function popup(cfg, opts) {
    opts = opts || {}; css();
    var ov = el('div', 'pal-int-ov'); var dlg = wrapTheme(cfg, el('div', 'pal-int-dlg')); dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'pi-t');
    var head = el('div', 'pi-head');
    var lg = logo(cfg, 'pi-logo'); if (lg) head.appendChild(lg);
    if (cfg.kicker) head.appendChild(el('div', 'pi-kicker', cfg.kicker));
    var t = el('h2', null, cfg.title); t.id = 'pi-t'; head.appendChild(t);
    if (cfg.subtitle) head.appendChild(el('p', null, cfg.subtitle));
    dlg.appendChild(head);
    var st = state(cfg);
    if (cfg.countdown.enabled) {
      var cw = el('div', 'pi-cdw'); cw.appendChild(cdBox(cfg, false));
      if (st.target) cw.appendChild(el('div', 'pi-when', '한국 시간 ' + kst(st.target.at) + (st.target.label ? ' · ' + st.target.label : '')));
      dlg.appendChild(cw);
    }
    var opener = null, prevOv = '';
    function close(save) {
      if (!ov.isConnected) return; document.removeEventListener('keydown', onKey); ov.remove(); document.documentElement.style.overflow = prevOv;
      if (opener && opener.focus) try { opener.focus(); } catch (e) {}
      if (opts.onClose) opts.onClose(save);
    }
    if (cfg.popup.closable) { var xb = el('button', 'pi-x'); xb.innerHTML = X_SVG; xb.type = 'button'; xb.setAttribute('aria-label', '닫기'); xb.addEventListener('click', function () { close(); }); head.appendChild(xb); }
    var bw = el('div', 'pi-bodywrap'); bw.appendChild(bodyEl(cfg)); if (st.ms.length) bw.appendChild(timeline(cfg, st)); dlg.appendChild(bw);
    var foot = el('div', 'pi-foot');
    var a = cfg.popup.showLink ? linkEl(cfg.link, 'pi-btn pri') : null; if (a) foot.appendChild(a);
    var ok = el('button', 'pi-btn ' + (a ? 'sec' : 'pri'), cfg.popup.confirmLabel || '확인'); ok.type = 'button'; ok.addEventListener('click', function () { close(); }); foot.appendChild(ok);
    if (cfg.popup.showHideToday && cfg.popup.frequency !== 'always' && !opts.preview) { var hb = el('button', 'pi-hide', '오늘 하루 보지 않기'); hb.type = 'button'; hb.addEventListener('click', function () { close('today'); }); foot.appendChild(hb); }
    dlg.appendChild(foot); ov.appendChild(dlg);
    function onKey(e) { if (e.key === 'Escape' && cfg.popup.closable) close(); }
    if (cfg.popup.closable) ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
    return { el: ov, open: function () { opener = document.activeElement; prevOv = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; document.body.appendChild(ov); document.addEventListener('keydown', onKey); dlg.scrollTop = 0; try { (a || ok).focus({ preventScroll: true }); } catch (e) {} dlg.scrollTop = 0; }, close: close };
  }

  // ---------- 설정 읽기 (홈 · 공지 페이지 공용) ----------
  // 공지는 여러 개예요: integration(settings/integration) · bbald-open · 관리자가 만든 것(settings/notices/{id}).
  // 내용이 바뀌면 각 공지는 따로 보여주고 따로 닫아요. (팝업·배너·공지 카드·전용 페이지 모두 공지마다 따로)
  function compose(rawInt, rawNot) {
    var nots = rawNot && typeof rawNot === 'object' ? rawNot : {};
    var extra = Object.keys(nots).filter(function (k) { return BUILTIN.indexOf(k) < 0 && validId(k) && nots[k] && typeof nots[k] === 'object'; })
      .sort(function (a, b) { return (Number(nots[a].createdAt) || Number(nots[a].updatedAt) || 0) - (Number(nots[b].createdAt) || Number(nots[b].updatedAt) || 0); });
    return BUILTIN.concat(extra).map(function (id) { return { id: id, cfg: normalize(id === 'integration' ? rawInt : nots[id], id), raw: id === 'integration' ? rawInt : nots[id] }; });
  }
  function fetchJson(path, ctrl) { return fetch(DB + path, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined }).then(function (r) { return r.ok ? r.json() : undefined; }); }
  function loadAll(cb) {
    var cached = null; try { cached = JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch (e) {}
    var applied = false, last = '', freshSeen = false;
    function apply(rawInt, rawNot, fresh) { var list = compose(rawInt, rawNot), sig = JSON.stringify(list); if (applied && sig === last && (!fresh || freshSeen)) return; applied = true; last = sig; if (fresh) freshSeen = true; cb(list, !fresh); }
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var to = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : 0;
    if (cached && cached.int !== undefined) apply(cached.int, cached.not, false);
    Promise.all([fetchJson('integration.json', ctrl), fetchJson('notices.json', ctrl)])
      .then(function (r) {
        if (r[0] === undefined && r[1] === undefined) { if (!applied) apply(null, null, true); return; }
        var ri = r[0] === undefined && cached ? cached.int : r[0], rn = r[1] === undefined && cached ? cached.not : r[1];
        try { localStorage.setItem(CACHE, JSON.stringify({ int: ri === undefined ? null : ri, not: rn === undefined ? null : rn, t: Date.now() })); } catch (e) {}
        apply(ri, rn, true);
      })
      .catch(function () { if (!applied) apply(null, null, true); })
      .then(function () { clearTimeout(to); });
  }
  // 공지 하나만 필요한 곳(전용 페이지): load(cb, id) — 없는 공지면 cb(null)
  function load(cb, id) {
    id = id || 'integration';
    loadAll(function (list, cached) {
      var it = list.filter(function (x) { return x.id === id; })[0];
      if (!it && cached) return; // 캐시에 없으면 새로 받은 뒤에 판단
      cb(it ? it.cfg : null, cached);
    });
  }

  // ---------- 홈페이지에 붙이기 ----------
  var cur = null, bannerBox = null, noticeBox = null, popupStarted = false, obs = null, popTimer = 0;
  function popRec() { var all = {}; try { all = JSON.parse(localStorage.getItem(POPKEY) || '{}') || {}; } catch (e) {} return all; }
  function popupDue(cfg) {
    var all = popRec(), rec = all[cfg.id];
    if (!rec && cfg.id === 'integration') { try { rec = JSON.parse(localStorage.getItem(POPKEY_OLD) || 'null') || null; } catch (e) {} } // 예전 기록 이어받기
    rec = rec || {};
    var now = Date.now();
    var f = cfg.popup.frequency;
    if (f === 'always') return true; // '열 때마다'면 예전에 '오늘 하루 보지 않기'를 눌렀어도 매번 띄워요
    if (rec.hideUntil && now < rec.hideUntil && rec.v === cfg.version) return false;
    if (f === 'session') { try { return sessionStorage.getItem('pal_int_ps_' + cfg.id) !== String(cfg.version); } catch (e) { return true; } }
    if (f === 'once') return rec.v !== cfg.version || !rec.seen;
    return rec.v !== cfg.version || !rec.t || now - rec.t > 86400e3;
  }
  // '오늘 하루 보지 않기': 공지(카드·배너)마다 따로, 내용(version)이 바뀌면 다시 보여요
  var HIDEKEY = 'pal_int_hide1';
  function hideRec() { var a = {}; try { a = JSON.parse(localStorage.getItem(HIDEKEY) || '{}') || {}; } catch (e) {} return a; }
  function hiddenToday(cfg) { var r = hideRec()[cfg.id]; return !!(r && r.v === cfg.version && Date.now() < r.until); }
  function hideToday(cfg) { var a = hideRec(); a[cfg.id] = { v: cfg.version, until: Date.now() + 86400e3 }; try { localStorage.setItem(HIDEKEY, JSON.stringify(a)); } catch (e) {} }
  function hideBtn(cfg, node) {
    var b = el('button', 'pi-hide-today', '오늘 하루 보지 않기'); b.type = 'button';
    b.addEventListener('click', function (e) { e.stopPropagation(); hideToday(cfg); node.remove(); });
    return b;
  }
  function remember(cfg, how) {
    var all = popRec(), rec = all[cfg.id] || {};
    if (rec.v !== cfg.version) rec = { v: cfg.version };
    rec.t = Date.now(); rec.seen = true; if (how === 'today') rec.hideUntil = Date.now() + 86400e3;
    all[cfg.id] = rec;
    try { localStorage.setItem(POPKEY, JSON.stringify(all)); sessionStorage.setItem('pal_int_ps_' + cfg.id, String(cfg.version)); } catch (e) {}
  }
  function place() {
    if (!noticeBox) return;
    var host = document.querySelector('#main') || document.querySelector('main');
    if (!host) return;
    var hero = host.querySelector('.hero');
    var promo = host.querySelector(':scope > #promo'); // 모바일 홈: 큰 배너 바로 아래에 공지를 둬요
    var anchor = promo || hero;
    if (noticeBox.parentNode === host && (anchor ? noticeBox.previousElementSibling === anchor : !noticeBox.previousElementSibling)) return;
    var ref = anchor ? anchor.nextSibling : host.firstChild;
    if (ref === noticeBox) return;
    host.insertBefore(noticeBox, ref);
  }
  function clear() {
    if (bannerBox) bannerBox.remove(); if (noticeBox) noticeBox.remove(); bannerBox = noticeBox = null; tickers = [];
    clearTimeout(popTimer);
    var o = document.querySelector('.pal-int-ov'); if (o) o.remove(); document.documentElement.style.overflow = '';
  }
  function mount(list, firstTime) {
    clear(); cur = list;
    var shown = list.filter(function (it) { return visible(it.cfg) && !hiddenToday(it.cfg); });
    var bn = shown.filter(function (it) {
      var bx = ''; try { bx = sessionStorage.getItem('pal_int_bx_' + it.id); } catch (e) {}
      return it.cfg.banner.enabled && bx !== String(it.cfg.version);
    });
    if (bn.length) {
      bannerBox = el('div', 'pal-int-banners'); bn.forEach(function (it) { bannerBox.appendChild(banner(it.cfg, { live: true })); });
      document.body.insertBefore(bannerBox, document.body.firstChild);
    }
    var nt = shown.filter(function (it) { return it.cfg.notice.enabled; });
    if (nt.length) {
      noticeBox = el('div', 'pal-int-notices'); nt.forEach(function (it) { noticeBox.appendChild(notice(it.cfg, { live: true })); }); place();
      var app = document.getElementById('app');
      if (app && !obs && g.MutationObserver) { obs = new MutationObserver(function () { place(); }); obs.observe(app, { childList: true }); }
    }
    if (firstTime && !popupStarted) {
      var queue = shown.filter(function (it) { return it.cfg.popup.enabled && popupDue(it.cfg); }).map(function (it) { return it.id; });
      if (queue.length) { popupStarted = true; next(queue); }
    }
  }
  // 팝업은 공지마다 따로, 하나 닫으면 다음 공지의 팝업이 이어서 떠요
  function next(queue) {
    var id = queue.shift(); if (!id) return;
    var it = (cur || []).filter(function (x) { return x.id === id; })[0];
    if (!it || !visible(it.cfg)) return next(queue);
    popTimer = setTimeout(function () {
      var now = (cur || []).filter(function (x) { return x.id === id; })[0];
      if (!now || !visible(now.cfg)) return next(queue);
      popup(now.cfg, { onClose: function (how) { remember(now.cfg, how); setTimeout(function () { next(queue); }, 350); } }).open();
    }, Math.round(it.cfg.popup.delay * 1000));
  }
  function run() { var first = true, sig = ''; loadAll(function (list) { var n = JSON.stringify(list); if (n === sig) return; sig = n; mount(list, first); first = false; }); }

  g.PalIntegration = { DEFAULTS: DEFAULTS, BBALD: BBALD, PALMATH: PALMATH, NEWLOGO: NEWLOGO, BUILTIN: BUILTIN, blank: blank, validId: validId, compose: compose, loadAll: loadAll, PRESETS: PRESETS, FREQ: FREQ, normalize: normalize, state: state, visible: visible, parseAt: parseAt, toInput: toInput, kst: kst, load: load, parts: parts, build: { banner: banner, notice: notice, popup: popup, cdBox: cdBox, cdChip: cdChip, body: bodyEl, timeline: timeline, css: css } };
  if (!g.PAL_INT_NO_AUTO && g.top === g) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  }
})(window);

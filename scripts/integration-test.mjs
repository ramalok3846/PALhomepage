// 통합 공지(js/integration-notice.js) 계산·검증 테스트: 한국 시간 변환, 카운트다운 대상, 표시 기간, 위험한 값 정리 (npm run test:integration)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const code = fs.readFileSync(path.join(root, 'js/integration-notice.js'), 'utf8');
const win = { PAL_INT_NO_AUTO: true }; win.top = win; win.window = win;
vm.runInNewContext(code, { window: win, document: { readyState: 'complete' }, Date, JSON, Math, String, Number, Array, Object, Promise, setInterval, clearInterval, setTimeout, clearTimeout }, {});
const PI = win.PalIntegration;
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
const KST = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13) - 9, +s.slice(14, 16), +(s.slice(17, 19) || 0));

ok(PI.parseAt('2026-12-01T00:00:00') === Date.UTC(2026, 10, 30, 15, 0, 0), '한국 시간 2026-12-01 0시 = UTC 11/30 15시');
ok(PI.parseAt('2026-12-01T00:00') === PI.parseAt('2026-12-01 00:00:00') && isNaN(PI.parseAt('내일')) && isNaN(PI.parseAt('')), '초·공백 구분 허용, 잘못된 값은 NaN');
ok(PI.kst(PI.parseAt('2026-12-01T00:00:00')) === '2026.12.01(화) 0시', '표시: ' + PI.kst(PI.parseAt('2026-12-01T00:00:00')));
ok(PI.kst(PI.parseAt('2026-12-05T09:30:15')) === '2026.12.05(토) 9시 30분 15초', '분·초 표시: ' + PI.kst(PI.parseAt('2026-12-05T09:30:15')));
ok(PI.toInput(PI.parseAt('2026-12-05T09:30:15')) === '2026-12-05T09:30:15', '입력칸 값 왕복');

const base = PI.normalize(null);
ok(base.link.url === '/integration' && base.link2.url === '/terms' && base.progress.length >= 3 && base.changes.length === 3 && base.faq.length >= 5, '기본값: 전용 페이지 링크, 진행 현황·달라지는 점·질문');
ok(base.progress.some((x) => x.done && /데이터베이스/.test(x.label)), '기본 진행 현황에 데이터베이스 통합 완료');
ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u23F0-\u23F3]/u.test(JSON.stringify(base)), '기본 문구에 이모지 없음');
const legacy = PI.normalize({ link: { label: '개정 약관 확인', url: '/terms' } });
ok(legacy.link.url === '/integration' && legacy.link2.url === '/terms', '예전 기본 링크(개정 약관 확인 → /terms)는 통합 안내 페이지로');
ok(PI.normalize({ link: { label: '약관', url: '/terms' } }).link.url === '/terms' && PI.normalize({ link: { label: '내 링크', url: '/support' } }).link.url === '/support', '직접 바꾼 링크는 그대로');
const moved = PI.normalize({ milestones: [{ label: 'x', at: '2026-12-31T00:00:00' }] });
ok(moved.progress[2].note === '2026.12.31(목) 0시' && moved.body.includes('2026.12.31(목) 0시') && !JSON.stringify(moved).includes('{{') && !JSON.stringify(moved).includes('12.01'), '통합일을 바꾸면 기본 문구의 날짜가 함께 바뀜(자리표시자 {{통합일}})');
const custom = PI.normalize({ faq: [{ q: ' ', a: 'x' }, { q: '질문', a: '답' }], progress: [{ label: '', done: true }, { label: '항목', done: 'yes' }], changes: [{ title: '', desc: 'x' }] });
ok(custom.faq.length === 1 && custom.progress.length === 1 && custom.progress[0].done === false && custom.changes.length === 0, '빈 질문·항목은 제외, done 은 true 일 때만 완료');
ok(base.enabled && base.milestones.length === 1 && base.title.includes('PAL') && base.link.url === '/integration', '저장값이 없으면 기본 통합 안내');
const before = KST('2026-12-30 12:00'), after = KST('2026-12-31 00:00:01');
let s = PI.state(base, before);
ok(s.target && !s.done && s.target.at === PI.parseAt('2026-12-31T00:00:00'), '일정 전에는 카운트다운 대상 = 통합일(12.31)');
s = PI.state(base, after); ok(s.done && !s.target, '일정이 지나면 완료 상태');
ok(PI.visible(base, before) && PI.visible(base, after), '완료 직후에도 표시');
ok(!PI.visible(base, KST('2027-01-08 00:00:00')) && PI.visible(base, KST('2027-01-06 23:00:00')), '완료 후 7일(기본)이 지나면 숨김');
ok(!PI.visible({ ...base, enabled: false }, before), '사용 안 함이면 숨김');
const win2 = PI.normalize({ showFrom: '2026-11-25T00:00:00', showUntil: '2026-11-28T00:00:00' });
ok(!PI.visible(win2, KST('2026-11-24 12:00')) && PI.visible(win2, KST('2026-11-26 12:00')) && !PI.visible(win2, KST('2026-11-29 12:00')), '표시 기간(시작·종료)');
const multi = PI.normalize({ milestones: [{ label: 'B', at: '2026-12-10T00:00:00' }, { label: 'A', at: '2026-12-01T00:00:00' }, { label: 'X', at: 'x' }] });
ok(multi.milestones.length === 2 && multi.milestones[0].label === 'A', '일정은 시간순 정렬, 잘못된 날짜는 제외');
ok(PI.state(multi, KST('2026-12-02 00:00')).target.label === 'B', '다음 일정 자동 선택');
const fixed = PI.normalize({ milestones: multi.milestones, countdown: { target: '1' } });
ok(PI.state(fixed, KST('2026-11-30 00:00')).target.label === 'B', '대상 일정 고정(2번)');
// 위험한 값
const bad = PI.normalize({ title: 'x'.repeat(500), link: { url: 'javascript:alert(1)', label: 'a' }, logo: { src: 'javascript:alert(1)' }, theme: { preset: 'custom', c1: 'red;}', c2: '#12345' }, popup: { frequency: 'weird', delay: 9999 }, countdown: { hideAfterDays: -5 } });
ok(bad.title.length === 120 && bad.link.url === '' && bad.logo.src === '', '제목 길이 제한, javascript: 주소·로고 제거');
ok(bad.theme.c1 === '#0B2A6F', '잘못된 색상 값은 기본(네이비) 색');
ok(PI.normalize({ theme: { preset: 'violet' } }).theme.preset === 'navy' && PI.normalize({ theme: { preset: 'wine' } }).theme.c1 === '#7A2237' && PI.normalize({ theme: { preset: 'custom', c1: '#123456' } }).theme.c1 === '#123456', '예전 화려한 프리셋 이름은 기본 색으로, 차분한 프리셋·직접 고르기는 그대로');
ok(bad.popup.frequency === 'daily' && bad.popup.delay === 30 && bad.countdown.hideAfterDays === 0, '범위 밖 값은 허용 범위로');
ok(PI.normalize({ logo: { src: 'data:image/png;base64,AAAA' } }).logo.src.startsWith('data:image/png') && PI.normalize({ logo: { src: 'data:image/svg+xml;base64,AAAA' } }).logo.src === '', '로고: png·jpeg·webp 데이터만, svg 제외');
ok(PI.normalize({ milestones: Array.from({ length: 20 }, (_, i) => ({ label: 'm', at: '2026-12-' + String(i + 1).padStart(2, '0') + 'T00:00:00' })) }).milestones.length === 8, '일정은 최대 8개');

// ---- 공지가 여러 개: 서로 섞이지 않아요
const bb = PI.normalize(null, 'bbald-open');
ok(bb.id === 'bbald-open' && bb.milestones.length === 1 && bb.milestones[0].at === '2026-11-28T10:00:00', '빨드 AI 기본 공지: 2026-11-28 10:00 정식 오픈');
ok(PI.kst(PI.parseAt(bb.milestones[0].at)) === '2026.11.28(토) 10시' && bb.body.includes('2026.11.28(토) 10시') && !bb.body.includes('{{'), '빨드 AI 문구에 오픈 일시가 들어감: ' + PI.kst(PI.parseAt(bb.milestones[0].at)));
ok(/점검/.test(bb.body) && /보수/.test(bb.body) && /점검|보수/.test(bb.banner.text), '정식 오픈 전 점검·보수 안내');
ok(bb.link.url === '/notice?id=bbald-open' && bb.kicker === '오픈 안내' && bb.theme.preset === 'indigo', '전용 페이지 주소·라벨·색은 통합 안내와 따로');
ok(!/통합/.test(JSON.stringify(bb)), '빨드 AI 공지에 통합 안내 문구가 섞이지 않음');
const T0 = KST('2026-11-26 12:00');
ok(PI.state(bb, T0).target.at === KST('2026-11-28 10:00') && PI.state(base, T0).target.at === KST('2026-12-31 00:00'), '두 공지의 카운트다운이 각자의 일정으로 따로 줄어듦');
ok(PI.visible(bb, KST('2026-11-29 12:00')) && !PI.visible(bb, KST('2026-12-02 12:00')), '빨드 AI: 오픈 후 3일 뒤 자동으로 숨김');
const list = PI.compose({ title: '통합', updatedAt: 1, milestones: [{ label: 'a', at: '2026-12-31T00:00:00' }] }, { 'maint-1130': { title: '점검', name: '점검 안내', updatedAt: 5, createdAt: 5, milestones: [{ label: '점검', at: '2026-11-30T02:00:00' }], countdown: { enabled: true }, banner: { enabled: true, text: '점검' } }, 'bad id': { title: 'x', updatedAt: 1 } });
ok(list.map((x) => x.id).join() === 'integration,bbald-open,palmath-open,new-logo,maint-1130', '목록: 통합 → 빨드 AI → PALMath → 새 로고 → 직접 만든 공지(잘못된 주소는 제외)');
ok(list[4].cfg.milestones.length === 1 && list[0].cfg.milestones.length === 1 && list[0].cfg.milestones[0].at === '2026-12-31T00:00:00', '직접 만든 공지의 일정이 통합 일정에 섞이지 않음');
ok(list[4].cfg.link.url === '/notice?id=maint-1130' && list[4].cfg.popup.enabled === false, '새 공지는 팝업이 꺼진 채로 시작, 전용 페이지 주소 자동');
ok(PI.validId('maint-1130') && !PI.validId('A b') && !PI.validId('x') && !PI.validId('../x'), '공지 주소 검증');
// ---- 새 로고 예고 공지 + 큰 흐르는 배너
const nl = PI.normalize(null, 'new-logo');
ok(nl.id === 'new-logo' && nl.milestones.length === 0 && nl.banner.style === 'marquee' && nl.banner.enabled && nl.popup.enabled && nl.notice.enabled, '새 로고 예고: 기본으로 팝업·큰 배너·공지 카드가 켜짐, 일정 없음');
ok(/확정되면/.test(nl.subtitle + nl.body) && /로고/.test(nl.title) && nl.link.url === '/notice?id=new-logo' && nl.logo.src === '/brand/pal-logo.svg', '새 로고 예고: "확정되면 안내" 문구·전용 페이지·로고 미리보기');
ok(PI.visible(nl, KST('2026-12-20 12:00')) && PI.visible(nl, KST('2027-06-01 12:00')), '새 로고 예고: 일정이 없으면 계속 보임(관리자가 끌 때까지)');
ok(PI.normalize({ banner: { style: 'zzz', speed: 9999 } }, 'bbald-open').banner.style === 'line' && PI.normalize({ banner: { style: 'zzz', speed: 9999 } }, 'bbald-open').banner.speed === 200, '배너 모양·속도: 잘못된 값은 기본/허용 범위로');
ok(PI.normalize({ banner: { style: 'marquee' } }, 'bbald-open').banner.style === 'marquee', '다른 공지도 큰 배너로 바꿀 수 있음');
console.log(fail ? `\n${fail}건 실패` : '\n통합 공지 테스트 모두 통과'); process.exit(fail ? 1 : 0);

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
ok(base.enabled && base.milestones.length === 1 && base.title.includes('PAL') && base.link.url === '/terms', '저장값이 없으면 기본 통합 안내');
const before = KST('2026-11-30 12:00'), after = KST('2026-12-01 00:00:01');
let s = PI.state(base, before);
ok(s.target && !s.done && s.target.at === PI.parseAt('2026-12-01T00:00:00'), '일정 전에는 카운트다운 대상 = 통합일');
s = PI.state(base, after); ok(s.done && !s.target, '일정이 지나면 완료 상태');
ok(PI.visible(base, before) && PI.visible(base, after), '완료 직후에도 표시');
ok(!PI.visible(base, KST('2026-12-09 00:00:00')) && PI.visible(base, KST('2026-12-07 23:00:00')), '완료 후 7일(기본)이 지나면 숨김');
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
ok(bad.theme.c1 === '#6a4be0' && bad.theme.c2 === '#a77bff', '잘못된 색상 값은 기본 색');
ok(bad.popup.frequency === 'daily' && bad.popup.delay === 30 && bad.countdown.hideAfterDays === 0, '범위 밖 값은 허용 범위로');
ok(PI.normalize({ logo: { src: 'data:image/png;base64,AAAA' } }).logo.src.startsWith('data:image/png') && PI.normalize({ logo: { src: 'data:image/svg+xml;base64,AAAA' } }).logo.src === '', '로고: png·jpeg·webp 데이터만, svg 제외');
ok(PI.normalize({ milestones: Array.from({ length: 20 }, (_, i) => ({ label: 'm', at: '2026-12-' + String(i + 1).padStart(2, '0') + 'T00:00:00' })) }).milestones.length === 8, '일정은 최대 8개');
console.log(fail ? `\n${fail}건 실패` : '\n통합 공지 테스트 모두 통과'); process.exit(fail ? 1 : 0);

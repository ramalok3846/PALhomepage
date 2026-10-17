// PAL Design - 기본 템플릿 (저작권 걱정 없는 도형+글자 조합)
// make()는 호출할 때마다 새 id의 요소들을 만들어 {bg, els}를 돌려줍니다.

import { newEl, uid } from './shapes.js';

const shadow = (y = 12, blur = 30, a = 0.14) => ({ x: 0, y, blur, color: `rgba(0,0,0,${a})` });

function T(text, x, y, w, size, o = {}) {
  const lines = String(text).split('\n').length;
  return newEl('text', {
    text, x, y, w, size,
    h: Math.ceil(size * (o.lh || 1.25) * lines),
    font: 'Noto Sans KR', weight: 700, color: '#1f1b2e',
    ...o,
  });
}
const S = (type, x, y, w, h, fill, o = {}) => newEl(type, { x, y, w, h, fill, ...o });
const LINE = (x, y, w, color, sw, o = {}) => newEl('line', { x, y, w, h: 24, stroke: color, strokeW: sw, ...o });

export const TEMPLATES = [
  {
    id: 'quote', name: '감성 인용구', cat: '인스타그램', w: 1080, h: 1080,
    make: () => ({
      bg: { fill: '#f3e8ff', fill2: '#ffe4ec', angle: 135 },
      els: [
        S('ellipse', -140, -140, 460, 460, '#ffffff', { opacity: 0.55 }),
        S('ellipse', 800, 760, 340, 340, '#d8c8ff', { opacity: 0.6 }),
        T('“', 100, 110, 300, 280, { font: 'Playfair Display', weight: 900, color: '#7b5cf0', lh: 1 }),
        T('오늘의 나를 아끼는 일이\n내일의 나를 만든다', 110, 400, 860, 68, { font: 'Gowun Batang', color: '#2a2540', lh: 1.5 }),
        LINE(110, 770, 120, '#7b5cf0', 6),
        T('— 나에게 쓰는 편지', 110, 820, 700, 34, { font: 'Gowun Dodum', weight: 400, color: '#6b6685' }),
      ],
    }),
  },
  {
    id: 'sale', name: '세일 이벤트', cat: '인스타그램', w: 1080, h: 1080,
    make: () => ({
      bg: { fill: '#231942', fill2: '#5e548e', angle: 160 },
      els: [
        S('ellipse', 590, -200, 700, 700, '#ffd166'),
        S('ellipse', -140, 760, 420, 420, '#ff6b8b'),
        T('SPECIAL EVENT', 90, 150, 800, 56, { font: 'Montserrat', weight: 900, color: '#ffd166', ls: 30 }),
        T('SALE', 80, 220, 920, 360, { font: 'Black Han Sans', weight: 400, color: '#ffffff', lh: 1, shadow: shadow(14, 24, 0.35) }),
        T('최대 50% 할인', 90, 620, 900, 110, { font: 'Do Hyeon', weight: 400, color: '#ffd166' }),
        S('round', 90, 800, 440, 120, '#ffd166', { rr: 1 }),
        T('지금 확인하기', 90, 832, 440, 44, { align: 'center', color: '#231942' }),
        T('10.20 – 10.31 · PAL STORE', 90, 960, 800, 32, { font: 'Montserrat', weight: 400, color: '#e9e4ff' }),
      ],
    }),
  },
  {
    id: 'story-memo', name: '오늘의 메모', cat: '스토리', w: 1080, h: 1920,
    make: () => ({
      bg: { fill: '#fff7e6' },
      els: [
        S('round', 340, 110, 400, 90, '#ffd166', { rr: 0.2, opacity: 0.85, rot: -4 }),
        T('오늘의 메모', 90, 250, 900, 200, { font: 'Nanum Pen Script', weight: 400, align: 'center', lh: 1.1 }),
        S('round', 90, 560, 900, 900, '#ffffff', { rr: 0.08, shadow: shadow(14, 34, 0.12) }),
        T('☑ 물 2L 마시기\n☑ 30분 산책\n☐ 책 20쪽 읽기\n☐ 일찍 자기', 170, 650, 740, 78, { font: 'Gaegu', lh: 1.7 }),
        T('✨', 800, 1330, 160, 130, { weight: 400, lh: 1 }),
        T('🌿', 110, 1310, 160, 130, { weight: 400, lh: 1 }),
        T('@pal_design', 90, 1690, 900, 36, { font: 'Montserrat', weight: 700, align: 'center', color: '#b08968', ls: 10 }),
      ],
    }),
  },
  {
    id: 'yt-thumb', name: '유튜브 썸네일', cat: '유튜브', w: 1280, h: 720,
    make: () => ({
      bg: { fill: '#3b6cf6', fill2: '#7b5cf0', angle: 135 },
      els: [
        S('star', 880, 50, 330, 330, '#ffd166', { rot: 14 }),
        T('이거 모르면\n손해!', 70, 110, 900, 190, { font: 'Black Han Sans', weight: 400, color: '#ffffff', stroke: '#1f1b2e', strokeW: 14, lh: 1.05 }),
        S('round', 70, 520, 520, 100, '#ff6b8b', { rr: 0.5 }),
        T('꿀팁 대방출 🔥', 70, 540, 520, 58, { font: 'Do Hyeon', weight: 400, color: '#ffffff', align: 'center' }),
        T('🤯', 900, 410, 300, 230, { weight: 400, lh: 1, align: 'center' }),
      ],
    }),
  },
  {
    id: 'slide-cover', name: '발표 표지', cat: '프레젠테이션', w: 1920, h: 1080,
    make: () => ({
      bg: { fill: '#f6f3ff' },
      els: [
        S('rect', 0, 0, 760, 1080, '#7b5cf0', { fill2: '#a78bfa', angle: 160 }),
        S('ellipse', 420, 640, 600, 600, '#ffffff', { opacity: 0.12 }),
        S('ellipse', -140, -140, 420, 420, '#ffffff', { opacity: 0.14 }),
        T('PRESENTATION', 110, 120, 560, 36, { font: 'Montserrat', weight: 700, color: '#ffffff', ls: 24 }),
        T('2026', 110, 780, 560, 150, { font: 'Montserrat', weight: 900, color: '#ffffff', lh: 1 }),
        T('새로운 아이디어를\n보여주는 방법', 860, 300, 940, 116, { weight: 900, lh: 1.2 }),
        LINE(860, 650, 140, '#7b5cf0', 10),
        T('발표 제목을 입력하세요 · 발표자 이름', 860, 710, 940, 44, { weight: 400, color: '#6b6685' }),
      ],
    }),
  },
  {
    id: 'slide-3col', name: '핵심 3가지 슬라이드', cat: '프레젠테이션', w: 1920, h: 1080,
    make: () => {
      const els = [
        T('핵심 내용 3가지', 120, 100, 1400, 92, { weight: 900 }),
        S('rect', 120, 240, 120, 12, '#7b5cf0'),
      ];
      const cols = [
        ['#f3efff', '#7b5cf0'], ['#ffeef3', '#ff6b8b'], ['#e9f9f3', '#2ed1a0'],
      ];
      cols.forEach(([bg, ac], i) => {
        const x = 120 + i * 580;
        els.push(
          S('round', x, 340, 520, 600, bg, { rr: 0.08 }),
          S('ellipse', x + 40, 380, 110, 110, ac),
          T(String(i + 1), x + 40, 396, 110, 64, { font: 'Montserrat', weight: 900, color: '#ffffff', align: 'center', lh: 1.25 }),
          T(['첫 번째 포인트', '두 번째 포인트', '세 번째 포인트'][i], x + 40, 540, 440, 52),
          T('내용을 자유롭게 입력해 보세요. 문장을 짧고 선명하게 쓰면 전달력이 높아져요.', x + 40, 630, 440, 34, { weight: 400, color: '#4a4560', lh: 1.55 })
        );
      });
      return { bg: { fill: '#ffffff' }, els };
    },
  },
  {
    id: 'birthday', name: '생일 초대장', cat: '문서·포스터', w: 1240, h: 1754,
    make: () => ({
      bg: { fill: '#fff1e6', fill2: '#ffd6e0', angle: 180 },
      els: [
        S('round', 60, 60, 1120, 1634, 'none', { rr: 0.04, stroke: '#ff6b8b', strokeW: 6 }),
        S('ellipse', 130, 140, 200, 250, '#ff6b8b'),
        S('ellipse', 300, 100, 180, 230, '#ffd166'),
        S('ellipse', 900, 120, 210, 260, '#a78bfa'),
        S('ellipse', 1010, 270, 160, 210, '#38bdf8'),
        T("You're Invited", 100, 520, 1040, 110, { font: 'Dancing Script', color: '#ff6b8b', align: 'center' }),
        T('Happy\nBirthday', 100, 650, 1040, 190, { font: 'Pacifico', weight: 400, align: 'center', lh: 1.15, color: '#2a2540' }),
        T('민지의 생일 파티', 100, 1070, 1040, 76, { font: 'Gowun Batang', align: 'center', color: '#2a2540' }),
        T('2026. 11. 14 (토) 오후 3시\n장소 · 연남동 파티룸 2층\nRSVP 010-0000-0000', 100, 1230, 1040, 52, { font: 'Gowun Dodum', weight: 400, align: 'center', lh: 1.7, color: '#5b4a52' }),
        T('🎂', 100, 1500, 1040, 150, { weight: 400, align: 'center', lh: 1.1 }),
      ],
    }),
  },
  {
    id: 'poster-expo', name: '전시 포스터', cat: '문서·포스터', w: 1240, h: 1754,
    make: () => ({
      bg: { fill: '#14121f' },
      els: [
        S('ellipse', 140, 180, 960, 960, '#7b5cf0', { fill2: '#ff6b8b', angle: 135 }),
        S('ring', 300, 340, 640, 640, '#ffffff', { ring: 0.06, opacity: 0.9 }),
        T('EXHIBITION', 60, 1150, 1120, 250, { font: 'Bebas Neue', weight: 400, color: '#ffffff', align: 'center', ls: 4, lh: 1 }),
        T('빛과 색의 순간', 60, 1420, 1120, 96, { font: 'Noto Serif KR', weight: 900, color: '#ffd166', align: 'center' }),
        T('2026.11.01 – 11.30\nPAL 갤러리 · 입장 무료', 60, 1560, 1120, 46, { weight: 400, color: '#cfcbe6', align: 'center', lh: 1.6 }),
      ],
    }),
  },
  {
    id: 'card', name: '명함', cat: '명함·로고', w: 1050, h: 600,
    make: () => ({
      bg: { fill: '#ffffff' },
      els: [
        S('ellipse', 760, -140, 420, 420, '#f3efff'),
        S('rect', 0, 0, 28, 600, '#7b5cf0'),
        T('홍길동', 90, 105, 600, 78, { weight: 900 }),
        T('Pharmaceutical Researcher', 90, 215, 700, 30, { font: 'Montserrat', color: '#7b5cf0', ls: 6 }),
        T('010-0000-0000\nhello@pal.design\nwww.ramalok.kr', 90, 360, 600, 30, { weight: 400, lh: 1.7, color: '#4a4560' }),
        S('ellipse', 830, 410, 130, 130, '#7b5cf0', { fill2: '#a78bfa', angle: 135 }),
        T('P', 830, 425, 130, 84, { font: 'Montserrat', weight: 900, color: '#ffffff', align: 'center', lh: 1.25 }),
      ],
    }),
  },
  {
    id: 'logo', name: '심플 로고', cat: '명함·로고', w: 500, h: 500,
    make: () => ({
      bg: { fill: '#ffffff' },
      els: [
        S('ellipse', 90, 50, 320, 320, '#7b5cf0', { fill2: '#ff6b8b', angle: 135 }),
        T('P', 90, 95, 320, 220, { font: 'Montserrat', weight: 900, color: '#ffffff', align: 'center', lh: 1.25 }),
        T('BRAND NAME', 40, 410, 420, 38, { font: 'Montserrat', color: '#1f1b2e', align: 'center', ls: 20 }),
      ],
    }),
  },
  {
    id: 'notice', name: '미니멀 공지', cat: '인스타그램', w: 1080, h: 1350,
    make: () => ({
      bg: { fill: '#f7f4ec' },
      els: [
        T('NOTICE', 90, 100, 700, 34, { font: 'Montserrat', color: '#7b5cf0', ls: 40 }),
        T('안내사항을\n확인해 주세요', 90, 200, 900, 110, { font: 'Noto Serif KR', weight: 900, lh: 1.25 }),
        LINE(90, 590, 900, '#1f1b2e', 3),
        T('· 운영 시간: 평일 10:00 – 18:00\n· 문의: 카카오톡 채널 @pal\n· 변경 사항은 공지로 알려드려요', 90, 650, 900, 46, { weight: 400, lh: 1.9, color: '#3d3852' }),
        S('round', 90, 1130, 330, 100, '#1f1b2e', { rr: 1 }),
        T('자세히 보기', 90, 1158, 330, 38, { color: '#ffffff', align: 'center' }),
      ],
    }),
  },
];

export function templateDoc(t) {
  const p = t.make();
  return { title: t.name, w: t.w, h: t.h, assets: {}, pages: [{ id: 'p' + uid(6), bg: p.bg, els: p.els }] };
}

export function templateById(id) {
  return TEMPLATES.find((t) => t.id === id);
}

// 포스터 · 디자인 (캔바처럼): 크기 · 학원용 서식 · 왼쪽 요소 패널
import { useRef } from 'react';
import { AC, plain2html, uid } from './lib.js';
import { Icon } from './ui.jsx';

export const PSIZES = [
  { k: 'a4', name: 'A4 세로', note: '전단지 · 포스터 인쇄', w: 794, h: 1123 },
  { k: 'a4l', name: 'A4 가로', note: '안내문 · 게시물', w: 1123, h: 794 },
  { k: 'sq', name: '정사각형', note: '인스타그램 · 블로그', w: 1080, h: 1080 },
  { k: 'pt', name: '세로형 4:5', note: '인스타그램 세로', w: 1080, h: 1350 },
  { k: 'st', name: '스토리 9:16', note: '스토리 · 카카오톡', w: 1080, h: 1920 },
  { k: 'bn', name: '가로 배너', note: '블로그 · 홈페이지 배너', w: 1200, h: 630 },
  { k: 'wd', name: '와이드 16:9', note: '화면 · 모니터 안내', w: 1280, h: 720 },
];
export const sizeName = (z) => { const f = PSIZES.find((x) => x.w === z.w && x.h === z.h); return f ? f.name : `${z.w}×${z.h}`; };

const info = () => { const a = AC(), ac = (a && a.S && a.S.academy) || {}; return { name: ac.name || '우리 학원', phone: ac.phone || '000-0000-0000', address: ac.address || '', subjects: a && a.subjects ? a.subjects() : ['국어', '수학', '영어'] }; };
const tx = (x, y, w, h, text, st) => ({ id: uid(), t: 'text', x, y, w, h, html: plain2html(String(text)), st: Object.assign({ sz: 20, align: 'left', va: 'top', lh: 1.25, color: '222222' }, st) });
const bx = (x, y, w, h, fill, text, st) => ({ id: uid(), t: 'rect', x, y, w, h, html: text ? plain2html(String(text)) : '', st: Object.assign({ fill, sz: 22, align: 'center', va: 'middle', color: 'FFFFFF', lh: 1.25 }, st) });
const ov = (x, y, w, h, fill, text, st) => Object.assign(bx(x, y, w, h, fill, text, st), { t: 'ellipse' });
const ln = (x, y, w, color, lw) => ({ id: uid(), t: 'line', x, y, w, h: 0, st: { line: color, lw: lw || 2 } });
const tb = (x, y, w, h, rows, st) => ({ id: uid(), t: 'table', x, y, w, h, tb: { rows: rows.map((r) => r.map((v) => (typeof v === 'object' ? v : { v: String(v) }))), merges: [], cw: rows[0].map(() => 1), rh: rows.map(() => 1) }, st: Object.assign({ sz: 18, line: 'CCCCCC', lw: 1, color: '222222' }, st) });

/* 서식: A4 세로(794×1123) 기준으로 그리고 크기에 맞게 늘려요 */
export const TEMPLATES = [
  { k: 'recruit', name: '원생 모집', bg: 'FFFFFF', make: (i) => [
    bx(0, 0, 794, 430, '1E3A5F'),
    tx(60, 70, 674, 40, i.name, { sz: 26, b: true, color: 'C9D6E8' }),
    tx(60, 130, 674, 180, '2027학년도\n신입생 모집', { sz: 72, b: true, color: 'FFFFFF', lh: 1.15 }),
    bx(60, 330, 250, 56, 'F2B134', '선착순 마감', { rad: 28, color: '1E3A5F', sz: 24, b: true }),
    tx(60, 470, 674, 40, '모집 과목', { sz: 22, b: true, color: '1E3A5F' }),
    tx(60, 515, 674, 60, i.subjects.join(' · '), { sz: 34, b: true }),
    ln(60, 600, 674, 'D0D7E2', 2),
    tx(60, 630, 674, 260, '소수 정예 수업 (반별 8명 이내)\n매달 학습 리포트 · 학부모 상담\n개인별 오답 관리와 보충 수업\n무료 진단 평가 후 반 배정', { sz: 24, bullet: true, color: '333333', lh: 1.35 }),
    bx(0, 963, 794, 160, 'F2F4F7'),
    tx(60, 990, 674, 50, '상담 문의  ' + i.phone, { sz: 34, b: true, color: '1E3A5F' }),
    tx(60, 1048, 674, 40, i.address, { sz: 20, color: '555555' }),
  ] },
  { k: 'special', name: '방학 특강', bg: 'FFF8EC', make: (i) => [
    tx(60, 70, 674, 40, i.name, { sz: 24, b: true, color: 'C2410C' }),
    tx(60, 120, 674, 180, '겨울방학\n집중 특강', { sz: 76, b: true, color: '1F2937', lh: 1.1 }),
    bx(60, 310, 120, 8, 'F97316'),
    tx(60, 345, 674, 80, '기초를 다지고 다음 학기를 미리 준비하는 4주 과정', { sz: 26, color: '444444' }),
    tb(60, 460, 674, 300, [[{ v: '과정', color: 'FFFFFF' }, { v: '대상', color: 'FFFFFF' }, { v: '요일 · 시간', color: 'FFFFFF' }, { v: '기간', color: 'FFFFFF' }], ['수학 선행', '중1~중3', '월·수·금 16:00', '1/5~1/30'], ['국어 독해', '초5~중2', '화·목 17:00', '1/6~1/29'], ['영어 문법', '중1~중3', '토 10:00', '1/10~1/31']], { head: 'F97316', headB: true, line: 'E5C9A8' }),
    bx(60, 810, 674, 130, 'FFFFFF', '수강 신청 · 문의\n' + i.phone, { rad: 16, line: 'F3D2B3', lw: 2, sz: 30, b: true, color: '1F2937', lh: 1.4 }),
    tx(60, 990, 674, 60, i.address, { sz: 20, color: '666666', align: 'center' }),
  ] },
  { k: 'exam', name: '시험 대비반', bg: '111827', make: (i) => [
    tx(60, 80, 674, 40, i.name, { sz: 24, b: true, color: 'FCD34D' }),
    tx(60, 140, 674, 200, '중간고사 대비\n내신 완성반', { sz: 70, b: true, color: 'FFFFFF', lh: 1.15 }),
    ov(560, 320, 180, 180, 'EF4444', 'D-30', { sz: 48, b: true }),
    tx(60, 540, 674, 300, '학교별 기출 분석과 예상 문제\n주 2회 실전 모의고사\n취약 단원 1:1 클리닉\n시험 직전 주말 총정리', { sz: 28, color: 'E5E7EB', bullet: true, lh: 1.4 }),
    bx(60, 880, 674, 2, '374151'),
    tx(60, 910, 674, 60, '신청  ' + i.phone, { sz: 34, b: true, color: 'FCD34D' }),
    tx(60, 975, 674, 40, i.address, { sz: 20, color: '9CA3AF' }),
  ] },
  { k: 'notice', name: '휴원 · 공지', bg: 'FFFFFF', make: (i) => [
    bx(0, 0, 794, 16, '2F5597'),
    tx(60, 110, 674, 90, '휴원 안내', { sz: 64, b: true, color: '1F1F1F', align: 'center' }),
    tx(60, 215, 674, 40, i.name, { sz: 22, color: '666666', align: 'center' }),
    ln(247, 290, 300, '2F5597', 3),
    tx(80, 340, 634, 220, '학부모님, 안녕하세요.\n아래 기간 동안 학원 정비를 위해 휴원합니다.\n보강 일정은 반별로 따로 안내드리겠습니다.', { sz: 24, align: 'center', lh: 1.6, color: '333333' }),
    bx(120, 600, 554, 150, 'EEF3FB', '휴원 기간\n12월 29일(월) ~ 1월 1일(목)', { rad: 12, sz: 30, b: true, color: '1F3A68', lh: 1.5 }),
    tx(60, 960, 674, 40, '문의  ' + i.phone, { sz: 22, align: 'center', color: '555555' }),
  ] },
  { k: 'pass', name: '합격 축하', bg: '7F1D1D', make: (i) => [
    bx(40, 40, 714, 1043, '', '', { fill: undefined, line: 'E5C07B', lw: 3 }),
    tx(60, 120, 674, 120, '祝 합격', { sz: 96, b: true, color: 'F5D68A', align: 'center' }),
    tx(60, 270, 674, 50, '2027학년도 합격을 진심으로 축하합니다', { sz: 26, color: 'FDE8E8', align: 'center' }),
    tx(100, 380, 594, 420, 'OO고등학교   김OO\nOO고등학교   이OO\nOO과학고   박OO\nOO외국어고   최OO', { sz: 32, b: true, color: 'FFFFFF', align: 'center', lh: 1.7 }),
    tx(60, 900, 674, 60, i.name, { sz: 34, b: true, color: 'F5D68A', align: 'center' }),
    tx(60, 970, 674, 40, i.phone, { sz: 22, color: 'FDE8E8', align: 'center' }),
  ] },
  { k: 'seminar', name: '설명회', bg: 'EEF6F3', make: (i) => [
    tx(60, 80, 674, 40, i.name, { sz: 24, b: true, color: '0F766E' }),
    tx(60, 135, 674, 180, '2027 입시\n학부모 설명회', { sz: 72, b: true, color: '0F2F2A', lh: 1.12 }),
    tx(60, 345, 674, 80, '달라지는 내신 · 수능 제도와 우리 아이 맞춤 학습 전략', { sz: 26, color: '333333' }),
    bx(60, 470, 674, 260, 'FFFFFF', '', { rad: 16 }),
    tx(100, 500, 594, 200, '일시   1월 10일(토) 오후 2시\n장소   학원 3층 세미나실\n대상   초6~고2 학부모\n신청   전화 또는 방문 (선착순 40명)', { sz: 26, color: '1F2937', lh: 1.7 }),
    bx(60, 790, 674, 110, '0F766E', '예약 문의  ' + i.phone, { rad: 14, sz: 32, b: true }),
    tx(60, 940, 674, 40, i.address, { sz: 20, color: '555555', align: 'center' }),
  ] },
  { k: 'class', name: '반 안내 · 시간표', bg: 'FFFFFF', make: (i) => [
    bx(0, 0, 794, 200, '4338CA'),
    tx(60, 60, 674, 90, '수업 시간표', { sz: 60, b: true, color: 'FFFFFF' }),
    tx(60, 145, 674, 40, i.name, { sz: 22, color: 'E0E7FF' }),
    tb(60, 260, 674, 480, [[{ v: '시간', color: 'FFFFFF' }, { v: '월', color: 'FFFFFF' }, { v: '화', color: 'FFFFFF' }, { v: '수', color: 'FFFFFF' }, { v: '목', color: 'FFFFFF' }, { v: '금', color: 'FFFFFF' }], ['15:00', '초등 수학', '', '초등 수학', '', '초등 수학'], ['17:00', '중1 수학', '중2 영어', '중1 수학', '중2 영어', '중1 수학'], ['19:00', '중3 국어', '고1 수학', '중3 국어', '고1 수학', '클리닉'], ['21:00', '고2 수학', '', '고2 수학', '', '']], { head: '4338CA', headB: true, line: 'C7CBE6', sz: 17 }),
    tx(60, 790, 674, 120, '시간표는 반 사정에 따라 바뀔 수 있습니다.\n결석 · 보강 문의는 담임 선생님께 연락해 주세요.', { sz: 20, color: '555555', lh: 1.5 }),
    tx(60, 980, 674, 50, i.phone, { sz: 30, b: true, color: '4338CA', align: 'right' }),
  ] },
  { k: 'blank', name: '빈 디자인', bg: 'FFFFFF', make: () => [] },
];

/** 디자인 요소들을 새 크기에 맞게 늘이고 줄여요 */
export function scaleEls(els, kx, ky) {
  const kf = Math.min(kx, ky); const R = (n) => Math.round(n * 2) / 2;
  return els.map((e) => {
    const o = Object.assign({}, e, { st: Object.assign({}, e.st) });
    if (e.t === 'image') { const w = e.w * kf, h = e.h * kf; o.x = R(e.x * kx + (e.w * kx - w) / 2); o.y = R(e.y * ky + (e.h * ky - h) / 2); o.w = R(w); o.h = R(h); }
    else { o.x = R(e.x * kx); o.y = R(e.y * ky); o.w = R(e.w * kx); o.h = R(e.h * ky); }
    if (o.st.sz) o.st.sz = Math.max(6, Math.round(o.st.sz * kf)); if (o.st.rad) o.st.rad = R(o.st.rad * kf); if (o.st.lw && e.t !== 'table') o.st.lw = Math.max(0.5, R(o.st.lw * kf));
    return o;
  });
}
export function templatePage(k, size) {
  const t = TEMPLATES.find((x) => x.k === k) || TEMPLATES[TEMPLATES.length - 1];
  return { id: uid(), layout: 'poster', bg: t.bg, notes: '', els: scaleEls(t.make(info()).filter((e) => e.t !== 'text' || e.html), size.w / 794, size.h / 1123) };
}
export function posterDeck(k, size) { return { v: 2, kind: 'poster', theme: 'white', size: { w: size.w, h: size.h }, slides: [templatePage(k, size)] }; }

/* ---------- 왼쪽 패널 ---------- */
const SWATCH = ['FFFFFF', 'F2F4F7', 'FFF8EC', 'FDF2F8', 'EEF6F3', 'EEF3FB', 'FEF9C3', '111827', '1E3A5F', '1E2A42', '4338CA', '0F766E', '7F1D1D', 'C2410C', 'F97316', 'F2B134', 'EF4444', '16A34A', '2563EB', '9333EA', '000000'];
const TABS = [['tpl', '서식', 'page'], ['el', '요소', 'rect'], ['text', '텍스트', 'text'], ['photo', '사진', 'image'], ['table', '표', 'table'], ['bg', '배경', 'fill'], ['size', '크기', 'fullscreen']];

export function PosterSide({ tab, setTab, size, bg, onAdd, onImage, onTemplate, onBg, onBgAll, onSize, onSheet, onBlankTable }) {
  const W = size.w, H = size.h, k = Math.min(W / 794, H / 1123), F = (n) => Math.max(8, Math.round(n * k));
  const cx = (w) => Math.round((W - w) / 2), cy = (h) => Math.round((H - h) / 2);
  const imgIn = useRef(null);
  const shape = (t, st, w0, h0) => { const w = Math.round(w0 * k), h = Math.round(h0 * k); return Object.assign(t === 'line' ? ln(cx(w), Math.round(H / 2), w, st.line, st.lw) : (t === 'ellipse' ? ov : bx)(cx(w), cy(h), w, h, st.fill, '', st), t === 'line' ? {} : {}); };
  const text = (txt, sz, st, w0) => { const w = Math.min(W - 40, Math.round((w0 || 600) * k)); const h = Math.round(sz * k * 1.5 * (String(txt).split('\n').length)); return tx(cx(w), cy(h), w, h, txt, Object.assign({ sz: F(sz), align: 'center' }, st)); };
  const panel = {
    tpl: <><p className="pz-hint">서식을 누르면 지금 페이지가 바뀝니다. (실행 취소 Ctrl+Z)</p>
      <div className="pz-tpls">{TEMPLATES.map((t) => <button key={t.k} type="button" className="pz-tpl" onClick={() => onTemplate(t.k)}><TplThumb t={t} /><span>{t.name}</span></button>)}</div></>,
    el: <><h4>도형</h4><div className="pz-grid">
      <button type="button" title="사각형" onClick={() => onAdd(shape('rect', { fill: '2563EB' }, 260, 180))}><i className="pz-sh" style={{ background: '#2563EB' }} /></button>
      <button type="button" title="둥근 사각형" onClick={() => onAdd(shape('rect', { fill: 'F97316', rad: Math.round(24 * k) }, 260, 180))}><i className="pz-sh" style={{ background: '#F97316', borderRadius: 10 }} /></button>
      <button type="button" title="원" onClick={() => onAdd(shape('ellipse', { fill: 'EF4444' }, 200, 200))}><i className="pz-sh" style={{ background: '#EF4444', borderRadius: '50%', width: 40 }} /></button>
      <button type="button" title="테두리 상자" onClick={() => onAdd(shape('rect', { line: '1E3A5F', lw: 3, rad: Math.round(12 * k) }, 320, 200))}><i className="pz-sh" style={{ border: '3px solid #1E3A5F', borderRadius: 6 }} /></button>
      <button type="button" title="띠 (가로 전체)" onClick={() => onAdd(Object.assign(bx(0, Math.round(H * 0.4), W, Math.round(120 * k), '1E3A5F')))}><i className="pz-sh" style={{ background: '#1E3A5F', height: 14, width: 52 }} /></button>
      <button type="button" title="선" onClick={() => onAdd(shape('line', { line: '222222', lw: 3 }, 400, 0))}><i className="pz-sh" style={{ height: 3, background: '#222', width: 48 }} /></button>
      <button type="button" title="배지" onClick={() => onAdd(Object.assign(ov(cx(Math.round(180 * k)), cy(Math.round(180 * k)), Math.round(180 * k), Math.round(180 * k), 'EF4444', 'D-30', { sz: F(44), b: true })))}><i className="pz-sh" style={{ background: '#EF4444', borderRadius: '50%', width: 40, color: '#fff', fontSize: 11, fontStyle: 'normal', fontWeight: 700, lineHeight: '40px' }}>D-30</i></button>
      <button type="button" title="버튼 모양 글" onClick={() => onAdd(bx(cx(Math.round(300 * k)), cy(Math.round(64 * k)), Math.round(300 * k), Math.round(64 * k), 'F2B134', '선착순 모집', { rad: Math.round(32 * k), sz: F(26), b: true, color: '1E3A5F' }))}><i className="pz-sh" style={{ background: '#F2B134', borderRadius: 14, height: 22, width: 52 }} /></button>
    </div>
    <h4>스티커 · 기호</h4><div className="pz-grid stk">{['★', '✔', '♥', '☎', '✎', '◆', '▶', '①', '②', '③', '!', '?'].map((c) => <button key={c} type="button" onClick={() => onAdd(text(c, 90, { color: 'F59E0B', b: true }, 160))}>{c}</button>)}</div></>,
    text: <><button type="button" className="pz-txt h1" onClick={() => onAdd(text('제목을 입력하세요', 64, { b: true, color: '111111' }))}>제목 추가</button>
      <button type="button" className="pz-txt h2" onClick={() => onAdd(text('부제목을 입력하세요', 34, { b: true, color: '333333' }))}>부제목 추가</button>
      <button type="button" className="pz-txt p" onClick={() => onAdd(text('본문 내용을 입력하세요', 22, { color: '333333', align: 'left' }))}>본문 추가</button>
      <h4>조합</h4>
      <button type="button" className="pz-combo" onClick={() => onAdd(text('상담 문의  ' + info().phone, 34, { b: true, color: '1E3A5F' }, 700))}><b>상담 문의</b> {info().phone}</button>
      <button type="button" className="pz-combo" onClick={() => onAdd(text(info().name, 30, { b: true, color: '111111' }, 600))}><b>{info().name}</b></button>
      <button type="button" className="pz-combo" onClick={() => onAdd(text('소수 정예 수업\n매달 학습 리포트\n1:1 오답 클리닉', 24, { bullet: true, align: 'left', color: '333333', lh: 1.4 }, 600))}>• 글머리 목록</button>
      <button type="button" className="pz-combo" onClick={() => onAdd(text(info().subjects.join(' · '), 32, { b: true, color: '1E3A5F' }, 700))}>과목: {info().subjects.join(' · ')}</button></>,
    photo: <><button type="button" className="btn-pz" onClick={() => imgIn.current && imgIn.current.click()}><Icon n="image" size={16} /> 사진 올리기</button>
      <p className="pz-hint">사진 파일을 끌어다 놓거나 Ctrl+V 로 붙여 넣어도 됩니다.<br />사진을 고른 뒤 [홈] 탭에서 크기 · 순서를 바꿀 수 있습니다.</p>
      <input ref={imgIn} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={(e) => { onImage(e.target.files[0]); e.target.value = ''; }} /></>,
    table: <><button type="button" className="btn-pz" onClick={onSheet}><Icon n="excel" size={16} /> 엑셀(시간표 · 표)에서 가져오기</button>
      <button type="button" className="btn-pz ghost" onClick={onBlankTable}><Icon n="table" size={16} /> 빈 표 넣기 (3×4)</button>
      <p className="pz-hint">저장해 둔 표 문서의 범위를 골라 넣습니다. 표를 두 번 누르면 칸 내용을 고칠 수 있습니다.<br />엑셀 · 한셀에서 복사한 칸을 Ctrl+V 하면 표로 들어갑니다.</p></>,
    bg: <><h4>배경 색</h4><div className="pz-sw">{SWATCH.map((c) => <button key={c} type="button" title={'#' + c} className={bg === c ? 'on' : ''} style={{ background: '#' + c }} onClick={() => onBg(c)} />)}<label className="pz-pick" title="다른 색"><input type="color" value={'#' + (bg || 'FFFFFF')} onChange={(e) => onBg(e.target.value.slice(1).toUpperCase())} /></label></div>
      <button type="button" className="btn-pz ghost" onClick={onBgAll}>모든 페이지에 같은 배경</button></>,
    size: <><p className="pz-hint">지금 크기: <b>{sizeName(size)}</b> ({W}×{H})<br />크기를 바꾸면 내용도 함께 맞춰집니다.</p>
      <div className="pz-sizes">{PSIZES.map((z) => <button key={z.k} type="button" className={z.w === W && z.h === H ? 'on' : ''} onClick={() => onSize(z)}><i style={{ aspectRatio: z.w + '/' + z.h }} /><b>{z.name}</b><span>{z.note}</span></button>)}</div></>,
  };
  return <div className="pz-side">
    <nav className="pz-tabs">{TABS.map(([id, l, ic]) => <button key={id} type="button" className={tab === id ? 'on' : ''} onClick={() => setTab(tab === id ? null : id)}><Icon n={ic} size={18} /><span>{l}</span></button>)}</nav>
    {tab && <div className="pz-panel">{panel[tab]}</div>}
  </div>;
}
function TplThumb({ t }) {
  // 서식 미리보기: 큰 글 두세 줄과 색 블록만 간단히
  const els = t.make(info()); const k = 96 / 794;
  return <div className="pz-tth" style={{ background: '#' + t.bg }}>{els.filter((e) => e.t !== 'line').slice(0, 12).map((e) => {
    const st = e.st || {}; const s = { left: e.x * k, top: e.y * k, width: e.w * k, height: e.h * k };
    if (e.t === 'text') return <i key={e.id} style={Object.assign(s, { color: '#' + (st.color || '222'), fontSize: Math.max(3, (st.sz || 20) * k), fontWeight: st.b ? 700 : 400, textAlign: st.align || 'left', lineHeight: 1.15 })} dangerouslySetInnerHTML={{ __html: e.html }} />;
    if (e.t === 'table') return <i key={e.id} style={Object.assign(s, { background: 'repeating-linear-gradient(#0000 0 6px,#bbb 6px 7px),#fff', borderTop: '6px solid #' + (st.head || '999') })} />;
    return <i key={e.id} style={Object.assign(s, { background: st.fill ? '#' + st.fill : 'transparent', border: st.line ? '1px solid #' + st.line : 0, borderRadius: e.t === 'ellipse' ? '50%' : (st.rad || 0) * k, color: '#' + (st.color || 'fff'), fontSize: Math.max(3, (st.sz || 20) * k), display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 })} dangerouslySetInnerHTML={{ __html: e.html || '' }} />;
  })}</div>;
}

// PAL Design - 다운로드 옵션 창 (에디터/공유 보기 공용)

import { h, modal, toast, downloadBlob } from './ui.js';
import { exportDesign } from './export.js';

export function showExportModal(doc, currentPage = 0) {
  const st = { format: 'png', scale: 1, pages: doc.pages.length > 1 ? 'all' : 0, transparent: false };
  const body = h('div', {});

  const sizeText = () => `${Math.round(doc.w * st.scale)} × ${Math.round(doc.h * st.scale)} px`;
  const info = h('p', { class: 'hint' });
  const transparentRow = h('label', { class: 'chk' }, h('input', { type: 'checkbox', onchange: (e) => (st.transparent = e.target.checked) }), '배경을 투명하게 (PNG만)');

  function group(label, items, key, fmt) {
    const wrap = h('div', { class: 'opt-grid' });
    const draw = () => {
      wrap.innerHTML = '';
      items.forEach((it) => {
        wrap.appendChild(
          h('button', {
            type: 'button',
            class: 'opt' + (st[key] === it.v ? ' on' : ''),
            onclick: () => {
              st[key] = it.v;
              draw();
              refresh();
            },
          }, it.t, it.s ? h('small', {}, it.s) : null)
        );
      });
    };
    draw();
    return [h('label', { class: 'label' }, label), wrap];
  }

  function refresh() {
    info.textContent = `출력 크기: ${sizeText()}${st.format === 'pdf' ? ' (PDF는 페이지마다 이미지로 담겨요)' : ''}`;
    transparentRow.style.display = st.format === 'png' ? '' : 'none';
  }

  body.append(
    ...group('파일 형식', [
      { v: 'png', t: 'PNG', s: '선명 · 투명 배경 가능' },
      { v: 'jpg', t: 'JPG', s: '용량 작음' },
      { v: 'pdf', t: 'PDF', s: '인쇄 · 문서용' },
    ], 'format'),
    ...group('크기 배율', [
      { v: 1, t: '1x', s: '원본 크기' },
      { v: 2, t: '2x', s: '고해상도' },
      { v: 3, t: '3x', s: '아주 크게' },
    ], 'scale')
  );
  if (doc.pages.length > 1) {
    body.append(...group('페이지', [
      { v: 'all', t: `전체 ${doc.pages.length}페이지`, s: 'PNG/JPG는 ZIP으로' },
      { v: currentPage, t: `현재 페이지 (${currentPage + 1})` },
    ], 'pages'));
  }
  body.append(transparentRow, info);
  refresh();

  modal({
    title: '다운로드',
    body,
    width: 480,
    actions: [
      { label: '닫기', kind: 'ghost' },
      {
        label: '다운로드',
        kind: 'primary',
        close: false,
        onClick: async (btn) => {
          btn.disabled = true;
          const orig = btn.textContent;
          try {
            const { blob, filename } = await exportDesign(doc, st, (i, n) => (btn.textContent = `만드는 중… ${i + 1}/${n}`));
            downloadBlob(blob, filename);
            toast('다운로드를 시작했어요', 'ok');
            document.querySelector('.modal-overlay')?.remove();
          } catch (e) {
            console.error(e);
            toast('내보내기에 실패했어요. 배율을 낮춰서 다시 시도해 주세요.', 'error', 4000);
            btn.disabled = false;
            btn.textContent = orig;
          }
          return false;
        },
      },
    ],
  });
}

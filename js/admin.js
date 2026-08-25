// ============================================================
// PAL 관리자 페이지 로직
// ============================================================

// ---------- 섹션 타입별 입력 필드 스키마 ----------
const SECTION_LABELS = {
  hero: '히어로(첫 화면)', about: '소개', notice: '소식/공지',
  tests: '테스트/서비스 목록', gallery: '갤러리', contact: '문의', custom: '자유 텍스트'
};

const FIELD_SCHEMAS = {
  hero: [
    { key: 'badge', label: '뱃지 문구 (예: 리뉴얼 오픈)', type: 'text' },
    { key: 'titleTop', label: '제목 첫 줄', type: 'text' },
    { key: 'titleHighlight', label: '제목 둘째 줄 (강조, 그라데이션)', type: 'text' },
    { key: 'subtitle', label: '부제', type: 'textarea' },
    { key: 'primaryLabel', label: '메인 버튼 텍스트', type: 'text' },
    { key: 'primaryUrl', label: '메인 버튼 링크', type: 'text' },
    { key: 'secondaryLabel', label: '보조 버튼 텍스트', type: 'text' },
    { key: 'secondaryUrl', label: '보조 버튼 링크', type: 'text' },
  ],
  about: [
    { key: 'eyebrow', label: '작은 라벨', type: 'text' },
    { key: 'title', label: '제목', type: 'text' },
    { key: 'desc', label: '설명', type: 'textarea' },
    { key: 'cards', label: '카드 목록', type: 'repeat', itemFields: [
      { key: 'icon', label: '아이콘(이모지)' }, { key: 'title', label: '제목' }, { key: 'desc', label: '설명', type: 'textarea' },
    ]},
  ],
  notice: [
    { key: 'eyebrow', label: '작은 라벨', type: 'text' },
    { key: 'title', label: '제목', type: 'text' },
    { key: 'items', label: '공지 목록', type: 'repeat', itemFields: [
      { key: 'title', label: '공지 제목' }, { key: 'date', label: '날짜' },
    ]},
  ],
  tests: [
    { key: 'eyebrow', label: '작은 라벨', type: 'text' },
    { key: 'title', label: '제목', type: 'text' },
    { key: 'desc', label: '설명', type: 'textarea' },
    { key: 'items', label: '테스트/서비스 목록', type: 'repeat', itemFields: [
      { key: 'icon', label: '아이콘(이모지)' }, { key: 'title', label: '이름' },
      { key: 'desc', label: '설명', type: 'textarea' }, { key: 'url', label: '연결 링크' },
    ]},
  ],
  gallery: [
    { key: 'eyebrow', label: '작은 라벨', type: 'text' },
    { key: 'title', label: '제목', type: 'text' },
    { key: 'items', label: '사진 목록', type: 'repeat', itemFields: [
      { key: 'url', label: '이미지 URL' }, { key: 'alt', label: '설명(대체 텍스트)' },
    ]},
  ],
  contact: [
    { key: 'eyebrow', label: '작은 라벨', type: 'text' },
    { key: 'title', label: '제목', type: 'text' },
    { key: 'heading', label: '문구 제목', type: 'text' },
    { key: 'desc', label: '설명', type: 'textarea' },
    { key: 'email', label: '이메일' }, { key: 'phone', label: '전화번호' }, { key: 'address', label: '주소' },
    { key: 'buttonLabel', label: '버튼 텍스트' }, { key: 'buttonUrl', label: '버튼 링크' },
  ],
  custom: [
    { key: 'title', label: '제목', type: 'text' },
    { key: 'body', label: '본문', type: 'textarea' },
  ],
};

let sectionsData = {};
let activeSectionId = null;

// ============================================================
// 로그인 게이트
// ============================================================
const gate = document.getElementById('gate');
const gateError = document.getElementById('gate-error');
const adminApp = document.getElementById('admin-app');
const gateLoginBtn = document.getElementById('gate-login-btn');
const adminUserImg = document.getElementById('admin-user-img');
const adminUserName = document.getElementById('admin-user-name');
const logoutLink = document.getElementById('logout-link');

gateLoginBtn.addEventListener('click', () => {
  gateError.textContent = '';
  auth.signInWithPopup(googleProvider).catch((err) => {
    console.error(err);
    gateError.textContent = '로그인에 실패했어요: ' + err.message;
  });
});

logoutLink.addEventListener('click', () => auth.signOut());

auth.onAuthStateChanged(async (user) => {
  if (!user) {
    gate.style.display = 'flex';
    adminApp.classList.remove('is-visible');
    return;
  }
  try {
    const snap = await db.ref('admins/' + user.uid).once('value');
    if (snap.val() === true) {
      gate.style.display = 'none';
      adminApp.classList.add('is-visible');
      adminUserImg.src = user.photoURL || '';
      adminUserName.textContent = user.displayName || user.email;
      initAdmin();
    } else {
      gateError.innerHTML =
        `권한이 없는 계정이에요.<br>Firebase 콘솔의 <b>/admins/${user.uid}</b> 값을 <b>true</b>로 등록해주세요.`;
      auth.signOut();
    }
  } catch (e) {
    gateError.textContent = '권한 확인 중 오류가 발생했어요: ' + e.message;
  }
});

// ============================================================
// 초기화 (로그인 성공 후 1회)
// ============================================================
let initialized = false;
function initAdmin() {
  if (initialized) return;
  initialized = true;

  db.ref('sections').on('value', (snap) => {
    sectionsData = snap.val() || {};
    renderSidebarList();
    renderPreview();
  });

  db.ref('settings').on('value', (snap) => {
    const s = snap.val() || {};
    document.getElementById('setting-site-title').value = s.siteTitle || 'PAL';
    const popup = s.openingPopup || {};
    document.getElementById('popup-enabled').checked = !!popup.enabled;
    document.getElementById('popup-emoji').value = popup.emoji || '🎉';
    document.getElementById('popup-title').value = popup.title || '';
    document.getElementById('popup-message').value = popup.message || '';
    document.getElementById('popup-btn-label').value = popup.buttonLabel || '';
    document.getElementById('popup-btn-url').value = popup.buttonUrl || '';
  });

  document.getElementById('save-settings-btn').addEventListener('click', saveSettings);
  document.getElementById('add-section-btn').addEventListener('click', () => {
    const type = document.getElementById('add-section-type').value;
    addSection(type);
  });
}

// ============================================================
// 사이드바 섹션 목록
// ============================================================
function sortedSections() {
  return Object.entries(sectionsData)
    .map(([id, s]) => ({ id, ...s }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function sectionSummaryTitle(s) {
  const d = s.data || {};
  return d.title || d.titleTop || d.heading || SECTION_LABELS[s.type] || s.type;
}

function renderSidebarList() {
  const list = document.getElementById('section-list');
  const rows = sortedSections();
  if (rows.length === 0) {
    list.innerHTML = `<div class="save-hint">아직 섹션이 없어요. 아래에서 추가해보세요.</div>`;
    return;
  }
  list.innerHTML = rows.map((s, idx) => `
    <div class="section-row ${s.id === activeSectionId ? 'is-active' : ''} ${s.visible === false ? 'is-hidden' : ''}" data-id="${s.id}">
      <span class="drag-handle">⠿</span>
      <div class="row-main">
        <span class="row-type">${SECTION_LABELS[s.type] || s.type}</span>
        <div class="row-title">${escapeHtml(sectionSummaryTitle(s))}</div>
      </div>
      <div class="row-actions">
        <button data-action="up" title="위로" ${idx === 0 ? 'disabled' : ''}>↑</button>
        <button data-action="down" title="아래로" ${idx === rows.length - 1 ? 'disabled' : ''}>↓</button>
        <button data-action="toggle" title="숨기기/보이기">${s.visible === false ? '🙈' : '👁'}</button>
        <button data-action="edit" title="편집">✏️</button>
        <button data-action="delete" title="삭제">🗑</button>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.section-row').forEach(row => {
    const id = row.dataset.id;
    row.addEventListener('click', (e) => {
      const action = e.target.closest('button')?.dataset.action;
      if (!action) { openEditModal(id); return; }
      e.stopPropagation();
      if (action === 'up') moveSection(id, -1);
      if (action === 'down') moveSection(id, 1);
      if (action === 'toggle') toggleVisibility(id);
      if (action === 'edit') openEditModal(id);
      if (action === 'delete') deleteSection(id);
    });
  });
}

// ============================================================
// 미리보기 (클릭해서 편집)
// ============================================================
function renderPreview() {
  const container = document.getElementById('preview-sections');
  renderAllSections(sectionsData, container, { editable: true });

  container.querySelectorAll('[data-section-id]').forEach(el => {
    const tag = document.createElement('span');
    tag.className = 'preview-edit-tag';
    tag.textContent = '탭해서 편집 ✏️';
    el.appendChild(tag);
    el.addEventListener('click', () => openEditModal(el.dataset.sectionId));
  });
}

// ============================================================
// 섹션 추가 / 이동 / 표시토글 / 삭제
// ============================================================
function addSection(type) {
  const rows = sortedSections();
  const maxOrder = rows.length ? Math.max(...rows.map(r => r.order ?? 0)) : -1;
  const newRef = db.ref('sections').push();
  newRef.set({
    type,
    order: maxOrder + 1,
    visible: true,
    data: defaultDataFor(type),
  }).then(() => {
    showToast('섹션이 추가됐어요');
    openEditModal(newRef.key);
  });
}

function defaultDataFor(type) {
  if (type === 'hero') return { badge: '오픈 기념', titleTop: '새로워진', titleHighlight: 'PAL을 만나보세요', subtitle: '', primaryLabel: '시작하기', primaryUrl: '#' };
  if (type === 'custom') return { title: '', body: '' };
  return { title: '' };
}

function moveSection(id, dir) {
  const rows = sortedSections();
  const idx = rows.findIndex(r => r.id === id);
  const swapIdx = idx + dir;
  if (swapIdx < 0 || swapIdx >= rows.length) return;
  const a = rows[idx], b = rows[swapIdx];
  const updates = {};
  updates[`sections/${a.id}/order`] = b.order ?? swapIdx;
  updates[`sections/${b.id}/order`] = a.order ?? idx;
  db.ref().update(updates);
}

function toggleVisibility(id) {
  const cur = sectionsData[id]?.visible !== false;
  db.ref(`sections/${id}/visible`).set(!cur);
}

function deleteSection(id) {
  if (!confirm('이 섹션을 삭제할까요? 되돌릴 수 없어요.')) return;
  db.ref(`sections/${id}`).remove().then(() => showToast('삭제됐어요'));
  if (activeSectionId === id) closeModal();
}

// ============================================================
// 편집 모달 (스키마 기반 자동 폼 생성)
// ============================================================
const modalOverlay = document.getElementById('modal-overlay');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');

function openEditModal(id) {
  const section = sectionsData[id];
  if (!section) return;
  activeSectionId = id;
  renderSidebarList();

  modalTitle.textContent = (SECTION_LABELS[section.type] || section.type) + ' 편집';
  modalBody.innerHTML = '';
  const schema = FIELD_SCHEMAS[section.type] || [];
  const data = JSON.parse(JSON.stringify(section.data || {}));

  schema.forEach(field => modalBody.appendChild(buildField(field, data)));

  modalOverlay.classList.add('is-open');
  modalOverlay.dataset.currentData = JSON.stringify(data);
}

function buildField(field, data) {
  const wrap = document.createElement('div');
  wrap.className = 'field';

  if (field.type === 'repeat') {
    const label = document.createElement('label');
    label.textContent = field.label;
    wrap.appendChild(label);

    const listWrap = document.createElement('div');
    listWrap.dataset.repeatKey = field.key;
    if (!Array.isArray(data[field.key])) data[field.key] = [];

    const renderItems = () => {
      listWrap.innerHTML = '';
      data[field.key].forEach((item, i) => {
        const itemBox = document.createElement('div');
        itemBox.className = 'repeat-item';
        const removeBtn = document.createElement('button');
        removeBtn.className = 'remove-item';
        removeBtn.textContent = '✕';
        removeBtn.addEventListener('click', () => { data[field.key].splice(i, 1); renderItems(); });
        itemBox.appendChild(removeBtn);

        field.itemFields.forEach(sub => {
          const subWrap = document.createElement('div');
          subWrap.className = 'field';
          const subLabel = document.createElement('label');
          subLabel.textContent = sub.label;
          const input = sub.type === 'textarea' ? document.createElement('textarea') : document.createElement('input');
          if (sub.type === 'textarea') input.rows = 2;
          input.value = item[sub.key] || '';
          input.addEventListener('input', () => { item[sub.key] = input.value; });
          subWrap.appendChild(subLabel);
          subWrap.appendChild(input);
          itemBox.appendChild(subWrap);
        });
        listWrap.appendChild(itemBox);
      });
    };
    renderItems();
    wrap.appendChild(listWrap);

    const addBtn = document.createElement('button');
    addBtn.className = 'btn btn-ghost btn-sm';
    addBtn.textContent = '+ 항목 추가';
    addBtn.addEventListener('click', () => {
      const blank = {};
      field.itemFields.forEach(f => blank[f.key] = '');
      data[field.key].push(blank);
      renderItems();
    });
    wrap.appendChild(addBtn);
    return wrap;
  }

  const label = document.createElement('label');
  label.textContent = field.label;
  const input = field.type === 'textarea' ? document.createElement('textarea') : document.createElement('input');
  if (field.type === 'textarea') input.rows = 3;
  input.value = data[field.key] || '';
  input.addEventListener('input', () => { data[field.key] = input.value; });
  wrap.appendChild(label);
  wrap.appendChild(input);
  return wrap;
}

document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('modal-cancel').addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });

function closeModal() {
  modalOverlay.classList.remove('is-open');
  activeSectionId = null;
  renderSidebarList();
}

document.getElementById('modal-save').addEventListener('click', () => {
  if (!activeSectionId) return;
  const data = JSON.parse(modalOverlay.dataset.currentData || '{}');
  db.ref(`sections/${activeSectionId}/data`).set(data).then(() => {
    showToast('저장됐어요');
    closeModal();
  });
});

// ============================================================
// 전역 설정 저장
// ============================================================
function saveSettings() {
  const payload = {
    siteTitle: document.getElementById('setting-site-title').value,
    openingPopup: {
      enabled: document.getElementById('popup-enabled').checked,
      emoji: document.getElementById('popup-emoji').value,
      title: document.getElementById('popup-title').value,
      message: document.getElementById('popup-message').value,
      buttonLabel: document.getElementById('popup-btn-label').value,
      buttonUrl: document.getElementById('popup-btn-url').value,
    },
  };
  db.ref('settings').update(payload).then(() => showToast('설정이 저장됐어요'));
}

// ============================================================
// 토스트
// ============================================================
function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('is-visible');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove('is-visible'), 2200);
}

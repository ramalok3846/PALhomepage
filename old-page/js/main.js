// ============================================================
// PAL 메인 홈페이지 로직
// ============================================================

const sectionsRoot = document.getElementById('sections-root');

// ---------- 섹션 실시간 로드 ----------
db.ref('sections').on('value', (snap) => {
  renderAllSections(snap.val(), sectionsRoot);
});

// ---------- 사이트 타이틀 실시간 반영 ----------
db.ref('settings/siteTitle').on('value', (snap) => {
  const title = snap.val();
  if (title) document.title = title;
});

// ============================================================
// 구글 로그인
// ============================================================
const loginBtn = document.getElementById('login-btn');
const userChip = document.getElementById('user-chip');
const userAvatar = document.getElementById('user-avatar');
const userName = document.getElementById('user-name');
const logoutBtn = document.getElementById('logout-btn');

loginBtn?.addEventListener('click', () => {
  auth.signInWithPopup(googleProvider).catch((err) => {
    console.error('로그인 실패:', err);
    alert('로그인에 실패했어요. 잠시 후 다시 시도해주세요.');
  });
});

logoutBtn?.addEventListener('click', () => auth.signOut());

auth.onAuthStateChanged((user) => {
  if (user) {
    loginBtn.style.display = 'none';
    userChip.style.display = 'flex';
    userAvatar.src = user.photoURL || '';
    userName.textContent = user.displayName || user.email;
  } else {
    loginBtn.style.display = 'inline-flex';
    userChip.style.display = 'none';
  }
});

// ============================================================
// 모바일 메뉴
// ============================================================
const hamburger = document.getElementById('hamburger');
const navLinks = document.getElementById('nav-links');
hamburger?.addEventListener('click', () => {
  navLinks.classList.toggle('is-open');
});

// ============================================================
// 오픈 기념 팝업
// ============================================================
const POPUP_STORAGE_KEY = 'pal_popup_dismissed_date';

db.ref('settings/openingPopup').once('value', (snap) => {
  const popup = snap.val();
  if (!popup || !popup.enabled) return;

  const dismissedDate = localStorage.getItem(POPUP_STORAGE_KEY);
  const today = new Date().toISOString().slice(0, 10);
  if (dismissedDate === today) return;

  showPopup(popup);
});

function showPopup(popup) {
  const overlay = document.createElement('div');
  overlay.className = 'popup-overlay';
  overlay.innerHTML = `
    <div class="popup-card" role="dialog" aria-modal="true" aria-labelledby="popup-title">
      <button class="popup-close-x" aria-label="닫기" id="popup-close-x">✕</button>
      <div class="popup-emoji">${escapeHtml(popup.emoji || '🎉')}</div>
      <h2 id="popup-title">${escapeHtml(popup.title || 'PAL 홈페이지 오픈!')}</h2>
      <p>${escapeHtml(popup.message || '새로워진 PAL 홈페이지를 만나보세요.')}</p>
      <div class="popup-actions">
        ${popup.buttonLabel ? `<a class="btn btn-primary" href="${escapeHtml(popup.buttonUrl || '#')}">${escapeHtml(popup.buttonLabel)}</a>` : ''}
        <button class="popup-dismiss-today" id="popup-dismiss-today">오늘 하루 보지 않기</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('is-open'));

  const close = () => {
    overlay.classList.remove('is-open');
    setTimeout(() => overlay.remove(), 300);
  };

  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('#popup-close-x').addEventListener('click', close);
  overlay.querySelector('#popup-dismiss-today').addEventListener('click', () => {
    localStorage.setItem(POPUP_STORAGE_KEY, new Date().toISOString().slice(0, 10));
    close();
  });
}

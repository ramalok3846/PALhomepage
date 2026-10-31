// ============================================================
// 섹션 렌더러
// Firebase RTDB의 /sections 데이터를 실제 HTML로 그려줍니다.
// 관리자 페이지(admin-site)의 미리보기에서도 동일한 파일을 사용합니다.
// ============================================================

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

// 섹션 하나를 HTML 문자열로 변환
function renderSection(section) {
  const d = section.data || {};
  const wrap = (inner, extraClass = '') =>
    `<section class="section ${extraClass}" data-section-id="${section.id}" data-section-type="${section.type}">
       <div class="section-inner">${inner}</div>
     </section>`;

  switch (section.type) {
    case 'hero':
      return `<section class="hero" data-section-id="${section.id}" data-section-type="hero">
        <div class="section-inner">
          ${d.badge ? `<span class="hero-badge">🎉 ${escapeHtml(d.badge)}</span>` : ''}
          <h1>${escapeHtml(d.titleTop || '')}<br><span class="gradient-text">${escapeHtml(d.titleHighlight || '')}</span></h1>
          <p>${escapeHtml(d.subtitle || '')}</p>
          <div class="hero-actions">
            ${d.primaryLabel ? `<a class="btn btn-primary" href="${escapeHtml(d.primaryUrl || '#')}">${escapeHtml(d.primaryLabel)}</a>` : ''}
            ${d.secondaryLabel ? `<a class="btn btn-ghost" href="${escapeHtml(d.secondaryUrl || '#')}">${escapeHtml(d.secondaryLabel)}</a>` : ''}
          </div>
        </div>
      </section>`;

    case 'about': {
      const cards = (d.cards || []).map(c => `
        <div class="about-card">
          <div class="icon">${escapeHtml(c.icon || '✨')}</div>
          <h3>${escapeHtml(c.title || '')}</h3>
          <p>${escapeHtml(c.desc || '')}</p>
        </div>`).join('');
      return wrap(`
        ${d.eyebrow ? `<span class="eyebrow">${escapeHtml(d.eyebrow)}</span>` : ''}
        <h2 class="section-title">${escapeHtml(d.title || '')}</h2>
        <p class="section-desc">${escapeHtml(d.desc || '')}</p>
        <div class="about-grid">${cards}</div>
      `);
    }

    case 'notice': {
      const items = (d.items || []).map((n, i) => `
        <div class="notice-item">
          <span class="notice-tag ${i === 0 ? 'is-new' : ''}">${i === 0 ? 'NEW' : '공지'}</span>
          <span class="notice-title">${escapeHtml(n.title || '')}</span>
          <span class="notice-date">${escapeHtml(n.date || '')}</span>
        </div>`).join('');
      return wrap(`
        ${d.eyebrow ? `<span class="eyebrow">${escapeHtml(d.eyebrow)}</span>` : ''}
        <h2 class="section-title">${escapeHtml(d.title || '소식')}</h2>
        <div class="notice-list">${items || '<div class="empty-state">등록된 소식이 없어요.</div>'}</div>
      `);
    }

    case 'tests': {
      const cards = (d.items || []).map(t => `
        <div class="test-card">
          <div class="emoji">${escapeHtml(t.icon || '🧪')}</div>
          <h3>${escapeHtml(t.title || '')}</h3>
          <p>${escapeHtml(t.desc || '')}</p>
          <a class="btn btn-primary" href="${escapeHtml(t.url || '#')}">시작하기</a>
        </div>`).join('');
      return wrap(`
        ${d.eyebrow ? `<span class="eyebrow">${escapeHtml(d.eyebrow)}</span>` : ''}
        <h2 class="section-title">${escapeHtml(d.title || '테스트')}</h2>
        <p class="section-desc">${escapeHtml(d.desc || '')}</p>
        <div class="tests-grid">${cards || '<div class="empty-state">준비 중인 테스트가 없어요.</div>'}</div>
      `);
    }

    case 'gallery': {
      const imgs = (d.items || []).map(g => `
        <div class="gallery-item"><img src="${escapeHtml(g.url)}" alt="${escapeHtml(g.alt || '')}" loading="lazy"></div>
      `).join('');
      return wrap(`
        ${d.eyebrow ? `<span class="eyebrow">${escapeHtml(d.eyebrow)}</span>` : ''}
        <h2 class="section-title">${escapeHtml(d.title || '갤러리')}</h2>
        <div class="gallery-grid">${imgs || '<div class="empty-state">등록된 사진이 없어요.</div>'}</div>
      `);
    }

    case 'contact':
      return wrap(`
        ${d.eyebrow ? `<span class="eyebrow">${escapeHtml(d.eyebrow)}</span>` : ''}
        <h2 class="section-title">${escapeHtml(d.title || '문의')}</h2>
        <div class="contact-card">
          <div class="contact-info">
            <h3>${escapeHtml(d.heading || '언제든 편하게 연락해주세요')}</h3>
            <p>${escapeHtml(d.desc || '')}</p>
            ${d.email ? `<div class="contact-detail">✉️ ${escapeHtml(d.email)}</div>` : ''}
            ${d.phone ? `<div class="contact-detail">📞 ${escapeHtml(d.phone)}</div>` : ''}
            ${d.address ? `<div class="contact-detail">📍 ${escapeHtml(d.address)}</div>` : ''}
          </div>
          <div class="contact-action">
            ${d.buttonLabel ? `<a class="btn btn-primary" href="${escapeHtml(d.buttonUrl || '#')}">${escapeHtml(d.buttonLabel)}</a>` : ''}
          </div>
        </div>
      `);

    case 'custom':
      return wrap(`
        <div class="custom-block">
          ${d.title ? `<h2>${escapeHtml(d.title)}</h2>` : ''}
          <p>${escapeHtml(d.body || '')}</p>
        </div>
      `);

    default:
      return '';
  }
}

// 여러 섹션을 정렬/필터해서 컨테이너에 렌더
function renderAllSections(sections, container, { editable = false } = {}) {
  const visible = Object.entries(sections || {})
    .map(([id, s]) => ({ id, ...s }))
    .filter(s => editable || s.visible !== false)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  if (visible.length === 0) {
    container.innerHTML = `<div class="empty-state">아직 등록된 섹션이 없어요. 관리자 페이지에서 추가해보세요.</div>`;
    return;
  }

  container.innerHTML = visible.map(renderSection).join('\n');
}

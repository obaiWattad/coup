import { ROLE_META, getRoleCardSrc, escapeHtml } from '../shared/roles.js';
import { t } from '../shared/i18n.js';
import { store, el } from './store.js';

export function updatePeekButtonUI() {
  const btn = el('btn-toggle-peek');
  const icon = el('peek-icon');
  if (!btn || !icon) return;
  btn.setAttribute('aria-pressed', store.peekActive ? 'true' : 'false');
  icon.textContent = store.peekActive ? '🙈' : '👁️';
  const label = btn.querySelector('.peek-label');
  if (label) {
    label.textContent = t(store.lang, store.peekActive ? 'btn_show_cards' : 'btn_hide_cards');
  }
}

export function updateCardStyleLabel() {
  const labelEl = el('card-style-label');
  if (labelEl) {
    labelEl.textContent =
      store.cardStyle === 'original'
        ? store.lang === 'ar'
          ? 'الأصلية'
          : 'Original'
        : 'HD';
  }

  document.querySelectorAll('#hero-card-fan .fan-card').forEach((cardEl) => {
    const role = cardEl.getAttribute('data-role');
    const img = cardEl.querySelector('img');
    if (img && ROLE_META[role]) {
      img.src = getRoleCardSrc(role, store.cardStyle);
    }
  });
}

export function openCardInspector(role) {
  const meta = ROLE_META[role];
  if (!meta) return;
  const imgSrc = getRoleCardSrc(role, store.cardStyle);
  const box = el('card-inspector-content');
  const modal = el('modal-card-inspector');
  if (!box || !modal) return;

  box.innerHTML = `
    <div class="modal-header">
      <h3 style="color: ${meta.color};">${meta.icon} ${meta.ar} (${meta.en})</h3>
      <button class="secondary-btn compact" id="btn-close-inspector">✖</button>
    </div>
    <div class="inspector-layout">
      <div class="coup-card role-${role} inspector-card">
        <img class="coup-card-art" src="${imgSrc}" alt="${meta.en}" />
      </div>
      <div class="inspector-details">
        <div class="info-card" style="border-inline-start-color: ${meta.color};">
          <strong>⚡ ${store.lang === 'ar' ? 'الحركة في دورك:' : 'Action:'}</strong>
          <div>${store.lang === 'ar' ? meta.actionAr : meta.actionEn}</div>
        </div>
        <div class="info-card green">
          <strong>🛡️ ${store.lang === 'ar' ? 'الصد والدفاع:' : 'Counteraction (Block):'}</strong>
          <div>${store.lang === 'ar' ? meta.blockAr : meta.blockEn}</div>
        </div>
        <div style="font-size: 0.82rem; color: var(--text-muted);">
          💡 ${store.lang === 'ar' ? meta.tipAr : meta.tipEn}
        </div>
      </div>
    </div>
  `;
  modal.classList.add('open');
  const closeBtn = el('btn-close-inspector');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      modal.classList.remove('open');
    });
  }
}

export function buildCardHTML(role, options = {}) {
  const {
    size = 'large',
    revealed = false,
    selectableLoss = false,
    cardIndex = 0,
    selectedExchange = false,
    exchangeIndex = null,
    privateNote = null,
    noteTarget = null,
  } = options;

  if (role === 'hidden') {
    const noteAttrs = noteTarget
      ? `data-note-player="${escapeHtml(noteTarget.playerId)}" data-note-idx="${noteTarget.cardIdx}"`
      : '';
    const noteIcon = privateNote
      ? privateNote === 'suspect'
        ? '⚠️'
        : ROLE_META[privateNote]?.icon || '?'
      : '';
    const noteBadge = privateNote ? `<span class="card-note-badge">${noteIcon}</span>` : '';
    const cursorStyle = noteTarget ? 'cursor: pointer;' : 'cursor: default;';

    if (size === 'mini') {
      const hiddenClasses = [
        'coup-card',
        'mini',
        'card-back-royal',
        noteTarget ? 'has-note-target' : '',
        privateNote ? 'has-private-note' : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `
        <div class="${hiddenClasses}" ${noteAttrs} style="${cursorStyle}">
          <span class="card-back-crest" aria-hidden="true">❖</span>
          ${noteBadge}
        </div>
      `;
    }

    const hiddenClasses = ['coup-card', size, noteTarget ? 'has-note-target' : '']
      .filter(Boolean)
      .join(' ');
    return `
      <div class="${hiddenClasses}" ${noteAttrs} style="border-color: #64748b; ${cursorStyle}">
        <img class="coup-card-art" src="assets/cards/back.jpg" alt="Coup Card Back" />
        ${noteBadge}
      </div>
    `;
  }

  const meta = ROLE_META[role] || ROLE_META.duke;
  const imgSrc = getRoleCardSrc(role, store.cardStyle);
  const extraClasses = [
    'coup-card',
    size,
    `role-${role}`,
    revealed ? 'revealed-dead' : '',
    selectableLoss ? 'selectable-loss' : '',
    selectedExchange ? 'selected-exchange' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const dataAttrs = [
    `data-inspect-role="${role}"`,
    selectableLoss ? `data-loss-index="${cardIndex}"` : '',
    exchangeIndex !== null ? `data-exchange-index="${exchangeIndex}"` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const stampHTML =
    revealed && size !== 'mini'
      ? `<div class="exiled-stamp">${store.lang === 'ar' ? 'خاسرة' : 'OUT'}</div>`
      : selectedExchange
      ? `<div class="exchange-selected-badge">✓</div>`
      : '';

  const baseRoleTitle = store.lang === 'ar' ? `${meta.icon} ${meta.ar}` : `${meta.icon} ${meta.en}`;
  const roleTitle = revealed && size === 'mini' ? `✕ ${baseRoleTitle}` : baseRoleTitle;

  return `
    <div class="${extraClasses}" ${dataAttrs} title="${
    store.lang === 'ar' ? 'اضغط لعرض قدرات البطاقة' : 'Click for card details'
  }">
      <img class="coup-card-art" src="${imgSrc}" alt="${meta.en}" />
      ${stampHTML}
      <div class="coup-card-pill">
        <span>${roleTitle}</span>
      </div>
    </div>
  `;
}

import { ACTION_META as FX_ACTION_META, getRoleCardSrc, escapeHtml } from '../shared/roles.js';
import { store, el, triggerHaptic } from './store.js';

const UI_ACTION_META = {
  income: {
    ...FX_ACTION_META.income,
    ar: 'دخل (+1)',
    en: 'Income (+1)',
    shortAr: 'دخل',
    shortEn: 'Income',
    claimedRole: null,
  },
  foreign_aid: {
    ...FX_ACTION_META.foreign_aid,
    ar: 'مساعدة خارجية (+2)',
    en: 'Foreign Aid (+2)',
    shortAr: 'مساعدة',
    shortEn: 'Foreign Aid',
    claimedRole: null,
  },
  coup: {
    ...FX_ACTION_META.coup,
    ar: 'انقلاب (-7)',
    en: 'Coup (-7)',
    shortAr: 'انقلاب',
    shortEn: 'Coup',
    claimedRole: null,
  },
  tax: {
    ...FX_ACTION_META.tax,
    ar: 'ضريبة الدوق (+3)',
    en: 'Duke Tax (+3)',
    shortAr: 'ضريبة الدوق',
    shortEn: 'Tax (Duke)',
    claimedRole: 'duke',
  },
  assassinate: {
    ...FX_ACTION_META.assassinate,
    ar: 'اغتيال (-3)',
    en: 'Assassinate (-3)',
    shortAr: 'اغتيال',
    shortEn: 'Assassinate',
    claimedRole: 'assassin',
  },
  steal: {
    ...FX_ACTION_META.steal,
    ar: 'سرقة القبطان (+2)',
    en: 'Captain Steal (+2)',
    shortAr: 'سرقة',
    shortEn: 'Steal',
    claimedRole: 'captain',
  },
  exchange: {
    ...FX_ACTION_META.exchange,
    ar: 'تبديل السفير',
    en: 'Ambassador Exchange',
    shortAr: 'تبديل',
    shortEn: 'Exchange',
    claimedRole: 'ambassador',
  },
  examine: {
    ...FX_ACTION_META.examine,
    ar: 'فحص سري (المحقّق)',
    en: 'Inquisitor Examine',
    shortAr: 'فحص سري',
    shortEn: 'Examine',
    claimedRole: 'inquisitor',
  },
  convert_self: {
    ...FX_ACTION_META.convert_self,
    ar: 'تغيير الانتماء (-1)',
    en: 'Convert Self (-1)',
    shortAr: 'تغيير الانتماء',
    shortEn: 'Convert Self',
    claimedRole: null,
  },
  convert_other: {
    ...FX_ACTION_META.convert_other,
    ar: 'تحويل لاعب (-2)',
    en: 'Convert Player (-2)',
    shortAr: 'تحويل لاعب',
    shortEn: 'Convert Player',
    claimedRole: null,
  },
  embezzle: {
    ...FX_ACTION_META.embezzle,
    ar: 'اختلاس الخزانة',
    en: 'Embezzle Treasury',
    shortAr: 'اختلاس',
    shortEn: 'Embezzle',
    claimedRole: 'duke',
  },
};

function getValidTargets(state, me, actionId) {
  return state.players.filter(
    (p) =>
      p.alive &&
      p.id !== me.id &&
      (actionId !== 'steal' || p.coins > 0) &&
      (!state.settings?.reformation ||
        state.allSameFaction ||
        actionId === 'convert_other' ||
        !me?.faction ||
        p.faction !== me.faction)
  );
}

export function renderActionButtons(state, me, isMyTurn, actions = {}) {
  const panel = el('my-turn-actions-panel');
  const grid = el('actions-buttons-grid');
  if (!panel || !grid) return;

  const lang = store.lang;
  const myPlayerId = store.myPlayerId;
  const canAct = !state.isSpectator && isMyTurn && state.state === 'TURN_START' && me && me.alive;

  if (!canAct) {
    panel.style.display = 'none';
    store.selectedAction = null;
    return;
  }

  panel.style.display = 'block';
  const coins = me.coins;
  const mustCoup = coins >= 10;
  const isInquisitor = state.settings && state.settings.mode === 'inquisitor';
  const decreeId = state.activeDecree ? state.activeDecree.id : null;
  const coupCost = decreeId === 'coup_discount' ? 6 : 7;
  const assassinateCost = decreeId === 'cheap_blood' ? 2 : 3;
  const aidBanned = decreeId === 'aid_embargo';
  const myUnrevealedRoles = me.influences.filter((i) => !i.revealed).map((i) => i.role);
  const hintBadge = el('target-instruction-badge');

  // Dedicated inline thumb-friendly Target Picker when a targeted action is selected
  if (store.selectedAction) {
    const actMeta = UI_ACTION_META[store.selectedAction] || {
      icon: '🎯',
      ar: store.selectedAction,
      en: store.selectedAction,
    };
    const validTargets = getValidTargets(state, me, store.selectedAction);

    if (hintBadge) {
      hintBadge.style.display = 'inline-block';
      hintBadge.textContent =
        lang === 'ar' ? 'اختر الهدف بالأسفل أو بالأعلى' : 'Pick a target below or above';
    }

    grid.style.display = 'block';
    delete grid.dataset.actionCount;
    delete grid.dataset.reformation;
    grid.innerHTML = `
      <div class="target-picker-wrap">
        <div class="target-picker-title">
          🎯 ${
            lang === 'ar'
              ? `اختر الهدف لـ ${actMeta.icon} ${actMeta.ar}`
              : `Select target for ${actMeta.icon} ${actMeta.en}`
          }
        </div>
        <div class="target-picker-grid">
          ${validTargets
            .map((p) => {
              const cardsLeft = p.influences.filter((i) => !i.revealed).length;
              return `
                <button class="target-choice-btn" type="button" data-inline-target-id="${p.id}">
                  <span class="target-choice-name">
                    <span class="seat-color-bar" style="background: ${p.color}; flex-shrink: 0;"></span>
                    <span>${escapeHtml(p.name)}</span>
                  </span>
                  <span class="target-choice-meta">
                    <span>🪙 ${p.coins}</span>
                    <span>🃏 ${cardsLeft}</span>
                  </span>
                </button>
              `;
            })
            .join('')}
        </div>
        <button class="target-cancel-btn" type="button" id="btn-cancel-target">
          ✖ ${lang === 'ar' ? 'إلغاء والعودة للحركات' : 'Cancel'}
        </button>
      </div>
    `;

    grid.querySelectorAll('[data-inline-target-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-inline-target-id');
        const act = store.selectedAction;
        store.selectedAction = null;
        if (hintBadge) hintBadge.style.display = 'none';
        triggerHaptic(14);
        actions.sendCommand?.('declare_action', { actionId: act, targetId });
      });
    });

    const cancelBtn = el('btn-cancel-target');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        store.selectedAction = null;
        if (hintBadge) hintBadge.style.display = 'none';
        actions.rerender?.();
      });
    }
    return;
  }

  if (hintBadge) hintBadge.style.display = 'none';
  grid.style.display = '';

  const actionItems = [
    {
      id: 'income',
      roleClass: 'role-general',
      nameAr: '💰 دخل (Income)',
      nameEn: '💰 Income',
      badgeAr: '+1 عملة',
      badgeEn: '+1 Coin',
      claimedRole: null,
      disabled: mustCoup,
      needsTarget: false,
    },
    {
      id: 'foreign_aid',
      roleClass: 'role-general',
      nameAr: '🤝 مساعدة خارجية',
      nameEn: '🤝 Foreign Aid',
      badgeAr: aidBanned ? '🚫 محظور' : '+2 عملة',
      badgeEn: aidBanned ? '🚫 Banned' : '+2 Coins',
      claimedRole: null,
      disabled: mustCoup || aidBanned,
      needsTarget: false,
    },
    {
      id: 'coup',
      roleClass: 'role-general',
      nameAr: '⚡ انقلاب (Coup)',
      nameEn: '⚡ Coup',
      badgeAr: `-${coupCost} عملات`,
      badgeEn: `-${coupCost} Coins`,
      claimedRole: null,
      disabled: coins < coupCost || getValidTargets(state, me, 'coup').length === 0,
      needsTarget: true,
    },
    {
      id: 'tax',
      roleClass: 'role-duke',
      nameAr: '👑 الدوق (Tax)',
      nameEn: '👑 Tax (Duke)',
      badgeAr: '+3 عملات',
      badgeEn: '+3 Coins',
      claimedRole: 'duke',
      disabled: mustCoup,
      needsTarget: false,
    },
    {
      id: 'assassinate',
      roleClass: 'role-assassin',
      nameAr: '🗡️ القاتل',
      nameEn: '🗡️ Assassinate',
      badgeAr: `-${assassinateCost} عملات`,
      badgeEn: `-${assassinateCost} Coins`,
      claimedRole: 'assassin',
      disabled:
        mustCoup || coins < assassinateCost || getValidTargets(state, me, 'assassinate').length === 0,
      needsTarget: true,
    },
    {
      id: 'steal',
      roleClass: 'role-captain',
      nameAr: '⚓ القبطان (سرقة)',
      nameEn: '⚓ Steal (Captain)',
      badgeAr: 'سرقة 2 🪙',
      badgeEn: 'Steal 2 🪙',
      claimedRole: 'captain',
      disabled: mustCoup || getValidTargets(state, me, 'steal').length === 0,
      needsTarget: true,
    },
    isInquisitor
      ? {
          id: 'exchange',
          roleClass: 'role-inquisitor',
          nameAr: '🔄 تبديل (المحقّق)',
          nameEn: '🔄 Swap (Inq.)',
          badgeAr: 'بطاقة واحدة',
          badgeEn: 'Swap 1 Card',
          claimedRole: 'inquisitor',
          disabled: mustCoup,
          needsTarget: false,
        }
      : {
          id: 'exchange',
          roleClass: 'role-ambassador',
          nameAr: '🔄 السفير (تبديل)',
          nameEn: '🔄 Exchange',
          badgeAr: 'تبديل بطاقتين',
          badgeEn: 'Swap 2 Cards',
          claimedRole: 'ambassador',
          disabled: mustCoup,
          needsTarget: false,
        },
    ...(isInquisitor
      ? [
          {
            id: 'examine',
            roleClass: 'role-inquisitor',
            nameAr: '👁️ فحص سري',
            nameEn: '👁️ Examine',
            badgeAr: 'رؤية بطاقة خصم',
            badgeEn: 'Peek 1 Card',
            claimedRole: 'inquisitor',
            disabled: mustCoup || getValidTargets(state, me, 'examine').length === 0,
            needsTarget: true,
          },
        ]
      : []),
    ...(state.settings && state.settings.reformation
      ? [
          {
            id: 'convert_self',
            roleClass: 'role-reformation',
            nameAr: '⚖️ تغيير انتمائي',
            nameEn: '⚖️ Convert Self',
            badgeAr: '-1 🪙 → الخزانة',
            badgeEn: '-1 🪙 → Treasury',
            claimedRole: null,
            disabled: mustCoup || coins < 1,
            needsTarget: false,
          },
          {
            id: 'convert_other',
            roleClass: 'role-reformation',
            nameAr: '🔀 تحويل لاعب',
            nameEn: '🔀 Convert Player',
            badgeAr: '-2 🪙 → الخزانة',
            badgeEn: '-2 🪙 → Treasury',
            claimedRole: null,
            disabled: mustCoup || coins < 2 || getValidTargets(state, me, 'convert_other').length === 0,
            needsTarget: true,
          },
          {
            id: 'embezzle',
            roleClass: 'role-reformation',
            nameAr: '🏛️ اختلاس الخزانة',
            nameEn: '🏛️ Embezzle',
            badgeAr: `+${state.treasury || 0} 🪙 (بلا دوق)`,
            badgeEn: `+${state.treasury || 0} 🪙 (No Duke)`,
            claimedRole: 'duke',
            disabled: mustCoup || !(state.treasury > 0),
            needsTarget: false,
          },
        ]
      : []),
  ];

  const mustCoupBanner = mustCoup
    ? `<div class="must-coup-banner">⚠️ ${
        lang === 'ar'
          ? 'لديك 10 عملات أو أكثر — يجب تنفيذ انقلاب (Coup)!'
          : 'You have 10+ coins — you must launch a Coup!'
      }</div>`
    : '';

  grid.dataset.actionCount = String(actionItems.length);
  grid.dataset.reformation = state.settings?.reformation ? '1' : '0';

  grid.innerHTML =
    mustCoupBanner +
    actionItems
      .map((item) => {
        const hasInHand =
          item.id !== 'embezzle' && item.claimedRole && myUnrevealedRoles.includes(item.claimedRole);
        const coupReady = item.id === 'coup' && coins >= coupCost;
        const hasThumb = Boolean(item.claimedRole);
        const classes = [
          'action-btn',
          item.roleClass,
          hasInHand ? 'in-hand-action' : '',
          coupReady ? 'coup-ready' : '',
          hasThumb ? 'has-role-thumb' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const badge = hasInHand
          ? `<span class="in-hand-pill">✓ ${lang === 'ar' ? 'معك' : 'Have'}</span>`
          : '';
        const innerHtml = hasThumb
          ? `
            <div class="action-btn-inner">
              <img class="action-role-thumb" src="${getRoleCardSrc(item.claimedRole, store.cardStyle)}" alt="" />
              <div class="action-btn-copy">
                <span class="action-btn-name">${lang === 'ar' ? item.nameAr : item.nameEn}</span>
                <span class="action-btn-badge">${lang === 'ar' ? item.badgeAr : item.badgeEn}</span>
              </div>
            </div>
          `
          : `
            <span class="action-btn-name">${lang === 'ar' ? item.nameAr : item.nameEn}</span>
            <span class="action-btn-badge">${lang === 'ar' ? item.badgeAr : item.badgeEn}</span>
          `;
        return `
          <button class="${classes}"
                  type="button"
                  data-action-id="${item.id}"
                  data-needs-target="${item.needsTarget}"
                  ${item.disabled ? 'disabled' : ''}>
            ${badge}
            ${innerHtml}
          </button>
        `;
      })
      .join('');

  grid.querySelectorAll('.action-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const actionId = btn.getAttribute('data-action-id');
      const needsTarget = btn.getAttribute('data-needs-target') === 'true';
      triggerHaptic(10);

      if (!needsTarget) {
        store.selectedAction = null;
        if (hintBadge) hintBadge.style.display = 'none';
        actions.sendCommand?.('declare_action', { actionId });
        return;
      }

      const validTargets = getValidTargets(state, me, actionId);
      if (validTargets.length === 1) {
        store.selectedAction = null;
        if (hintBadge) hintBadge.style.display = 'none';
        actions.sendCommand?.('declare_action', { actionId, targetId: validTargets[0].id });
        return;
      }

      store.selectedAction = actionId;
      actions.rerender?.();
    });
  });
}

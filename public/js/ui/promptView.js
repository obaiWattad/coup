import { ROLE_META, ACTION_META as FX_ACTION_META, getRoleCardSrc, escapeHtml } from '../shared/roles.js';
import { ACTIONS } from '../engine/constants.js';
import { store, el, triggerHaptic } from './store.js';
import { buildCardHTML, openCardInspector } from './cards.js';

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
};

function renderGameOverPodium({ state, container, actions }) {
  const lang = store.lang;
  const isHost = state.hostId === store.myPlayerId;
  const winnerObj = state.players.find((p) => p.id === state.winner.id);
  const winnerCards = winnerObj
    ? winnerObj.influences
        .map((inf) => buildCardHTML(inf.role, { size: 'mini', revealed: inf.revealed }))
        .join('')
    : '';
  const stats = state.stats || {};
  const sortedBoard = [...state.players].sort((a, b) => (b.wins || 0) - (a.wins || 0));

  container.innerHTML = `
    <div class="reaction-panel victory-podium">
      <div class="podium-crown">👑</div>
      <div class="podium-title">
        ${
          lang === 'ar'
            ? `فاز ${escapeHtml(state.winner.name)} بالجولة!`
            : `${escapeHtml(state.winner.name)} Won!`
        }
      </div>
      ${winnerCards ? `<div class="podium-cards-row">${winnerCards}</div>` : ''}
      <div class="podium-stats-grid">
        <div class="podium-stat-box">
          <div class="podium-stat-val">${stats.bluffsCaught || 0}</div>
          <div class="podium-stat-lbl">${lang === 'ar' ? 'كشف كذب' : 'Bluffs'}</div>
        </div>
        <div class="podium-stat-box">
          <div class="podium-stat-val">${stats.blocksSucceeded || 0}</div>
          <div class="podium-stat-lbl">${lang === 'ar' ? 'صد ناجح' : 'Blocks'}</div>
        </div>
        <div class="podium-stat-box">
          <div class="podium-stat-val">${(stats.assassinations || 0) + (stats.coups || 0)}</div>
          <div class="podium-stat-lbl">${lang === 'ar' ? 'انقلاب/اغتيال' : 'Strikes'}</div>
        </div>
        <div class="podium-stat-box">
          <div class="podium-stat-val">${state.turnNumber || 1}</div>
          <div class="podium-stat-lbl">${lang === 'ar' ? 'عدد الأدوار' : 'Turns'}</div>
        </div>
      </div>
      <div class="podium-leaderboard">
        ${sortedBoard
          .map(
            (p, i) => `
          <div class="podium-leader-row">
            <span>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '•'} ${escapeHtml(p.name)}</span>
            <span style="color:#fde68a;">🏆 ${p.wins || 0}</span>
          </div>`
          )
          .join('')}
      </div>
      <div class="reaction-buttons-row">
        ${
          isHost
            ? `
              <button class="react-btn pass" id="btn-rematch-now">
                🔄 ${lang === 'ar' ? 'جولة جديدة' : 'Play Again'}
              </button>
              <button class="secondary-btn" id="btn-return-lobby">
                ⚙️ ${lang === 'ar' ? 'صالة الانتظار' : 'Lobby'}
              </button>
            `
            : `<span style="color: var(--text-muted);">${
                lang === 'ar' ? 'بانتظار المضيف لبدء جولة جديدة...' : 'Waiting for host...'
              }</span>`
        }
      </div>
    </div>
  `;

  const btnRematch = el('btn-rematch-now');
  if (btnRematch) btnRematch.addEventListener('click', () => actions.sendCommand?.('start_game'));
  const btnLobby = el('btn-return-lobby');
  if (btnLobby) btnLobby.addEventListener('click', () => actions.sendCommand?.('back_to_lobby'));
}

function renderLoseInfluencePrompt({ state, me, container, actions }) {
  const lang = store.lang;
  const victim = state.players.find((p) => p.id === state.pendingLoss.playerId);
  const isMe = victim && victim.id === store.myPlayerId;
  const reasonText =
    state.pendingLoss.reason &&
    (lang === 'ar' ? state.pendingLoss.reason.ar : state.pendingLoss.reason.en);

  if (isMe && me) {
    const choicesHtml = me.influences
      .map((inf, idx) => {
        if (inf.revealed) return '';
        const rMeta = ROLE_META[inf.role] || ROLE_META.duke;
        const label = lang === 'ar' ? rMeta.ar : rMeta.en;
        return `
          <div class="loss-card-choice">
            ${buildCardHTML(inf.role, {
              size: 'large',
              selectableLoss: true,
              cardIndex: idx,
            })}
            <button class="loss-confirm-btn" type="button" data-loss-btn-index="${idx}">
              💔 ${lang === 'ar' ? `خسارة ${label}` : `Lose ${label}`}
            </button>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="reaction-panel" style="border-color: #ef4444;">
        <div style="font-weight: 900; color: #fca5a5;">
          💔 ${lang === 'ar' ? 'اختر البطاقة التي ستضحي بها' : 'Choose which card to lose'}
        </div>
        ${reasonText ? `<div style="font-size: 0.78rem; color: #cbd5e1;">${escapeHtml(reasonText)}</div>` : ''}
        <div class="loss-picker-grid">${choicesHtml}</div>
      </div>
    `;

    let lossSubmitted = false;
    container.querySelectorAll('[data-loss-index], [data-loss-btn-index]').forEach((node) => {
      node.addEventListener('click', () => {
        if (lossSubmitted) return;
        const raw = node.getAttribute('data-loss-btn-index') ?? node.getAttribute('data-loss-index');
        const idx = parseInt(raw, 10);
        if (!Number.isNaN(idx)) {
          lossSubmitted = true;
          container.querySelectorAll('.loss-confirm-btn').forEach((b) => {
            b.disabled = true;
          });
          triggerHaptic([20, 30, 20]);
          actions.sendCommand?.('choose_loss', { cardIndex: idx });
        }
      });
    });
  } else {
    container.innerHTML = `
      <div class="reaction-panel" style="border-color: #ef4444;">
        <div style="font-weight: 900; color: #fca5a5;">
          💔 ${
            lang === 'ar'
              ? `بانتظار ${escapeHtml(victim ? victim.name : '')} لاختيار بطاقة...`
              : `Waiting for ${escapeHtml(victim ? victim.name : '')} to lose a card...`
          }
        </div>
      </div>
    `;
  }
}

function renderExchangePrompt({ state, me, container, actions }) {
  const lang = store.lang;
  const actor = state.players[state.turnIndex];

  if (state.exchangePool && state.exchangePool.playerId === store.myPlayerId) {
    const { options, keepCount } = state.exchangePool;
    if (store.exchangeSelection.length > keepCount) store.exchangeSelection = [];

    const cardsHtml = options
      .map((role, idx) =>
        buildCardHTML(role, {
          size: 'exchange-card',
          selectedExchange: store.exchangeSelection.includes(idx),
          exchangeIndex: idx,
        })
      )
      .join('');

    container.innerHTML = `
      <div class="reaction-panel" style="border-color: #a3e635;">
        <div style="font-weight: 900; color: #bef264;">
          🔄 ${
            lang === 'ar'
              ? `تبديل السفير: اختر ${keepCount} للاحتفاظ بها (${store.exchangeSelection.length}/${keepCount})`
              : `Select ${keepCount} card(s) to keep (${store.exchangeSelection.length}/${keepCount})`
          }
        </div>
        <div class="exchange-cards-grid">
          ${cardsHtml}
        </div>
        <button class="react-btn pass" id="btn-confirm-exchange" ${
          store.exchangeSelection.length !== keepCount ? 'disabled' : ''
        }>
          ✅ ${lang === 'ar' ? 'تأكيد التبديل' : 'Confirm'}
        </button>
      </div>
    `;

    container.querySelectorAll('[data-exchange-index]').forEach((cEl) => {
      cEl.addEventListener('click', () => {
        const idx = parseInt(cEl.getAttribute('data-exchange-index'), 10);
        if (store.exchangeSelection.includes(idx)) {
          store.exchangeSelection = store.exchangeSelection.filter((i) => i !== idx);
        } else if (store.exchangeSelection.length < keepCount) {
          store.exchangeSelection.push(idx);
        } else if (keepCount === 1) {
          store.exchangeSelection = [idx];
        }
        triggerHaptic(8);
        renderDynamicPrompt(state, me, actions);
      });
    });

    const confirmBtn = el('btn-confirm-exchange');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => {
        const chosen = [...store.exchangeSelection];
        store.exchangeSelection = [];
        triggerHaptic(14);
        actions.sendCommand?.('complete_exchange', { selectedIndices: chosen });
      });
    }
  } else {
    container.innerHTML = `
      <div class="reaction-panel" style="border-color: #a3e635;">
        <div>🔄 ${
          lang === 'ar'
            ? `${escapeHtml(actor ? actor.name : '')} يبدل بطاقاته مع الكومة...`
            : `${escapeHtml(actor ? actor.name : '')} is exchanging cards...`
        }</div>
      </div>
    `;
  }
}

function renderActionReactionPrompt({ state, me, container, actions }) {
  const lang = store.lang;
  const myPlayerId = store.myPlayerId;
  const act = state.pendingAction;
  const actor = state.players.find((p) => p.id === act.actorId);
  const target = act.targetId ? state.players.find((p) => p.id === act.targetId) : null;
  const spec = ACTIONS[act.type];
  const actMeta = UI_ACTION_META[act.type] || { icon: '⚡', ar: act.type, en: act.type };
  const eligibleIds = state.eligibleActionReactors || [];
  const canIReact = me && me.alive && eligibleIds.includes(me.id);
  const haveIPassed = state.passedPlayerIds.includes(myPlayerId);
  const isTargetedMe = act.targetId === myPlayerId;
  const myUnrevealedRoles = me
    ? me.influences.filter((i) => !i.revealed).map((i) => i.role)
    : [];

  const canChallenge =
    canIReact && spec && spec.challengeable && !act.challengeResolved && act.actorId !== myPlayerId;
  const canBlock =
    canIReact &&
    spec &&
    spec.blockableBy.length > 0 &&
    (spec.anyPlayerCanBlock || act.targetId === myPlayerId);

  const blockButtonsHtml = canBlock
    ? spec.blockableBy
        .map((role) => {
          const rMeta = ROLE_META[role];
          const hasRole = myUnrevealedRoles.includes(role);
          return `
            <button class="react-btn block btn-do-block ${hasRole ? 'has-card' : ''}" data-block-role="${role}" ${haveIPassed ? 'disabled' : ''}>
              <img class="btn-role-thumb" src="${getRoleCardSrc(role, store.cardStyle)}" alt="" />
              <span>${lang === 'ar' ? `صد بـ ${rMeta.ar}` : `Block (${rMeta.en})`}${hasRole ? ' ✓' : ''}</span>
            </button>
          `;
        })
        .join('')
    : '';

  const actionLabel = `${actMeta.icon} ${lang === 'ar' ? actMeta.ar : actMeta.en}`;
  const progressBadge =
    eligibleIds.length > 0
      ? `<span class="reaction-progress-pill">${state.passedPlayerIds.length}/${eligibleIds.length} ${
          lang === 'ar' ? 'مرروا' : 'passed'
        }</span>`
      : '';
  const provenBadge = act.challengeResolved
    ? `<span class="reaction-progress-pill" style="color:#6ee7b7; border-color:rgba(16,185,129,0.5);">✅ ${
        lang === 'ar' ? 'تم إثبات البطاقة — صد أو سماح' : 'Proven — Block or Allow'
      }</span>`
    : '';

  const arenaSig = `A:${state.turnNumber}:${act.actorId}:${act.type}:${act.challengeResolved ? 1 : 0}`;
  const isFreshSummon = arenaSig !== store.lastArenaCardSig;
  store.lastArenaCardSig = arenaSig;

  const claimedRole = act.claimedRole || actMeta.claimedRole || null;
  const claimedMeta = claimedRole ? ROLE_META[claimedRole] : null;
  const arenaCardHtml = claimedMeta
    ? `
      <div class="arena-card-stage">
        <div class="arena-active-card role-${claimedRole} ${isFreshSummon ? 'animate-summon' : ''} ${
          act.type === 'assassinate' ? 'is-assassinate' : ''
        }" data-inspect-role="${claimedRole}" title="${
          lang === 'ar' ? 'اضغط لعرض قدرات البطاقة' : 'Tap for card details'
        }">
          ${isFreshSummon ? '<div class="arena-card-aura"></div>' : ''}
          <img src="${getRoleCardSrc(claimedRole, store.cardStyle)}" alt="${escapeHtml(claimedMeta.en)}" />
          ${isFreshSummon ? '<div class="arena-card-sheen"></div>' : ''}
          ${isFreshSummon && act.type === 'assassinate' ? '<div class="arena-slash-flash"></div>' : ''}
          <div class="arena-card-pill">${claimedMeta.icon} ${lang === 'ar' ? claimedMeta.ar : claimedMeta.en}</div>
        </div>
      </div>
    `
    : `
      <div class="arena-card-stage">
        <div class="arena-emblem-card ${isFreshSummon ? 'animate-summon' : ''}">
          ${isFreshSummon ? '<div class="arena-card-aura"></div>' : ''}
          <span class="arena-emblem-icon">${actMeta.icon}</span>
          <span class="arena-emblem-title">${lang === 'ar' ? actMeta.ar : actMeta.en}</span>
          <span class="arena-emblem-sub">${act.type === 'foreign_aid' ? '+2 🪙' : ''}</span>
        </div>
      </div>
    `;

  container.innerHTML = `
    <div class="reaction-stage-stack">
      ${arenaCardHtml}
      <div class="reaction-panel" ${isTargetedMe ? 'style="border-color: #ef4444;"' : ''}>
        ${
          isTargetedMe
            ? `<span class="target-alert-badge">⚠️ ${lang === 'ar' ? 'أنت المستهدف!' : 'You are targeted!'}</span>`
            : ''
        }
        ${provenBadge}
        <div class="reaction-hero-title" style="text-align:center;">
          ${
            lang === 'ar'
              ? `${escapeHtml(actor ? actor.name : '')} يلعب ${actionLabel}${
                  target ? ` ضد ${escapeHtml(target.name)}` : ''
                }`
              : `${escapeHtml(actor ? actor.name : '')} plays ${actionLabel}${
                  target ? ` on ${escapeHtml(target.name)}` : ''
                }`
          }
        </div>

        ${
          canIReact
            ? `
              <div class="reaction-buttons-row">
                <button class="react-btn pass" id="btn-pass-reaction" ${haveIPassed ? 'disabled' : ''}>
                  ✅ ${
                    haveIPassed
                      ? lang === 'ar'
                        ? 'تم التمرير...'
                        : 'Passed...'
                      : lang === 'ar'
                      ? 'موافقة (Pass)'
                      : 'Allow (Pass)'
                  }
                </button>
                ${
                  canChallenge
                    ? `<button class="react-btn challenge" id="btn-challenge-action" ${haveIPassed ? 'disabled' : ''}>
                         🚨 ${lang === 'ar' ? 'تحدي (كذاب)!' : 'Challenge!'}
                       </button>`
                    : ''
                }
                ${blockButtonsHtml}
              </div>
              ${haveIPassed ? progressBadge : ''}
            `
            : `<div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap; justify-content:center; font-size: 0.8rem; color: #cbd5e1;">
                 <span>⏳ ${lang === 'ar' ? 'بانتظار رد بقية اللاعبين...' : 'Waiting for other players...'}</span>
                 ${progressBadge}
               </div>`
        }
      </div>
    </div>
  `;

  container.querySelectorAll('[data-inspect-role]').forEach((node) => {
    node.addEventListener('click', () => {
      openCardInspector(node.getAttribute('data-inspect-role'));
    });
  });

  const disableAllReactBtns = () => {
    container.querySelectorAll('.react-btn').forEach((btn) => {
      btn.disabled = true;
    });
  };

  const passBtn = el('btn-pass-reaction');
  if (passBtn) {
    passBtn.addEventListener('click', () => {
      if (passBtn.disabled) return;
      disableAllReactBtns();
      triggerHaptic(10);
      actions.sendCommand?.('pass_reaction');
    });
  }

  const challBtn = el('btn-challenge-action');
  if (challBtn) {
    challBtn.addEventListener('click', () => {
      if (challBtn.disabled) return;
      disableAllReactBtns();
      triggerHaptic(18);
      actions.sendCommand?.('declare_challenge');
    });
  }

  container.querySelectorAll('.btn-do-block').forEach((b) => {
    b.addEventListener('click', () => {
      if (b.disabled) return;
      disableAllReactBtns();
      triggerHaptic(14);
      actions.sendCommand?.('declare_block', { claimedRole: b.getAttribute('data-block-role') });
    });
  });
}

function renderBlockReactionPrompt({ state, me, container, actions }) {
  const lang = store.lang;
  const myPlayerId = store.myPlayerId;
  const blk = state.pendingBlock;
  const blocker = state.players.find((p) => p.id === blk.blockerId);
  const eligibleIds = state.eligibleBlockReactors || [];
  const canIReact = me && me.alive && eligibleIds.includes(me.id);
  const haveIPassed = state.passedPlayerIds.includes(myPlayerId);
  const rMeta = ROLE_META[blk.claimedRole];
  const progressBadge =
    eligibleIds.length > 0
      ? `<span class="reaction-progress-pill">${state.passedPlayerIds.length}/${eligibleIds.length} ${
          lang === 'ar' ? 'مرروا' : 'passed'
        }</span>`
      : '';

  const arenaSig = `B:${state.turnNumber}:${blk.blockerId}:${blk.claimedRole}`;
  const isFreshSummon = arenaSig !== store.lastArenaCardSig;
  store.lastArenaCardSig = arenaSig;

  container.innerHTML = `
    <div class="reaction-stage-stack">
      <div class="arena-card-stage">
        <div class="arena-active-card role-${blk.claimedRole} is-blocking-card ${
          isFreshSummon ? 'animate-summon' : ''
        }" data-inspect-role="${blk.claimedRole}" title="${
          lang === 'ar' ? 'اضغط لعرض قدرات البطاقة' : 'Tap for card details'
        }">
          ${isFreshSummon ? '<div class="arena-shield-ring"></div>' : ''}
          <span class="reaction-shield-badge">🛡️</span>
          <img src="${getRoleCardSrc(blk.claimedRole, store.cardStyle)}" alt="${escapeHtml(rMeta.en)}" />
          ${isFreshSummon ? '<div class="arena-card-sheen"></div>' : ''}
          <div class="arena-card-pill">${rMeta.icon} ${lang === 'ar' ? rMeta.ar : rMeta.en}</div>
        </div>
      </div>
      <div class="reaction-panel" style="border-color: #a855f7;">
        <div class="reaction-hero-title" style="color: #e9d5ff; text-align:center;">
          ${
            lang === 'ar'
              ? `${escapeHtml(blocker ? blocker.name : '')} يصد الحركة بـ ${rMeta.ar}!`
              : `${escapeHtml(blocker ? blocker.name : '')} blocks with ${rMeta.en}!`
          }
        </div>
        ${
          canIReact
            ? `
              <div class="reaction-buttons-row">
                <button class="react-btn pass" id="btn-accept-block" ${haveIPassed ? 'disabled' : ''}>
                  ✅ ${
                    haveIPassed
                      ? lang === 'ar'
                        ? 'تم القبول...'
                        : 'Accepted...'
                      : lang === 'ar'
                      ? 'قبول الصد (Pass)'
                      : 'Accept Block'
                  }
                </button>
                <button class="react-btn challenge" id="btn-challenge-block" ${haveIPassed ? 'disabled' : ''}>
                  🚨 ${lang === 'ar' ? 'تحدي الصد (كذاب)!' : 'Challenge Block!'}
                </button>
              </div>
              ${haveIPassed ? progressBadge : ''}
            `
            : `<div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap; justify-content:center; font-size: 0.8rem; color: #cbd5e1;">
                 <span>⏳ ${lang === 'ar' ? 'بانتظار رد اللاعبين...' : 'Waiting for players...'}</span>
                 ${progressBadge}
               </div>`
        }
      </div>
    </div>
  `;

  container.querySelectorAll('[data-inspect-role]').forEach((node) => {
    node.addEventListener('click', () => {
      openCardInspector(node.getAttribute('data-inspect-role'));
    });
  });

  const disableBlockBtns = () => {
    container.querySelectorAll('.react-btn').forEach((btn) => {
      btn.disabled = true;
    });
  };

  const acceptBtn = el('btn-accept-block');
  if (acceptBtn) {
    acceptBtn.addEventListener('click', () => {
      if (acceptBtn.disabled) return;
      disableBlockBtns();
      triggerHaptic(10);
      actions.sendCommand?.('pass_reaction');
    });
  }

  const challBlkBtn = el('btn-challenge-block');
  if (challBlkBtn) {
    challBlkBtn.addEventListener('click', () => {
      if (challBlkBtn.disabled) return;
      disableBlockBtns();
      triggerHaptic(18);
      actions.sendCommand?.('declare_challenge');
    });
  }
}

function renderWaitingPrompt({ state, container }) {
  const lang = store.lang;
  const currentTurnPlayer = state.players[state.turnIndex];
  if (state.state === 'TURN_START' && currentTurnPlayer && currentTurnPlayer.id !== store.myPlayerId) {
    const latestLog = state.logs && state.logs[0];
    container.innerHTML = `
      <div class="waiting-turn-card">
        <div class="waiting-turn-title">
          <span class="waiting-pulse-dot"></span>
          <span>${
            lang === 'ar'
              ? `بانتظار ${escapeHtml(currentTurnPlayer.name)} لاختيار حركته...`
              : `Waiting for ${escapeHtml(currentTurnPlayer.name)}'s move...`
          }</span>
        </div>
        ${
          latestLog
            ? `<div class="waiting-turn-sub">${escapeHtml(lang === 'ar' ? latestLog.ar : latestLog.en)}</div>`
            : ''
        }
      </div>
    `;
    return;
  }

  container.innerHTML = '';
}

export function renderDynamicPrompt(state, me, actions = {}) {
  const container = el('dynamic-prompt-container');
  if (!container) return;

  const hasPrompt = [
    'GAME_OVER',
    'AWAITING_LOSE_INFLUENCE',
    'AWAITING_EXCHANGE',
    'AWAITING_ACTION_REACTION',
    'AWAITING_BLOCK_REACTION',
  ].includes(state.state);
  document.body.classList.toggle('has-active-prompt', hasPrompt);
  if (state.state !== 'AWAITING_ACTION_REACTION' && state.state !== 'AWAITING_BLOCK_REACTION') {
    store.lastArenaCardSig = '';
  }

  const ctx = { state, me, container, actions };

  if (state.state === 'GAME_OVER' && state.winner) {
    renderGameOverPodium(ctx);
    return;
  }

  if (state.state === 'AWAITING_LOSE_INFLUENCE' && state.pendingLoss) {
    renderLoseInfluencePrompt(ctx);
    return;
  }

  if (state.state === 'AWAITING_EXCHANGE') {
    renderExchangePrompt(ctx);
    return;
  }

  if (state.state === 'AWAITING_ACTION_REACTION' && state.pendingAction) {
    renderActionReactionPrompt(ctx);
    return;
  }

  if (state.state === 'AWAITING_BLOCK_REACTION' && state.pendingBlock) {
    renderBlockReactionPrompt(ctx);
    return;
  }

  renderWaitingPrompt(ctx);
}

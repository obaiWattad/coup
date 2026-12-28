import {
  ROLE_META,
  ACTION_META as FX_ACTION_META,
  BOT_PERSONALITIES,
  ROYAL_DECREES,
  FACTIONS,
  escapeHtml,
} from '../shared/roles.js';
import { store, el, triggerHaptic } from './store.js';
import { buildCardHTML, openCardInspector, updatePeekButtonUI } from './cards.js';

const UI_ACTION_META = {
  income: { ...FX_ACTION_META.income, ar: 'دخل (+1)', en: 'Income (+1)' },
  foreign_aid: { ...FX_ACTION_META.foreign_aid, ar: 'مساعدة خارجية (+2)', en: 'Foreign Aid (+2)' },
  coup: { ...FX_ACTION_META.coup, ar: 'انقلاب (-7)', en: 'Coup (-7)' },
  tax: { ...FX_ACTION_META.tax, ar: 'ضريبة الدوق (+3)', en: 'Duke Tax (+3)' },
  assassinate: { ...FX_ACTION_META.assassinate, ar: 'اغتيال (-3)', en: 'Assassinate (-3)' },
  steal: { ...FX_ACTION_META.steal, ar: 'سرقة القبطان (+2)', en: 'Captain Steal (+2)' },
  exchange: { ...FX_ACTION_META.exchange, ar: 'تبديل بطاقات', en: 'Exchange' },
  examine: { ...FX_ACTION_META.examine, ar: 'فحص سري (المحقّق)', en: 'Inquisitor Examine' },
  convert_self: { ...FX_ACTION_META.convert_self, ar: 'تغيير الانتماء (-1)', en: 'Convert Self (-1)' },
  convert_other: { ...FX_ACTION_META.convert_other, ar: 'تحويل لاعب (-2)', en: 'Convert Player (-2)' },
  embezzle: { ...FX_ACTION_META.embezzle, ar: 'اختلاس الخزانة', en: 'Embezzle Treasury' },
};

let phaseTimerInterval = null;
let phaseTimerEndAt = 0;
let phaseTimerTotalMs = 0;

export function stopPhaseTimer() {
  if (phaseTimerInterval) {
    clearInterval(phaseTimerInterval);
    phaseTimerInterval = null;
  }
}

export function updatePhaseTimerBar(state) {
  const track = el('phase-timer-track');
  const fill = el('phase-timer-fill');
  stopPhaseTimer();
  if (!track || !fill) return;
  if (
    !state ||
    !state.phaseRemainingMs ||
    !state.phaseDurationMs ||
    state.state === 'LOBBY' ||
    state.state === 'GAME_OVER'
  ) {
    track.classList.remove('active');
    fill.classList.remove('warning');
    fill.style.transform = 'scaleX(1)';
    return;
  }
  phaseTimerTotalMs = state.phaseDurationMs;
  phaseTimerEndAt = Date.now() + state.phaseRemainingMs;
  track.classList.add('active');
  const tick = () => {
    const rem = Math.max(0, phaseTimerEndAt - Date.now());
    const ratio = Math.max(0, Math.min(1, rem / phaseTimerTotalMs));
    fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
    fill.classList.toggle('warning', rem <= 5000);
    if (rem <= 0) {
      stopPhaseTimer();
    }
  };
  tick();
  phaseTimerInterval = setInterval(tick, 180);
}

export function renderActionSpotlight(state) {
  const bar = el('live-action-spotlight');
  if (!bar) return;

  const lang = store.lang;
  const getName = (id) => {
    const p = state.players.find((pl) => pl.id === id);
    return p ? escapeHtml(p.name) : '';
  };

  if (state.state === 'AWAITING_ACTION_REACTION' && state.pendingAction) {
    const act = state.pendingAction;
    const meta = UI_ACTION_META[act.type] || { icon: '⚡', ar: act.type, en: act.type };
    const eligible = state.eligibleActionReactors || [];
    const tone =
      act.type === 'assassinate' || act.type === 'coup'
        ? 'danger'
        : act.type === 'steal'
        ? 'cyan'
        : 'gold';
    bar.className = `action-spotlight-bar visible tone-${tone}`;
    bar.innerHTML = `
      <div class="spotlight-flow">
        <span class="spotlight-actor">${getName(act.actorId)}</span>
        <span class="spotlight-arrow">${lang === 'ar' ? '←' : '→'}</span>
        <span class="spotlight-action-pill tone-${tone}">${meta.icon} ${lang === 'ar' ? meta.ar : meta.en}</span>
        ${
          act.targetId
            ? `<span class="spotlight-arrow">${lang === 'ar' ? 'ضد' : 'on'}</span><span class="spotlight-actor">${getName(act.targetId)}</span>`
            : ''
        }
      </div>
      <span class="spotlight-meta">${(state.passedPlayerIds || []).length}/${eligible.length} ${lang === 'ar' ? 'مرّر' : 'pass'}</span>
    `;
    return;
  }

  if (state.state === 'AWAITING_BLOCK_REACTION' && state.pendingBlock && state.pendingAction) {
    const blk = state.pendingBlock;
    const rMeta = ROLE_META[blk.claimedRole] || ROLE_META.contessa;
    const eligible = state.eligibleBlockReactors || [];
    bar.className = 'action-spotlight-bar visible tone-violet';
    bar.innerHTML = `
      <div class="spotlight-flow">
        <span class="spotlight-actor">${getName(blk.blockerId)}</span>
        <span class="spotlight-action-pill tone-violet">🛡️ ${lang === 'ar' ? rMeta.ar : rMeta.en}</span>
        <span class="spotlight-arrow">${lang === 'ar' ? 'يصد' : 'blocks'}</span>
        <span class="spotlight-actor">${getName(state.pendingAction.actorId)}</span>
      </div>
      <span class="spotlight-meta">${(state.passedPlayerIds || []).length}/${eligible.length} ${lang === 'ar' ? 'مرّر' : 'pass'}</span>
    `;
    return;
  }

  if (state.state === 'AWAITING_LOSE_INFLUENCE' && state.pendingLoss) {
    bar.className = 'action-spotlight-bar visible tone-danger';
    bar.innerHTML = `
      <div class="spotlight-flow">
        <span class="spotlight-action-pill tone-danger">💔 ${lang === 'ar' ? 'خسارة بطاقة' : 'Lose Influence'}</span>
        <span class="spotlight-actor">${getName(state.pendingLoss.playerId)}</span>
      </div>
      <span class="spotlight-meta">${lang === 'ar' ? 'يختار...' : 'Choosing...'}</span>
    `;
    return;
  }

  if (state.state === 'AWAITING_EXCHANGE') {
    const actor = state.players[state.turnIndex];
    bar.className = 'action-spotlight-bar visible tone-mint';
    bar.innerHTML = `
      <div class="spotlight-flow">
        <span class="spotlight-action-pill">🔄 ${lang === 'ar' ? 'تبديل السفير' : 'Exchange'}</span>
        <span class="spotlight-actor">${actor ? escapeHtml(actor.name) : ''}</span>
      </div>
      <span class="spotlight-meta">${lang === 'ar' ? 'مع الكومة' : 'Deck'}</span>
    `;
    return;
  }

  const latestLog = state.logs && state.logs[0];
  if (latestLog && state.state === 'TURN_START') {
    bar.className = 'action-spotlight-bar visible tone-muted';
    bar.innerHTML = `
      <div class="spotlight-flow" style="font-weight: 700; color: #cbd5e1;">
        <span>${escapeHtml(lang === 'ar' ? latestLog.ar : latestLog.en)}</span>
      </div>
      <span class="spotlight-meta">#${state.turnNumber || 1}</span>
    `;
    return;
  }

  bar.className = 'action-spotlight-bar';
  bar.innerHTML = '';
}

export function renderCardTracker(state) {
  const pop = el('card-tracker-popover');
  if (!pop) return;
  const lang = store.lang;
  const revealed = state.revealedCounts || {};
  const roles =
    Array.isArray(state.activeRoles) && state.activeRoles.length
      ? state.activeRoles
      : ['duke', 'assassin', 'captain', 'ambassador', 'contessa'];
  const maxCopies = state.copiesPerRole || 3;
  const rowsHtml = roles
    .map((role) => {
      const meta = ROLE_META[role];
      if (!meta) return '';
      const dead = Math.min(maxCopies, revealed[role] || 0);
      const alive = maxCopies - dead;
      const pips = Array.from({ length: maxCopies }, (_, idx) =>
        `<span class="tracker-pip ${idx < alive ? 'alive' : 'dead'}" style="--pip-color:${meta.color};"></span>`
      ).join('');
      return `
        <div class="tracker-role-row">
          <span class="tracker-role-name">${meta.icon} ${lang === 'ar' ? meta.ar : meta.en}</span>
          <span class="tracker-pips">${pips}</span>
          <span class="tracker-count">${alive}/${maxCopies}</span>
        </div>
      `;
    })
    .join('');

  pop.innerHTML = `
    <div class="tracker-header">
      <span>🃏 ${lang === 'ar' ? 'متعقب البطاقات' : 'Card Tracker'}</span>
      <span>${lang === 'ar' ? `الكومة: ${state.deckCount}` : `Deck: ${state.deckCount}`}</span>
    </div>
    ${rowsHtml}
    <div class="tracker-note">${
      lang === 'ar' ? 'النقاط الملوّنة لا تزال سرية أو في الكومة' : 'Lit pips remain hidden or in deck'
    }</div>
  `;
}

export function renderEventLog(state) {
  const logList = el('event-log-list');
  if (!logList) return;
  const lang = store.lang;
  logList.innerHTML = (state.logs || [])
    .map(
      (item) => `
      <div class="log-item type-${item.type || 'system'}">
        ${escapeHtml(lang === 'ar' ? item.ar : item.en)}
      </div>
    `
    )
    .join('');
}

export function renderGameBoard(state, actions = {}) {
  const lang = store.lang;
  const myPlayerId = store.myPlayerId;
  const me = state.players.find((p) => p.id === myPlayerId) || state.players[0];
  const currentTurnPlayer = state.players[state.turnIndex];
  const isMyTurn = currentTurnPlayer && currentTurnPlayer.id === myPlayerId;

  const deckBadge = el('deck-count-badge');
  if (deckBadge) deckBadge.textContent = state.deckCount;

  // 0. Series & Active Royal Decree micro pills
  const seriesPill = el('series-round-pill');
  if (seriesPill) {
    if (state.series && state.series.totalRounds > 1) {
      seriesPill.style.display = 'inline-flex';
      seriesPill.textContent =
        lang === 'ar'
          ? `🏆 الجولة ${state.series.currentRound}/${state.series.totalRounds}`
          : `🏆 R${state.series.currentRound}/${state.series.totalRounds}`;
    } else {
      seriesPill.style.display = 'none';
    }
  }

  const decreePill = el('active-decree-pill');
  if (decreePill) {
    if (state.activeDecree && ROYAL_DECREES[state.activeDecree.id]) {
      const dMeta = ROYAL_DECREES[state.activeDecree.id];
      decreePill.style.display = 'inline-flex';
      decreePill.style.setProperty('--decree-color', dMeta.color);
      decreePill.title = lang === 'ar' ? dMeta.descAr : dMeta.descEn;
      decreePill.textContent = `${dMeta.icon} ${lang === 'ar' ? dMeta.ar : dMeta.en} (${state.activeDecree.turnsRemaining})`;
    } else {
      decreePill.style.display = 'none';
    }
  }

  const treasuryPill = el('treasury-reserve-pill');
  if (treasuryPill) {
    if (state.settings?.reformation) {
      treasuryPill.style.display = 'inline-flex';
      const aliveCount = state.players.filter((p) => p.alive).length;
      const unlockedSuffix =
        state.allSameFaction && aliveCount > 1
          ? ` · 🔓 ${lang === 'ar' ? 'الاستهداف مفتوح' : 'All Unlocked'}`
          : '';
      treasuryPill.textContent = `🏛️ ${lang === 'ar' ? 'الخزانة' : 'Treasury'}: ${state.treasury || 0} 🪙${unlockedSuffix}`;
    } else {
      treasuryPill.style.display = 'none';
    }
  }

  // 1. Clean Top Status Bar + 1-line Latest Event Ticker
  const banner = el('game-status-banner');
  if (banner) {
    banner.classList.toggle('my-turn', isMyTurn && state.state === 'TURN_START');
    banner.classList.toggle(
      'alert-reaction',
      state.state === 'AWAITING_ACTION_REACTION' ||
        state.state === 'AWAITING_BLOCK_REACTION' ||
        (state.state === 'AWAITING_LOSE_INFLUENCE' &&
          state.pendingLoss &&
          state.pendingLoss.playerId === myPlayerId)
    );
  }

  const headline = el('turn-headline-text');
  if (headline) {
    if (state.state === 'GAME_OVER' && state.winner) {
      headline.innerHTML =
        lang === 'ar'
          ? `👑 الفائز هو <span style="color: ${state.winner.color};">${escapeHtml(state.winner.name)}</span>!`
          : `👑 <span style="color: ${state.winner.color};">${escapeHtml(state.winner.name)}</span> Wins!`;
    } else if (isMyTurn && state.state === 'TURN_START') {
      headline.innerHTML =
        lang === 'ar'
          ? `🟢 دورك الآن يا <span style="color: #fbbf24;">${escapeHtml(me.name)}</span>`
          : `🟢 Your Turn, <span style="color: #fbbf24;">${escapeHtml(me.name)}</span>`;
    } else if (currentTurnPlayer) {
      headline.innerHTML =
        lang === 'ar'
          ? `⏳ الدور عند <span style="color: ${currentTurnPlayer.color};">${escapeHtml(currentTurnPlayer.name)}</span>`
          : `⏳ <span style="color: ${currentTurnPlayer.color};">${escapeHtml(currentTurnPlayer.name)}'s</span> Turn`;
    }
  }

  const latestLog = state.logs && state.logs[0];
  const logTicker = el('latest-log-ticker');
  if (logTicker) {
    logTicker.textContent = latestLog ? (lang === 'ar' ? latestLog.ar : latestLog.en) : '';
  }

  // 2. Clean Players Row (Opponents + You) with Live Seat Status Chips
  const seatsGrid = el('players-seats-grid');
  if (seatsGrid) {
    const isHostViewer = state.hostId === myPlayerId;
    const opponentCount = state.isSpectator
      ? state.players.length
      : state.players.filter((p) => p.id !== myPlayerId).length;
    seatsGrid.dataset.opponents = String(opponentCount);
    seatsGrid.dataset.reformation = state.settings?.reformation ? '1' : '0';
    seatsGrid.innerHTML = state.players
      .map((p, idx) => {
        const isTurn = idx === state.turnIndex && state.state !== 'GAME_OVER';
        const isMe = p.id === myPlayerId;
        const canTarget =
          store.selectedAction &&
          isMyTurn &&
          state.state === 'TURN_START' &&
          p.alive &&
          p.id !== myPlayerId &&
          (store.selectedAction !== 'steal' || p.coins > 0) &&
          (!state.settings?.reformation ||
            state.allSameFaction ||
            store.selectedAction === 'convert_other' ||
            !me?.faction ||
            p.faction !== me.faction);

        let chipClass = '';
        let chipText = '';
        if (!p.alive) {
          chipClass = 'eliminated';
          chipText = lang === 'ar' ? '💀 خرج' : '💀 Out';
        } else if (!p.isBot && !p.connected) {
          chipClass = 'offline';
          chipText = lang === 'ar' ? '🔌 منقطع' : '🔌 Offline';
        } else if (
          state.state === 'AWAITING_LOSE_INFLUENCE' &&
          state.pendingLoss &&
          state.pendingLoss.playerId === p.id
        ) {
          chipClass = 'targeted';
          chipText = lang === 'ar' ? '💔 يخسر بطاقة' : '💔 Losing card';
        } else if (
          state.state === 'AWAITING_BLOCK_REACTION' &&
          state.pendingBlock &&
          state.pendingBlock.blockerId === p.id
        ) {
          chipClass = 'blocking';
          chipText = lang === 'ar' ? '🛡️ يصد' : '🛡️ Blocking';
        } else if (
          state.state === 'AWAITING_ACTION_REACTION' &&
          state.pendingAction &&
          state.pendingAction.targetId === p.id
        ) {
          chipClass = 'targeted';
          chipText = lang === 'ar' ? '🎯 مستهدف' : '🎯 Targeted';
        } else if (
          (state.state === 'AWAITING_ACTION_REACTION' || state.state === 'AWAITING_BLOCK_REACTION') &&
          state.passedPlayerIds &&
          state.passedPlayerIds.includes(p.id)
        ) {
          chipClass = 'passed';
          chipText = lang === 'ar' ? '✅ مرّر' : '✅ Passed';
        } else if (
          (state.state === 'AWAITING_ACTION_REACTION' && (state.eligibleActionReactors || []).includes(p.id)) ||
          (state.state === 'AWAITING_BLOCK_REACTION' && (state.eligibleBlockReactors || []).includes(p.id))
        ) {
          chipClass = 'waiting';
          chipText = lang === 'ar' ? '⏳ يقرر' : '⏳ Deciding';
        } else if (isTurn && state.state !== 'GAME_OVER') {
          chipClass = 'acting';
          chipText = lang === 'ar' ? '⚡ دوره' : '⚡ Turn';
        }

        const showBotTakeover =
          isHostViewer && !p.isBot && !p.connected && p.alive && state.state !== 'GAME_OVER';

        const miniCardsHTML = p.influences
          .map((inf, cIdx) => {
            const noteKey = `${p.id}:${cIdx}`;
            if (inf.revealed && store.bluffNotes && store.bluffNotes[noteKey]) {
              delete store.bluffNotes[noteKey];
            }
            const showFace = inf.revealed || state.state === 'GAME_OVER';
            const privateNote =
              !showFace && !isMe && !state.isSpectator && store.bluffNotes
                ? store.bluffNotes[noteKey] || null
                : null;
            const noteTarget =
              !showFace && !isMe && !state.isSpectator
                ? { playerId: p.id, cardIdx: cIdx }
                : null;
            return buildCardHTML(showFace ? inf.role : 'hidden', {
              size: 'mini',
              revealed: inf.revealed,
              privateNote,
              noteTarget,
            });
          })
          .join('');

        const pers = p.isBot && p.botPersonality ? BOT_PERSONALITIES[p.botPersonality] : null;
        const persTag = pers
          ? `<span class="bot-personality-pill" style="--pers-color:${pers.color};">${pers.icon}</span>`
          : '';
        const factionMeta = p.faction && FACTIONS[p.faction] ? FACTIONS[p.faction] : null;
        const factionShortAr = p.faction === 'loyalist' ? 'موالٍ' : 'إصلاحي';
        const factionChip = factionMeta
          ? `<span class="seat-faction-chip faction-${p.faction}" title="${escapeHtml(lang === 'ar' ? factionMeta.ar : factionMeta.en)}"><span>${factionMeta.icon}</span><span class="seat-faction-label">${lang === 'ar' ? factionShortAr : factionMeta.en}</span></span>`
          : '';

        const displayName = p.isBot ? String(p.name || '').replace(/\s*🤖/g, '').trim() : p.name;
        const hasStatusRow = Boolean(chipText || factionChip || showBotTakeover || p.wins);

        return `
          <div class="player-seat-card ${isMe ? 'is-me-seat' : ''} ${isTurn ? 'active-turn' : ''} ${!p.alive ? 'eliminated' : ''} ${canTarget ? 'targetable' : ''}"
               data-seat-player-id="${p.id}"
               data-target-player-id="${canTarget ? p.id : ''}"
               style="border-top: 4px solid ${p.color};">
            <div class="seat-header">
              <div class="seat-name-wrap">
                <span class="seat-color-bar" style="background: ${p.color};"></span>
                <span class="seat-name-text" dir="auto">${escapeHtml(displayName)}</span>
                ${persTag}
                ${isMe ? `<span style="font-size: 0.7rem; color: #38bdf8;">(${lang === 'ar' ? 'أنت' : 'You'})</span>` : ''}
              </div>
              <div class="coin-badge">🪙 ${p.coins}</div>
            </div>

            <div class="seat-mini-cards">${miniCardsHTML}</div>

            ${
              hasStatusRow
                ? `<div class="seat-status-row">
                    ${chipText ? `<span class="seat-status-chip ${chipClass}">${chipText}</span>` : ''}
                    ${factionChip}
                    ${
                      showBotTakeover
                        ? `<button type="button" class="seat-bot-takeover-btn" data-replace-bot-id="${p.id}" title="${
                            lang === 'ar' ? 'استبدال ببوت' : 'Replace with bot'
                          }">🤖+</button>`
                        : p.wins
                        ? `<span class="seat-wins-mini">🏆${p.wins}</span>`
                        : ''
                    }
                  </div>`
                : ''
            }

            ${
              canTarget
                ? `<div style="text-align: center; padding: 0.25rem; border-radius: 7px; background: rgba(239,68,68,0.25); color: #fca5a5; font-weight: 800; font-size: 0.76rem;">
                     🎯 ${lang === 'ar' ? 'اضغط للاستهداف' : 'Click to Target'}
                   </div>`
                : ''
            }
          </div>
        `;
      })
      .join('');

    seatsGrid.querySelectorAll('[data-replace-bot-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        actions.sendCommand?.('replace_with_bot', { targetId: btn.getAttribute('data-replace-bot-id') });
      });
    });

    seatsGrid.querySelectorAll('[data-target-player-id]').forEach((cardEl) => {
      const targetId = cardEl.getAttribute('data-target-player-id');
      if (targetId) {
        cardEl.addEventListener('click', () => {
          const act = store.selectedAction;
          store.selectedAction = null;
          const badge = el('target-instruction-badge');
          if (badge) badge.style.display = 'none';
          actions.sendCommand?.('declare_action', { actionId: act, targetId });
        });
      }
    });

    seatsGrid.querySelectorAll('[data-inspect-role]').forEach((cEl) => {
      cEl.addEventListener('click', (e) => {
        if (store.selectedAction) return;
        e.stopPropagation();
        openCardInspector(cEl.getAttribute('data-inspect-role'));
      });
    });

    seatsGrid.querySelectorAll('[data-note-player]').forEach((cEl) => {
      cEl.addEventListener('click', (e) => {
        if (store.selectedAction) return;
        e.stopPropagation();
        const playerId = cEl.getAttribute('data-note-player');
        const cardIdx = cEl.getAttribute('data-note-idx');
        actions.openBluffNotePopover?.(playerId, cardIdx, cEl.getBoundingClientRect());
      });
    });
  }

  // 4. Bottom My Hand Bar (or Spectator Bar)
  const handBar = document.querySelector('.my-hand-bar');
  const specBar = el('spectator-hand-bar');
  if (state.isSpectator) {
    if (handBar) handBar.style.display = 'none';
    if (specBar) {
      specBar.style.display = 'flex';
      const specCount = (state.spectators || []).length;
      specBar.innerHTML = `
        <span>👁️ ${lang === 'ar' ? 'أنت تشاهد المباراة مباشرة' : 'Spectating Live Match'}</span>
        <span class="spectator-count-pill">${specCount} ${lang === 'ar' ? 'مشاهد' : 'watching'}</span>
      `;
    }
    return;
  }
  if (specBar) specBar.style.display = 'none';
  if (handBar) handBar.style.display = '';

  if (me) {
    const colorDot = el('my-color-dot');
    if (colorDot) colorDot.style.background = me.color;
    const playerTag = el('my-player-tag');
    if (playerTag) playerTag.textContent = me.name;
    const coinsCount = el('my-coins-count');
    if (coinsCount) coinsCount.textContent = me.coins;

    const myFactionPill = el('my-faction-pill');
    if (myFactionPill) {
      if (me.faction && FACTIONS[me.faction]) {
        const fMeta = FACTIONS[me.faction];
        const myFactionShortAr = me.faction === 'loyalist' ? 'موالٍ' : 'إصلاحي';
        myFactionPill.style.display = 'inline-flex';
        myFactionPill.className = `faction-pill faction-${me.faction}`;
        myFactionPill.textContent = `${fMeta.icon} ${lang === 'ar' ? myFactionShortAr : fMeta.en}`;
      } else {
        myFactionPill.style.display = 'none';
      }
    }

    const mustChooseLoss =
      state.state === 'AWAITING_LOSE_INFLUENCE' &&
      state.pendingLoss &&
      state.pendingLoss.playerId === myPlayerId;

    const handBar = document.querySelector('.my-hand-bar');
    if (handBar) {
      handBar.classList.toggle('my-turn-active', isMyTurn && state.state === 'TURN_START');
      handBar.classList.toggle('must-lose-active', mustChooseLoss);
    }

    const myCardsContainer = el('my-cards-container');
    if (myCardsContainer) {
      myCardsContainer.innerHTML = me.influences
        .map((inf, idx) => {
          const masked = store.peekActive && !inf.revealed && !mustChooseLoss;
          return buildCardHTML(masked ? 'hidden' : inf.role, {
            size: 'large',
            revealed: inf.revealed,
            selectableLoss: mustChooseLoss && !inf.revealed,
            cardIndex: idx,
          });
        })
        .join('');

      myCardsContainer.querySelectorAll('.coup-card').forEach((cardEl) => {
        cardEl.addEventListener('click', () => {
          if (mustChooseLoss && cardEl.hasAttribute('data-loss-index')) {
            const idx = parseInt(cardEl.getAttribute('data-loss-index'), 10);
            triggerHaptic([20, 30, 20]);
            actions.sendCommand?.('choose_loss', { cardIndex: idx });
            return;
          }
          if (store.peekActive && !cardEl.hasAttribute('data-inspect-role')) {
            store.peekActive = false;
            updatePeekButtonUI();
            if (typeof actions.rerender === 'function') actions.rerender();
            else renderGameBoard(state, actions);
            return;
          }
          const role = cardEl.getAttribute('data-inspect-role');
          if (role) openCardInspector(role);
        });
      });
    }
  }
}

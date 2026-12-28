import { t } from './shared/i18n.js';
import { soundEngine } from './audio/soundEngine.js';
import { fxEngine } from './fx/fxDirector.js';
import { SessionClient } from './transport/sessionClient.js';
import {
  store,
  el,
  triggerHaptic,
  showScreen,
  showHomeError,
  showReactionToast,
  updateConnectionBadge,
  updateHomeTabUI,
  applyLanguage,
} from './ui/store.js';
import { updateCardStyleLabel, updatePeekButtonUI } from './ui/cards.js';
import { renderLobby, updateLobbyHostStatus } from './ui/lobbyView.js';
import {
  renderGameBoard,
  renderActionSpotlight,
  renderCardTracker,
  updatePhaseTimerBar,
  stopPhaseTimer,
  renderEventLog,
} from './ui/boardView.js';
import { renderDynamicPrompt } from './ui/promptView.js';
import { renderActionButtons } from './ui/actionsView.js';
import { initBindings, updateProfileUiBadges } from './ui/bindings.js';
import { recordMatchResult } from './ui/profileStore.js';

let session = null;

function buildActions() {
  return {
    sendCommand: (eventName, payload = {}, cb) => {
      session?.sendCommand(eventName, payload, cb);
    },
    createRoom: (playerName, withBots = false) => {
      if (!session) return;
      if (withBots) {
        session.createP2PRoom(playerName, true);
        return;
      }
      if (session.getTransportMode() === 'socketio') {
        session.sendCommand('create_room', { playerName, playerId: store.myPlayerId }, (res) => {
          if (res && res.error) showHomeError(res.error);
        });
      } else {
        session.createP2PRoom(playerName, false);
      }
    },
    joinRoom: (roomCode, playerName, spectate = false) => {
      if (!session) return;
      if (session.getTransportMode() === 'socketio') {
        session.sendCommand(
          'join_room',
          { roomCode, playerName, playerId: store.myPlayerId, spectate: Boolean(spectate) },
          (res) => {
            if (res && res.error) {
              showHomeError(
                store.lang === 'ar'
                  ? 'الغرفة غير موجودة أو ممتلئة'
                  : `Error: ${res.error}`
              );
            }
          }
        );
      } else {
        session.joinP2PRoom(roomCode, playerName, { spectate: Boolean(spectate) });
      }
    },
    leaveRoom: () => {
      stopPhaseTimer();
      if (fxEngine && typeof fxEngine.reset === 'function') fxEngine.reset();
      session?.destroyServerless({ sendLeave: true });
      store.roomState = null;
      store.lastRenderedState = null;
      store.selectedAction = null;
      store.selectedTargetId = null;
      store.exchangeSelection = [];
      store.bluffNotes = {};
      store.isServerlessHost = false;
      store.hostTransportStatus = 'idle';
      updateLobbyHostStatus('idle', false);
      document.body.classList.remove(
        'phase-my-turn',
        'phase-alert',
        'phase-block',
        'phase-exchange',
        'phase-examine'
      );
      showScreen('screen-home');
    },
    rerender: () => {
      if (store.roomState) renderRoomState(store.roomState);
    },
    applyLanguage: () => {
      applyLanguage(() => {
        updateCardStyleLabel();
        updatePeekButtonUI();
        if (store.roomState) renderRoomState(store.roomState);
      });
    },
  };
}

const actions = buildActions();

export function handleIncomingState(state) {
  if (!state) return;

  // Reset FX state when switching rooms
  if (
    store.roomState &&
    state.roomCode &&
    store.roomState.roomCode &&
    store.roomState.roomCode !== state.roomCode &&
    fxEngine
  ) {
    fxEngine.reset();
  }

  // Play structured audio & GPU FX for new events (fallback to legacy log sounds if server lacks recentEvents)
  const hasStructuredEvents = Array.isArray(state.recentEvents);
  if (hasStructuredEvents && fxEngine) {
    fxEngine.processState(state, {
      myPlayerId: store.myPlayerId,
      lang: store.lang,
      soundEngine,
      cardStyle: store.cardStyle,
    });
  } else if (state.logs && state.logs.length > 0) {
    const topLog = state.logs[0];
    if (topLog.id !== store.prevLogTopId) {
      store.prevLogTopId = topLog.id;
      if (topLog.type === 'victory') soundEngine.victory();
      else if (topLog.type === 'challenge_win' || topLog.type === 'challenge_fail')
        soundEngine.challenge();
      else if (topLog.type === 'block' || topLog.type === 'block_success') soundEngine.block();
      else if (topLog.type === 'loss' || topLog.type === 'elimination') soundEngine.eliminate();
      else if (topLog.type === 'effect' || topLog.actionId === 'income') soundEngine.coin();
      else soundEngine.card();
    }
  }

  // Subtle haptics, turn chime & phase-reactive ambient tabletop glow
  const currentP = state.players && state.players[state.turnIndex];
  const isMyTurnNow = state.state === 'TURN_START' && currentP && currentP.id === store.myPlayerId;
  const mustLoseNow =
    state.state === 'AWAITING_LOSE_INFLUENCE' &&
    state.pendingLoss &&
    state.pendingLoss.playerId === store.myPlayerId;
  const canReactAction =
    state.state === 'AWAITING_ACTION_REACTION' &&
    (state.eligibleActionReactors || []).includes(store.myPlayerId) &&
    !(state.passedPlayerIds || []).includes(store.myPlayerId);
  const canReactBlock =
    state.state === 'AWAITING_BLOCK_REACTION' &&
    (state.eligibleBlockReactors || []).includes(store.myPlayerId) &&
    !(state.passedPlayerIds || []).includes(store.myPlayerId);

  document.body.classList.toggle('phase-my-turn', Boolean(isMyTurnNow));
  document.body.classList.toggle('phase-alert', Boolean(mustLoseNow || canReactAction));
  document.body.classList.toggle(
    'phase-block',
    Boolean(state.state === 'AWAITING_BLOCK_REACTION')
  );
  document.body.classList.toggle('phase-exchange', Boolean(state.state === 'AWAITING_EXCHANGE'));
  document.body.classList.toggle(
    'phase-examine',
    Boolean(state.state === 'AWAITING_EXAMINE_TARGET' || state.state === 'AWAITING_EXAMINE_DECISION')
  );

  // Clear private bluff notes on lobby or fresh match start
  const hasMatchStartEvent =
    Array.isArray(state.recentEvents) &&
    state.recentEvents.some((ev) => ev && ev.kind === 'match_start');
  if (
    state.state === 'LOBBY' ||
    (state.state === 'TURN_START' &&
      state.turnNumber === 1 &&
      (store.lastMatchStateName === 'GAME_OVER' || store.lastMatchStateName === 'LOBBY')) ||
    (hasMatchStartEvent && store.lastMatchStateName === 'GAME_OVER')
  ) {
    store.bluffNotes = {};
  }
  store.lastMatchStateName = state.state;

  // Record finished match into local progression profile
  if (state.state === 'GAME_OVER' && state.winner && !state.isSpectator) {
    const matchKey = `${state.roomCode}:${state.turnNumber}:${state.winner.id}:${
      (state.series && state.series.currentRound) || 1
    }`;
    if (store.profileSyncedMatchKey !== matchKey) {
      store.profileSyncedMatchKey = matchKey;
      recordMatchResult(state, store.myPlayerId);
      updateProfileUiBadges();
    }
  }

  let alertSig = '';
  if (mustLoseNow) alertSig = `loss:${state.turnNumber}:${state.pendingLoss.playerId}`;
  else if (canReactAction)
    alertSig = `reactA:${state.turnNumber}:${state.pendingAction && state.pendingAction.type}`;
  else if (canReactBlock)
    alertSig = `reactB:${state.turnNumber}:${state.pendingBlock && state.pendingBlock.blockerId}`;
  else if (isMyTurnNow) alertSig = `turn:${state.turnNumber}`;

  if (alertSig && alertSig !== store.prevAlertSig) {
    if (mustLoseNow || canReactAction || canReactBlock) triggerHaptic([22, 40, 22]);
    else if (isMyTurnNow) {
      triggerHaptic(18);
      if (typeof soundEngine.turnChime === 'function') soundEngine.turnChime();
    }
  }
  store.prevAlertSig = alertSig;
  store.lastMyTurn = Boolean(isMyTurnNow);
  store.prevPhaseKey = `${state.state}:${state.turnNumber || 0}`;

  updatePhaseTimerBar(state);
  store.roomState = state;
  renderRoomState(state);
}

export function renderRoomState(state) {
  if (!state) return;
  store.lastRenderedState = state;

  if (state.state === 'LOBBY') {
    showScreen('screen-lobby');
    renderLobby(state, actions);
    return;
  }

  showScreen('screen-game');
  const me = state.players.find((p) => p.id === store.myPlayerId) || state.players[0];
  const currentTurnPlayer = state.players[state.turnIndex];
  const isMyTurn = Boolean(currentTurnPlayer && currentTurnPlayer.id === store.myPlayerId);

  renderGameBoard(state, actions);
  renderActionSpotlight(state);
  renderCardTracker(state);
  renderDynamicPrompt(state, me, actions);
  renderActionButtons(state, me, isMyTurn, actions);
  renderEventLog(state);
}

function bootstrap() {
  session = new SessionClient({
    myPlayerId: store.myPlayerId,
    getLang: () => store.lang,
    onState: (state) => handleIncomingState(state),
    onReaction: (payload) => showReactionToast(payload),
    onJoinError: (err) => {
      const submitBtn = el('btn-submit-room');
      if (submitBtn) submitBtn.disabled = false;
      updateHomeTabUI();
      const errorMap = {
        ROOM_FULL:
          store.lang === 'ar' ? 'الغرفة ممتلئة.' : 'Room is full.',
        GAME_ALREADY_IN_PROGRESS:
          store.lang === 'ar'
            ? 'اللعبة بدأت بالفعل في هذه الغرفة.'
            : 'This game has already started.',
        TIMEOUT:
          store.lang === 'ar'
            ? 'تعذر الوصول للغرفة. تأكد من الكود وأن المضيف لا يزال فاتحاً الصفحة.'
            : 'Could not reach room. Check the code and ensure host still has the page open.',
        UNAVAILABLE:
          store.lang === 'ar'
            ? 'تعذر تحميل خدمة الاتصال. أعد تحميل الصفحة.'
            : 'Connection service unavailable. Please refresh the page.',
      };
      showHomeError(
        errorMap[err] || (store.lang === 'ar' ? `خطأ: ${err}` : `Error: ${err}`)
      );
    },
    onConnectionChange: (mode) => updateConnectionBadge(mode),
    onHostStatusChange: (status) => {
      store.isServerlessHost = Boolean(session?.isServerlessHost());
      updateLobbyHostStatus(status, store.isServerlessHost);
    },
    onHostMigrated: () => {
      store.isServerlessHost = Boolean(session?.isServerlessHost());
      showReactionToast({
        playerName: 'System',
        playerColor: '#10b981',
        emoji: '🔄',
        text: t(store.lang, 'host_migrated'),
      });
    },
    onClientConnectingStatus: (status) => {
      const submitBtn = el('btn-submit-room');
      const submitText = el('submit-room-text');
      if (status === 'connecting') {
        if (submitBtn) submitBtn.disabled = true;
        if (submitText) {
          submitText.textContent =
            store.lang === 'ar' ? 'جاري الاتصال بالغرفة...' : 'Connecting to room...';
        }
      } else if (status === 'waiting_host') {
        if (submitText) {
          submitText.textContent =
            store.lang === 'ar' ? 'بانتظار رد المضيف...' : 'Waiting for host response...';
        }
      } else if (
        status === 'joined' ||
        status === 'connected' ||
        status === 'idle' ||
        status === 'reset'
      ) {
        if (submitBtn) submitBtn.disabled = false;
        updateHomeTabUI();
      }
    },
  });

  initBindings(actions);
  session.initTransport();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
}

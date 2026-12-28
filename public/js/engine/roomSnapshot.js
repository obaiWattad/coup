import { getRolesForMode } from './constants.js';

function deepClone(value) {
  if (value === null || value === undefined) return value;
  return JSON.parse(JSON.stringify(value));
}

function sanitizePending(obj) {
  if (!obj) return null;
  const { wasBluff, ...rest } = obj;
  void wasBluff;
  return rest;
}

export function serializeStateForPlayer(room, viewerId) {
  const isSpectator = Boolean(
    viewerId &&
      !room.players.some((p) => p.id === viewerId) &&
      Array.isArray(room.spectators) &&
      room.spectators.some((s) => s.id === viewerId)
  );
  const mode = (room.settings && room.settings.mode) || 'classic';
  const activeRoles = getRolesForMode(mode);

  let serializedExamine = null;
  if (room.examinePool) {
    const canSeeRole =
      viewerId === room.examinePool.actorId ||
      viewerId === room.examinePool.targetId ||
      room.state === 'GAME_OVER';
    serializedExamine = {
      actorId: room.examinePool.actorId,
      targetId: room.examinePool.targetId,
      cardIndex: room.examinePool.cardIndex,
      role: canSeeRole ? room.examinePool.role : 'hidden',
    };
  }

  return {
    roomCode: room.roomCode,
    hostId: room.hostId,
    state: room.state,
    stateVersion: room.stateVersion || 0,
    turnIndex: room.turnIndex,
    turnNumber: room.turnNumber,
    deckCount: room.deck.length,
    treasury: room.treasury || 0,
    copiesPerRole: room.copiesPerRole || 3,
    maxPlayers: typeof room.getMaxPlayers === 'function' ? room.getMaxPlayers() : 6,
    allSameFaction: typeof room.areAllAliveSameFaction === 'function' ? room.areAllAliveSameFaction() : true,
    settings: {
      turnTimerSec: 0,
      mode: 'classic',
      royalDecrees: false,
      seriesRounds: 1,
      reformation: false,
      ...(room.settings || {}),
    },
    activeRoles,
    activeDecree: room.activeDecree ? { ...room.activeDecree } : null,
    series: room.series ? deepClone(room.series) : { totalRounds: 1, currentRound: 0, scores: {}, roundWins: {}, championId: null, completed: false },
    spectators: Array.isArray(room.spectators)
      ? room.spectators.map((s) => ({ id: s.id, name: s.name, color: s.color || '#14b8a6' }))
      : [],
    isSpectator,
    phaseRemainingMs:
      room.phaseDeadline != null ? Math.max(0, room.phaseDeadline - Date.now()) : null,
    phaseDurationMs:
      room.settings && room.settings.turnTimerSec > 0 ? room.settings.turnTimerSec * 1000 : null,
    stats: { ...room.stats },
    matchSummary: room.state === 'GAME_OVER' && room.matchSummary ? deepClone(room.matchSummary) : null,
    revealedCounts: room.getRevealedCountsMap(),
    recentEvents: room.recentEvents.slice(-24),
    pendingAction: sanitizePending(room.pendingAction),
    pendingBlock: sanitizePending(room.pendingBlock),
    pendingLoss: room.pendingLoss,
    passedPlayerIds: room.passedPlayerIds,
    eligibleActionReactors:
      room.state === 'AWAITING_ACTION_REACTION' ? room.getEligibleReactorsForAction() : [],
    eligibleBlockReactors:
      room.state === 'AWAITING_BLOCK_REACTION' ? room.getEligibleReactorsForBlock() : [],
    exchangePool:
      room.exchangePool && room.exchangePool.playerId === viewerId ? room.exchangePool : null,
    examinePool: serializedExamine,
    winner: room.winner
      ? { id: room.winner.id, name: room.winner.name, color: room.winner.color }
      : null,
    logs: room.logs.slice(0, 40),
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      coins: p.coins,
      alive: p.alive,
      connected: p.connected,
      isBot: p.isBot,
      botPersonality: p.botPersonality || null,
      faction: p.faction || null,
      wins: p.wins || 0,
      influences: p.influences.map((inf) => ({
        revealed: inf.revealed,
        role: p.id === viewerId || inf.revealed || room.state === 'GAME_OVER' ? inf.role : 'hidden',
      })),
    })),
  };
}

export function exportRoomSnapshot(room) {
  return deepClone({
    roomCode: room.roomCode,
    hostId: room.hostId,
    state: room.state,
    players: room.players,
    spectators: room.spectators || [],
    deck: room.deck,
    treasury: room.treasury || 0,
    copiesPerRole: room.copiesPerRole || 3,
    turnIndex: room.turnIndex,
    pendingAction: room.pendingAction,
    pendingBlock: room.pendingBlock,
    pendingLoss: room.pendingLoss,
    exchangePool: room.exchangePool,
    examinePool: room.examinePool || null,
    passedPlayerIds: room.passedPlayerIds,
    logs: room.logs,
    winner: room.winner,
    turnNumber: room.turnNumber,
    lastHighlight: room.lastHighlight,
    eventSeq: room.eventSeq,
    recentEvents: room.recentEvents,
    settings: room.settings,
    activeDecree: room.activeDecree || null,
    decreeCooldown: room.decreeCooldown ?? 1,
    lastDecreeId: room.lastDecreeId || null,
    series: room.series || null,
    playerStats: room.playerStats || {},
    bluffHighlights: room.bluffHighlights || [],
    matchSummary: room.matchSummary || null,
    eliminatedOrder: room.eliminatedOrder || [],
    stats: room.stats,
    stateVersion: room.stateVersion || 0,
    phaseRemainingMs:
      room.phaseDeadline != null ? Math.max(0, room.phaseDeadline - Date.now()) : null,
  });
}

export function hydrateRoomFromSnapshot(room, snap) {
  const s = deepClone(snap || {});
  room.roomCode = s.roomCode;
  room.hostId = s.hostId ?? null;
  room.state = s.state || 'LOBBY';
  room.players = Array.isArray(s.players) ? s.players : [];
  room.spectators = Array.isArray(s.spectators) ? s.spectators : [];
  room.deck = Array.isArray(s.deck) ? s.deck : [];
  room.treasury = typeof s.treasury === 'number' ? s.treasury : 0;
  room.copiesPerRole = typeof s.copiesPerRole === 'number' ? s.copiesPerRole : 3;
  room.turnIndex = Number.isInteger(s.turnIndex) ? s.turnIndex : 0;
  room.pendingAction = s.pendingAction ?? null;
  room.pendingBlock = s.pendingBlock ?? null;
  room.pendingLoss = s.pendingLoss ?? null;
  room.exchangePool = s.exchangePool ?? null;
  room.examinePool = s.examinePool ?? null;
  room.passedPlayerIds = Array.isArray(s.passedPlayerIds) ? s.passedPlayerIds : [];
  room.logs = Array.isArray(s.logs) ? s.logs : [];
  if (s.winner && s.winner.id) {
    room.winner = room.players.find((p) => p.id === s.winner.id) || s.winner;
  } else {
    room.winner = s.winner ?? null;
  }
  room.turnNumber = typeof s.turnNumber === 'number' ? s.turnNumber : 1;
  room.lastHighlight = s.lastHighlight ?? null;
  room.eventSeq = typeof s.eventSeq === 'number' ? s.eventSeq : 0;
  room.recentEvents = Array.isArray(s.recentEvents) ? s.recentEvents : [];
  room.settings = {
    turnTimerSec: 0,
    mode: 'classic',
    royalDecrees: false,
    seriesRounds: 1,
    reformation: false,
    ...(s.settings || {}),
  };
  room.activeDecree = s.activeDecree ?? null;
  room.decreeCooldown = typeof s.decreeCooldown === 'number' ? s.decreeCooldown : 1;
  room.lastDecreeId = s.lastDecreeId ?? null;
  room.series = s.series || room.createEmptySeries(room.settings.seriesRounds || 1);
  room.playerStats = s.playerStats || {};
  room.bluffHighlights = Array.isArray(s.bluffHighlights) ? s.bluffHighlights : [];
  room.matchSummary = s.matchSummary ?? null;
  room.eliminatedOrder = Array.isArray(s.eliminatedOrder) ? s.eliminatedOrder : [];
  room.stats = s.stats ? { ...s.stats } : room.createEmptyStats();
  room.stateVersion = typeof s.stateVersion === 'number' ? s.stateVersion : 0;
  room.phaseDeadline =
    s.phaseRemainingMs != null ? Date.now() + Math.max(0, Number(s.phaseRemainingMs) || 0) : null;
  return room;
}

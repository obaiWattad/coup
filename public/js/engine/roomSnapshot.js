function deepClone(value) {
  if (value === null || value === undefined) return value;
  return JSON.parse(JSON.stringify(value));
}

export function serializeStateForPlayer(room, viewerId) {
  return {
    roomCode: room.roomCode,
    hostId: room.hostId,
    state: room.state,
    stateVersion: room.stateVersion || 0,
    turnIndex: room.turnIndex,
    turnNumber: room.turnNumber,
    deckCount: room.deck.length,
    settings: { ...room.settings },
    phaseRemainingMs:
      room.phaseDeadline != null ? Math.max(0, room.phaseDeadline - Date.now()) : null,
    phaseDurationMs:
      room.settings && room.settings.turnTimerSec > 0 ? room.settings.turnTimerSec * 1000 : null,
    stats: { ...room.stats },
    revealedCounts: room.getRevealedCountsMap(),
    recentEvents: room.recentEvents.slice(-24),
    pendingAction: room.pendingAction,
    pendingBlock: room.pendingBlock,
    pendingLoss: room.pendingLoss,
    passedPlayerIds: room.passedPlayerIds,
    eligibleActionReactors:
      room.state === 'AWAITING_ACTION_REACTION' ? room.getEligibleReactorsForAction() : [],
    eligibleBlockReactors:
      room.state === 'AWAITING_BLOCK_REACTION' ? room.getEligibleReactorsForBlock() : [],
    exchangePool:
      room.exchangePool && room.exchangePool.playerId === viewerId ? room.exchangePool : null,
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
    deck: room.deck,
    turnIndex: room.turnIndex,
    pendingAction: room.pendingAction,
    pendingBlock: room.pendingBlock,
    pendingLoss: room.pendingLoss,
    exchangePool: room.exchangePool,
    passedPlayerIds: room.passedPlayerIds,
    logs: room.logs,
    winner: room.winner,
    turnNumber: room.turnNumber,
    lastHighlight: room.lastHighlight,
    eventSeq: room.eventSeq,
    recentEvents: room.recentEvents,
    settings: room.settings,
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
  room.deck = Array.isArray(s.deck) ? s.deck : [];
  room.turnIndex = Number.isInteger(s.turnIndex) ? s.turnIndex : 0;
  room.pendingAction = s.pendingAction ?? null;
  room.pendingBlock = s.pendingBlock ?? null;
  room.pendingLoss = s.pendingLoss ?? null;
  room.exchangePool = s.exchangePool ?? null;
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
  room.settings = s.settings ? { ...s.settings } : { turnTimerSec: 0 };
  room.stats = s.stats ? { ...s.stats } : room.createEmptyStats();
  room.stateVersion = typeof s.stateVersion === 'number' ? s.stateVersion : 0;
  room.phaseDeadline =
    s.phaseRemainingMs != null ? Date.now() + Math.max(0, Number(s.phaseRemainingMs) || 0) : null;
  return room;
}

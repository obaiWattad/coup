import {
  ROLES,
  ACTIONS,
  FACTIONS,
  PLAYER_COLORS,
  ACTIVE_TIMED_STATES,
  BOT_PERSONALITIES,
  ROYAL_DECREES,
  roleAr,
  getRolesForMode,
  getCopiesPerRole,
  shuffle,
  createDeck,
} from './constants.js';
import { stepBot } from './botAI.js';
import {
  serializeStateForPlayer,
  exportRoomSnapshot,
  hydrateRoomFromSnapshot,
} from './roomSnapshot.js';

export class CoupRoom {
  constructor(roomCode, hostId, hostName) {
    this.roomCode = roomCode;
    this.hostId = hostId;
    this.state = 'LOBBY'; // LOBBY, TURN_START, AWAITING_ACTION_REACTION, AWAITING_BLOCK_REACTION, AWAITING_LOSE_INFLUENCE, AWAITING_EXCHANGE, AWAITING_EXAMINE_TARGET, AWAITING_EXAMINE_DECISION, GAME_OVER
    this.players = [];
    this.spectators = [];
    this.deck = [];
    this.turnIndex = 0;
    this.pendingAction = null;
    this.pendingBlock = null;
    this.pendingLoss = null;
    this.exchangePool = null;
    this.examinePool = null;
    this.passedPlayerIds = [];
    this.logs = [];
    this.winner = null;
    this.turnNumber = 1;
    this.lastHighlight = null;
    this.eventSeq = 0;
    this.recentEvents = [];
    this.settings = { turnTimerSec: 0, mode: 'classic', royalDecrees: false, seriesRounds: 1, reformation: false };
    this.treasury = 0;
    this.copiesPerRole = 3;
    this.activeDecree = null;
    this.decreeCooldown = 1;
    this.lastDecreeId = null;
    this.series = this.createEmptySeries(1);
    this.playerStats = {};
    this.bluffHighlights = [];
    this.matchSummary = null;
    this.eliminatedOrder = [];
    this.phaseDeadline = null;
    this.stats = this.createEmptyStats();
    this.stateVersion = 0;

    if (hostId && hostName) {
      this.addPlayer(hostId, hostName, false);
    }
  }

  bumpVersion() {
    this.stateVersion++;
  }

  createEmptyStats() {
    return {
      bluffsCaught: 0,
      truthProven: 0,
      blocksSucceeded: 0,
      assassinations: 0,
      coups: 0,
      steals: 0,
    };
  }

  createEmptySeries(totalRounds = 1) {
    return {
      totalRounds: Number(totalRounds) || 1,
      currentRound: 0,
      scores: {},
      roundWins: {},
      championId: null,
      completed: false,
    };
  }

  createEmptyPlayerStat() {
    return {
      claimsTotal: 0,
      bluffsAttempted: 0,
      bluffsSucceeded: 0,
      timesCaughtBluffing: 0,
      bluffsCaughtByMe: 0,
      blocksSucceeded: 0,
      assassinations: 0,
      coups: 0,
      steals: 0,
      rolesBluffed: {},
    };
  }

  ensurePlayerStat(playerId) {
    if (!playerId) return null;
    if (!this.playerStats[playerId]) {
      this.playerStats[playerId] = this.createEmptyPlayerStat();
    }
    return this.playerStats[playerId];
  }

  playerHasRole(player, role) {
    if (!player || !role) return false;
    return player.influences.some((inf) => !inf.revealed && inf.role === role);
  }

  getMaxPlayers() {
    return this.settings && this.settings.reformation ? 10 : 6;
  }

  areAllAliveSameFaction() {
    if (!this.settings?.reformation) return true;
    const unique = new Set();
    for (const p of this.getAlivePlayers()) {
      if (p.faction) unique.add(p.faction);
    }
    return unique.size <= 1;
  }

  canTargetPlayer(actor, target, actionId) {
    if (!target || !target.alive || !actor || target.id === actor.id) {
      return { error: 'INVALID_TARGET' };
    }
    if (actionId === 'steal' && target.coins === 0) {
      return { error: 'TARGET_HAS_NO_COINS' };
    }
    if (
      this.settings?.reformation &&
      actionId !== 'convert_other' &&
      !this.areAllAliveSameFaction() &&
      actor.faction &&
      target.faction === actor.faction
    ) {
      return { error: 'SAME_FACTION_TARGET' };
    }
    return { ok: true };
  }

  getActionSpec(actionId) {
    const base = ACTIONS[actionId];
    if (!base) return null;
    if (base.reformationOnly && !(this.settings && this.settings.reformation)) {
      return null;
    }
    const mode = (this.settings && this.settings.mode) || 'classic';
    const spec = { ...base, blockableBy: [...(base.blockableBy || [])] };

    if (mode === 'inquisitor') {
      if (actionId === 'exchange') {
        spec.claimedRole = 'inquisitor';
      } else if (actionId === 'steal') {
        spec.blockableBy = ['captain', 'inquisitor'];
      }
    } else if (actionId === 'examine') {
      return null;
    }

    if (this.activeDecree) {
      if (this.activeDecree.id === 'cheap_blood' && actionId === 'assassinate') {
        spec.cost = 2;
      } else if (this.activeDecree.id === 'coup_discount' && actionId === 'coup') {
        spec.cost = 6;
      } else if (this.activeDecree.id === 'aid_embargo' && actionId === 'foreign_aid') {
        spec.bannedByDecree = true;
      }
    }

    return spec;
  }

  emitEvent(ev) {
    this.recentEvents.push({
      seq: ++this.eventSeq,
      timestamp: Date.now(),
      ...ev,
    });
    if (this.recentEvents.length > 24) {
      this.recentEvents.shift();
    }
    this.bumpVersion();
  }

  refreshPhaseDeadline() {
    const sec = this.settings && this.settings.turnTimerSec ? this.settings.turnTimerSec : 0;
    if (sec > 0 && ACTIVE_TIMED_STATES.has(this.state)) {
      this.phaseDeadline = Date.now() + sec * 1000;
    } else {
      this.phaseDeadline = null;
    }
  }

  setSettings(requesterId, newSettings = {}) {
    if (requesterId !== this.hostId) return { error: 'NOT_HOST' };
    if (this.state !== 'LOBBY') return { error: 'GAME_ALREADY_STARTED' };
    if (newSettings.turnTimerSec !== undefined) {
      const val = Number(newSettings.turnTimerSec);
      if (![0, 20, 35].includes(val)) return { error: 'INVALID_TIMER' };
      this.settings.turnTimerSec = val;
    }
    if (newSettings.mode !== undefined) {
      if (!['classic', 'inquisitor'].includes(newSettings.mode)) return { error: 'INVALID_MODE' };
      this.settings.mode = newSettings.mode;
    }
    if (newSettings.royalDecrees !== undefined) {
      this.settings.royalDecrees = Boolean(newSettings.royalDecrees);
    }
    if (newSettings.seriesRounds !== undefined) {
      const sr = Number(newSettings.seriesRounds);
      if (![1, 3, 5].includes(sr)) return { error: 'INVALID_SERIES_ROUNDS' };
      this.settings.seriesRounds = sr;
      this.series = this.createEmptySeries(sr);
    }
    if (newSettings.reformation !== undefined) {
      const nextRef = Boolean(newSettings.reformation);
      if (!nextRef && this.players.length > 6) {
        return { error: 'TOO_MANY_PLAYERS_FOR_STANDARD' };
      }
      this.settings.reformation = nextRef;
    }
    this.bumpVersion();
    return { ok: true, settings: { ...this.settings } };
  }

  returnToLobby() {
    this.state = 'LOBBY';
    this.pendingAction = null;
    this.pendingBlock = null;
    this.pendingLoss = null;
    this.exchangePool = null;
    this.examinePool = null;
    this.activeDecree = null;
    this.decreeCooldown = 1;
    this.matchSummary = null;
    this.passedPlayerIds = [];
    this.winner = null;
    this.phaseDeadline = null;
    this.treasury = 0;
    for (const p of this.players) {
      p.faction = null;
    }
    this.series = this.createEmptySeries(this.settings.seriesRounds || 1);
    this.bumpVersion();
    return { ok: true };
  }

  replaceDisconnectedWithBot(requesterId, targetId) {
    if (requesterId !== this.hostId) return { error: 'NOT_HOST' };
    if (this.state === 'LOBBY') return { error: 'NOT_IN_GAME' };
    const target = this.getPlayer(targetId);
    if (!target) return { error: 'INVALID_PLAYER' };
    if (target.isBot) return { error: 'ALREADY_BOT' };
    if (target.connected) return { error: 'PLAYER_STILL_CONNECTED' };
    if (!target.alive) return { error: 'PLAYER_ELIMINATED' };

    target.isBot = true;
    target.connected = true;
    if (!target.name.includes('🤖')) {
      target.name = (target.name + ' 🤖').slice(0, 18);
    }
    this.addLog({
      type: 'system',
      en: `🤖 ${target.name} is now controlled by AI (player disconnected).`,
      ar: `🤖 تولى الذكاء الاصطناعي اللعب مكان ${target.name} (انقطع اتصاله).`,
    });
    this.emitEvent({ kind: 'bot_takeover', playerId: target.id });
    return { ok: true };
  }

  transferHost(newHostId, { markPreviousDisconnected = false } = {}) {
    const target = this.getPlayer(newHostId);
    if (!target) return { error: 'INVALID_PLAYER' };
    if (target.isBot) return { error: 'CANNOT_TRANSFER_TO_BOT' };

    if (markPreviousDisconnected && this.hostId && this.hostId !== newHostId) {
      const prevHost = this.getPlayer(this.hostId);
      if (prevHost) {
        prevHost.connected = false;
      }
    }

    this.hostId = newHostId;
    target.connected = true;
    this.bumpVersion();
    return { ok: true, hostId: newHostId };
  }

  markPlayerConnected(playerId, connected = true) {
    const player = this.getPlayer(playerId);
    if (!player) return false;
    const next = Boolean(connected);
    if (player.connected === next) return false;
    player.connected = next;
    this.bumpVersion();
    return true;
  }

  getRevealedRoleCount(role) {
    let count = 0;
    for (const p of this.players) {
      for (const inf of p.influences) {
        if (inf.revealed && inf.role === role) count++;
      }
    }
    return count;
  }

  getRevealedCountsMap() {
    const counts = {};
    const activeRoles = getRolesForMode((this.settings && this.settings.mode) || 'classic');
    for (const role of activeRoles) {
      counts[role] = this.getRevealedRoleCount(role);
    }
    return counts;
  }

  getSpectator(id) {
    if (!Array.isArray(this.spectators)) return null;
    return this.spectators.find((s) => s.id === id) || null;
  }

  addSpectator(id, name) {
    if (!Array.isArray(this.spectators)) this.spectators = [];
    const existing = this.spectators.find((s) => s.id === id);
    if (existing) {
      existing.name = (name || existing.name || 'Spectator').trim().slice(0, 18) || 'Spectator';
      this.bumpVersion();
      return { spectator: existing };
    }
    if (this.spectators.length >= 12) return { error: 'SPECTATORS_FULL' };
    const cleanName = (name || 'Spectator').trim().slice(0, 18) || 'Spectator';
    const spectator = { id, name: cleanName, color: '#14b8a6' };
    this.spectators.push(spectator);
    this.addLog({
      type: 'system',
      en: `👁️ ${cleanName} joined as spectator.`,
      ar: `👁️ انضم ${cleanName} كمشاهد.`,
    });
    this.bumpVersion();
    return { spectator };
  }

  removeSpectator(id) {
    if (!Array.isArray(this.spectators)) return;
    const idx = this.spectators.findIndex((s) => s.id === id);
    if (idx !== -1) {
      this.spectators.splice(idx, 1);
      this.bumpVersion();
    }
  }

  handleTimeout() {
    if (!this.phaseDeadline || Date.now() < this.phaseDeadline) return null;
    if (this.state === 'LOBBY' || this.state === 'GAME_OVER') {
      this.phaseDeadline = null;
      return null;
    }

    if (this.state === 'TURN_START') {
      const current = this.getCurrentPlayer();
      if (!current || !current.alive) return null;
      this.addLog({
        type: 'system',
        en: `⏱️ Time's up! ${current.name} acted automatically.`,
        ar: `⏱️ انتهى الوقت! تم تنفيذ حركة تلقائية لـ ${current.name}.`,
      });
      this.emitEvent({ kind: 'timeout_auto', playerId: current.id, phase: 'TURN_START' });
      if (current.coins >= 10) {
        const aliveOthers = this.getAlivePlayers().filter((p) => p.id !== current.id);
        const target =
          aliveOthers.find((p) => this.canTargetPlayer(current, p, 'coup').ok) || aliveOthers[0];
        if (target) return this.declareAction(current.id, 'coup', target.id);
      }
      return this.declareAction(current.id, 'income');
    }

    if (this.state === 'AWAITING_ACTION_REACTION') {
      const eligible = this.getEligibleReactorsForAction();
      this.addLog({
        type: 'system',
        en: `⏱️ Reaction timer ended — remaining players passed automatically.`,
        ar: `⏱️ انتهى وقت الرد — تم التمرير تلقائياً للاعبين المتبقين.`,
      });
      this.emitEvent({ kind: 'timeout_auto', phase: 'AWAITING_ACTION_REACTION' });
      for (const id of eligible) {
        if (this.state !== 'AWAITING_ACTION_REACTION') break;
        if (!this.passedPlayerIds.includes(id)) {
          this.passReaction(id);
        }
      }
      return { ok: true };
    }

    if (this.state === 'AWAITING_BLOCK_REACTION') {
      const eligible = this.getEligibleReactorsForBlock();
      this.addLog({
        type: 'system',
        en: `⏱️ Block reaction timer ended — block accepted automatically.`,
        ar: `⏱️ انتهى وقت الرد على الصد — تم قبول الصد تلقائياً.`,
      });
      this.emitEvent({ kind: 'timeout_auto', phase: 'AWAITING_BLOCK_REACTION' });
      for (const id of eligible) {
        if (this.state !== 'AWAITING_BLOCK_REACTION') break;
        if (!this.passedPlayerIds.includes(id)) {
          this.passReaction(id);
        }
      }
      return { ok: true };
    }

    if (this.state === 'AWAITING_LOSE_INFLUENCE' && this.pendingLoss) {
      const victim = this.getPlayer(this.pendingLoss.playerId);
      if (!victim) return null;
      const validIdx = victim.influences.findIndex((inf) => !inf.revealed);
      if (validIdx === -1) return null;
      this.addLog({
        type: 'system',
        en: `⏱️ Time's up! ${victim.name} lost a card automatically.`,
        ar: `⏱️ انتهى الوقت! خسر ${victim.name} بطاقة تلقائياً.`,
      });
      this.emitEvent({ kind: 'timeout_auto', playerId: victim.id, phase: 'AWAITING_LOSE_INFLUENCE' });
      return this.chooseInfluenceToLose(victim.id, validIdx);
    }

    if (this.state === 'AWAITING_EXCHANGE' && this.exchangePool) {
      const pid = this.exchangePool.playerId;
      const actor = this.getPlayer(pid);
      const keep = Array.from({ length: this.exchangePool.keepCount }, (_, i) => i);
      this.addLog({
        type: 'system',
        en: `⏱️ Time's up! ${actor ? actor.name : ''} kept default cards.`,
        ar: `⏱️ انتهى الوقت! تم إبقاء البطاقات الحالية تلقائياً.`,
      });
      this.emitEvent({ kind: 'timeout_auto', playerId: pid, phase: 'AWAITING_EXCHANGE' });
      return this.completeExchange(pid, keep);
    }

    if (this.state === 'AWAITING_EXAMINE_TARGET' && this.examinePool) {
      const target = this.getPlayer(this.examinePool.targetId);
      const idx = target ? target.influences.findIndex((inf) => !inf.revealed) : -1;
      if (!target || idx === -1) return null;
      this.addLog({
        type: 'system',
        en: `⏱️ Time's up! ${target.name} revealed a card privately to the Inquisitor.`,
        ar: `⏱️ انتهى الوقت! أظهر ${target.name} بطاقة تلقائياً للمحقّق.`,
      });
      this.emitEvent({ kind: 'timeout_auto', playerId: target.id, phase: 'AWAITING_EXAMINE_TARGET' });
      return this.chooseExamineCard(target.id, idx);
    }

    if (this.state === 'AWAITING_EXAMINE_DECISION' && this.examinePool) {
      const actorId = this.examinePool.actorId;
      this.addLog({
        type: 'system',
        en: `⏱️ Time's up! Inquisitor allowed the target to keep the card.`,
        ar: `⏱️ انتهى الوقت! سمح المحقّق للخصم بإبقاء البطاقة.`,
      });
      this.emitEvent({ kind: 'timeout_auto', playerId: actorId, phase: 'AWAITING_EXAMINE_DECISION' });
      return this.resolveExamine(actorId, false);
    }

    return null;
  }

  addLog(entry) {
    this.logs.unshift({
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      timestamp: Date.now(),
      ...entry,
    });
    if (this.logs.length > 80) {
      this.logs.pop();
    }
  }

  addPlayer(id, name, isBot = false, botPersonality = null) {
    const existing = this.players.find((p) => p.id === id);
    if (existing) {
      existing.connected = true;
      existing.name = name || existing.name;
      this.bumpVersion();
      return { player: existing };
    }
    if (this.players.length >= this.getMaxPlayers()) {
      return { error: 'ROOM_FULL' };
    }
    const cleanName = (name || 'Player').trim().slice(0, 18) || 'Player';
    const color = PLAYER_COLORS[this.players.length % PLAYER_COLORS.length];
    const player = {
      id,
      name: cleanName,
      color,
      coins: 2,
      influences: [],
      alive: true,
      connected: true,
      isBot: !!isBot,
      botPersonality: isBot ? botPersonality || 'calculator' : null,
      faction: null,
      wins: 0,
    };
    this.players.push(player);
    this.addLog({
      type: 'system',
      en: `${cleanName} joined the room.`,
      ar: `انضم ${cleanName} إلى الغرفة.`,
    });
    this.bumpVersion();
    return { player };
  }

  removePlayer(id) {
    const idx = this.players.findIndex((p) => p.id === id);
    if (idx === -1) {
      this.removeSpectator(id);
      return;
    }
    const p = this.players[idx];
    if (this.state === 'LOBBY') {
      this.players.splice(idx, 1);
      if (this.hostId === id && this.players.length > 0) {
        const nextHuman =
          this.players.find((pl) => !pl.isBot && pl.connected) ||
          this.players.find((pl) => !pl.isBot) ||
          this.players[0];
        this.hostId = nextHuman.id;
      }
    } else {
      p.connected = false;
      if (this.hostId === id) {
        const nextHuman =
          this.players.find((pl) => pl.id !== id && !pl.isBot && pl.connected) ||
          this.players.find((pl) => pl.id !== id && !pl.isBot);
        if (nextHuman) {
          this.hostId = nextHuman.id;
        }
      }
    }
    this.bumpVersion();
  }

  addBot() {
    if (this.state !== 'LOBBY') return { error: 'GAME_ALREADY_STARTED' };
    if (this.players.length >= this.getMaxPlayers()) return { error: 'ROOM_FULL' };
    const botNames = [
      'Viper 🤖',
      'Cipher 🤖',
      'Nova 🤖',
      'Rook 🤖',
      'Raven 🤖',
      'Specter 🤖',
      'Mirage 🤖',
      'Valkyrie 🤖',
      'Phantom 🤖',
    ];
    const personalityIds = Object.keys(BOT_PERSONALITIES);
    const usedNames = new Set(this.players.map((p) => p.name));
    const usedPersonalities = new Set(this.players.filter((p) => p.isBot).map((p) => p.botPersonality));
    const availableName = botNames.find((n) => !usedNames.has(n)) || `Bot ${this.players.length + 1} 🤖`;
    const personality =
      personalityIds.find((id) => !usedPersonalities.has(id)) ||
      personalityIds[this.players.length % personalityIds.length];
    const botId = 'bot_' + Math.random().toString(36).slice(2, 9);
    return this.addPlayer(botId, availableName, true, personality);
  }

  removeBot(botId) {
    if (this.state !== 'LOBBY') return { error: 'GAME_ALREADY_STARTED' };
    const idx = this.players.findIndex((p) => p.id === botId && p.isBot);
    if (idx !== -1) {
      this.players.splice(idx, 1);
      this.bumpVersion();
    }
    return { ok: true };
  }

  reorderPlayers(newOrderIds) {
    if (this.state !== 'LOBBY') return { error: 'GAME_ALREADY_STARTED' };
    if (!Array.isArray(newOrderIds) || newOrderIds.length !== this.players.length) {
      return { error: 'INVALID_ORDER' };
    }
    const map = new Map(this.players.map((p) => [p.id, p]));
    const reordered = [];
    for (const id of newOrderIds) {
      if (!map.has(id)) return { error: 'INVALID_ORDER' };
      reordered.push(map.get(id));
    }
    this.players = reordered;
    this.bumpVersion();
    return { ok: true };
  }

  startGame() {
    if (this.state !== 'LOBBY' && this.state !== 'GAME_OVER') {
      return { error: 'GAME_ALREADY_IN_PROGRESS' };
    }
    if (this.players.length < 2) {
      return { error: 'NEED_AT_LEAST_2_PLAYERS' };
    }
    const mode = (this.settings && this.settings.mode) || 'classic';
    const totalSeries = (this.settings && Number(this.settings.seriesRounds)) || 1;
    if (!this.series || this.series.completed || this.series.totalRounds !== totalSeries) {
      this.series = this.createEmptySeries(totalSeries);
    }
    this.series.currentRound = (this.series.currentRound || 0) + 1;
    for (const p of this.players) {
      if (this.series.scores[p.id] === undefined) this.series.scores[p.id] = 0;
      if (this.series.roundWins[p.id] === undefined) this.series.roundWins[p.id] = 0;
    }

    this.copiesPerRole = getCopiesPerRole(this.players.length);
    this.deck = createDeck(mode, this.players.length);
    this.treasury = 0;
    this.playerStats = {};
    this.players.forEach((p, idx) => {
      p.coins = 2;
      p.alive = true;
      p.faction = this.settings.reformation ? (idx % 2 === 0 ? 'loyalist' : 'reformist') : null;
      p.influences = [
        { role: this.deck.pop(), revealed: false },
        { role: this.deck.pop(), revealed: false },
      ];
      this.playerStats[p.id] = this.createEmptyPlayerStat();
    });
    this.bluffHighlights = [];
    this.matchSummary = null;
    this.eliminatedOrder = [];
    this.activeDecree = null;
    this.decreeCooldown = 1;
    this.lastDecreeId = null;

    this.turnIndex = Math.floor(Math.random() * this.players.length);
    this.state = 'TURN_START';
    this.pendingAction = null;
    this.pendingBlock = null;
    this.pendingLoss = null;
    this.exchangePool = null;
    this.examinePool = null;
    this.passedPlayerIds = [];
    this.winner = null;
    this.turnNumber = 1;
    this.stats = this.createEmptyStats();
    this.recentEvents = [];
    this.refreshPhaseDeadline();
    const firstPlayer = this.getCurrentPlayer();
    this.emitEvent({
      kind: 'match_start',
      firstPlayerId: firstPlayer ? firstPlayer.id : null,
      mode,
      seriesRound: this.series.currentRound,
      seriesTotal: this.series.totalRounds,
    });
    const modeTagAr =
      (mode === 'inquisitor' ? ' [طور المحقّق]' : '') +
      (this.settings.reformation ? ' [الإصلاح والفصائل]' : '');
    const modeTagEn =
      (mode === 'inquisitor' ? ' [Inquisitor Mode]' : '') +
      (this.settings.reformation ? ' [Reformation]' : '');
    this.addLog({
      type: 'match',
      en: `Game started${modeTagEn}! Each player received 2 coins and 2 secret influences. ${firstPlayer.name} goes first.`,
      ar: `بدأت اللعبة${modeTagAr}! حصل كل لاعب على عملتين وبطاقتي نفوذ سريتين. الدور الأول عند ${firstPlayer.name}.`,
    });
    return { ok: true };
  }

  getCurrentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  getPlayer(id) {
    return this.players.find((p) => p.id === id) || null;
  }

  getAlivePlayers() {
    return this.players.filter((p) => p.alive);
  }

  getUnrevealedCount(player) {
    return player.influences.filter((inf) => !inf.revealed).length;
  }

  buildMatchSummary(winner) {
    let scandal = null;
    let maxBluffs = 0;
    for (const p of this.players) {
      const ps = this.playerStats[p.id];
      if (!ps || ps.bluffsSucceeded <= 0) continue;
      if (ps.bluffsSucceeded > maxBluffs) {
        maxBluffs = ps.bluffsSucceeded;
        let topRole = null;
        let topRoleCount = 0;
        for (const [r, c] of Object.entries(ps.rolesBluffed || {})) {
          if (c > topRoleCount) {
            topRoleCount = c;
            topRole = r;
          }
        }
        scandal = {
          playerId: p.id,
          playerName: p.name,
          playerColor: p.color,
          count: ps.bluffsSucceeded,
          topRole,
          topRoleCount,
        };
      }
    }

    const awards = [];
    const pickBest = (id, icon, titleAr, titleEn, metricFn, unitAr, unitEn) => {
      let bestP = null;
      let bestVal = 0;
      for (const p of this.players) {
        const val = metricFn(p, this.playerStats[p.id] || this.createEmptyPlayerStat());
        if (val > bestVal) {
          bestVal = val;
          bestP = p;
        }
      }
      if (bestP && bestVal > 0 && awards.length < 4) {
        awards.push({
          id,
          icon,
          titleAr,
          titleEn,
          playerId: bestP.id,
          playerName: bestP.name,
          playerColor: bestP.color,
          value: bestVal,
          unitAr,
          unitEn,
        });
      }
    };

    pickBest('master_deceiver', '🎭', 'سيد الخداع', 'Master Deceiver', (_p, s) => s.bluffsSucceeded, 'خدعة ناجحة', 'bluffs');
    pickBest('bluff_hunter', '🔍', 'صياد الكذابين', 'Bluff Hunter', (_p, s) => s.bluffsCaughtByMe, 'كشف كذب', 'caught');
    pickBest('silent_assassin', '🗡️', 'القاتل الصامت', 'Silent Assassin', (_p, s) => s.assassinations + s.coups, 'ضربة', 'strikes');
    pickBest('iron_shield', '🛡️', 'الدرع المنيع', 'Iron Shield', (_p, s) => s.blocksSucceeded, 'صد ناجح', 'blocks');

    if (awards.length < 4 && winner) {
      awards.push({
        id: 'lucky_survivor',
        icon: '👑',
        titleAr: 'الناجي الأخير',
        titleEn: 'Last Survivor',
        playerId: winner.id,
        playerName: winner.name,
        playerColor: winner.color,
        value: winner.coins,
        unitAr: 'عملة',
        unitEn: 'coins',
      });
    }

    return {
      scandal,
      awards,
      playerStats: JSON.parse(JSON.stringify(this.playerStats)),
      bluffHighlights: this.bluffHighlights.slice(-8),
    };
  }

  finalizeGameOver(winner) {
    if (!winner) return;
    this.winner = winner;
    this.winner.wins = (this.winner.wins || 0) + 1;
    this.state = 'GAME_OVER';
    this.phaseDeadline = null;

    if (this.series) {
      this.series.scores[winner.id] = (this.series.scores[winner.id] || 0) + 3;
      this.series.roundWins[winner.id] = (this.series.roundWins[winner.id] || 0) + 1;
      const runnerUpId = this.eliminatedOrder.length
        ? this.eliminatedOrder[this.eliminatedOrder.length - 1]
        : null;
      if (runnerUpId && runnerUpId !== winner.id) {
        this.series.scores[runnerUpId] = (this.series.scores[runnerUpId] || 0) + 1;
      }
      if (this.series.currentRound >= this.series.totalRounds) {
        this.series.completed = true;
        const ranked = [...this.players].sort((a, b) => {
          const scoreDiff = (this.series.scores[b.id] || 0) - (this.series.scores[a.id] || 0);
          if (scoreDiff !== 0) return scoreDiff;
          const rwDiff = (this.series.roundWins[b.id] || 0) - (this.series.roundWins[a.id] || 0);
          if (rwDiff !== 0) return rwDiff;
          return (b.wins || 0) - (a.wins || 0);
        });
        this.series.championId = ranked[0] ? ranked[0].id : winner.id;
      }
    }

    this.matchSummary = this.buildMatchSummary(winner);
    this.emitEvent({ kind: 'victory', winnerId: this.winner.id });
    this.addLog({
      type: 'victory',
      en: `👑 ${this.winner.name} is the last player standing and wins the Coup!`,
      ar: `👑 ${this.winner.name} هو الناجي الأخير ويفوز بالانقلاب!`,
    });
  }

  checkAliveStatus(player) {
    const remaining = this.getUnrevealedCount(player);
    if (remaining === 0 && player.alive) {
      player.alive = false;
      if (!this.eliminatedOrder.includes(player.id)) {
        this.eliminatedOrder.push(player.id);
      }
      this.emitEvent({ kind: 'player_eliminated', playerId: player.id });
      this.addLog({
        type: 'elimination',
        en: `💀 ${player.name} lost all influences and is exiled from the Court!`,
        ar: `💀 خسر ${player.name} جميع بطاقاته وخرج من اللعبة!`,
      });
    }
    const alive = this.getAlivePlayers();
    if (alive.length === 1) {
      this.finalizeGameOver(alive[0]);
      return true;
    }
    return false;
  }

  maybeUpdateRoyalDecree() {
    if (!this.settings || !this.settings.royalDecrees) return;
    if (this.activeDecree) {
      this.activeDecree.turnsRemaining--;
      if (this.activeDecree.turnsRemaining <= 0) {
        const oldDecree = ROYAL_DECREES[this.activeDecree.id];
        this.activeDecree = null;
        this.decreeCooldown = 2;
        if (oldDecree) {
          this.addLog({
            type: 'system',
            en: `📜 Royal Decree ended: ${oldDecree.en}.`,
            ar: `📜 انتهى مرسوم البلاط: ${oldDecree.ar}.`,
          });
        }
      }
      return;
    }
    this.decreeCooldown--;
    if (this.decreeCooldown <= 0) {
      const ids = Object.keys(ROYAL_DECREES);
      const pool = ids.length > 1 ? ids.filter((id) => id !== this.lastDecreeId) : ids;
      const chosenId = pool[Math.floor(Math.random() * pool.length)];
      const duration = Math.max(2, this.getAlivePlayers().length);
      this.activeDecree = { id: chosenId, turnsRemaining: duration };
      this.lastDecreeId = chosenId;
      const meta = ROYAL_DECREES[chosenId];
      this.emitEvent({ kind: 'royal_decree', decreeId: chosenId, turnsRemaining: duration });
      this.addLog({
        type: 'decree',
        en: `📜 ROYAL DECREE: ${meta.en} — ${meta.descEn} (${duration} turns)`,
        ar: `📜 مرسوم البلاط: ${meta.ar} — ${meta.descAr} (${duration} أدوار)`,
      });
    }
  }

  advanceTurn() {
    this.pendingAction = null;
    this.pendingBlock = null;
    this.pendingLoss = null;
    this.exchangePool = null;
    this.examinePool = null;
    this.passedPlayerIds = [];

    const alive = this.getAlivePlayers();
    if (alive.length <= 1) {
      if (alive.length === 1 && this.state !== 'GAME_OVER') {
        this.finalizeGameOver(alive[0]);
      }
      this.bumpVersion();
      return;
    }

    let safety = 0;
    do {
      this.turnIndex = (this.turnIndex + 1) % this.players.length;
      safety++;
    } while (!this.players[this.turnIndex].alive && safety <= this.players.length);

    this.turnNumber++;
    this.state = 'TURN_START';
    this.maybeUpdateRoyalDecree();
    this.refreshPhaseDeadline();
    this.bumpVersion();
  }

  declareAction(playerId, actionId, targetId = null) {
    if (this.state !== 'TURN_START') return { error: 'NOT_IN_TURN_START' };
    const actor = this.getCurrentPlayer();
    if (!actor || actor.id !== playerId) return { error: 'NOT_YOUR_TURN' };

    const spec = this.getActionSpec(actionId);
    if (!spec) return { error: 'INVALID_ACTION' };
    if (spec.bannedByDecree) return { error: 'DECREE_BANNED_ACTION' };

    if (actor.coins >= 10 && actionId !== 'coup') {
      return { error: 'MUST_COUP_AT_10_COINS' };
    }
    if (actor.coins < spec.cost) {
      return { error: 'INSUFFICIENT_COINS' };
    }
    if (actionId === 'embezzle' && this.treasury <= 0) {
      return { error: 'TREASURY_EMPTY' };
    }

    let target = null;
    if (spec.needsTarget) {
      target = this.getPlayer(targetId);
      const targetCheck = this.canTargetPlayer(actor, target, actionId);
      if (!targetCheck.ok) {
        return { error: targetCheck.error };
      }
    }

    if (spec.cost > 0) {
      actor.coins -= spec.cost;
      if (spec.paysToTreasury) {
        this.treasury += spec.cost;
      }
      this.emitEvent({
        kind: 'coin_spend',
        actorId: actor.id,
        amount: spec.cost,
        actionId,
      });
    }

    const wasBluff = spec.inverseClaim
      ? this.playerHasRole(actor, spec.claimedRole)
      : spec.claimedRole
      ? !this.playerHasRole(actor, spec.claimedRole)
      : false;
    if (spec.claimedRole) {
      const ps = this.ensurePlayerStat(actor.id);
      if (ps) {
        ps.claimsTotal++;
        if (wasBluff) ps.bluffsAttempted++;
      }
    }

    this.pendingAction = {
      type: actionId,
      actorId: actor.id,
      targetId: target ? target.id : null,
      claimedRole: spec.claimedRole,
      inverseClaim: Boolean(spec.inverseClaim),
      costPaid: spec.cost,
      challengeResolved: false,
      lostCardPlayerIds: [],
      wasBluff,
    };
    this.passedPlayerIds = [];

    this.logActionDeclaration(actor, actionId, target, spec);
    this.emitEvent({
      kind: 'action_declared',
      actionId,
      actorId: actor.id,
      targetId: target ? target.id : null,
      claimedRole: spec.claimedRole,
      costPaid: spec.cost,
    });

    if (!spec.challengeable && spec.blockableBy.length === 0) {
      return this.executePendingAction();
    }

    this.state = 'AWAITING_ACTION_REACTION';
    this.refreshPhaseDeadline();
    this.bumpVersion();
    return { ok: true };
  }

  logActionDeclaration(actor, actionId, target, spec = null) {
    const tName = target ? target.name : '';
    const isInquisitor = this.settings && this.settings.mode === 'inquisitor';
    const cost = spec ? spec.cost : actionId === 'coup' ? 7 : 3;
    const messages = {
      income: {
        en: `💰 ${actor.name} takes Income (+1 coin).`,
        ar: `💰 أخذ ${actor.name} دخل (+1 عملة).`,
      },
      foreign_aid: {
        en: `🤝 ${actor.name} attempts to take Foreign Aid (+2 coins).`,
        ar: `🤝 يحاول ${actor.name} أخذ مساعدة خارجية (+2 عملة).`,
      },
      coup: {
        en: `⚡ ${actor.name} launches a COUP against ${tName} (-${cost} coins)!`,
        ar: `⚡ شنّ ${actor.name} انقلاباً (Coup) ضد ${tName} (-${cost} عملات)!`,
      },
      tax: {
        en: `👑 ${actor.name} claims DUKE to collect Tax (+3 coins).`,
        ar: `👑 يدّعي ${actor.name} أنه الدوق (Duke) لجمع الضريبة (+3 عملات).`,
      },
      assassinate: {
        en: `🗡️ ${actor.name} claims ASSASSIN to assassinate ${tName} (-${cost} coins)!`,
        ar: `🗡️ يدّعي ${actor.name} أنه القاتل (Assassin) لاغتيال ${tName} (-${cost} عملات)!`,
      },
      steal: {
        en: `⚓ ${actor.name} claims CAPTAIN to steal 2 coins from ${tName}!`,
        ar: `⚓ يدّعي ${actor.name} أنه القبطان (Captain) لسرقة عملتين من ${tName}!`,
      },
      exchange: isInquisitor
        ? {
            en: `👁️ ${actor.name} claims INQUISITOR to exchange 1 card with the Court Deck.`,
            ar: `👁️ يدّعي ${actor.name} أنه المحقّق (Inquisitor) لتبديل بطاقة مع الكومة.`,
          }
        : {
            en: `🔄 ${actor.name} claims AMBASSADOR to exchange cards with the Court Deck.`,
            ar: `🔄 يدّعي ${actor.name} أنه السفير (Ambassador) لتبديل بطاقاته مع الكومة.`,
          },
      examine: {
        en: `👁️ ${actor.name} claims INQUISITOR to secretly examine ${tName}'s card!`,
        ar: `👁️ يدّعي ${actor.name} أنه المحقّق (Inquisitor) لفحص بطاقة ${tName} سراً!`,
      },
      convert_self: {
        en: `⚖️ ${actor.name} pays 1 coin to the Treasury to convert their faction.`,
        ar: `⚖️ دفع ${actor.name} عملة واحدة للخزانة لتغيير انتمائه الفصائلي.`,
      },
      convert_other: {
        en: `🔀 ${actor.name} pays 2 coins to the Treasury to convert ${tName}'s faction.`,
        ar: `🔀 دفع ${actor.name} عملتين للخزانة لتحويل انتماء ${tName} الفصائلي.`,
      },
      embezzle: {
        en: `🏛️ ${actor.name} claims NOT holding DUKE to embezzle ${this.treasury} coin(s) from the Treasury!`,
        ar: `🏛️ يصرّح ${actor.name} بعدم امتلاك الدوق (Duke) لاختلاس ${this.treasury} عملة من الخزانة!`,
      },
    };
    this.addLog({
      type: 'action',
      actionId,
      ...messages[actionId],
    });
  }

  getEligibleReactorsForAction() {
    if (!this.pendingAction) return [];
    const spec = this.getActionSpec(this.pendingAction.type);
    if (!spec) return [];
    const aliveOthers = this.getAlivePlayers().filter((p) => p.id !== this.pendingAction.actorId);
    if (this.pendingAction.challengeResolved) {
      if (spec.blockableBy.length === 0) return [];
      if (spec.anyPlayerCanBlock) {
        return aliveOthers.map((p) => p.id);
      }
      const target = this.getPlayer(this.pendingAction.targetId);
      return target && target.alive ? [target.id] : [];
    }
    if (spec.challengeable || spec.anyPlayerCanBlock) {
      return aliveOthers.map((p) => p.id);
    }
    if (this.pendingAction.targetId) {
      const target = this.getPlayer(this.pendingAction.targetId);
      return target && target.alive ? [target.id] : [];
    }
    return [];
  }

  getEligibleReactorsForBlock() {
    if (!this.pendingBlock) return [];
    return this.getAlivePlayers()
      .filter((p) => p.id !== this.pendingBlock.blockerId)
      .map((p) => p.id);
  }

  passReaction(playerId) {
    const player = this.getPlayer(playerId);
    if (!player || !player.alive) return { error: 'INVALID_PLAYER' };

    if (this.state === 'AWAITING_ACTION_REACTION') {
      const eligible = this.getEligibleReactorsForAction();
      if (!eligible.includes(playerId)) return { error: 'CANNOT_REACT' };
      if (!this.passedPlayerIds.includes(playerId)) {
        this.passedPlayerIds.push(playerId);
      }
      if (eligible.every((id) => this.passedPlayerIds.includes(id))) {
        return this.executePendingAction();
      }
      this.bumpVersion();
      return { ok: true };
    }

    if (this.state === 'AWAITING_BLOCK_REACTION') {
      const eligible = this.getEligibleReactorsForBlock();
      if (!eligible.includes(playerId)) return { error: 'CANNOT_REACT' };
      if (!this.passedPlayerIds.includes(playerId)) {
        this.passedPlayerIds.push(playerId);
      }
      if (eligible.every((id) => this.passedPlayerIds.includes(id))) {
        const blocker = this.getPlayer(this.pendingBlock.blockerId);
        const actor = this.getPlayer(this.pendingAction.actorId);
        const isAssassinate = this.pendingAction && this.pendingAction.type === 'assassinate';
        this.stats.blocksSucceeded++;
        const bStat = this.ensurePlayerStat(blocker.id);
        if (bStat) {
          bStat.blocksSucceeded++;
          if (this.pendingBlock.wasBluff) {
            bStat.bluffsSucceeded++;
            const bRole = this.pendingBlock.claimedRole;
            bStat.rolesBluffed[bRole] = (bStat.rolesBluffed[bRole] || 0) + 1;
            this.bluffHighlights.push({
              playerId: blocker.id,
              role: bRole,
              actionId: 'block',
              turn: this.turnNumber,
            });
          }
        }
        this.emitEvent({
          kind: 'block_succeeded',
          actorId: blocker.id,
          targetId: actor.id,
          claimedRole: this.pendingBlock.claimedRole,
          actionId: this.pendingAction.type,
        });
        this.addLog({
          type: 'block_success',
          en: isAssassinate
            ? `🛡️ ${blocker.name}'s block (${this.pendingBlock.claimedRole.toUpperCase()}) succeeded! ${actor.name}'s assassination is stopped (3 coins remain spent).`
            : `🛡️ ${blocker.name}'s block (${this.pendingBlock.claimedRole.toUpperCase()}) succeeded! ${actor.name}'s action is stopped.`,
          ar: isAssassinate
            ? `🛡️ نجح صد ${blocker.name} (${roleAr(this.pendingBlock.claimedRole)})! تم إيقاف اغتيال ${actor.name} وخسِر الـ 3 عملات.`
            : `🛡️ نجح صد ${blocker.name} (${roleAr(this.pendingBlock.claimedRole)})! تم إيقاف حركة ${actor.name}.`,
        });
        this.advanceTurn();
        return { ok: true };
      }
      this.bumpVersion();
      return { ok: true };
    }

    return { error: 'NOT_AWAITING_REACTION' };
  }

  declareBlock(blockerId, claimedRole) {
    if (this.state !== 'AWAITING_ACTION_REACTION' || !this.pendingAction) {
      return { error: 'CANNOT_BLOCK_NOW' };
    }
    const blocker = this.getPlayer(blockerId);
    if (!blocker || !blocker.alive || blocker.id === this.pendingAction.actorId) {
      return { error: 'INVALID_BLOCKER' };
    }
    if (this.passedPlayerIds.includes(blockerId)) {
      return { error: 'ALREADY_PASSED' };
    }
    const spec = this.getActionSpec(this.pendingAction.type);
    if (!spec || !spec.blockableBy.includes(claimedRole)) {
      return { error: 'INVALID_BLOCK_ROLE' };
    }
    if (!spec.anyPlayerCanBlock && blocker.id !== this.pendingAction.targetId) {
      return { error: 'ONLY_TARGET_CAN_BLOCK' };
    }

    const wasBluff = !this.playerHasRole(blocker, claimedRole);
    const bs = this.ensurePlayerStat(blocker.id);
    if (bs) {
      bs.claimsTotal++;
      if (wasBluff) bs.bluffsAttempted++;
    }

    this.pendingBlock = {
      blockerId: blocker.id,
      claimedRole,
      wasBluff,
    };
    this.passedPlayerIds = [];
    this.state = 'AWAITING_BLOCK_REACTION';
    this.refreshPhaseDeadline();

    const actor = this.getPlayer(this.pendingAction.actorId);
    this.emitEvent({
      kind: 'block_declared',
      actorId: blocker.id,
      targetId: actor.id,
      claimedRole,
      actionId: this.pendingAction.type,
    });
    this.addLog({
      type: 'block',
      en: `🛡️ ${blocker.name} claims ${claimedRole.toUpperCase()} to block ${actor.name}!`,
      ar: `🛡️ يدّعي ${blocker.name} أنه (${roleAr(claimedRole)}) لصد حركة ${actor.name}!`,
    });
    return { ok: true };
  }

  declareChallenge(challengerId) {
    const challenger = this.getPlayer(challengerId);
    if (!challenger || !challenger.alive) return { error: 'INVALID_CHALLENGER' };

    if (this.state === 'AWAITING_ACTION_REACTION' && this.pendingAction) {
      const spec = this.getActionSpec(this.pendingAction.type);
      if (!spec || !spec.challengeable) return { error: 'ACTION_NOT_CHALLENGEABLE' };
      if (this.pendingAction.challengeResolved) return { error: 'ACTION_ALREADY_PROVEN' };
      if (challenger.id === this.pendingAction.actorId) return { error: 'CANNOT_CHALLENGE_SELF' };
      if (this.passedPlayerIds.includes(challengerId)) return { error: 'ALREADY_PASSED' };
      if (!this.getEligibleReactorsForAction().includes(challengerId)) return { error: 'CANNOT_REACT' };

      const actor = this.getPlayer(this.pendingAction.actorId);
      const claimedRole = this.pendingAction.claimedRole;
      return this.resolveChallenge(challenger, actor, claimedRole, 'ACTION');
    }

    if (this.state === 'AWAITING_BLOCK_REACTION' && this.pendingBlock) {
      if (challenger.id === this.pendingBlock.blockerId) return { error: 'CANNOT_CHALLENGE_SELF' };
      if (this.passedPlayerIds.includes(challengerId)) return { error: 'ALREADY_PASSED' };
      if (!this.getEligibleReactorsForBlock().includes(challengerId)) return { error: 'CANNOT_REACT' };
      const blocker = this.getPlayer(this.pendingBlock.blockerId);
      const claimedRole = this.pendingBlock.claimedRole;
      return this.resolveChallenge(challenger, blocker, claimedRole, 'BLOCK');
    }

    return { error: 'NOTHING_TO_CHALLENGE' };
  }

  resolveChallenge(challenger, claimedPlayer, claimedRole, context) {
    const cardIndex = claimedPlayer.influences.findIndex(
      (inf) => !inf.revealed && inf.role === claimedRole
    );
    const isInverseClaim = context === 'ACTION' && this.pendingAction && this.pendingAction.inverseClaim;

    if (isInverseClaim) {
      const hasDuke = cardIndex !== -1;
      if (!hasDuke) {
        this.stats.truthProven++;
        this.emitEvent({
          kind: 'challenge_truth',
          challengerId: challenger.id,
          claimedId: claimedPlayer.id,
          claimedRole,
          context,
          inverseClaim: true,
        });
        this.addLog({
          type: 'challenge_fail',
          en: `⚡ ${challenger.name} challenged ${claimedPlayer.name}'s Embezzle, but ${claimedPlayer.name} genuinely has NO ${claimedRole.toUpperCase()}! ${challenger.name} must lose an influence!`,
          ar: `⚡ تحدى ${challenger.name} اختلاس ${claimedPlayer.name}، لكن ${claimedPlayer.name} لا يملك (${roleAr(claimedRole)}) بالفعل! يجب على ${challenger.name} خسارة بطاقة نفوذ!`,
        });
        this.pendingAction.challengeResolved = true;
        this.promptLoseInfluence(challenger.id, 'EXECUTE_ACTION', {
          en: `Lost challenge against ${claimedPlayer.name}'s Embezzle (no ${claimedRole.toUpperCase()})`,
          ar: `خسارة التحدي ضد اختلاس ${claimedPlayer.name} (لا يملك ${roleAr(claimedRole)})`,
        });
        return { ok: true };
      } else {
        this.stats.bluffsCaught++;
        const chStat = this.ensurePlayerStat(challenger.id);
        if (chStat) chStat.bluffsCaughtByMe++;
        const clStat = this.ensurePlayerStat(claimedPlayer.id);
        if (clStat) clStat.timesCaughtBluffing++;
        if (this.series && this.series.totalRounds > 1) {
          this.series.scores[challenger.id] = (this.series.scores[challenger.id] || 0) + 1;
        }
        this.emitEvent({
          kind: 'challenge_bluff',
          challengerId: challenger.id,
          claimedId: claimedPlayer.id,
          claimedRole,
          context,
          refundedCoins: 0,
          inverseClaim: true,
        });
        this.addLog({
          type: 'challenge_win',
          en: `🚨 BLUFF CAUGHT! ${challenger.name} caught ${claimedPlayer.name} holding ${claimedRole.toUpperCase()} while trying to Embezzle! ${claimedPlayer.name} must lose an influence!`,
          ar: `🚨 كشف الكذبة! كشف ${challenger.name} أن ${claimedPlayer.name} يملك (${roleAr(claimedRole)}) رغم ادعائه الاختلاس! يجب على ${claimedPlayer.name} خسارة بطاقة نفوذ!`,
        });

        if (this.activeDecree && this.activeDecree.id === 'double_bounty') {
          const bounty = Math.min(2, claimedPlayer.coins);
          if (bounty > 0) {
            claimedPlayer.coins -= bounty;
            challenger.coins += bounty;
            this.emitEvent({
              kind: 'coin_steal',
              actorId: challenger.id,
              targetId: claimedPlayer.id,
              amount: bounty,
              actionId: 'double_bounty',
            });
            this.addLog({
              type: 'decree',
              en: `⚖️ Double Bounty! ${challenger.name} claims ${bounty} coin(s) from ${claimedPlayer.name}.`,
              ar: `⚖️ ثمن الكذب مضاعف! حصل ${challenger.name} على ${bounty} عملة من ${claimedPlayer.name}.`,
            });
          }
        }

        this.promptLoseInfluence(claimedPlayer.id, 'END_TURN', {
          en: `Caught holding ${claimedRole.toUpperCase()} during Embezzle by ${challenger.name}`,
          ar: `انكشف امتلاكه لـ (${roleAr(claimedRole)}) أثناء الاختلاس بواسطة ${challenger.name}`,
        });
        return { ok: true };
      }
    }

    if (cardIndex !== -1) {
      const oldRole = claimedPlayer.influences[cardIndex].role;
      this.deck.push(oldRole);
      this.deck = shuffle(this.deck);
      claimedPlayer.influences[cardIndex].role = this.deck.pop();
      this.stats.truthProven++;
      this.emitEvent({
        kind: 'challenge_truth',
        challengerId: challenger.id,
        claimedId: claimedPlayer.id,
        claimedRole,
        context,
      });

      this.addLog({
        type: 'challenge_fail',
        en: `⚡ ${challenger.name} challenged ${claimedPlayer.name}'s ${claimedRole.toUpperCase()}, but ${claimedPlayer.name} really had it! ${claimedPlayer.name} draws a replacement card and ${challenger.name} must lose an influence!`,
        ar: `⚡ تحدى ${challenger.name} بطاقة (${roleAr(claimedRole)}) لدى ${claimedPlayer.name}، لكن ${claimedPlayer.name} كان صادقاً! قام ${claimedPlayer.name} بتبديل بطاقته مع الكومة، ويجب على ${challenger.name} خسارة بطاقة نفوذ!`,
      });

      let nextStep = 'END_TURN';
      if (context === 'ACTION' && this.pendingAction) {
        this.pendingAction.challengeResolved = true;
        const spec = this.getActionSpec(this.pendingAction.type);
        nextStep = spec && spec.blockableBy.length > 0 ? 'OFFER_BLOCK_AFTER_CHALLENGE' : 'EXECUTE_ACTION';
      }

      this.promptLoseInfluence(challenger.id, nextStep, {
        en: `Lost challenge against ${claimedPlayer.name}'s ${claimedRole.toUpperCase()}`,
        ar: `خسارة التحدي ضد ${claimedPlayer.name} (${roleAr(claimedRole)})`,
      });
      return { ok: true };
    } else {
      const isBluffedAssassinate =
        context === 'ACTION' && this.pendingAction && this.pendingAction.type === 'assassinate';
      const isBluffedContessa =
        context === 'BLOCK' && this.pendingAction && this.pendingAction.type === 'assassinate';
      const refundedCoins = isBluffedAssassinate ? this.pendingAction.costPaid : 0;
      this.stats.bluffsCaught++;
      const chStat = this.ensurePlayerStat(challenger.id);
      if (chStat) chStat.bluffsCaughtByMe++;
      const clStat = this.ensurePlayerStat(claimedPlayer.id);
      if (clStat) clStat.timesCaughtBluffing++;
      if (this.series && this.series.totalRounds > 1) {
        this.series.scores[challenger.id] = (this.series.scores[challenger.id] || 0) + 1;
      }
      this.emitEvent({
        kind: 'challenge_bluff',
        challengerId: challenger.id,
        claimedId: claimedPlayer.id,
        claimedRole,
        context,
        refundedCoins,
      });

      if (isBluffedAssassinate) {
        claimedPlayer.coins += this.pendingAction.costPaid;
        this.emitEvent({
          kind: 'coin_refund',
          actorId: claimedPlayer.id,
          amount: this.pendingAction.costPaid,
          actionId: 'assassinate',
        });
        this.addLog({
          type: 'challenge_win',
          en: `🚨 BLUFF CAUGHT! ${challenger.name} caught ${claimedPlayer.name} bluffing ASSASSIN! Assassination cancelled, ${this.pendingAction.costPaid} coins refunded (official rule), and ${claimedPlayer.name} must lose an influence!`,
          ar: `🚨 كشف الكذبة! كشف ${challenger.name} أن ${claimedPlayer.name} لا يملك القاتل! أُلغي الاغتيال وأُعيدت الـ ${this.pendingAction.costPaid} عملات (حسب القانون الرسمي)، ويجب على ${claimedPlayer.name} خسارة بطاقة نفوذ!`,
        });
      } else if (isBluffedContessa) {
        this.addLog({
          type: 'challenge_win',
          en: `🚨 BLUFF CAUGHT! ${challenger.name} caught ${claimedPlayer.name} bluffing CONTESSA! ${claimedPlayer.name} loses 1 influence for the bluff, and the Assassination will still proceed!`,
          ar: `🚨 كشف الكذبة! كشف ${challenger.name} أن ${claimedPlayer.name} لا يملك الكونتيسا! سيخسر بطاقة بسبب كشف الخداع، ثم يُنفّذ عليه الاغتيال!`,
        });
      } else {
        this.addLog({
          type: 'challenge_win',
          en: `🚨 BLUFF CAUGHT! ${challenger.name} challenged ${claimedPlayer.name}'s ${claimedRole.toUpperCase()} and caught them bluffing! ${claimedPlayer.name} must lose an influence!`,
          ar: `🚨 كشف الكذبة! تحدى ${challenger.name} ادعاء ${claimedPlayer.name} (${roleAr(claimedRole)}) وكشف خداعه! يجب على ${claimedPlayer.name} خسارة بطاقة نفوذ!`,
        });
      }

      if (this.activeDecree && this.activeDecree.id === 'double_bounty') {
        const bounty = Math.min(2, claimedPlayer.coins);
        if (bounty > 0) {
          claimedPlayer.coins -= bounty;
          challenger.coins += bounty;
          this.emitEvent({
            kind: 'coin_steal',
            actorId: challenger.id,
            targetId: claimedPlayer.id,
            amount: bounty,
            actionId: 'double_bounty',
          });
          this.addLog({
            type: 'decree',
            en: `⚖️ Double Bounty! ${challenger.name} claims ${bounty} coin(s) from ${claimedPlayer.name}.`,
            ar: `⚖️ ثمن الكذب مضاعف! حصل ${challenger.name} على ${bounty} عملة من ${claimedPlayer.name}.`,
          });
        }
      }

      this.promptLoseInfluence(
        claimedPlayer.id,
        context === 'ACTION' ? 'END_TURN' : 'EXECUTE_ACTION',
        {
          en: `Caught bluffing ${claimedRole.toUpperCase()} by ${challenger.name}`,
          ar: `انكشف خداعه ببطاقة (${roleAr(claimedRole)}) بواسطة ${challenger.name}`,
        }
      );
      return { ok: true };
    }
  }

  promptLoseInfluence(playerId, nextStep, reason) {
    const player = this.getPlayer(playerId);
    if (!player || !player.alive) {
      return this.continueAfterLoss(nextStep);
    }

    const unrevealedIndices = [];
    player.influences.forEach((inf, idx) => {
      if (!inf.revealed) unrevealedIndices.push(idx);
    });

    if (unrevealedIndices.length === 1) {
      const idx = unrevealedIndices[0];
      player.influences[idx].revealed = true;
      if (this.pendingAction) {
        if (!Array.isArray(this.pendingAction.lostCardPlayerIds)) {
          this.pendingAction.lostCardPlayerIds = [];
        }
        this.pendingAction.lostCardPlayerIds.push(player.id);
      }
      const lostRole = player.influences[idx].role;
      this.emitEvent({
        kind: 'card_lost',
        playerId: player.id,
        role: lostRole,
        reasonAr: reason.ar,
        reasonEn: reason.en,
      });
      this.addLog({
        type: 'loss',
        en: `💔 ${player.name} revealed and lost ${lostRole.toUpperCase()} (${reason.en}).`,
        ar: `💔 كشف ${player.name} وخسر بطاقة ${roleAr(lostRole)} (${reason.ar}).`,
      });
      if (this.checkAliveStatus(player)) {
        return { ok: true };
      }
      return this.continueAfterLoss(nextStep);
    }

    this.pendingLoss = {
      playerId,
      nextStep,
      reason,
    };
    this.state = 'AWAITING_LOSE_INFLUENCE';
    this.refreshPhaseDeadline();
    this.bumpVersion();
    return { ok: true };
  }

  chooseInfluenceToLose(playerId, cardIndex) {
    if (this.state !== 'AWAITING_LOSE_INFLUENCE' || !this.pendingLoss) {
      return { error: 'NOT_AWAITING_LOSS' };
    }
    if (this.pendingLoss.playerId !== playerId) {
      return { error: 'NOT_YOUR_LOSS_CHOICE' };
    }
    const player = this.getPlayer(playerId);
    const card = player && player.influences[cardIndex];
    if (!card || card.revealed) {
      return { error: 'INVALID_CARD_INDEX' };
    }

    card.revealed = true;
    if (this.pendingAction) {
      if (!Array.isArray(this.pendingAction.lostCardPlayerIds)) {
        this.pendingAction.lostCardPlayerIds = [];
      }
      this.pendingAction.lostCardPlayerIds.push(player.id);
    }
    const reason = this.pendingLoss.reason;
    const nextStep = this.pendingLoss.nextStep;
    this.pendingLoss = null;

    this.emitEvent({
      kind: 'card_lost',
      playerId: player.id,
      role: card.role,
      reasonAr: reason.ar,
      reasonEn: reason.en,
    });
    this.addLog({
      type: 'loss',
      en: `💔 ${player.name} revealed and lost ${card.role.toUpperCase()} (${reason.en}).`,
      ar: `💔 كشف ${player.name} وخسر بطاقة ${roleAr(card.role)} (${reason.ar}).`,
    });

    if (this.checkAliveStatus(player)) {
      return { ok: true };
    }

    return this.continueAfterLoss(nextStep);
  }

  continueAfterLoss(nextStep) {
    if (this.state === 'GAME_OVER') return { ok: true };
    if (nextStep === 'OFFER_BLOCK_AFTER_CHALLENGE' && this.pendingAction) {
      const spec = this.getActionSpec(this.pendingAction.type);
      const actor = this.getPlayer(this.pendingAction.actorId);
      const target = this.pendingAction.targetId ? this.getPlayer(this.pendingAction.targetId) : null;
      const eligible = this.getEligibleReactorsForAction();
      const canOffer =
        spec &&
        spec.blockableBy.length > 0 &&
        eligible.length > 0 &&
        (spec.anyPlayerCanBlock || (target && target.alive));
      if (canOffer) {
        this.pendingBlock = null;
        this.passedPlayerIds = [];
        this.state = 'AWAITING_ACTION_REACTION';
        this.refreshPhaseDeadline();
        const defenderName = target ? target.name : '';
        this.addLog({
          type: 'system',
          en: `🛡️ ${defenderName} may still attempt to Block ${actor ? actor.name : ''}'s ${this.pendingAction.type.toUpperCase()} or allow it.`,
          ar: `🛡️ لا يزال بإمكان ${defenderName} محاولة الصد ضد حركة ${actor ? actor.name : ''} أو السماح بتنفيذها.`,
        });
        this.bumpVersion();
        return { ok: true };
      }
      return this.executePendingAction();
    }
    if (nextStep === 'EXECUTE_ACTION') {
      return this.executePendingAction();
    }
    this.advanceTurn();
    return { ok: true };
  }

  executePendingAction() {
    if (!this.pendingAction) {
      this.advanceTurn();
      return { ok: true };
    }
    const { type, actorId, targetId } = this.pendingAction;
    const actor = this.getPlayer(actorId);
    const target = targetId ? this.getPlayer(targetId) : null;

    if (!actor || !actor.alive) {
      this.advanceTurn();
      return { ok: true };
    }

    if (this.pendingAction.wasBluff && !this.pendingAction.challengeResolved && this.pendingAction.claimedRole) {
      const ps = this.ensurePlayerStat(actor.id);
      if (ps) {
        ps.bluffsSucceeded++;
        const roleKey = this.pendingAction.claimedRole;
        ps.rolesBluffed[roleKey] = (ps.rolesBluffed[roleKey] || 0) + 1;
      }
      this.bluffHighlights.push({
        playerId: actor.id,
        role: this.pendingAction.claimedRole,
        actionId: type,
        turn: this.turnNumber,
      });
    }

    switch (type) {
      case 'income':
        actor.coins += 1;
        this.emitEvent({ kind: 'coin_gain', actorId: actor.id, amount: 1, actionId: 'income' });
        this.advanceTurn();
        return { ok: true };

      case 'foreign_aid':
        actor.coins += 2;
        this.emitEvent({ kind: 'coin_gain', actorId: actor.id, amount: 2, actionId: 'foreign_aid' });
        this.addLog({
          type: 'effect',
          en: `✨ ${actor.name} collected +2 coins from Foreign Aid.`,
          ar: `✨ حصل ${actor.name} على عملتين من المساعدة الخارجية.`,
        });
        this.advanceTurn();
        return { ok: true };

      case 'tax':
        actor.coins += 3;
        this.emitEvent({ kind: 'coin_gain', actorId: actor.id, amount: 3, actionId: 'tax' });
        this.addLog({
          type: 'effect',
          en: `👑 ${actor.name} collected +3 coins in Tax.`,
          ar: `👑 جمع ${actor.name} 3 عملات كضريبة الدوق.`,
        });
        this.advanceTurn();
        return { ok: true };

      case 'steal': {
        if (!target || !target.alive) {
          this.advanceTurn();
          return { ok: true };
        }
        const stolen = Math.min(2, target.coins);
        target.coins -= stolen;
        actor.coins += stolen;
        this.stats.steals++;
        const ss = this.ensurePlayerStat(actor.id);
        if (ss) ss.steals++;
        this.emitEvent({
          kind: 'coin_steal',
          actorId: actor.id,
          targetId: target.id,
          amount: stolen,
          actionId: 'steal',
        });
        this.addLog({
          type: 'effect',
          en: `⚓ ${actor.name} stole ${stolen} coin(s) from ${target.name}!`,
          ar: `⚓ سرق ${actor.name} ${stolen} عملة من ${target.name}!`,
        });
        this.advanceTurn();
        return { ok: true };
      }

      case 'coup': {
        if (!target || !target.alive) {
          this.advanceTurn();
          return { ok: true };
        }
        this.stats.coups++;
        const cs = this.ensurePlayerStat(actor.id);
        if (cs) cs.coups++;
        return this.promptLoseInfluence(target.id, 'END_TURN', {
          en: `Coup by ${actor.name}`,
          ar: `انقلاب من ${actor.name}`,
        });
      }

      case 'assassinate': {
        if (!target || !target.alive) {
          this.advanceTurn();
          return { ok: true };
        }
        this.stats.assassinations++;
        const as = this.ensurePlayerStat(actor.id);
        if (as) as.assassinations++;
        const alreadyLostOne =
          Array.isArray(this.pendingAction.lostCardPlayerIds) &&
          this.pendingAction.lostCardPlayerIds.includes(target.id);
        return this.promptLoseInfluence(target.id, 'END_TURN', {
          en: alreadyLostOne
            ? `Assassinated by ${actor.name} (2nd card — assassination resolves after failed defense)`
            : `Assassinated by ${actor.name}`,
          ar: alreadyLostOne
            ? `تنفيذ الاغتيال بواسطة ${actor.name} (البطاقة الثانية بعد فشل الدفاع)`
            : `اغتيال بواسطة ${actor.name}`,
        });
      }

      case 'exchange': {
        const isInquisitor = this.settings && this.settings.mode === 'inquisitor';
        const drawCount = isInquisitor ? 1 : 2;
        const drawn = [];
        for (let i = 0; i < drawCount; i++) {
          const card = this.deck.pop();
          if (card) drawn.push(card);
        }
        const currentUnrevealed = actor.influences
          .filter((inf) => !inf.revealed)
          .map((inf) => inf.role);
        const options = [...currentUnrevealed, ...drawn];
        this.exchangePool = {
          playerId: actor.id,
          options,
          keepCount: currentUnrevealed.length,
        };
        this.state = 'AWAITING_EXCHANGE';
        this.refreshPhaseDeadline();
        this.bumpVersion();
        return { ok: true };
      }

      case 'convert_self': {
        actor.faction = actor.faction === 'loyalist' ? 'reformist' : 'loyalist';
        const fMeta = FACTIONS[actor.faction] || { en: actor.faction, ar: actor.faction, icon: '⚖️' };
        this.emitEvent({
          kind: 'faction_converted',
          actorId: actor.id,
          targetId: actor.id,
          faction: actor.faction,
          treasury: this.treasury,
        });
        this.addLog({
          type: 'effect',
          en: `${fMeta.icon} ${actor.name} switched allegiance to ${fMeta.en}.`,
          ar: `${fMeta.icon} غيّر ${actor.name} انتماءه إلى (${fMeta.ar}).`,
        });
        this.advanceTurn();
        return { ok: true };
      }

      case 'convert_other': {
        if (target && target.alive) {
          target.faction = target.faction === 'loyalist' ? 'reformist' : 'loyalist';
          const fMeta = FACTIONS[target.faction] || { en: target.faction, ar: target.faction, icon: '🔀' };
          this.emitEvent({
            kind: 'faction_converted',
            actorId: actor.id,
            targetId: target.id,
            faction: target.faction,
            treasury: this.treasury,
          });
          this.addLog({
            type: 'effect',
            en: `${fMeta.icon} ${actor.name} converted ${target.name} to ${fMeta.en}.`,
            ar: `${fMeta.icon} حوّل ${actor.name} انتماء ${target.name} إلى (${fMeta.ar}).`,
          });
        }
        this.advanceTurn();
        return { ok: true };
      }

      case 'embezzle': {
        const amount = this.treasury;
        this.treasury = 0;
        actor.coins += amount;
        this.emitEvent({
          kind: 'treasury_embezzled',
          actorId: actor.id,
          amount,
        });
        this.addLog({
          type: 'effect',
          en: `🏛️ ${actor.name} embezzled ${amount} coin(s) from the Treasury!`,
          ar: `🏛️ اختلس ${actor.name} ${amount} عملة من الخزانة!`,
        });
        this.advanceTurn();
        return { ok: true };
      }

      case 'examine': {
        if (!target || !target.alive) {
          this.advanceTurn();
          return { ok: true };
        }
        const unrevealed = [];
        target.influences.forEach((inf, idx) => {
          if (!inf.revealed) unrevealed.push({ idx, role: inf.role });
        });
        if (unrevealed.length === 0) {
          this.advanceTurn();
          return { ok: true };
        }
        if (unrevealed.length === 1) {
          this.examinePool = {
            actorId: actor.id,
            targetId: target.id,
            cardIndex: unrevealed[0].idx,
            role: unrevealed[0].role,
          };
          this.state = 'AWAITING_EXAMINE_DECISION';
          this.emitEvent({
            kind: 'examine_card_chosen',
            actorId: actor.id,
            targetId: target.id,
          });
        } else {
          this.examinePool = {
            actorId: actor.id,
            targetId: target.id,
            cardIndex: null,
            role: null,
          };
          this.state = 'AWAITING_EXAMINE_TARGET';
        }
        this.refreshPhaseDeadline();
        this.bumpVersion();
        return { ok: true };
      }

      case 'convert_self': {
        actor.faction = actor.faction === 'loyalist' ? 'reformist' : 'loyalist';
        const fMeta = FACTIONS[actor.faction] || { en: actor.faction, ar: actor.faction, icon: '⚖️' };
        this.emitEvent({
          kind: 'faction_converted',
          actorId: actor.id,
          targetId: actor.id,
          faction: actor.faction,
          treasury: this.treasury,
        });
        this.addLog({
          type: 'effect',
          en: `${fMeta.icon} ${actor.name} switched allegiance to ${fMeta.en}.`,
          ar: `${fMeta.icon} غيّر ${actor.name} انتماءه إلى (${fMeta.ar}).`,
        });
        this.advanceTurn();
        return { ok: true };
      }

      case 'convert_other': {
        if (target && target.alive) {
          target.faction = target.faction === 'loyalist' ? 'reformist' : 'loyalist';
          const fMeta = FACTIONS[target.faction] || { en: target.faction, ar: target.faction, icon: '🔀' };
          this.emitEvent({
            kind: 'faction_converted',
            actorId: actor.id,
            targetId: target.id,
            faction: target.faction,
            treasury: this.treasury,
          });
          this.addLog({
            type: 'effect',
            en: `${fMeta.icon} ${actor.name} converted ${target.name} to ${fMeta.en}.`,
            ar: `${fMeta.icon} حوّل ${actor.name} انتماء ${target.name} إلى (${fMeta.ar}).`,
          });
        }
        this.advanceTurn();
        return { ok: true };
      }

      case 'embezzle': {
        const amount = this.treasury;
        this.treasury = 0;
        actor.coins += amount;
        this.emitEvent({
          kind: 'treasury_embezzled',
          actorId: actor.id,
          amount,
        });
        this.addLog({
          type: 'effect',
          en: `🏛️ ${actor.name} embezzled ${amount} coin(s) from the Treasury!`,
          ar: `🏛️ اختلس ${actor.name} ${amount} عملة من الخزانة!`,
        });
        this.advanceTurn();
        return { ok: true };
      }

      default:
        this.advanceTurn();
        return { ok: true };
    }
  }

  chooseExamineCard(playerId, cardIndex) {
    if (this.state !== 'AWAITING_EXAMINE_TARGET' || !this.examinePool) {
      return { error: 'NOT_AWAITING_EXAMINE_TARGET' };
    }
    if (this.examinePool.targetId !== playerId) {
      return { error: 'NOT_EXAMINE_TARGET' };
    }
    const target = this.getPlayer(playerId);
    const card = target && target.influences[cardIndex];
    if (!card || card.revealed) {
      return { error: 'INVALID_CARD_INDEX' };
    }
    this.examinePool.cardIndex = cardIndex;
    this.examinePool.role = card.role;
    this.state = 'AWAITING_EXAMINE_DECISION';
    this.refreshPhaseDeadline();
    this.emitEvent({
      kind: 'examine_card_chosen',
      actorId: this.examinePool.actorId,
      targetId: target.id,
    });
    this.addLog({
      type: 'effect',
      en: `👁️ ${target.name} secretly showed a card to the Inquisitor.`,
      ar: `👁️ أظهر ${target.name} بطاقة سراً للمحقّق.`,
    });
    return { ok: true };
  }

  resolveExamine(playerId, forceSwap = false) {
    if (this.state !== 'AWAITING_EXAMINE_DECISION' || !this.examinePool) {
      return { error: 'NOT_AWAITING_EXAMINE_DECISION' };
    }
    if (this.examinePool.actorId !== playerId) {
      return { error: 'NOT_EXAMINE_ACTOR' };
    }
    const actor = this.getPlayer(playerId);
    const target = this.getPlayer(this.examinePool.targetId);
    const cardIdx = this.examinePool.cardIndex;
    const swapped = Boolean(forceSwap);

    if (target && target.influences[cardIdx] && !target.influences[cardIdx].revealed && swapped) {
      const oldRole = target.influences[cardIdx].role;
      this.deck.push(oldRole);
      this.deck = shuffle(this.deck);
      target.influences[cardIdx].role = this.deck.pop();
    }

    this.examinePool = null;
    this.emitEvent({
      kind: 'examine_resolved',
      actorId: actor ? actor.id : playerId,
      targetId: target ? target.id : null,
      forcedSwap: swapped,
    });
    this.addLog({
      type: 'effect',
      en: swapped
        ? `👁️ ${actor ? actor.name : ''} forced ${target ? target.name : ''} to swap the examined card!`
        : `👁️ ${actor ? actor.name : ''} allowed ${target ? target.name : ''} to keep the examined card.`,
      ar: swapped
        ? `👁️ أجبر المحقّق ${actor ? actor.name : ''} اللاعب ${target ? target.name : ''} على تبديل البطاقة المفحوصة!`
        : `👁️ سمح المحقّق ${actor ? actor.name : ''} للاعب ${target ? target.name : ''} بالاحتفاظ ببطاقته.`,
    });
    this.advanceTurn();
    return { ok: true };
  }

  completeExchange(playerId, selectedIndices) {
    if (this.state !== 'AWAITING_EXCHANGE' || !this.exchangePool) {
      return { error: 'NOT_AWAITING_EXCHANGE' };
    }
    if (this.exchangePool.playerId !== playerId) {
      return { error: 'NOT_YOUR_EXCHANGE' };
    }
    const { options, keepCount } = this.exchangePool;
    if (!Array.isArray(selectedIndices) || selectedIndices.length !== keepCount) {
      return { error: 'INVALID_EXCHANGE_COUNT' };
    }
    const unique = new Set(selectedIndices);
    if (
      unique.size !== keepCount ||
      selectedIndices.some((i) => !Number.isInteger(i) || i < 0 || i >= options.length)
    ) {
      return { error: 'INVALID_EXCHANGE_INDICES' };
    }

    const actor = this.getPlayer(playerId);
    const keptRoles = [];
    const returnedRoles = [];
    options.forEach((role, idx) => {
      if (unique.has(idx)) {
        keptRoles.push(role);
      } else {
        returnedRoles.push(role);
      }
    });

    let kIdx = 0;
    for (const inf of actor.influences) {
      if (!inf.revealed) {
        inf.role = keptRoles[kIdx++];
      }
    }

    this.deck.push(...returnedRoles);
    this.deck = shuffle(this.deck);
    this.exchangePool = null;

    this.emitEvent({ kind: 'exchange_complete', actorId: actor.id });
    this.addLog({
      type: 'effect',
      en: `🔄 ${actor.name} completed the Ambassador Exchange with the Court Deck.`,
      ar: `🔄 أتمّ ${actor.name} تبديل البطاقات مع الكومة كسفير.`,
    });

    this.advanceTurn();
    return { ok: true };
  }

  StepBot() {
    return stepBot(this);
  }

  getStateForPlayer(viewerId) {
    return serializeStateForPlayer(this, viewerId);
  }

  exportSnapshot() {
    return exportRoomSnapshot(this);
  }

  static fromSnapshot(snap) {
    const room = new CoupRoom(snap.roomCode, null, null);
    hydrateRoomFromSnapshot(room, snap);
    return room;
  }
}

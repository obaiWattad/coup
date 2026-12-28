/**
 * Universal Coup Game Engine (Node.js + Browser Compatible)
 * Implements official Coup (Indie Boards & Cards / Dystopian Universe) rules:
 * - 2 to 6 players (human or AI bot)
 * - 15-card Court Deck (3x Duke, Assassin, Captain, Ambassador, Contessa)
 * - Actions: Income, Foreign Aid, Coup, Tax, Assassinate, Steal, Exchange
 * - Complete Challenge & Counteraction (Block) state machine
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CoupGameEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const ROLES = ['duke', 'assassin', 'captain', 'ambassador', 'contessa'];
  const ROLE_NAMES_AR = {
    duke: 'الدوق',
    assassin: 'القاتل',
    captain: 'القبطان',
    ambassador: 'السفير',
    contessa: 'الكونتيسا',
  };
  const roleAr = (role) => ROLE_NAMES_AR[role] || String(role || '').toUpperCase();

  const ACTIONS = {
    income: {
      id: 'income',
      cost: 0,
      claimedRole: null,
      needsTarget: false,
      challengeable: false,
      blockableBy: [],
    },
    foreign_aid: {
      id: 'foreign_aid',
      cost: 0,
      claimedRole: null,
      needsTarget: false,
      challengeable: false,
      blockableBy: ['duke'],
      anyPlayerCanBlock: true,
    },
    coup: {
      id: 'coup',
      cost: 7,
      claimedRole: null,
      needsTarget: true,
      challengeable: false,
      blockableBy: [],
    },
    tax: {
      id: 'tax',
      cost: 0,
      claimedRole: 'duke',
      needsTarget: false,
      challengeable: true,
      blockableBy: [],
    },
    assassinate: {
      id: 'assassinate',
      cost: 3,
      claimedRole: 'assassin',
      needsTarget: true,
      challengeable: true,
      blockableBy: ['contessa'],
      anyPlayerCanBlock: false,
    },
    steal: {
      id: 'steal',
      cost: 0,
      claimedRole: 'captain',
      needsTarget: true,
      challengeable: true,
      blockableBy: ['captain', 'ambassador'],
      anyPlayerCanBlock: false,
    },
    exchange: {
      id: 'exchange',
      cost: 0,
      claimedRole: 'ambassador',
      needsTarget: false,
      challengeable: true,
      blockableBy: [],
    },
  };

  const PLAYER_COLORS = [
    '#f59e0b', // Amber/Gold
    '#8b5cf6', // Violet
    '#ec4899', // Pink
    '#06b6d4', // Cyan
    '#10b981', // Emerald
    '#ef4444', // Crimson
  ];

  function shuffle(array) {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function createDeck() {
    const deck = [];
    for (const role of ROLES) {
      for (let i = 0; i < 3; i++) {
        deck.push(role);
      }
    }
    return shuffle(deck);
  }

  class CoupRoom {
    constructor(roomCode, hostId, hostName) {
      this.roomCode = roomCode;
      this.hostId = hostId;
      this.state = 'LOBBY'; // LOBBY, TURN_START, AWAITING_ACTION_REACTION, AWAITING_BLOCK_REACTION, AWAITING_LOSE_INFLUENCE, AWAITING_EXCHANGE, GAME_OVER
      this.players = [];
      this.deck = [];
      this.turnIndex = 0;
      this.pendingAction = null;
      this.pendingBlock = null;
      this.pendingLoss = null;
      this.exchangePool = null;
      this.passedPlayerIds = [];
      this.logs = [];
      this.winner = null;
      this.turnNumber = 1;
      this.lastHighlight = null;
      this.eventSeq = 0;
      this.recentEvents = [];
      this.settings = { turnTimerSec: 0 };
      this.phaseDeadline = null;
      this.stats = this.createEmptyStats();

      if (hostId && hostName) {
        this.addPlayer(hostId, hostName, false);
      }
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

    emitEvent(ev) {
      this.recentEvents.push({
        seq: ++this.eventSeq,
        timestamp: Date.now(),
        ...ev,
      });
      if (this.recentEvents.length > 24) {
        this.recentEvents.shift();
      }
    }

    refreshPhaseDeadline() {
      const sec = this.settings && this.settings.turnTimerSec ? this.settings.turnTimerSec : 0;
      const activeStates = new Set([
        'TURN_START',
        'AWAITING_ACTION_REACTION',
        'AWAITING_BLOCK_REACTION',
        'AWAITING_LOSE_INFLUENCE',
        'AWAITING_EXCHANGE',
      ]);
      if (sec > 0 && activeStates.has(this.state)) {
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
      return { ok: true, settings: { ...this.settings } };
    }

    returnToLobby() {
      this.state = 'LOBBY';
      this.pendingAction = null;
      this.pendingBlock = null;
      this.pendingLoss = null;
      this.exchangePool = null;
      this.passedPlayerIds = [];
      this.winner = null;
      this.phaseDeadline = null;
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
      for (const role of ROLES) {
        counts[role] = this.getRevealedRoleCount(role);
      }
      return counts;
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
          const target = this.getAlivePlayers().find((p) => p.id !== current.id);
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

    addPlayer(id, name, isBot = false) {
      const existing = this.players.find((p) => p.id === id);
      if (existing) {
        existing.connected = true;
        existing.name = name || existing.name;
        return { player: existing };
      }
      if (this.players.length >= 6) {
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
        wins: 0,
      };
      this.players.push(player);
      this.addLog({
        type: 'system',
        en: `${cleanName} joined the room.`,
        ar: `انضم ${cleanName} إلى الغرفة.`,
      });
      return { player };
    }

    removePlayer(id) {
      const idx = this.players.findIndex((p) => p.id === id);
      if (idx === -1) return;
      const p = this.players[idx];
      if (this.state === 'LOBBY') {
        this.players.splice(idx, 1);
        if (this.hostId === id && this.players.length > 0) {
          const nextHuman = this.players.find((pl) => !pl.isBot) || this.players[0];
          this.hostId = nextHuman.id;
        }
      } else {
        p.connected = false;
      }
    }

    addBot() {
      if (this.state !== 'LOBBY') return { error: 'GAME_ALREADY_STARTED' };
      if (this.players.length >= 6) return { error: 'ROOM_FULL' };
      const botNames = ['Viper 🤖', 'Cipher 🤖', 'Nova 🤖', 'Rook 🤖', 'Raven 🤖'];
      const usedNames = new Set(this.players.map((p) => p.name));
      const availableName = botNames.find((n) => !usedNames.has(n)) || `Bot ${this.players.length + 1} 🤖`;
      const botId = 'bot_' + Math.random().toString(36).slice(2, 9);
      return this.addPlayer(botId, availableName, true);
    }

    removeBot(botId) {
      if (this.state !== 'LOBBY') return { error: 'GAME_ALREADY_STARTED' };
      const idx = this.players.findIndex((p) => p.id === botId && p.isBot);
      if (idx !== -1) {
        this.players.splice(idx, 1);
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
      return { ok: true };
    }

    startGame() {
      if (this.state !== 'LOBBY' && this.state !== 'GAME_OVER') {
        return { error: 'GAME_ALREADY_IN_PROGRESS' };
      }
      if (this.players.length < 2) {
        return { error: 'NEED_AT_LEAST_2_PLAYERS' };
      }
      this.deck = createDeck();
      for (const p of this.players) {
        p.coins = 2;
        p.alive = true;
        p.influences = [
          { role: this.deck.pop(), revealed: false },
          { role: this.deck.pop(), revealed: false },
        ];
      }
      this.turnIndex = Math.floor(Math.random() * this.players.length);
      this.state = 'TURN_START';
      this.pendingAction = null;
      this.pendingBlock = null;
      this.pendingLoss = null;
      this.exchangePool = null;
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
      });
      this.addLog({
        type: 'match',
        en: `Game started! Each player received 2 coins and 2 secret influences. ${firstPlayer.name} goes first.`,
        ar: `بدأت اللعبة! حصل كل لاعب على عملتين وبطاقتي نفوذ سريتين. الدور الأول عند ${firstPlayer.name}.`,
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

    checkAliveStatus(player) {
      const remaining = this.getUnrevealedCount(player);
      if (remaining === 0 && player.alive) {
        player.alive = false;
        this.emitEvent({ kind: 'player_eliminated', playerId: player.id });
        this.addLog({
          type: 'elimination',
          en: `💀 ${player.name} lost all influences and is exiled from the Court!`,
          ar: `💀 خسر ${player.name} جميع بطاقاته وخرج من اللعبة!`,
        });
      }
      const alive = this.getAlivePlayers();
      if (alive.length === 1) {
        this.winner = alive[0];
        this.winner.wins = (this.winner.wins || 0) + 1;
        this.state = 'GAME_OVER';
        this.phaseDeadline = null;
        this.emitEvent({ kind: 'victory', winnerId: this.winner.id });
        this.addLog({
          type: 'victory',
          en: `👑 ${this.winner.name} is the last player standing and wins the Coup!`,
          ar: `👑 ${this.winner.name} هو الناجي الأخير ويفوز بالانقلاب!`,
        });
        return true;
      }
      return false;
    }

    advanceTurn() {
      this.pendingAction = null;
      this.pendingBlock = null;
      this.pendingLoss = null;
      this.exchangePool = null;
      this.passedPlayerIds = [];

      const alive = this.getAlivePlayers();
      if (alive.length <= 1) {
        if (alive.length === 1 && this.state !== 'GAME_OVER') {
          this.winner = alive[0];
          this.winner.wins = (this.winner.wins || 0) + 1;
          this.state = 'GAME_OVER';
          this.phaseDeadline = null;
          this.emitEvent({ kind: 'victory', winnerId: this.winner.id });
        }
        return;
      }

      let safety = 0;
      do {
        this.turnIndex = (this.turnIndex + 1) % this.players.length;
        safety++;
      } while (!this.players[this.turnIndex].alive && safety <= this.players.length);

      this.turnNumber++;
      this.state = 'TURN_START';
      this.refreshPhaseDeadline();
    }

    declareAction(playerId, actionId, targetId = null) {
      if (this.state !== 'TURN_START') return { error: 'NOT_IN_TURN_START' };
      const actor = this.getCurrentPlayer();
      if (!actor || actor.id !== playerId) return { error: 'NOT_YOUR_TURN' };

      const spec = ACTIONS[actionId];
      if (!spec) return { error: 'INVALID_ACTION' };

      if (actor.coins >= 10 && actionId !== 'coup') {
        return { error: 'MUST_COUP_AT_10_COINS' };
      }
      if (actor.coins < spec.cost) {
        return { error: 'INSUFFICIENT_COINS' };
      }

      let target = null;
      if (spec.needsTarget) {
        target = this.getPlayer(targetId);
        if (!target || !target.alive || target.id === actor.id) {
          return { error: 'INVALID_TARGET' };
        }
        if (actionId === 'steal' && target.coins === 0) {
          return { error: 'TARGET_HAS_NO_COINS' };
        }
      }

      if (spec.cost > 0) {
        actor.coins -= spec.cost;
        this.emitEvent({
          kind: 'coin_spend',
          actorId: actor.id,
          amount: spec.cost,
          actionId,
        });
      }

      this.pendingAction = {
        type: actionId,
        actorId: actor.id,
        targetId: target ? target.id : null,
        claimedRole: spec.claimedRole,
        costPaid: spec.cost,
        challengeResolved: false,
        lostCardPlayerIds: [],
      };
      this.passedPlayerIds = [];

      // Log declaration & emit structured event
      this.logActionDeclaration(actor, actionId, target);
      this.emitEvent({
        kind: 'action_declared',
        actionId,
        actorId: actor.id,
        targetId: target ? target.id : null,
        claimedRole: spec.claimedRole,
        costPaid: spec.cost,
      });

      // Immediate resolution if neither challengeable nor blockable
      if (!spec.challengeable && spec.blockableBy.length === 0) {
        return this.executePendingAction();
      }

      this.state = 'AWAITING_ACTION_REACTION';
      this.refreshPhaseDeadline();
      return { ok: true };
    }

    logActionDeclaration(actor, actionId, target) {
      const tName = target ? target.name : '';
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
          en: `⚡ ${actor.name} launches a COUP against ${tName} (-7 coins)!`,
          ar: `⚡ شنّ ${actor.name} انقلاباً (Coup) ضد ${tName} (-7 عملات)!`,
        },
        tax: {
          en: `👑 ${actor.name} claims DUKE to collect Tax (+3 coins).`,
          ar: `👑 يدّعي ${actor.name} أنه الدوق (Duke) لجمع الضريبة (+3 عملات).`,
        },
        assassinate: {
          en: `🗡️ ${actor.name} claims ASSASSIN to assassinate ${tName} (-3 coins)!`,
          ar: `🗡️ يدّعي ${actor.name} أنه القاتل (Assassin) لاغتيال ${tName} (-3 عملات)!`,
        },
        steal: {
          en: `⚓ ${actor.name} claims CAPTAIN to steal 2 coins from ${tName}!`,
          ar: `⚓ يدّعي ${actor.name} أنه القبطان (Captain) لسرقة عملتين من ${tName}!`,
        },
        exchange: {
          en: `🔄 ${actor.name} claims AMBASSADOR to exchange cards with the Court Deck.`,
          ar: `🔄 يدّعي ${actor.name} أنه السفير (Ambassador) لتبديل بطاقاته مع الكومة.`,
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
      const spec = ACTIONS[this.pendingAction.type];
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
      // Otherwise only target can react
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
      const spec = ACTIONS[this.pendingAction.type];
      if (!spec.blockableBy.includes(claimedRole)) {
        return { error: 'INVALID_BLOCK_ROLE' };
      }
      if (!spec.anyPlayerCanBlock && blocker.id !== this.pendingAction.targetId) {
        return { error: 'ONLY_TARGET_CAN_BLOCK' };
      }

      this.pendingBlock = {
        blockerId: blocker.id,
        claimedRole,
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
        const spec = ACTIONS[this.pendingAction.type];
        if (!spec.challengeable) return { error: 'ACTION_NOT_CHALLENGEABLE' };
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
      // Check if claimedPlayer actually holds an unrevealed copy of claimedRole
      const cardIndex = claimedPlayer.influences.findIndex(
        (inf) => !inf.revealed && inf.role === claimedRole
      );

      if (cardIndex !== -1) {
        // Claimed player was telling the TRUTH!
        // Shuffle their revealed role card back into the deck and draw a replacement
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
          const spec = ACTIONS[this.pendingAction.type];
          nextStep = spec && spec.blockableBy.length > 0 ? 'OFFER_BLOCK_AFTER_CHALLENGE' : 'EXECUTE_ACTION';
        }

        this.promptLoseInfluence(
          challenger.id,
          nextStep,
          {
            en: `Lost challenge against ${claimedPlayer.name}'s ${claimedRole.toUpperCase()}`,
            ar: `خسارة التحدي ضد ${claimedPlayer.name} (${roleAr(claimedRole)})`,
          }
        );
        return { ok: true };
      } else {
        // Claimed player was BLUFFING!
        const isBluffedAssassinate =
          context === 'ACTION' && this.pendingAction && this.pendingAction.type === 'assassinate';
        const isBluffedContessa =
          context === 'BLOCK' && this.pendingAction && this.pendingAction.type === 'assassinate';
        const refundedCoins = isBluffedAssassinate ? this.pendingAction.costPaid : 0;
        this.stats.bluffsCaught++;
        this.emitEvent({
          kind: 'challenge_bluff',
          challengerId: challenger.id,
          claimedId: claimedPlayer.id,
          claimedRole,
          context,
          refundedCoins,
        });

        if (isBluffedAssassinate) {
          // Refund the 3 coins per official Coup rules
          claimedPlayer.coins += this.pendingAction.costPaid;
          this.emitEvent({
            kind: 'coin_refund',
            actorId: claimedPlayer.id,
            amount: this.pendingAction.costPaid,
            actionId: 'assassinate',
          });
          this.addLog({
            type: 'challenge_win',
            en: `🚨 BLUFF CAUGHT! ${challenger.name} caught ${claimedPlayer.name} bluffing ASSASSIN! Assassination cancelled, 3 coins refunded (official rule), and ${claimedPlayer.name} must lose an influence!`,
            ar: `🚨 كشف الكذبة! كشف ${challenger.name} أن ${claimedPlayer.name} لا يملك القاتل! أُلغي الاغتيال وأُعيدت الـ 3 عملات (حسب القانون الرسمي)، ويجب على ${claimedPlayer.name} خسارة بطاقة نفوذ!`,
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

      // If the player only has 1 unrevealed card left, auto-reveal it or let them click?
      // Letting them click (or auto-revealing if 0) makes it dramatic, wait: if only 1 card left, auto-revealing immediately is super snappy and avoids unnecessary clicks when you have no choice!
      // Wait: let's check what players prefer: if you have 2 unrevealed cards, you MUST choose which one to lose. If you only have 1 unrevealed card left, you have no choice, or clicking it feels impactful. Let's make it so if you have 1 card left, we still let you click it (or bots auto-click it in 1s), OR auto-reveal? Wait: in ChickenKoup, when you have 1 influence left, does it auto-reveal or ask you to choose? Actually, if you have 2 influences, it asks you to choose; if you have 1 influence left, auto-revealing it immediately saves time AND prevents dead players from stalling the game! Let's auto-reveal if `unrevealedIndices.length === 1`!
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
        const spec = ACTIONS[this.pendingAction.type];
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
          const drawn = [this.deck.pop(), this.deck.pop()].filter(Boolean);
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
          return { ok: true };
        }

        default:
          this.advanceTurn();
          return { ok: true };
      }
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

      // Update actor's unrevealed influences
      let kIdx = 0;
      for (const inf of actor.influences) {
        if (!inf.revealed) {
          inf.role = keptRoles[kIdx++];
        }
      }

      // Return rest to deck and shuffle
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

    /**
     * AI Bot Decision Engine
     * Returns an action object if a bot needs to act right now, or null
     */
    StepBot() {
      if (this.state === 'LOBBY' || this.state === 'GAME_OVER') return null;

      // 1. If a bot must choose an influence to lose (drop lowest-priority card)
      if (this.state === 'AWAITING_LOSE_INFLUENCE' && this.pendingLoss) {
        const bot = this.getPlayer(this.pendingLoss.playerId);
        if (bot && bot.isBot) {
          const anyThreat = this.getAlivePlayers().some((p) => p.id !== bot.id && p.coins >= 3);
          const keepPriority = {
            ambassador: 1,
            assassin: 2,
            contessa: anyThreat ? 4 : 2,
            captain: 3,
            duke: 5,
          };
          const candidates = [];
          bot.influences.forEach((inf, idx) => {
            if (!inf.revealed) {
              candidates.push({ idx, score: keepPriority[inf.role] || 1 });
            }
          });
          if (candidates.length > 0) {
            candidates.sort((a, b) => a.score - b.score);
            this.chooseInfluenceToLose(bot.id, candidates[0].idx);
            return { type: 'bot_loss', botId: bot.id };
          }
        }
        return null;
      }

      // 2. If a bot is completing Ambassador Exchange
      if (this.state === 'AWAITING_EXCHANGE' && this.exchangePool) {
        const bot = this.getPlayer(this.exchangePool.playerId);
        if (bot && bot.isBot) {
          // Prefer keeping Duke, Captain, Contessa, Assassin, Ambassador
          const priority = { duke: 5, captain: 4, contessa: 3, assassin: 2, ambassador: 1 };
          const indexed = this.exchangePool.options.map((role, idx) => ({
            role,
            idx,
            score: priority[role] || 0,
          }));
          indexed.sort((a, b) => b.score - a.score);
          const pick = indexed.slice(0, this.exchangePool.keepCount).map((x) => x.idx);
          this.completeExchange(bot.id, pick);
          return { type: 'bot_exchange', botId: bot.id };
        }
        return null;
      }

      // 3. If it's a bot's turn to declare an action
      if (this.state === 'TURN_START') {
        const current = this.getCurrentPlayer();
        if (current && current.isBot) {
          const others = this.getAlivePlayers().filter((p) => p.id !== current.id);
          if (others.length === 0) return null;
          // Sort targets by most influences then most coins
          others.sort((a, b) => {
            const infDiff = this.getUnrevealedCount(b) - this.getUnrevealedCount(a);
            if (infDiff !== 0) return infDiff;
            return b.coins - a.coins;
          });
          const bestTarget = others[0];
          const myRoles = current.influences.filter((i) => !i.revealed).map((i) => i.role);

          if (current.coins >= 10 || (current.coins >= 7 && Math.random() < 0.85)) {
            this.declareAction(current.id, 'coup', bestTarget.id);
            return { type: 'bot_action', botId: current.id };
          }
          if (current.coins >= 3 && (myRoles.includes('assassin') || Math.random() < 0.22)) {
            this.declareAction(current.id, 'assassinate', bestTarget.id);
            return { type: 'bot_action', botId: current.id };
          }
          if (myRoles.includes('duke') || Math.random() < 0.35) {
            this.declareAction(current.id, 'tax');
            return { type: 'bot_action', botId: current.id };
          }
          const richTargets = others.filter((p) => p.coins >= 2);
          if (richTargets.length > 0 && (myRoles.includes('captain') || Math.random() < 0.25)) {
            this.declareAction(current.id, 'steal', richTargets[0].id);
            return { type: 'bot_action', botId: current.id };
          }
          if (myRoles.includes('ambassador') && Math.random() < 0.5) {
            this.declareAction(current.id, 'exchange');
            return { type: 'bot_action', botId: current.id };
          }
          if (Math.random() < 0.65) {
            this.declareAction(current.id, 'foreign_aid');
          } else {
            this.declareAction(current.id, 'income');
          }
          return { type: 'bot_action', botId: current.id };
        }
        return null;
      }

      // 4. If awaiting reaction to an action from bots
      if (this.state === 'AWAITING_ACTION_REACTION' && this.pendingAction) {
        const eligible = this.getEligibleReactorsForAction();
        for (const id of eligible) {
          if (this.passedPlayerIds.includes(id)) continue;
          const bot = this.getPlayer(id);
          if (!bot || !bot.isBot) continue;

          const myRoles = bot.influences.filter((i) => !i.revealed).map((i) => i.role);
          const actType = this.pendingAction.type;

          // If targeted by assassinate: block if holding contessa, or bluff contessa if Down to 1 card!
          if (actType === 'assassinate' && this.pendingAction.targetId === bot.id) {
            if (myRoles.includes('contessa') || this.getUnrevealedCount(bot) === 1) {
              this.declareBlock(bot.id, 'contessa');
              return { type: 'bot_block', botId: bot.id };
            }
          }

          // If targeted by steal: block if holding captain or ambassador (or small bluff chance)
          if (actType === 'steal' && this.pendingAction.targetId === bot.id) {
            if (myRoles.includes('captain')) {
              this.declareBlock(bot.id, 'captain');
              return { type: 'bot_block', botId: bot.id };
            }
            if (myRoles.includes('ambassador')) {
              this.declareBlock(bot.id, 'ambassador');
              return { type: 'bot_block', botId: bot.id };
            }
            if (Math.random() < 0.2) {
              this.declareBlock(bot.id, 'captain');
              return { type: 'bot_block', botId: bot.id };
            }
          }

          // If foreign_aid: block if holding duke (or occasional bluff)
          if (actType === 'foreign_aid') {
            if (myRoles.includes('duke') || Math.random() < 0.15) {
              this.declareBlock(bot.id, 'duke');
              return { type: 'bot_block', botId: bot.id };
            }
          }

          // Consider challenging if action not yet proven: ALWAYS challenge if mathematically proven bluff (my hand + revealed == 3)
          const claimed = this.pendingAction.claimedRole;
          if (claimed && !this.pendingAction.challengeResolved) {
            const myCopies = myRoles.filter((r) => r === claimed).length;
            const knownCopies = myCopies + this.getRevealedRoleCount(claimed);
            if (
              knownCopies >= 3 ||
              myCopies >= 2 ||
              (myCopies === 1 && Math.random() < 0.18) ||
              Math.random() < 0.08
            ) {
              this.declareChallenge(bot.id);
              return { type: 'bot_challenge', botId: bot.id };
            }
          }

          this.passReaction(bot.id);
          return { type: 'bot_pass', botId: bot.id };
        }
      }

      // 5. If awaiting reaction to a block from bots
      if (this.state === 'AWAITING_BLOCK_REACTION' && this.pendingBlock) {
        const eligible = this.getEligibleReactorsForBlock();
        for (const id of eligible) {
          if (this.passedPlayerIds.includes(id)) continue;
          const bot = this.getPlayer(id);
          if (!bot || !bot.isBot) continue;

          const myRoles = bot.influences.filter((i) => !i.revealed).map((i) => i.role);
          const claimed = this.pendingBlock.claimedRole;
          const myCopies = myRoles.filter((r) => r === claimed).length;
          const knownCopies = myCopies + this.getRevealedRoleCount(claimed);

          if (
            knownCopies >= 3 ||
            myCopies >= 2 ||
            (id === this.pendingAction.actorId && Math.random() < 0.18)
          ) {
            this.declareChallenge(bot.id);
            return { type: 'bot_challenge_block', botId: bot.id };
          }

          this.passReaction(bot.id);
          return { type: 'bot_pass_block', botId: bot.id };
        }
      }

      return null;
    }

    /**
     * Returns a sanitized snapshot of the room state for a specific viewer.
     * Unrevealed cards of OTHER players have their `role` hidden as `'hidden'`!
     */
    getStateForPlayer(viewerId) {
      return {
        roomCode: this.roomCode,
        hostId: this.hostId,
        state: this.state,
        turnIndex: this.turnIndex,
        turnNumber: this.turnNumber,
        deckCount: this.deck.length,
        settings: { ...this.settings },
        phaseRemainingMs: this.phaseDeadline ? Math.max(0, this.phaseDeadline - Date.now()) : null,
        phaseDurationMs:
          this.settings && this.settings.turnTimerSec > 0 ? this.settings.turnTimerSec * 1000 : null,
        stats: { ...this.stats },
        revealedCounts: this.getRevealedCountsMap(),
        recentEvents: this.recentEvents.slice(-24),
        pendingAction: this.pendingAction,
        pendingBlock: this.pendingBlock,
        pendingLoss: this.pendingLoss,
        passedPlayerIds: this.passedPlayerIds,
        eligibleActionReactors:
          this.state === 'AWAITING_ACTION_REACTION' ? this.getEligibleReactorsForAction() : [],
        eligibleBlockReactors:
          this.state === 'AWAITING_BLOCK_REACTION' ? this.getEligibleReactorsForBlock() : [],
        exchangePool:
          this.exchangePool && this.exchangePool.playerId === viewerId
            ? this.exchangePool
            : null,
        winner: this.winner
          ? { id: this.winner.id, name: this.winner.name, color: this.winner.color }
          : null,
        logs: this.logs.slice(0, 40),
        players: this.players.map((p) => ({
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
            role: p.id === viewerId || inf.revealed || this.state === 'GAME_OVER' ? inf.role : 'hidden',
          })),
        })),
      };
    }
  }

  return {
    ROLES,
    ACTIONS,
    PLAYER_COLORS,
    CoupRoom,
  };
});

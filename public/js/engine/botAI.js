import { ACTIONS, ROLES } from './constants.js';

// Reference shared constants so consumers/linters see explicit engine alignment.
void ACTIONS;
void ROLES;

/**
 * AI Bot Decision Engine.
 * Returns an action descriptor if a bot acted, or null.
 */
export function stepBot(room) {
  if (room.state === 'LOBBY' || room.state === 'GAME_OVER') return null;

  // 1. If a bot must choose an influence to lose (drop lowest-priority card)
  if (room.state === 'AWAITING_LOSE_INFLUENCE' && room.pendingLoss) {
    const bot = room.getPlayer(room.pendingLoss.playerId);
    if (bot && bot.isBot) {
      const anyThreat = room.getAlivePlayers().some((p) => p.id !== bot.id && p.coins >= 3);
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
        room.chooseInfluenceToLose(bot.id, candidates[0].idx);
        return { type: 'bot_loss', botId: bot.id };
      }
    }
    return null;
  }

  // 2. If a bot is completing Ambassador Exchange
  if (room.state === 'AWAITING_EXCHANGE' && room.exchangePool) {
    const bot = room.getPlayer(room.exchangePool.playerId);
    if (bot && bot.isBot) {
      // Prefer keeping Duke, Captain, Contessa, Assassin, Ambassador
      const priority = { duke: 5, captain: 4, contessa: 3, assassin: 2, ambassador: 1 };
      const indexed = room.exchangePool.options.map((role, idx) => ({
        role,
        idx,
        score: priority[role] || 0,
      }));
      indexed.sort((a, b) => b.score - a.score);
      const pick = indexed.slice(0, room.exchangePool.keepCount).map((x) => x.idx);
      room.completeExchange(bot.id, pick);
      return { type: 'bot_exchange', botId: bot.id };
    }
    return null;
  }

  // 3. If it's a bot's turn to declare an action
  if (room.state === 'TURN_START') {
    const current = room.getCurrentPlayer();
    if (current && current.isBot) {
      const others = room.getAlivePlayers().filter((p) => p.id !== current.id);
      if (others.length === 0) return null;
      // Sort targets by most influences then most coins
      others.sort((a, b) => {
        const infDiff = room.getUnrevealedCount(b) - room.getUnrevealedCount(a);
        if (infDiff !== 0) return infDiff;
        return b.coins - a.coins;
      });
      const bestTarget = others[0];
      const myRoles = current.influences.filter((i) => !i.revealed).map((i) => i.role);

      if (current.coins >= 10 || (current.coins >= 7 && Math.random() < 0.85)) {
        room.declareAction(current.id, 'coup', bestTarget.id);
        return { type: 'bot_action', botId: current.id };
      }
      if (current.coins >= 3 && (myRoles.includes('assassin') || Math.random() < 0.22)) {
        room.declareAction(current.id, 'assassinate', bestTarget.id);
        return { type: 'bot_action', botId: current.id };
      }
      if (myRoles.includes('duke') || Math.random() < 0.35) {
        room.declareAction(current.id, 'tax');
        return { type: 'bot_action', botId: current.id };
      }
      const richTargets = others.filter((p) => p.coins >= 2);
      if (richTargets.length > 0 && (myRoles.includes('captain') || Math.random() < 0.25)) {
        room.declareAction(current.id, 'steal', richTargets[0].id);
        return { type: 'bot_action', botId: current.id };
      }
      if (myRoles.includes('ambassador') && Math.random() < 0.5) {
        room.declareAction(current.id, 'exchange');
        return { type: 'bot_action', botId: current.id };
      }
      if (Math.random() < 0.65) {
        room.declareAction(current.id, 'foreign_aid');
      } else {
        room.declareAction(current.id, 'income');
      }
      return { type: 'bot_action', botId: current.id };
    }
    return null;
  }

  // 4. If awaiting reaction to an action from bots
  if (room.state === 'AWAITING_ACTION_REACTION' && room.pendingAction) {
    const eligible = room.getEligibleReactorsForAction();
    for (const id of eligible) {
      if (room.passedPlayerIds.includes(id)) continue;
      const bot = room.getPlayer(id);
      if (!bot || !bot.isBot) continue;

      const myRoles = bot.influences.filter((i) => !i.revealed).map((i) => i.role);
      const actType = room.pendingAction.type;

      // If targeted by assassinate: block if holding contessa, or bluff contessa if down to 1 card
      if (actType === 'assassinate' && room.pendingAction.targetId === bot.id) {
        if (myRoles.includes('contessa') || room.getUnrevealedCount(bot) === 1) {
          room.declareBlock(bot.id, 'contessa');
          return { type: 'bot_block', botId: bot.id };
        }
      }

      // If targeted by steal: block if holding captain or ambassador (or small bluff chance)
      if (actType === 'steal' && room.pendingAction.targetId === bot.id) {
        if (myRoles.includes('captain')) {
          room.declareBlock(bot.id, 'captain');
          return { type: 'bot_block', botId: bot.id };
        }
        if (myRoles.includes('ambassador')) {
          room.declareBlock(bot.id, 'ambassador');
          return { type: 'bot_block', botId: bot.id };
        }
        if (Math.random() < 0.2) {
          room.declareBlock(bot.id, 'captain');
          return { type: 'bot_block', botId: bot.id };
        }
      }

      // If foreign_aid: block if holding duke (or occasional bluff)
      if (actType === 'foreign_aid') {
        if (myRoles.includes('duke') || Math.random() < 0.15) {
          room.declareBlock(bot.id, 'duke');
          return { type: 'bot_block', botId: bot.id };
        }
      }

      // Consider challenging if action not yet proven: ALWAYS challenge if mathematically proven bluff (my hand + revealed == 3)
      const claimed = room.pendingAction.claimedRole;
      if (claimed && !room.pendingAction.challengeResolved) {
        const myCopies = myRoles.filter((r) => r === claimed).length;
        const knownCopies = myCopies + room.getRevealedRoleCount(claimed);
        if (
          knownCopies >= 3 ||
          myCopies >= 2 ||
          (myCopies === 1 && Math.random() < 0.18) ||
          Math.random() < 0.08
        ) {
          room.declareChallenge(bot.id);
          return { type: 'bot_challenge', botId: bot.id };
        }
      }

      room.passReaction(bot.id);
      return { type: 'bot_pass', botId: bot.id };
    }
  }

  // 5. If awaiting reaction to a block from bots
  if (room.state === 'AWAITING_BLOCK_REACTION' && room.pendingBlock) {
    const eligible = room.getEligibleReactorsForBlock();
    for (const id of eligible) {
      if (room.passedPlayerIds.includes(id)) continue;
      const bot = room.getPlayer(id);
      if (!bot || !bot.isBot) continue;

      const myRoles = bot.influences.filter((i) => !i.revealed).map((i) => i.role);
      const claimed = room.pendingBlock.claimedRole;
      const myCopies = myRoles.filter((r) => r === claimed).length;
      const knownCopies = myCopies + room.getRevealedRoleCount(claimed);

      if (
        knownCopies >= 3 ||
        myCopies >= 2 ||
        (id === room.pendingAction.actorId && Math.random() < 0.18)
      ) {
        room.declareChallenge(bot.id);
        return { type: 'bot_challenge_block', botId: bot.id };
      }

      room.passReaction(bot.id);
      return { type: 'bot_pass_block', botId: bot.id };
    }
  }

  return null;
}

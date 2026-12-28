import { ACTIONS, ROLES, BOT_PERSONALITIES } from './constants.js';

void ACTIONS;
void ROLES;

function getPersonality(bot) {
  return BOT_PERSONALITIES[bot && bot.botPersonality] || BOT_PERSONALITIES.calculator;
}

/**
 * AI Bot Decision Engine.
 * Supports Classic & Inquisitor modes, Royal Decrees, and distinct bot personalities.
 */
export function stepBot(room) {
  if (room.state === 'LOBBY' || room.state === 'GAME_OVER') return null;

  const isInquisitorMode = room.settings && room.settings.mode === 'inquisitor';
  const isReformation = Boolean(room.settings && room.settings.reformation);
  const copiesPerRole = room.copiesPerRole || 3;
  const decreeId = room.activeDecree ? room.activeDecree.id : null;
  const coupCost = decreeId === 'coup_discount' ? 6 : 7;
  const assassinateCost = decreeId === 'cheap_blood' ? 2 : 3;
  const aidBanned = decreeId === 'aid_embargo';

  // 1. If a bot must choose an influence to lose (drop lowest-priority card)
  if (room.state === 'AWAITING_LOSE_INFLUENCE' && room.pendingLoss) {
    const bot = room.getPlayer(room.pendingLoss.playerId);
    if (bot && bot.isBot) {
      const anyThreat = room.getAlivePlayers().some((p) => p.id !== bot.id && p.coins >= 2);
      const keepPriority = {
        ambassador: 1,
        inquisitor: 3.5,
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

  // 1b. If a bot is targeted by Inquisitor Examine and must pick which card to show
  if (room.state === 'AWAITING_EXAMINE_TARGET' && room.examinePool) {
    const target = room.getPlayer(room.examinePool.targetId);
    if (target && target.isBot) {
      const priority = { ambassador: 1, assassin: 2, captain: 3, inquisitor: 3.5, contessa: 4, duke: 5 };
      const candidates = [];
      target.influences.forEach((inf, idx) => {
        if (!inf.revealed) candidates.push({ idx, score: priority[inf.role] || 1 });
      });
      if (candidates.length > 0) {
        candidates.sort((a, b) => a.score - b.score);
        room.chooseExamineCard(target.id, candidates[0].idx);
        return { type: 'bot_examine_pick', botId: target.id };
      }
    }
    return null;
  }

  // 1c. If a bot Inquisitor sees a target's card and decides force swap vs keep
  if (room.state === 'AWAITING_EXAMINE_DECISION' && room.examinePool) {
    const actor = room.getPlayer(room.examinePool.actorId);
    if (actor && actor.isBot) {
      const seenRole = room.examinePool.role;
      const forceSwap =
        seenRole === 'duke' ||
        seenRole === 'assassin' ||
        seenRole === 'inquisitor' ||
        (seenRole === 'contessa' && actor.coins >= assassinateCost);
      room.resolveExamine(actor.id, forceSwap);
      return { type: 'bot_examine_decision', botId: actor.id };
    }
    return null;
  }

  // 2. If a bot is completing Ambassador / Inquisitor Exchange
  if (room.state === 'AWAITING_EXCHANGE' && room.exchangePool) {
    const bot = room.getPlayer(room.exchangePool.playerId);
    if (bot && bot.isBot) {
      const pers = getPersonality(bot);
      const priority =
        pers.id === 'diplomat'
          ? { duke: 5, inquisitor: 4.6, ambassador: 3.8, contessa: 4, captain: 3.5, assassin: 2 }
          : pers.id === 'reckless'
          ? { assassin: 5, duke: 4.5, captain: 4, inquisitor: 3.5, contessa: 2.5, ambassador: 1 }
          : { duke: 5, captain: 4.2, inquisitor: 4, contessa: 3.5, assassin: 2.8, ambassador: 1.2 };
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
      const pers = getPersonality(current);
      const others = room.getAlivePlayers().filter((p) => p.id !== current.id);
      if (others.length === 0) return null;
      others.sort((a, b) => {
        const infDiff = room.getUnrevealedCount(b) - room.getUnrevealedCount(a);
        if (infDiff !== 0) return infDiff;
        return b.coins - a.coins;
      });
      const bestTarget = others[0];
      const coupTargets = others.filter((p) => room.canTargetPlayer(current, p, 'coup').ok);
      const assassinateTargets = others.filter((p) => room.canTargetPlayer(current, p, 'assassinate').ok);
      const stealTargets = others.filter((p) => p.coins >= 2 && room.canTargetPlayer(current, p, 'steal').ok);
      const examineTargets = others.filter((p) => room.canTargetPlayer(current, p, 'examine').ok);
      const myRoles = current.influences.filter((i) => !i.revealed).map((i) => i.role);

      if (current.coins >= 10) {
        const forcedTarget = coupTargets[0] || bestTarget;
        room.declareAction(current.id, 'coup', forcedTarget.id);
        return { type: 'bot_action', botId: current.id };
      }
      if (coupTargets.length > 0 && current.coins >= coupCost && Math.random() < 0.72 + pers.aggression * 0.22) {
        room.declareAction(current.id, 'coup', coupTargets[0].id);
        return { type: 'bot_action', botId: current.id };
      }
      if (isReformation && !room.areAllAliveSameFaction()) {
        const richAlly = others.find((p) => p.coins >= 6 && !room.canTargetPlayer(current, p, 'coup').ok);
        if (richAlly) {
          if (current.coins >= 2 && Math.random() < 0.45) {
            room.declareAction(current.id, 'convert_other', richAlly.id);
            return { type: 'bot_action', botId: current.id };
          }
          if (current.coins >= 1 && Math.random() < 0.35) {
            room.declareAction(current.id, 'convert_self');
            return { type: 'bot_action', botId: current.id };
          }
        }
      }
      if (
        assassinateTargets.length > 0 &&
        current.coins >= assassinateCost &&
        (myRoles.includes('assassin') || Math.random() < pers.bluffRate * (0.65 + pers.aggression * 0.6))
      ) {
        room.declareAction(current.id, 'assassinate', assassinateTargets[0].id);
        return { type: 'bot_action', botId: current.id };
      }
      if (
        isReformation &&
        (room.treasury || 0) >= 2 &&
        (!myRoles.includes('duke') || Math.random() < pers.bluffRate * 0.5)
      ) {
        room.declareAction(current.id, 'embezzle');
        return { type: 'bot_action', botId: current.id };
      }
      if (myRoles.includes('duke') || Math.random() < pers.bluffRate + 0.1) {
        room.declareAction(current.id, 'tax');
        return { type: 'bot_action', botId: current.id };
      }
      if (stealTargets.length > 0 && (myRoles.includes('captain') || Math.random() < pers.bluffRate * 0.9)) {
        room.declareAction(current.id, 'steal', stealTargets[0].id);
        return { type: 'bot_action', botId: current.id };
      }
      if (
        isInquisitorMode &&
        (myRoles.includes('inquisitor') || Math.random() < pers.bluffRate * 0.65)
      ) {
        if (examineTargets.length > 0 && Math.random() < 0.68) {
          room.declareAction(current.id, 'examine', examineTargets[0].id);
        } else {
          room.declareAction(current.id, 'exchange');
        }
        return { type: 'bot_action', botId: current.id };
      }
      if (!isInquisitorMode && myRoles.includes('ambassador') && Math.random() < (pers.id === 'diplomat' ? 0.7 : 0.45)) {
        room.declareAction(current.id, 'exchange');
        return { type: 'bot_action', botId: current.id };
      }
      if (!aidBanned && Math.random() < 0.65) {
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

      const pers = getPersonality(bot);
      const myRoles = bot.influences.filter((i) => !i.revealed).map((i) => i.role);
      const actType = room.pendingAction.type;

      // Assassinate defense
      if (actType === 'assassinate' && room.pendingAction.targetId === bot.id) {
        if (myRoles.includes('contessa') || room.getUnrevealedCount(bot) === 1) {
          room.declareBlock(bot.id, 'contessa');
          return { type: 'bot_block', botId: bot.id };
        }
      }

      // Steal defense (Captain or Ambassador/Inquisitor)
      if (actType === 'steal' && room.pendingAction.targetId === bot.id) {
        if (myRoles.includes('captain')) {
          room.declareBlock(bot.id, 'captain');
          return { type: 'bot_block', botId: bot.id };
        }
        const swapRole = isInquisitorMode ? 'inquisitor' : 'ambassador';
        if (myRoles.includes(swapRole)) {
          room.declareBlock(bot.id, swapRole);
          return { type: 'bot_block', botId: bot.id };
        }
        if (Math.random() < pers.bluffRate * 0.75) {
          room.declareBlock(bot.id, 'captain');
          return { type: 'bot_block', botId: bot.id };
        }
      }

      // Foreign Aid defense
      if (actType === 'foreign_aid') {
        if (myRoles.includes('duke') || Math.random() < pers.bluffRate * 0.55) {
          room.declareBlock(bot.id, 'duke');
          return { type: 'bot_block', botId: bot.id };
        }
      }

      // Challenge decision
      const claimed = room.pendingAction.claimedRole;
      if (claimed && !room.pendingAction.challengeResolved) {
        const myCopies = myRoles.filter((r) => r === claimed).length;
        const knownCopies = myCopies + room.getRevealedRoleCount(claimed);
        if (room.pendingAction.inverseClaim) {
          if (knownCopies < copiesPerRole) {
            const inverseProb = pers.challengeRate * (knownCopies === 0 ? 0.85 : 0.45);
            if (Math.random() < inverseProb) {
              room.declareChallenge(bot.id);
              return { type: 'bot_challenge', botId: bot.id };
            }
          }
        } else {
          const bountyBoost = decreeId === 'double_bounty' ? 0.1 : 0;
          if (
            knownCopies >= copiesPerRole ||
            myCopies >= 2 ||
            (myCopies === 1 && Math.random() < pers.challengeRate + bountyBoost) ||
            Math.random() < pers.challengeRate * 0.42 + bountyBoost * 0.5
          ) {
            room.declareChallenge(bot.id);
            return { type: 'bot_challenge', botId: bot.id };
          }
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

      const pers = getPersonality(bot);
      const myRoles = bot.influences.filter((i) => !i.revealed).map((i) => i.role);
      const claimed = room.pendingBlock.claimedRole;
      const myCopies = myRoles.filter((r) => r === claimed).length;
      const knownCopies = myCopies + room.getRevealedRoleCount(claimed);

      if (
        knownCopies >= copiesPerRole ||
        myCopies >= 2 ||
        (id === room.pendingAction.actorId && Math.random() < pers.challengeRate * 0.85)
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

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CoupRoom,
  ROLES,
  ACTIONS,
  PLAYER_COLORS,
  ACTIVE_TIMED_STATES,
} from '../public/js/engine/index.js';

function setupStartedRoom(playerCount = 3, settings = {}) {
  const room = new CoupRoom('ABCDEF', 'p1', 'Alice');
  if (settings.turnTimerSec !== undefined) {
    room.setSettings('p1', { turnTimerSec: settings.turnTimerSec });
  }
  const names = ['Bob', 'Charlie', 'Diana', 'Eve', 'Frank'];
  for (let i = 2; i <= playerCount; i++) {
    room.addPlayer(`p${i}`, names[i - 2], false);
  }
  const res = room.startGame();
  assert.equal(res.ok, true);
  room.turnIndex = 0;
  return room;
}

function passAllEligible(room) {
  if (room.state === 'AWAITING_ACTION_REACTION') {
    for (const id of room.getEligibleReactorsForAction()) {
      if (room.state !== 'AWAITING_ACTION_REACTION') break;
      room.passReaction(id);
    }
  } else if (room.state === 'AWAITING_BLOCK_REACTION') {
    for (const id of room.getEligibleReactorsForBlock()) {
      if (room.state !== 'AWAITING_BLOCK_REACTION') break;
      room.passReaction(id);
    }
  }
}

test('Room creation, join limits (max 6), add/remove bot, reorderPlayers, and startGame deck invariant', () => {
  const room = new CoupRoom('ROOM01', 'p1', 'Host');
  assert.equal(room.players.length, 1);
  assert.equal(room.hostId, 'p1');
  assert.ok(room.stateVersion >= 1);

  assert.equal(ROLES.length, 5);
  assert.equal(PLAYER_COLORS.length, 10);
  assert.equal(ACTIVE_TIMED_STATES.has('TURN_START'), true);
  assert.equal(Object.keys(ACTIONS).length, 11);
  assert.ok(ACTIONS.examine && Array.isArray(ACTIONS.examine.modes) && ACTIONS.examine.modes.includes('inquisitor'));

  room.addPlayer('p2', 'Player 2');
  const b1 = room.addBot();
  const b2 = room.addBot();
  const b3 = room.addBot();
  const b4 = room.addBot();
  assert.ok(b1.player && b4.player);
  assert.equal(room.players.length, 6);

  const overflow = room.addPlayer('p7', 'TooMany');
  assert.equal(overflow.error, 'ROOM_FULL');
  const overflowBot = room.addBot();
  assert.equal(overflowBot.error, 'ROOM_FULL');

  room.removeBot(b4.player.id);
  assert.equal(room.players.length, 5);

  const reversedIds = room.players.map((p) => p.id).reverse();
  assert.equal(room.reorderPlayers(reversedIds).ok, true);
  assert.deepEqual(room.players.map((p) => p.id), reversedIds);
  assert.equal(room.reorderPlayers(['bad']).error, 'INVALID_ORDER');

  assert.equal(room.startGame().ok, true);
  const dealtCount = room.players.reduce((sum, p) => sum + p.influences.length, 0);
  assert.equal(dealtCount + room.deck.length, 15);
  for (const p of room.players) {
    assert.equal(p.coins, 2);
    assert.equal(p.influences.length, 2);
    assert.equal(p.alive, true);
  }
});

test('All 7 actions (income, foreign_aid, coup, tax, assassinate, steal, exchange) + forced coup at >=10 coins', () => {
  const room = setupStartedRoom(3);
  const p1 = room.getPlayer('p1');
  const p2 = room.getPlayer('p2');
  const p3 = room.getPlayer('p3');

  // 1. Income (+1)
  assert.equal(room.declareAction('p1', 'income').ok, true);
  assert.equal(p1.coins, 3);
  assert.equal(room.getCurrentPlayer().id, 'p2');

  // 2. Foreign Aid (+2)
  assert.equal(room.declareAction('p2', 'foreign_aid').ok, true);
  assert.equal(room.state, 'AWAITING_ACTION_REACTION');
  passAllEligible(room);
  assert.equal(p2.coins, 4);
  assert.equal(room.getCurrentPlayer().id, 'p3');

  // 3. Tax (+3)
  assert.equal(room.declareAction('p3', 'tax').ok, true);
  passAllEligible(room);
  assert.equal(p3.coins, 5);
  assert.equal(room.getCurrentPlayer().id, 'p1');

  // 4. Steal (+2 from p3)
  assert.equal(room.declareAction('p1', 'steal', 'p3').ok, true);
  passAllEligible(room);
  assert.equal(p1.coins, 5);
  assert.equal(p3.coins, 3);
  assert.equal(room.getCurrentPlayer().id, 'p2');

  // 5. Assassinate (-3 coins, target chooses influence to lose)
  assert.equal(room.declareAction('p2', 'assassinate', 'p3').ok, true);
  assert.equal(p2.coins, 1);
  passAllEligible(room);
  assert.equal(room.state, 'AWAITING_LOSE_INFLUENCE');
  assert.equal(room.chooseInfluenceToLose('p3', 0).ok, true);
  assert.equal(p3.influences[0].revealed, true);
  assert.equal(room.getCurrentPlayer().id, 'p3');

  // 6. Exchange (p3 has 1 unrevealed card left -> draws 2 -> 3 options, keep 1)
  const deckBeforeExchange = room.deck.length;
  assert.equal(room.declareAction('p3', 'exchange').ok, true);
  passAllEligible(room);
  assert.equal(room.state, 'AWAITING_EXCHANGE');
  assert.equal(room.exchangePool.options.length, 3);
  assert.equal(room.exchangePool.keepCount, 1);
  const chosenRole = room.exchangePool.options[2];
  assert.equal(room.completeExchange('p3', [2]).ok, true);
  assert.equal(p3.influences[1].role, chosenRole);
  assert.equal(room.deck.length, deckBeforeExchange);

  // 7. Forced coup at >= 10 coins + Coup execution
  p1.coins = 10;
  assert.equal(room.getCurrentPlayer().id, 'p1');
  assert.equal(room.declareAction('p1', 'income').error, 'MUST_COUP_AT_10_COINS');
  assert.equal(room.declareAction('p1', 'tax').error, 'MUST_COUP_AT_10_COINS');
  assert.equal(room.declareAction('p1', 'coup', 'p2').ok, true);
  assert.equal(p1.coins, 3);
  assert.equal(room.state, 'AWAITING_LOSE_INFLUENCE');
  assert.equal(room.chooseInfluenceToLose('p2', 0).ok, true);
  assert.equal(p2.influences[0].revealed, true);
});

test('Challenge: successful bluff catch (including assassin 3-coin refund) and failed challenge replacement', () => {
  // Case A: Bluff caught on Assassinate -> 3 coins refunded, bluffer loses 1 card
  const roomA = setupStartedRoom(3);
  const p1A = roomA.getPlayer('p1');
  p1A.coins = 3;
  p1A.influences = [
    { role: 'duke', revealed: false },
    { role: 'contessa', revealed: false },
  ];
  assert.equal(roomA.declareAction('p1', 'assassinate', 'p2').ok, true);
  assert.equal(p1A.coins, 0);
  assert.equal(roomA.declareChallenge('p2').ok, true);
  assert.equal(p1A.coins, 3); // Official Coup refund
  assert.equal(roomA.state, 'AWAITING_LOSE_INFLUENCE');
  assert.equal(roomA.pendingLoss.playerId, 'p1');
  assert.equal(roomA.chooseInfluenceToLose('p1', 0).ok, true);
  assert.equal(roomA.getCurrentPlayer().id, 'p2');

  // Case B: Failed challenge on real Duke -> challenger loses card, actor draws replacement from deck
  const roomB = setupStartedRoom(3);
  const p1B = roomB.getPlayer('p1');
  const p2B = roomB.getPlayer('p2');
  p1B.influences = [
    { role: 'duke', revealed: false },
    { role: 'captain', revealed: false },
  ];
  roomB.deck = ['ambassador', 'contessa', 'assassin'];
  const deckLenBefore = roomB.deck.length;
  assert.equal(roomB.declareAction('p1', 'tax').ok, true);
  assert.equal(roomB.declareChallenge('p2').ok, true);
  // Tax is not blockable, so after p2 loses card, tax executes!
  assert.equal(roomB.state, 'AWAITING_LOSE_INFLUENCE');
  assert.equal(roomB.pendingLoss.playerId, 'p2');
  assert.equal(roomB.deck.length, deckLenBefore); // 1 returned, 1 drawn
  assert.equal(roomB.chooseInfluenceToLose('p2', 0).ok, true);
  assert.equal(p2B.influences[0].revealed, true);
  assert.equal(p1B.coins, 5); // 2 + 3 from Tax
  assert.equal(roomB.getCurrentPlayer().id, 'p2');
});

test('Double-loss on failed Contessa bluff vs Assassinate, and post-challenge block window (challengeResolved)', () => {
  // Case A: p1 really has Assassin, p2 bluffs Contessa, p1 challenges -> p2 loses 2 cards (eliminated)
  const roomA = setupStartedRoom(3);
  const p1A = roomA.getPlayer('p1');
  const p2A = roomA.getPlayer('p2');
  p1A.coins = 3;
  p1A.influences = [
    { role: 'assassin', revealed: false },
    { role: 'duke', revealed: false },
  ];
  p2A.influences = [
    { role: 'duke', revealed: false },
    { role: 'captain', revealed: false },
  ];

  assert.equal(roomA.declareAction('p1', 'assassinate', 'p2').ok, true);
  // p3 passes, p2 blocks with Contessa (bluff!)
  assert.equal(roomA.passReaction('p3').ok, true);
  assert.equal(roomA.declareBlock('p2', 'contessa').ok, true);
  assert.equal(roomA.state, 'AWAITING_BLOCK_REACTION');
  // p1 challenges p2's Contessa
  assert.equal(roomA.declareChallenge('p1').ok, true);
  // p2 loses card #0 for bluffing Contessa
  assert.equal(roomA.state, 'AWAITING_LOSE_INFLUENCE');
  assert.equal(roomA.pendingLoss.playerId, 'p2');
  assert.equal(roomA.chooseInfluenceToLose('p2', 0).ok, true);
  // Now assassination resolves -> p2 only has 1 unrevealed card left so it auto-reveals & eliminates p2!
  assert.equal(p2A.alive, false);
  assert.equal(p2A.influences[1].revealed, true);
  assert.equal(roomA.stats.assassinations, 1);
  assert.equal(roomA.getCurrentPlayer().id, 'p3');

  // Case B: Post-challenge block window (challengeResolved) for Steal and Assassinate
  const roomB = setupStartedRoom(3);
  const p1B = roomB.getPlayer('p1');
  const p2B = roomB.getPlayer('p2');
  const p3B = roomB.getPlayer('p3');
  p1B.influences = [
    { role: 'captain', revealed: false },
    { role: 'duke', revealed: false },
  ];
  p2B.influences = [
    { role: 'ambassador', revealed: false },
    { role: 'contessa', revealed: false },
  ];
  assert.equal(roomB.declareAction('p1', 'steal', 'p2').ok, true);
  // p3 challenges p1's Captain (fails!)
  assert.equal(roomB.declareChallenge('p3').ok, true);
  assert.equal(roomB.pendingAction.challengeResolved, true);
  assert.equal(roomB.chooseInfluenceToLose('p3', 0).ok, true);
  // Now room offers block window ONLY to target p2
  assert.equal(roomB.state, 'AWAITING_ACTION_REACTION');
  assert.deepEqual(roomB.getEligibleReactorsForAction(), ['p2']);
  assert.equal(roomB.declareChallenge('p2').error, 'ACTION_ALREADY_PROVEN');
  // p2 blocks steal with Ambassador and p1/p3 pass
  assert.equal(roomB.declareBlock('p2', 'ambassador').ok, true);
  passAllEligible(roomB);
  assert.equal(p1B.coins, 2); // Steal blocked
  assert.equal(p2B.coins, 2);
});

test('Blocks: Contessa blocks assassinate (3 coins stay spent), Duke blocks foreign_aid, Captain/Ambassador block steal', () => {
  const room = setupStartedRoom(3);
  const p1 = room.getPlayer('p1');
  const p2 = room.getPlayer('p2');
  const p3 = room.getPlayer('p3');

  // Contessa blocks assassinate -> 3 coins stay spent
  p1.coins = 5;
  assert.equal(room.declareAction('p1', 'assassinate', 'p2').ok, true);
  assert.equal(p1.coins, 2);
  assert.equal(room.declareBlock('p2', 'contessa').ok, true);
  passAllEligible(room);
  assert.equal(p1.coins, 2);
  assert.equal(p2.influences.every((i) => !i.revealed), true);
  assert.equal(room.getCurrentPlayer().id, 'p2');

  // Duke blocks foreign_aid
  assert.equal(room.declareAction('p2', 'foreign_aid').ok, true);
  assert.equal(room.declareBlock('p3', 'duke').ok, true);
  passAllEligible(room);
  assert.equal(p2.coins, 2);
  assert.equal(room.getCurrentPlayer().id, 'p3');

  // Captain blocks steal (only target can block)
  assert.equal(room.declareAction('p3', 'steal', 'p1').ok, true);
  assert.equal(room.declareBlock('p2', 'captain').error, 'ONLY_TARGET_CAN_BLOCK');
  assert.equal(room.declareBlock('p1', 'captain').ok, true);
  passAllEligible(room);
  assert.equal(p3.coins, 2);
  assert.equal(p1.coins, 2);
});

test('Ambassador exchange selection validation rejects wrong count, duplicates, and out-of-bounds indices', () => {
  const room = setupStartedRoom(2);
  assert.equal(room.declareAction('p1', 'exchange').ok, true);
  passAllEligible(room);
  assert.equal(room.state, 'AWAITING_EXCHANGE');

  assert.equal(room.completeExchange('p2', [0, 1]).error, 'NOT_YOUR_EXCHANGE');
  assert.equal(room.completeExchange('p1', [0]).error, 'INVALID_EXCHANGE_COUNT');
  assert.equal(room.completeExchange('p1', [0, 0]).error, 'INVALID_EXCHANGE_INDICES');
  assert.equal(room.completeExchange('p1', [-1, 1]).error, 'INVALID_EXCHANGE_INDICES');
  assert.equal(room.completeExchange('p1', [0, 99]).error, 'INVALID_EXCHANGE_INDICES');
  assert.equal(room.completeExchange('p1', [1.5, 0]).error, 'INVALID_EXCHANGE_INDICES');
  assert.equal(room.completeExchange('p1', [0, 3]).ok, true);
});

test('Timeout auto-resolution (handleTimeout) advances TURN_START, REACTION, LOSS, and EXCHANGE', () => {
  const room = setupStartedRoom(2, { turnTimerSec: 20 });
  const p1 = room.getPlayer('p1');
  const p2 = room.getPlayer('p2');

  // TURN_START timeout -> auto income
  room.phaseDeadline = Date.now() - 10;
  assert.equal(room.handleTimeout().ok, true);
  assert.equal(p1.coins, 3);
  assert.equal(room.getCurrentPlayer().id, 'p2');

  // AWAITING_ACTION_REACTION timeout -> auto pass & execute
  assert.equal(room.declareAction('p2', 'tax').ok, true);
  assert.equal(room.state, 'AWAITING_ACTION_REACTION');
  room.phaseDeadline = Date.now() - 10;
  assert.equal(room.handleTimeout().ok, true);
  assert.equal(p2.coins, 5);

  // AWAITING_LOSE_INFLUENCE timeout -> auto lose first unrevealed card
  p1.coins = 7;
  assert.equal(room.declareAction('p1', 'coup', 'p2').ok, true);
  assert.equal(room.state, 'AWAITING_LOSE_INFLUENCE');
  room.phaseDeadline = Date.now() - 10;
  assert.equal(room.handleTimeout().ok, true);
  assert.equal(p2.influences[0].revealed, true);

  // AWAITING_EXCHANGE timeout -> auto keep default cards
  assert.equal(room.declareAction('p2', 'exchange').ok, true);
  passAllEligible(room);
  assert.equal(room.state, 'AWAITING_EXCHANGE');
  room.phaseDeadline = Date.now() - 10;
  assert.equal(room.handleTimeout().ok, true);
  assert.equal(room.state, 'TURN_START');
});

test('exportSnapshot() -> CoupRoom.fromSnapshot() round-trip fidelity (hands, deck, pendingAction, phaseRemainingMs, stateVersion)', () => {
  const room = setupStartedRoom(3, { turnTimerSec: 35 });
  const p1 = room.getPlayer('p1');
  p1.coins = 4;
  assert.equal(room.declareAction('p1', 'steal', 'p2').ok, true);
  room.phaseDeadline = Date.now() + 12500;
  const expectedVersion = room.stateVersion;

  const snap = room.exportSnapshot();
  assert.equal('phaseDeadline' in snap, false);
  assert.ok(snap.phaseRemainingMs > 10000 && snap.phaseRemainingMs <= 12500);
  assert.equal(snap.stateVersion, expectedVersion);

  // Mutate original to verify snapshot deep-clone isolation
  room.players[0].coins = 999;
  room.deck.pop();

  const restored = CoupRoom.fromSnapshot(snap);
  assert.equal(restored.roomCode, room.roomCode);
  assert.equal(restored.hostId, 'p1');
  assert.equal(restored.state, 'AWAITING_ACTION_REACTION');
  assert.equal(restored.stateVersion, expectedVersion);
  assert.equal(restored.players[0].coins, 4);
  assert.deepEqual(restored.pendingAction, snap.pendingAction);
  assert.equal(restored.deck.length, snap.deck.length);
  assert.deepEqual(restored.players[1].influences, snap.players[1].influences);
  assert.ok(restored.phaseDeadline > Date.now() + 9000);

  // Verify serialized viewer state includes stateVersion and hides opponents' unrevealed cards
  const viewP1 = restored.getStateForPlayer('p1');
  assert.equal(viewP1.stateVersion, expectedVersion);
  assert.notEqual(viewP1.players[0].influences[0].role, 'hidden');
  assert.equal(viewP1.players[1].influences[0].role, 'hidden');
});

test('transferHost, markPlayerConnected, and mid-game removePlayer auto-host transfer', () => {
  const room = setupStartedRoom(3);
  room.addPlayer('p4', 'BotHelper', true); // unlikely mid-game, or test bot rejection

  // Cannot transfer to bot or unknown player
  const botRoom = new CoupRoom('BOTT01', 'p1', 'Alice');
  const bot = botRoom.addBot().player;
  botRoom.addPlayer('p2', 'Bob');
  botRoom.startGame();

  assert.equal(botRoom.transferHost(bot.id).error, 'CANNOT_TRANSFER_TO_BOT');
  assert.equal(botRoom.transferHost('missing').error, 'INVALID_PLAYER');

  const vBefore = botRoom.stateVersion;
  assert.deepEqual(botRoom.transferHost('p2', { markPreviousDisconnected: true }), {
    ok: true,
    hostId: 'p2',
  });
  assert.equal(botRoom.hostId, 'p2');
  assert.equal(botRoom.getPlayer('p1').connected, false);
  assert.equal(botRoom.getPlayer('p2').connected, true);
  assert.equal(botRoom.stateVersion, vBefore + 1);

  assert.equal(botRoom.markPlayerConnected('p1', true), true);
  assert.equal(botRoom.markPlayerConnected('p1', true), false);
  assert.equal(botRoom.getPlayer('p1').connected, true);

  // Mid-game removePlayer auto-transfers host to connected human (skipping bot)
  botRoom.removePlayer('p2');
  assert.equal(botRoom.getPlayer('p2').connected, false);
  assert.equal(botRoom.hostId, 'p1');
});

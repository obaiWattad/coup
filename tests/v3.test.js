import test from 'node:test';
import assert from 'node:assert/strict';
import { CoupRoom, ACTIONS } from '../public/js/engine/index.js';
import { stepBot } from '../public/js/engine/botAI.js';
import {
  serializeStateForPlayer,
  exportRoomSnapshot,
  hydrateRoomFromSnapshot,
} from '../public/js/engine/roomSnapshot.js';
import {
  PUZZLE_BANK,
  validatePuzzleBank,
  getDailyPuzzle,
  getPracticePuzzle,
  buildPuzzleShareText,
} from '../public/js/shared/dailyPuzzle.js';
import {
  getProfile,
  computeRank,
  recordPuzzleResult,
} from '../public/js/ui/profileStore.js';

function createReformationRoom(playerCount = 4, extraSettings = {}) {
  const room = new CoupRoom('V3ROOM', 'p1', 'Player 1');
  const setRes = room.setSettings('p1', { reformation: true, ...extraSettings });
  assert.equal(setRes.ok, true);
  for (let i = 2; i <= playerCount; i++) {
    const addRes = room.addPlayer(`p${i}`, `Player ${i}`, false);
    assert.ok(addRes.player, `Failed adding player ${i}: ${addRes.error}`);
  }
  const startRes = room.startGame();
  assert.equal(startRes.ok, true);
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

function totalCardsInRoom(room) {
  return (
    room.deck.length +
    room.players.reduce((sum, p) => sum + p.influences.length, 0)
  );
}

// =====================================================================
// Suite 1 — Reformation settings, capacity scaling & deck scaling
// =====================================================================
test('Suite 1: Reformation settings, capacity scaling (6 vs 10), and deck scaling invariants', () => {
  const stdRoom = new CoupRoom('STD001', 'p1', 'Host');
  for (let i = 2; i <= 6; i++) {
    assert.ok(stdRoom.addPlayer(`p${i}`, `P${i}`).player);
  }
  assert.equal(stdRoom.addPlayer('p7', 'Overflow').error, 'ROOM_FULL');

  // Enable Reformation -> allows up to 10 players, 11th rejected
  assert.equal(stdRoom.setSettings('p1', { reformation: true }).ok, true);
  for (let i = 7; i <= 10; i++) {
    assert.ok(stdRoom.addPlayer(`p${i}`, `P${i}`).player);
  }
  assert.equal(stdRoom.players.length, 10);
  assert.equal(stdRoom.addPlayer('p11', 'TooMany').error, 'ROOM_FULL');

  // Cannot turn reformation off when 7+ players are in lobby
  const disableErr = stdRoom.setSettings('p1', { reformation: false });
  assert.equal(disableErr.error, 'TOO_MANY_PLAYERS_FOR_STANDARD');

  // Deck scaling invariants: <=6 -> 15 (3/role), 7-8 -> 20 (4/role), 9-10 -> 25 (5/role)
  const room6 = createReformationRoom(6);
  assert.equal(room6.copiesPerRole, 3);
  assert.equal(totalCardsInRoom(room6), 15);

  const room7 = createReformationRoom(7);
  assert.equal(room7.copiesPerRole, 4);
  assert.equal(totalCardsInRoom(room7), 20);

  const room8 = createReformationRoom(8);
  assert.equal(room8.copiesPerRole, 4);
  assert.equal(totalCardsInRoom(room8), 20);

  const room9 = createReformationRoom(9);
  assert.equal(room9.copiesPerRole, 5);
  assert.equal(totalCardsInRoom(room9), 25);

  const room10 = createReformationRoom(10);
  assert.equal(room10.copiesPerRole, 5);
  assert.equal(totalCardsInRoom(room10), 25);
});

// =====================================================================
// Suite 2 — Factions, targeting lock & unlock
// =====================================================================
test('Suite 2: Alternating factions, same-faction targeting lock, convert_other bypass, and auto-unlock', () => {
  const room = createReformationRoom(4, { mode: 'inquisitor' });

  // Alternating loyalist / reformist on startGame()
  assert.deepEqual(
    room.players.map((p) => p.faction),
    ['loyalist', 'reformist', 'loyalist', 'reformist']
  );
  assert.equal(room.areAllAliveSameFaction(), false);

  const p1 = room.getPlayer('p1'); // loyalist
  const p2 = room.getPlayer('p2'); // reformist
  const p3 = room.getPlayer('p3'); // loyalist
  const p4 = room.getPlayer('p4'); // reformist
  p1.coins = 8;

  // Same-faction target blocked for coup, assassinate, steal, examine
  assert.equal(room.declareAction('p1', 'coup', 'p3').error, 'SAME_FACTION_TARGET');
  assert.equal(room.declareAction('p1', 'assassinate', 'p3').error, 'SAME_FACTION_TARGET');
  assert.equal(room.declareAction('p1', 'steal', 'p3').error, 'SAME_FACTION_TARGET');
  assert.equal(room.declareAction('p1', 'examine', 'p3').error, 'SAME_FACTION_TARGET');

  // convert_other ignores faction restriction (can target ally p3)
  p1.coins = 4;
  assert.equal(ACTIONS.convert_other.ignoreFactionRestriction, true);
  const convAlly = room.declareAction('p1', 'convert_other', 'p3');
  assert.equal(convAlly.ok, true);
  assert.equal(p3.faction, 'reformist');

  // Flip remaining loyalist (p1) so all alive players are reformist -> restriction lifts
  p1.faction = 'reformist';
  assert.equal(p2.faction, 'reformist');
  assert.equal(p4.faction, 'reformist');
  assert.equal(room.areAllAliveSameFaction(), true);

  room.turnIndex = 0;
  room.state = 'TURN_START';
  p1.coins = 3;
  const stealRes = room.declareAction('p1', 'steal', 'p3');
  assert.equal(stealRes.ok, true);
});

// =====================================================================
// Suite 3 — Treasury, convert_self, convert_other, and embezzle inverse-Duke bluff
// =====================================================================
test('Suite 3: Treasury, convert_self, convert_other, and embezzle inverse-Duke challenge rules', () => {
  // 3a. Empty treasury blocks embezzle; convert_self / convert_other fund treasury & flip faction
  const room = createReformationRoom(3);
  const p1 = room.getPlayer('p1');
  const p2 = room.getPlayer('p2');
  const p3 = room.getPlayer('p3');

  assert.equal(room.treasury, 0);
  assert.equal(room.declareAction('p1', 'embezzle').error, 'TREASURY_EMPTY');

  // convert_self: -1 coin -> treasury +1, flips actor's faction
  p1.coins = 4;
  const p1StartFaction = p1.faction;
  assert.equal(room.declareAction('p1', 'convert_self').ok, true);
  assert.equal(p1.coins, 3);
  assert.equal(room.treasury, 1);
  assert.equal(p1.faction, p1StartFaction === 'loyalist' ? 'reformist' : 'loyalist');

  // convert_other: p2 (-2 coins) -> treasury +2, flips target p3's faction
  assert.equal(room.getCurrentPlayer().id, 'p2');
  p2.coins = 5;
  const p3StartFaction = p3.faction;
  assert.equal(room.declareAction('p2', 'convert_other', 'p3').ok, true);
  assert.equal(p2.coins, 3);
  assert.equal(room.treasury, 3);
  assert.equal(p3.faction, p3StartFaction === 'loyalist' ? 'reformist' : 'loyalist');

  // 3b. Unchallenged embezzle transfers full treasury and resets to 0
  assert.equal(room.getCurrentPlayer().id, 'p3');
  const p3CoinsBefore = p3.coins;
  assert.equal(room.declareAction('p3', 'embezzle').ok, true);
  passAllEligible(room);
  assert.equal(room.treasury, 0);
  assert.equal(p3.coins, p3CoinsBefore + 3);

  // 3c. Challenged embezzle when actor HOLDS Duke -> bluffsCaught++, actor loses influence, treasury untouched
  const bluffRoom = createReformationRoom(3);
  bluffRoom.treasury = 4;
  const b1 = bluffRoom.getPlayer('p1');
  b1.influences = [
    { role: 'duke', revealed: false },
    { role: 'captain', revealed: false },
  ];
  const b1CoinsBefore = b1.coins;
  assert.equal(bluffRoom.declareAction('p1', 'embezzle').ok, true);
  assert.equal(bluffRoom.declareChallenge('p2').ok, true);
  assert.equal(bluffRoom.stats.bluffsCaught, 1);
  assert.equal(bluffRoom.state, 'AWAITING_LOSE_INFLUENCE');
  assert.equal(bluffRoom.pendingLoss.playerId, 'p1');
  assert.equal(bluffRoom.chooseInfluenceToLose('p1', 1).ok, true);
  assert.equal(b1.influences[1].revealed, true);
  assert.equal(bluffRoom.treasury, 4);
  assert.equal(b1.coins, b1CoinsBefore);

  // 3d. Challenged embezzle when actor does NOT hold Duke -> truthProven++, NO card swap, challenger loses influence, embezzle executes
  const truthRoom = createReformationRoom(3);
  truthRoom.treasury = 5;
  const t1 = truthRoom.getPlayer('p1');
  const t2 = truthRoom.getPlayer('p2');
  t1.influences = [
    { role: 'assassin', revealed: false },
    { role: 'contessa', revealed: false },
  ];
  const t1CoinsBefore = t1.coins;
  assert.equal(truthRoom.declareAction('p1', 'embezzle').ok, true);
  assert.equal(truthRoom.declareChallenge('p2').ok, true);
  assert.equal(truthRoom.stats.truthProven, 1);
  // Actor must NOT swap cards when proving absence of Duke
  assert.deepEqual(
    t1.influences.map((i) => i.role),
    ['assassin', 'contessa']
  );
  assert.equal(truthRoom.state, 'AWAITING_LOSE_INFLUENCE');
  assert.equal(truthRoom.pendingLoss.playerId, 'p2');
  assert.equal(truthRoom.chooseInfluenceToLose('p2', 0).ok, true);
  assert.equal(t2.influences[0].revealed, true);
  assert.equal(truthRoom.treasury, 0);
  assert.equal(t1.coins, t1CoinsBefore + 5);
});

// =====================================================================
// Suite 4 — Full 8-player Bot simulation
// =====================================================================
test('Suite 4: Full 8-player Bot simulation (Reformation + Inquisitor + Royal Decrees) completes in < 800 steps', () => {
  const room = new CoupRoom('BOT8V3', 'b1', 'Bot 1');
  room.players[0].isBot = true;
  assert.equal(
    room.setSettings('b1', {
      reformation: true,
      mode: 'inquisitor',
      royalDecrees: true,
    }).ok,
    true
  );
  for (let i = 2; i <= 8; i++) {
    const res = room.addBot();
    assert.ok(res.player, `Expected bot ${i} to join`);
  }
  assert.equal(room.players.length, 8);
  assert.equal(room.startGame().ok, true);

  let steps = 0;
  while (room.state !== 'GAME_OVER' && steps < 800) {
    const stepRes = stepBot(room);
    assert.notEqual(stepRes, null, `Bot stalled at step ${steps} in state ${room.state}`);
    steps += 1;
  }

  assert.equal(room.state, 'GAME_OVER');
  assert.ok(steps < 800, `Expected < 800 steps, took ${steps}`);
  assert.ok(room.winner && room.winner.id);
  assert.equal(room.getAlivePlayers().length, 1);
  assert.equal(room.getAlivePlayers()[0].id, room.winner.id);
});

// =====================================================================
// Suite 5 — Failover Snapshot round-trip
// =====================================================================
test('Suite 5: Failover snapshot export/hydrate and serializeStateForPlayer V3 fields', () => {
  const room = createReformationRoom(7, { mode: 'inquisitor' });
  const p1 = room.getPlayer('p1');
  p1.coins = 5;
  assert.equal(room.declareAction('p1', 'convert_self').ok, true);
  assert.equal(room.treasury, 1);

  // Set a pendingAction with wasBluff to verify serializeStateForPlayer strips it
  const p2 = room.getCurrentPlayer();
  p2.influences = [
    { role: 'assassin', revealed: false },
    { role: 'contessa', revealed: false },
  ];
  assert.equal(room.declareAction(p2.id, 'tax').ok, true);
  assert.equal(room.pendingAction.wasBluff, true);

  const snap = exportRoomSnapshot(room);
  const restored = new CoupRoom('EMPTY0', 'temp', 'Temp');
  hydrateRoomFromSnapshot(restored, snap);

  assert.equal(restored.treasury, room.treasury);
  assert.equal(restored.copiesPerRole, 4);
  assert.equal(restored.settings.reformation, true);
  assert.deepEqual(
    restored.players.map((p) => p.faction),
    room.players.map((p) => p.faction)
  );

  const view = serializeStateForPlayer(restored, 'p1');
  assert.equal(view.treasury, 1);
  assert.equal(view.copiesPerRole, 4);
  assert.equal(view.maxPlayers, 10);
  assert.equal(view.allSameFaction, false);
  assert.equal(view.players.find((p) => p.id === 'p1').faction, p1.faction);
  assert.ok(view.pendingAction);
  assert.equal('wasBluff' in view.pendingAction, false);
});

// =====================================================================
// Suite 6 — Daily Bluff Puzzle & Profile Streak/XP
// =====================================================================
test('Suite 6: Daily Bluff Puzzle bank validation, determinism, share privacy, and Profile streak/XP', () => {
  assert.equal(PUZZLE_BANK.length, 18);
  assert.equal(validatePuzzleBank(), true);

  // Deterministic daily puzzle
  const d1 = getDailyPuzzle('2026-12-28');
  const d2 = getDailyPuzzle('2026-12-28');
  assert.equal(d1.puzzle.id, d2.puzzle.id);
  assert.equal(d1.puzzleNumber, d2.puzzleNumber);

  // Practice puzzle rotates without immediate repeats
  const firstPractice = getPracticePuzzle([], 0);
  const secondPractice = getPracticePuzzle([firstPractice.id], 0);
  assert.notEqual(secondPractice.id, firstPractice.id);

  // Share text has NO spoilers (no role names or correct option label)
  const roleNames = ['duke', 'assassin', 'captain', 'ambassador', 'inquisitor', 'contessa'];
  const correctOpt = d1.puzzle.options.find((o) => o.id === d1.puzzle.correctId);
  for (const lang of ['ar', 'en']) {
    const shareText = buildPuzzleShareText({
      puzzleNumber: d1.puzzleNumber,
      solved: true,
      attempts: 1,
      streak: 3,
      lang,
    });
    const lower = shareText.toLowerCase();
    for (const role of roleNames) {
      assert.equal(lower.includes(role), false, `Spoiler role ${role} leaked in share text`);
    }
    assert.equal(shareText.includes(correctOpt.labelEn), false);
    assert.equal(shareText.includes(correctOpt.labelAr), false);
  }

  // Profile streak & XP with mocked localStorage (cleaned up in finally)
  const hadLocalStorage = Object.prototype.hasOwnProperty.call(globalThis, 'localStorage');
  const originalLocalStorage = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      store.set(k, String(v));
    },
    removeItem: (k) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };

  try {
    // Day 1 daily solve -> streak 1, +35 XP
    const r1 = recordPuzzleResult({ dateKey: '2026-12-26', puzzleId: 'bs-1', isDaily: true });
    assert.equal(r1.recorded, true);
    assert.equal(r1.streak, 1);
    assert.equal(r1.xpGained, 35);
    assert.equal(computeRank(getProfile()).xp, 35);

    // Duplicate same-day daily solve -> idempotent (no XP, streak unchanged)
    const dupDaily = recordPuzzleResult({ dateKey: '2026-12-26', puzzleId: 'bs-1', isDaily: true });
    assert.equal(dupDaily.recorded, false);
    assert.equal(dupDaily.alreadySolved, true);
    assert.equal(dupDaily.xpGained, 0);
    assert.equal(computeRank(getProfile()).xp, 35);

    // Consecutive day (2026-12-27) -> streak 2, +35 XP
    const r2 = recordPuzzleResult({ dateKey: '2026-12-27', puzzleId: 'bs-2', isDaily: true });
    assert.equal(r2.recorded, true);
    assert.equal(r2.streak, 2);
    assert.equal(r2.xpGained, 35);
    assert.equal(computeRank(getProfile()).xp, 70);

    // Gap day (2026-12-29, skipped 28) -> streak resets to 1, +35 XP
    const r3 = recordPuzzleResult({ dateKey: '2026-12-29', puzzleId: 'bs-3', isDaily: true });
    assert.equal(r3.recorded, true);
    assert.equal(r3.streak, 1);
    assert.equal(r3.xpGained, 35);
    assert.equal(computeRank(getProfile()).xp, 105);

    // Practice solve -> +35 XP, duplicate practice solve -> idempotent
    const p1 = recordPuzzleResult({ puzzleId: 'rd-1', isDaily: false });
    assert.equal(p1.recorded, true);
    assert.equal(p1.xpGained, 35);
    assert.equal(computeRank(getProfile()).xp, 140);

    const p1Dup = recordPuzzleResult({ puzzleId: 'rd-1', isDaily: false });
    assert.equal(p1Dup.recorded, false);
    assert.equal(p1Dup.alreadySolved, true);
    assert.equal(p1Dup.xpGained, 0);
    assert.equal(computeRank(getProfile()).xp, 140);
  } finally {
    if (hadLocalStorage) {
      globalThis.localStorage = originalLocalStorage;
    } else {
      delete globalThis.localStorage;
    }
  }
});

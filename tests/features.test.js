import test from 'node:test';
import assert from 'node:assert/strict';
import { CoupRoom } from '../public/js/engine/index.js';
import { generateQrMatrix, renderQrSvg } from '../public/js/shared/qrCode.js';

function setupStartedRoom(playerCount = 3, settings = {}) {
  const room = new CoupRoom('FEAT01', 'p1', 'Alice');
  if (Object.keys(settings).length > 0) {
    const sRes = room.setSettings('p1', settings);
    assert.equal(sRes.ok, true);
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

test('Inquisitor mode: deck composition, exchange draws 1, steal blocked by inquisitor, and activeRoles', () => {
  const room = setupStartedRoom(3, { mode: 'inquisitor' });
  const allRoles = [
    ...room.deck,
    ...room.players.flatMap((p) => p.influences.map((inf) => inf.role)),
  ];
  assert.equal(allRoles.filter((r) => r === 'inquisitor').length, 3);
  assert.equal(allRoles.filter((r) => r === 'ambassador').length, 0);

  const p1State = room.getStateForPlayer('p1');
  assert.ok(p1State.activeRoles.includes('inquisitor'));
  assert.equal(p1State.activeRoles.includes('ambassador'), false);

  // Exchange in Inquisitor mode claims 'inquisitor' and draws 1 card
  const p1 = room.getPlayer('p1');
  p1.influences = [
    { role: 'inquisitor', revealed: false },
    { role: 'duke', revealed: false },
  ];
  const unrevealedBefore = room.getUnrevealedCount(p1);
  assert.equal(room.declareAction('p1', 'exchange').ok, true);
  assert.equal(room.pendingAction.claimedRole, 'inquisitor');
  passAllEligible(room);
  assert.equal(room.state, 'AWAITING_EXCHANGE');
  assert.equal(room.exchangePool.options.length, unrevealedBefore + 1);
  assert.equal(room.completeExchange('p1', [0, 1]).ok, true);

  // Steal can be blocked by 'inquisitor'
  const p2 = room.getPlayer('p2');
  const p3 = room.getPlayer('p3');
  p2.influences = [
    { role: 'captain', revealed: false },
    { role: 'duke', revealed: false },
  ];
  p3.influences = [
    { role: 'inquisitor', revealed: false },
    { role: 'contessa', revealed: false },
  ];
  p3.coins = 4;
  assert.equal(room.getCurrentPlayer().id, 'p2');
  assert.equal(room.declareAction('p2', 'steal', 'p3').ok, true);
  assert.equal(room.declareBlock('p3', 'inquisitor').ok, true);
  passAllEligible(room);
  assert.equal(p3.coins, 4);
  assert.equal(room.state, 'TURN_START');
});

test('Inquisitor mode: examine (2-card target, 1-card target, privacy, swap/keep, and challenge)', () => {
  const room = setupStartedRoom(3, { mode: 'inquisitor' });
  const p1 = room.getPlayer('p1');
  const p2 = room.getPlayer('p2');
  const p3 = room.getPlayer('p3');

  p1.influences = [
    { role: 'inquisitor', revealed: false },
    { role: 'duke', revealed: false },
  ];
  p2.influences = [
    { role: 'assassin', revealed: false },
    { role: 'contessa', revealed: false },
  ];
  p3.influences = [
    { role: 'captain', revealed: false },
    { role: 'duke', revealed: false },
  ];

  // 2-card target: AWAITING_EXAMINE_TARGET -> chooseExamineCard -> AWAITING_EXAMINE_DECISION -> resolveExamine(true)
  assert.equal(room.declareAction('p1', 'examine', 'p2').ok, true);
  passAllEligible(room);
  assert.equal(room.state, 'AWAITING_EXAMINE_TARGET');
  assert.equal(room.chooseExamineCard('p2', 0).ok, true);
  assert.equal(room.state, 'AWAITING_EXAMINE_DECISION');

  const actorView = room.getStateForPlayer('p1');
  const targetView = room.getStateForPlayer('p2');
  const thirdPartyView = room.getStateForPlayer('p3');
  assert.equal(actorView.examinePool.role, 'assassin');
  assert.equal(targetView.examinePool.role, 'assassin');
  assert.equal(thirdPartyView.examinePool.role, 'hidden');

  room.deck = ['captain', 'captain', 'captain'];
  const origRandom = Math.random;
  Math.random = () => 0;
  try {
    assert.equal(room.resolveExamine('p1', true).ok, true);
  } finally {
    Math.random = origRandom;
  }
  assert.equal(p2.influences[0].role, 'captain');
  assert.equal(room.examinePool, null);
  assert.equal(room.state, 'TURN_START');
  assert.equal(room.getCurrentPlayer().id, 'p2');

  // Turn 2: p2 bluffs examine on p3 -> p1 challenges and catches bluff
  const p3RolesBefore = p3.influences.map((i) => i.role);
  assert.equal(room.declareAction('p2', 'examine', 'p3').ok, true);
  assert.equal(room.declareChallenge('p1').ok, true);
  assert.equal(room.state, 'AWAITING_LOSE_INFLUENCE');
  assert.equal(room.chooseInfluenceToLose('p2', 1).ok, true);
  assert.equal(room.examinePool, null);
  assert.deepEqual(p3.influences.map((i) => i.role), p3RolesBefore);
  assert.equal(room.state, 'TURN_START');
  assert.equal(room.getCurrentPlayer().id, 'p3');

  // Turn 3: p3 has inquisitor and examines 1-card target p2 -> skips AWAITING_EXAMINE_TARGET
  assert.equal(room.getUnrevealedCount(p2), 1);
  assert.equal(room.declareAction('p3', 'examine', 'p2').ok, true);
  passAllEligible(room);
  assert.equal(room.state, 'AWAITING_EXAMINE_DECISION');
  const keptRoleBefore = p2.influences[0].role;
  assert.equal(room.resolveExamine('p3', false).ok, true);
  assert.equal(p2.influences[0].role, keptRoleBefore);
  assert.equal(room.state, 'TURN_START');
  assert.equal(room.getCurrentPlayer().id, 'p1');
});

test('Royal Decrees: cheap_blood, aid_embargo, coup_discount, and double_bounty', () => {
  const room = setupStartedRoom(3, { royalDecrees: true });
  const p1 = room.getPlayer('p1');
  const p2 = room.getPlayer('p2');
  const p3 = room.getPlayer('p3');

  // 1. cheap_blood: assassinate costs 2 coins and caught bluff refunds 2 coins
  room.activeDecree = { id: 'cheap_blood', turnsRemaining: 4 };
  p1.influences = [
    { role: 'duke', revealed: false },
    { role: 'captain', revealed: false },
  ];
  p1.coins = 5;
  assert.equal(room.declareAction('p1', 'assassinate', 'p2').ok, true);
  assert.equal(p1.coins, 3);
  assert.equal(room.declareChallenge('p2').ok, true);
  assert.equal(p1.coins, 5); // 2 coins refunded on caught bluff
  assert.equal(room.chooseInfluenceToLose('p1', 0).ok, true);

  // 2. aid_embargo: foreign_aid returns DECREE_BANNED_ACTION
  room.activeDecree = { id: 'aid_embargo', turnsRemaining: 4 };
  assert.equal(room.getCurrentPlayer().id, 'p2');
  assert.deepEqual(room.declareAction('p2', 'foreign_aid'), { error: 'DECREE_BANNED_ACTION' });

  // 3. coup_discount: coup costs 6 coins
  room.activeDecree = { id: 'coup_discount', turnsRemaining: 4 };
  p2.coins = 6;
  assert.equal(room.declareAction('p2', 'coup', 'p3').ok, true);
  assert.equal(p2.coins, 0);
  assert.equal(room.chooseInfluenceToLose('p3', 0).ok, true);

  // 4. double_bounty: catching a bluff transfers Math.min(2, liar.coins) from liar to challenger
  room.activeDecree = { id: 'double_bounty', turnsRemaining: 4 };
  assert.equal(room.getCurrentPlayer().id, 'p3');
  p3.influences = [
    { role: 'captain', revealed: false },
    { role: 'contessa', revealed: true },
  ];
  p3.coins = 3;
  p2.coins = 1;
  assert.equal(room.declareAction('p3', 'tax').ok, true);
  assert.equal(room.declareChallenge('p2').ok, true);
  assert.equal(p3.coins, 1);
  assert.equal(p2.coins, 3);
});

test('Series mode: 3-round series awards +3 win, +1 runner-up, +1 caught bluff, and crowns champion', () => {
  const room = setupStartedRoom(3, { seriesRounds: 3 });
  assert.equal(room.series.totalRounds, 3);
  assert.equal(room.series.currentRound, 1);

  const p1 = room.getPlayer('p1');
  const p2 = room.getPlayer('p2');
  const p3 = room.getPlayer('p3');

  // Round 1: p1 bluffs tax, p2 catches bluff (+1 to p2)
  p1.influences = [
    { role: 'captain', revealed: false },
    { role: 'contessa', revealed: false },
  ];
  assert.equal(room.declareAction('p1', 'tax').ok, true);
  assert.equal(room.declareChallenge('p2').ok, true);
  assert.equal(room.series.scores.p2, 1);
  assert.equal(room.chooseInfluenceToLose('p1', 0).ok, true);

  // Finish Round 1: p2 wins, p3 is runner-up (last eliminated)
  room.turnIndex = 1;
  room.state = 'TURN_START';
  p2.coins = 7;
  assert.equal(room.declareAction('p2', 'coup', 'p1').ok, true);
  assert.equal(room.state, 'TURN_START'); // p1 had 1 unrevealed card left -> auto-eliminated
  p2.coins = 7;
  room.turnIndex = 1;
  assert.equal(room.declareAction('p2', 'coup', 'p3').ok, true);
  assert.equal(room.chooseInfluenceToLose('p3', 0).ok, true);
  p2.coins = 7;
  room.turnIndex = 1;
  assert.equal(room.declareAction('p2', 'coup', 'p3').ok, true);

  assert.equal(room.state, 'GAME_OVER');
  assert.equal(room.winner.id, 'p2');
  assert.equal(room.series.scores.p2, 4); // 1 caught bluff + 3 win
  assert.equal(room.series.scores.p3, 1); // runner-up
  assert.equal(room.series.completed, false);

  // Helper to finish a round quickly with given winner
  const finishRoundWithWinner = (winnerId, runnerUpId, firstElimId) => {
    assert.equal(room.startGame().ok, true);
    const w = room.getPlayer(winnerId);
    const r = room.getPlayer(runnerUpId);
    const f = room.getPlayer(firstElimId);
    const wIdx = room.players.findIndex((p) => p.id === winnerId);

    // Eliminate first player
    f.influences[0].revealed = true;
    room.turnIndex = wIdx;
    w.coins = 7;
    assert.equal(room.declareAction(winnerId, 'coup', firstElimId).ok, true);

    // Eliminate runner-up
    r.influences[0].revealed = true;
    room.turnIndex = wIdx;
    w.coins = 7;
    assert.equal(room.declareAction(winnerId, 'coup', runnerUpId).ok, true);
    assert.equal(room.state, 'GAME_OVER');
  };

  // Round 2: p2 wins again, p1 runner-up
  finishRoundWithWinner('p2', 'p1', 'p3');
  assert.equal(room.series.currentRound, 2);
  assert.equal(room.series.scores.p2, 7);
  assert.equal(room.series.scores.p1, 1);
  assert.equal(room.series.completed, false);

  // Round 3: p1 wins, p3 runner-up -> series completes
  finishRoundWithWinner('p1', 'p3', 'p2');
  assert.equal(room.series.currentRound, 3);
  assert.equal(room.series.scores.p2, 7);
  assert.equal(room.series.scores.p1, 4);
  assert.equal(room.series.scores.p3, 2);
  assert.equal(room.series.completed, true);
  assert.equal(room.series.championId, 'p2');
});

test('Post-game Bluff Reveal & Match Summary: hides wasBluff mid-game and populates scandal & awards at GAME_OVER', () => {
  const room = setupStartedRoom(2);
  const p1 = room.getPlayer('p1');
  const p2 = room.getPlayer('p2');

  p1.influences = [
    { role: 'captain', revealed: false },
    { role: 'assassin', revealed: false },
  ];
  p2.influences = [
    { role: 'ambassador', revealed: false },
    { role: 'contessa', revealed: true },
  ];

  // p1 bluffs duke (tax); pendingAction must not leak wasBluff
  assert.equal(room.declareAction('p1', 'tax').ok, true);
  const stateDuringAction = room.getStateForPlayer('p2');
  assert.equal('wasBluff' in stateDuringAction.pendingAction, false);
  passAllEligible(room); // Bluff succeeds unchallenged!

  // p2 bluffs foreign_aid block with duke; pendingBlock must not leak wasBluff
  p2.coins = 2;
  assert.equal(room.declareAction('p2', 'foreign_aid').ok, true);
  assert.equal(room.declareBlock('p1', 'duke').ok, true);
  const stateDuringBlock = room.getStateForPlayer('p2');
  assert.equal('wasBluff' in stateDuringBlock.pendingBlock, false);
  passAllEligible(room);

  // p1 finishes p2 with coup
  room.turnIndex = 0;
  room.state = 'TURN_START';
  p1.coins = 7;
  assert.equal(room.declareAction('p1', 'coup', 'p2').ok, true);
  assert.equal(room.state, 'GAME_OVER');

  const endState = room.getStateForPlayer('p2');
  assert.ok(endState.matchSummary);
  assert.ok(endState.matchSummary.scandal);
  assert.equal(endState.matchSummary.scandal.playerId, 'p1');
  assert.ok(endState.matchSummary.scandal.count >= 2);
  assert.ok(Array.isArray(endState.matchSummary.awards));
  assert.ok(endState.matchSummary.awards.length >= 1);
});

test('Bot personalities & full-game simulation in classic and inquisitor + royalDecrees modes', () => {
  const lobby = new CoupRoom('BOTS01', 'p1', 'Host');
  const expectedPersonalities = ['reckless', 'skeptic', 'diplomat', 'calculator'];
  const assigned = [];
  for (let i = 0; i < 4; i++) {
    const res = lobby.addBot();
    assert.ok(res.player);
    assert.ok(expectedPersonalities.includes(res.player.botPersonality));
    assigned.push(res.player.botPersonality);
  }
  assert.equal(new Set(assigned).size, 4);

  const runBotMatch = (settings) => {
    const room = new CoupRoom('SIM001', 'bot_host', 'HostBot');
    room.players = [];
    room.hostId = null;
    for (let i = 0; i < 4; i++) {
      room.addBot();
    }
    room.hostId = room.players[0].id;
    assert.equal(room.setSettings(room.hostId, settings).ok, true);
    assert.equal(room.startGame().ok, true);

    let steps = 0;
    while (room.state !== 'GAME_OVER' && steps < 800) {
      room.StepBot();
      steps++;
    }
    assert.equal(room.state, 'GAME_OVER');
    assert.ok(room.winner && room.winner.id);
  };

  runBotMatch({ mode: 'classic', royalDecrees: false });
  runBotMatch({ mode: 'inquisitor', royalDecrees: true });
});

test('Spectator mode: mid-game join, hidden cards privacy, and clean removal', () => {
  const room = setupStartedRoom(3);
  const res = room.addSpectator('spec_1', 'Watcher');
  assert.ok(res.spectator);

  const specState = room.getStateForPlayer('spec_1');
  assert.equal(specState.isSpectator, true);
  assert.ok(specState.spectators.some((s) => s.id === 'spec_1' && s.name === 'Watcher'));
  for (const p of specState.players) {
    for (const inf of p.influences) {
      if (!inf.revealed) {
        assert.equal(inf.role, 'hidden');
      }
    }
  }

  room.removeSpectator('spec_1');
  const afterRemove = room.getStateForPlayer('spec_1');
  assert.equal(afterRemove.isSpectator, false);
  assert.equal(afterRemove.spectators.some((s) => s.id === 'spec_1'), false);
});

test('QR Code Generator: square matrix, dark finder corners, and valid SVG output', () => {
  const url = 'https://obaiwattad.github.io/coup/?room=AB12CD';
  const matrix = generateQrMatrix(url);
  assert.ok(Array.isArray(matrix) && matrix.length >= 21);
  const n = matrix.length;
  for (const row of matrix) {
    assert.equal(row.length, n);
  }

  // Finder pattern corners (top-left, top-right, bottom-left 7x7 outer border & centers)
  assert.equal(matrix[0][0], true);
  assert.equal(matrix[0][6], true);
  assert.equal(matrix[6][0], true);
  assert.equal(matrix[3][3], true);

  assert.equal(matrix[0][n - 1], true);
  assert.equal(matrix[0][n - 7], true);
  assert.equal(matrix[3][n - 4], true);

  assert.equal(matrix[n - 1][0], true);
  assert.equal(matrix[n - 7][0], true);
  assert.equal(matrix[n - 4][3], true);

  const svg = renderQrSvg(url);
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.endsWith('</svg>'));
  assert.ok(svg.includes('<path'));
});

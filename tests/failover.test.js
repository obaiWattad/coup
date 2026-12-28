import test from 'node:test';
import assert from 'node:assert/strict';
import { CoupRoom } from '../public/js/engine/index.js';
import {
  computeCandidateOrder,
  compareHostAuthority,
  shouldYieldToRemoteHost,
  getClaimDelayMs,
  encodeSnapshot,
  decodeSnapshot,
} from '../public/js/transport/hostFailover.js';
import { SessionClient } from '../public/js/transport/sessionClient.js';

class FakeClock {
  constructor(startMs = 100000) {
    this.nowMs = startMs;
    this.nextId = 1;
    this.timers = new Map();
  }

  now = () => this.nowMs;

  timerFns = {
    setTimeout: (fn, delay = 0) => {
      const id = this.nextId++;
      this.timers.set(id, {
        id,
        fn,
        runAt: this.nowMs + Math.max(0, Number(delay) || 0),
        interval: null,
      });
      return id;
    },
    clearTimeout: (id) => {
      this.timers.delete(id);
    },
    setInterval: (fn, interval = 100) => {
      const id = this.nextId++;
      const step = Math.max(1, Number(interval) || 1);
      this.timers.set(id, {
        id,
        fn,
        runAt: this.nowMs + step,
        interval: step,
      });
      return id;
    },
    clearInterval: (id) => {
      this.timers.delete(id);
    },
  };

  advanceBy(ms) {
    const target = this.nowMs + ms;
    let guard = 0;
    while (guard++ < 5000) {
      let next = null;
      for (const t of this.timers.values()) {
        if (t.runAt <= target && (!next || t.runAt < next.runAt)) {
          next = t;
        }
      }
      if (!next) break;
      this.nowMs = next.runAt;
      if (next.interval !== null) {
        next.runAt = this.nowMs + next.interval;
      } else {
        this.timers.delete(next.id);
      }
      next.fn();
    }
    this.nowMs = target;
  }
}

class FakeRelayBus {
  constructor(clock) {
    this.clock = clock;
    this.rooms = new Map(); // roomCode -> { hosts: Set, clients: Set }
    this.msgSeq = 1;
  }

  _room(code) {
    if (!this.rooms.has(code)) {
      this.rooms.set(code, { hosts: new Set(), clients: new Set() });
    }
    return this.rooms.get(code);
  }

  createFactoryForPeer(peerState) {
    const bus = this;
    return {
      createHost(roomCode, handlers = {}) {
        const room = bus._room(roomCode);
        const hostObj = {
          roomCode,
          handlers,
          peerState,
          destroyed: false,
          seenMsgIds: new Set(),
          seenCtrlIds: new Set(),
        };
        room.hosts.add(hostObj);
        if (handlers.onStatus) handlers.onStatus('ready', { channels: ['mqtt0'] });

        const deliverToClients = (predicate, fn) => {
          if (hostObj.destroyed || peerState.offline) return;
          for (const c of Array.from(room.clients)) {
            if (!c.destroyed && !c.peerState.offline && predicate(c)) {
              fn(c);
            }
          }
        };

        return {
          sendToPlayer(playerId, data) {
            deliverToClients(
              (c) => c.options.playerId === playerId,
              (c) => {
                if (data.type === 'room_state') c.options.onState?.(data.state);
                else if (data.type === 'room_snapshot') c.options.onSnapshot?.(data);
                else if (data.type === 'cmd_ack') c.options.onAck?.(data);
                else if (data.type === 'player_reaction') c.options.onReaction?.(data.payload);
                else if (data.type === 'join_error') c.options.onJoinError?.(data.error);
              }
            );
          },
          broadcast(data) {
            deliverToClients(
              () => true,
              (c) => {
                if (data.type === 'room_state') c.options.onState?.(data.state);
                else if (data.type === 'room_snapshot') c.options.onSnapshot?.(data);
                else if (data.type === 'player_reaction') c.options.onReaction?.(data.payload);
              }
            );
          },
          publishControl(data) {
            if (hostObj.destroyed || peerState.offline) return;
            const packet = { ...data, msgId: data.msgId || `ctrl_${bus.msgSeq++}` };
            for (const c of Array.from(room.clients)) {
              if (!c.destroyed && !c.peerState.offline) {
                if (!c.seenCtrlIds.has(packet.msgId)) {
                  c.seenCtrlIds.add(packet.msgId);
                  c.options.onControl?.('mqtt0', packet);
                }
              }
            }
            for (const h of Array.from(room.hosts)) {
              if (!h.destroyed && !h.peerState.offline && h !== hostObj) {
                if (!h.seenCtrlIds.has(packet.msgId)) {
                  h.seenCtrlIds.add(packet.msgId);
                  h.handlers.onControl?.('mqtt0', packet);
                }
              }
            }
          },
          getActiveChannels: () => ['mqtt0'],
          triggerVisibilityHidden: () => {
            if (!hostObj.destroyed) handlers.onVisibilityHidden?.();
          },
          triggerReconnect: () => {
            if (!hostObj.destroyed) handlers.onReconnect?.();
          },
          destroy() {
            hostObj.destroyed = true;
            room.hosts.delete(hostObj);
          },
        };
      },

      joinRoom(roomCode, options = {}) {
        const room = bus._room(roomCode);
        const clientObj = {
          roomCode,
          options,
          peerState,
          destroyed: false,
          seenCtrlIds: new Set(),
        };
        room.clients.add(clientObj);

        const sendPacket = (msg) => {
          if (clientObj.destroyed || peerState.offline) return;
          const packet = { ...msg, msgId: msg.msgId || `m_${bus.msgSeq++}` };
          for (const h of Array.from(room.hosts)) {
            if (!h.destroyed && !h.peerState.offline) {
              h.handlers.onMessage?.(packet.playerId, packet, (reply) => {
                if (clientObj.destroyed || peerState.offline) return;
                if (reply.type === 'room_state') options.onState?.(reply.state);
                else if (reply.type === 'cmd_ack') options.onAck?.(reply);
                else if (reply.type === 'join_error') options.onJoinError?.(reply.error);
              });
            }
          }
        };

        options.onStatus?.('connecting');
        if (options.skipInitialJoin) {
          sendPacket({ action: 'sync', playerId: options.playerId, payload: {} });
        } else {
          sendPacket({
            action: 'join',
            playerId: options.playerId,
            payload: { playerName: options.playerName },
          });
        }

        return {
          sendCommand(action, payload = {}, msgId) {
            sendPacket({ action, playerId: options.playerId, payload, msgId });
          },
          publishControl(data) {
            if (clientObj.destroyed || peerState.offline) return;
            const packet = { ...data, msgId: data.msgId || `ctrl_${bus.msgSeq++}` };
            for (const h of Array.from(room.hosts)) {
              if (!h.destroyed && !h.peerState.offline) {
                if (!h.seenCtrlIds.has(packet.msgId)) {
                  h.seenCtrlIds.add(packet.msgId);
                  h.handlers.onControl?.('mqtt0', packet);
                }
              }
            }
            for (const c of Array.from(room.clients)) {
              if (!c.destroyed && !c.peerState.offline && c !== clientObj) {
                if (!c.seenCtrlIds.has(packet.msgId)) {
                  c.seenCtrlIds.add(packet.msgId);
                  c.options.onControl?.('mqtt0', packet);
                }
              }
            }
          },
          sendSync() {
            sendPacket({ action: 'sync', playerId: options.playerId, payload: {} });
          },
          leave() {
            sendPacket({ action: 'leave', playerId: options.playerId, payload: {} });
          },
          destroy() {
            clientObj.destroyed = true;
            room.clients.delete(clientObj);
          },
        };
      },
    };
  }
}

function createPeerHarness(bus, clock, playerId) {
  const peerState = { offline: false };
  const migrations = [];
  const states = [];
  const errors = [];
  const client = new SessionClient({
    myPlayerId: playerId,
    getLang: () => 'ar',
    onState: (s) => states.push(s),
    onJoinError: (e) => errors.push(e),
    onHostMigrated: (info) => migrations.push(info),
    relayFactory: bus.createFactoryForPeer(peerState),
    nowFn: clock.now,
    timerFns: clock.timerFns,
  });
  return {
    peerState,
    client,
    migrations,
    states,
    errors,
    latestState: () => states[states.length - 1] || null,
  };
}

test('computeCandidateOrder rotates after leaving host, excludes bots, and prioritizes connected & alive', () => {
  const players = [
    { id: 'A', isBot: false, connected: true, alive: true },
    { id: 'BOT1', isBot: true, connected: true, alive: true },
    { id: 'B', isBot: false, connected: false, alive: true },
    { id: 'C', isBot: false, connected: true, alive: false },
    { id: 'D', isBot: false, connected: true, alive: true },
  ];

  // Starting right after A: BOT1 (excluded), B (disconnected), C (connected, dead), D (connected, alive)
  // Priority tiers: [D] -> [C] -> [B]
  assert.deepEqual(computeCandidateOrder(players, 'A'), ['D', 'C', 'B']);

  // All connected & alive rotation starting after B -> [D, A] if C were alive too:
  const allAlive = [
    { id: 'A', isBot: false, connected: true, alive: true },
    { id: 'B', isBot: false, connected: true, alive: true },
    { id: 'C', isBot: false, connected: true, alive: true },
    { id: 'D', isBot: false, connected: true, alive: true },
  ];
  assert.deepEqual(computeCandidateOrder(allAlive, 'B'), ['C', 'D', 'A']);
  assert.deepEqual(computeCandidateOrder(allAlive, 'D'), ['A', 'B', 'C']);
});

test('compareHostAuthority & shouldYieldToRemoteHost resolve split-brain deterministically', () => {
  // Higher epoch always wins
  assert.ok(
    compareHostAuthority(
      { epoch: 2, stateVersion: 1, hostId: 'z' },
      { epoch: 1, stateVersion: 99, hostId: 'a' }
    ) > 0
  );

  // Equal epoch -> higher stateVersion wins
  assert.ok(
    compareHostAuthority(
      { epoch: 2, stateVersion: 10, hostId: 'z' },
      { epoch: 2, stateVersion: 9, hostId: 'a' }
    ) > 0
  );

  // Equal epoch & stateVersion -> lexicographically smaller hostId wins
  assert.ok(
    compareHostAuthority(
      { epoch: 2, stateVersion: 10, hostId: 'p_alpha' },
      { epoch: 2, stateVersion: 10, hostId: 'p_beta' }
    ) > 0
  );

  assert.equal(
    shouldYieldToRemoteHost(
      { epoch: 1, stateVersion: 5, hostId: 'p_beta' },
      { epoch: 1, stateVersion: 5, hostId: 'p_alpha' }
    ),
    true
  );
  assert.equal(
    shouldYieldToRemoteHost(
      { epoch: 2, stateVersion: 5, hostId: 'p_beta' },
      { epoch: 1, stateVersion: 9, hostId: 'p_alpha' }
    ),
    false
  );
  assert.equal(
    shouldYieldToRemoteHost(
      { epoch: 2, stateVersion: 5, hostId: 'p_same' },
      { epoch: 3, stateVersion: 9, hostId: 'p_same' }
    ),
    false
  );
  assert.equal(getClaimDelayMs(0, 'command_timeout'), 150);
  assert.equal(getClaimDelayMs(1, 'handoff'), 1400);
  assert.equal(getClaimDelayMs(2, 'heartbeat_timeout'), 1700);
});

test('encodeSnapshot / decodeSnapshot round-trip preserves Arabic names and Unicode emojis', () => {
  const sample = {
    roomCode: 'XYZ123',
    stateVersion: 14,
    players: [
      { id: 'p1', name: 'أُبي 👑', coins: 4 },
      { id: 'p2', name: 'سارة 🔥🤖', coins: 2 },
    ],
    logs: [{ ar: 'تحدّي ناجح! 💥', en: 'Bluff caught!' }],
  };
  const encoded = encodeSnapshot(sample);
  assert.equal(typeof encoded, 'string');
  const decoded = decodeSnapshot(encoded);
  assert.deepEqual(decoded, sample);
  assert.equal(decodeSnapshot(''), null);
  assert.equal(decodeSnapshot('!!!invalid-json-base64!!!'), null);
});

function advanceTurnsUntil(harnesses, targetId, maxSteps = 6) {
  for (let i = 0; i < maxSteps; i++) {
    const state = harnesses[targetId].latestState();
    const cur = state && state.players[state.turnIndex];
    if (cur && cur.id === targetId) return true;
    if (!cur || !harnesses[cur.id]) return false;
    harnesses[cur.id].client.sendCommand('declare_action', { actionId: 'income' });
  }
  return false;
}

test('Mobile host-leave scenario: A hides -> B promotes -> C acts -> A wakes & demotes with zero card loss', () => {
  const clock = new FakeClock();
  const bus = new FakeRelayBus(clock);

  const A = createPeerHarness(bus, clock, 'pA');
  const B = createPeerHarness(bus, clock, 'pB');
  const C = createPeerHarness(bus, clock, 'pC');

  A.client.createP2PRoom('أُبي 👑', false);
  const code = A.client.getRoomCode();
  B.client.joinP2PRoom(code, 'سارة');
  C.client.joinP2PRoom(code, 'خالد');

  A.client.sendCommand('start_game');
  assert.equal(A.latestState().state, 'TURN_START');

  // Capture A's initial influences before any migration
  const aInitialRoles = A.latestState().players
    .find((p) => p.id === 'pA')
    .influences.map((i) => i.role);
  assert.equal(aInitialRoles.length, 2);

  // Advance turns deterministically to C regardless of random starting player
  assert.equal(advanceTurnsUntil({ pA: A, pB: B, pC: C }, 'pC'), true);
  assert.equal(C.latestState().players[C.latestState().turnIndex].id, 'pC');
  const cCoinsBefore = C.latestState().players.find((p) => p.id === 'pC').coins;

  // A backgrounds mobile tab -> emits host_handoff, then goes offline
  A.client.hostTransport.triggerVisibilityHidden();
  A.peerState.offline = true;

  // Advance past B's handoff claim delay (rank 0 => 700ms)
  clock.advanceBy(800);

  assert.equal(B.client.isServerlessHost(), true);
  assert.equal(B.migrations[0].role, 'promoted');
  assert.equal(B.migrations[0].epoch, 2);
  assert.equal(C.client.isHost(), false);

  // C sends declare_action (income) to new host B
  C.client.sendCommand('declare_action', { actionId: 'income' });
  const cAfter = C.latestState().players.find((p) => p.id === 'pC');
  assert.equal(cAfter.coins, cCoinsBefore + 1);
  // Turn advances cleanly to A (index 0)
  assert.equal(C.latestState().players[C.latestState().turnIndex].id, 'pA');

  // A returns and wakes up
  A.peerState.offline = false;
  A.client.hostTransport.triggerReconnect();
  clock.advanceBy(50);

  // A must have yielded and demoted to client under B (epoch 2)
  assert.equal(A.client.isHost(), false);
  assert.equal(A.migrations[0].role, 'demoted');
  assert.equal(A.migrations[0].hostId, 'pB');
  assert.equal(A.migrations[0].epoch, 2);

  // A has up-to-date state (C gained 1 coin) and zero card loss
  const aLatest = A.latestState();
  assert.equal(aLatest.hostId, 'pB');
  assert.equal(aLatest.players.find((p) => p.id === 'pC').coins, cCoinsBefore + 1);
  assert.deepEqual(
    aLatest.players.find((p) => p.id === 'pA').influences.map((i) => i.role),
    aInitialRoles
  );

  A.client.destroy();
  B.client.destroy();
  C.client.destroy();
});

test('Silent crash scenario: A vanishes without handoff -> C action triggers command_timeout -> B promotes -> queued command replays', () => {
  const clock = new FakeClock();
  const bus = new FakeRelayBus(clock);

  const A = createPeerHarness(bus, clock, 'pA');
  const B = createPeerHarness(bus, clock, 'pB');
  const C = createPeerHarness(bus, clock, 'pC');

  A.client.createP2PRoom('Alice', false);
  const code = A.client.getRoomCode();
  B.client.joinP2PRoom(code, 'Bob');
  C.client.joinP2PRoom(code, 'Charlie');
  A.client.sendCommand('start_game');

  // Advance turns deterministically to C
  assert.equal(advanceTurnsUntil({ pA: A, pB: B, pC: C }, 'pC'), true);
  assert.equal(C.latestState().players[C.latestState().turnIndex].id, 'pC');
  const cCoinsBefore = C.latestState().players.find((p) => p.id === 'pC').coins;

  // A crashes silently (no host_handoff!)
  A.peerState.offline = true;
  A.client.destroy();

  // C sends declare_action (income) while A is dead
  C.client.sendCommand('declare_action', { actionId: 'income' });
  assert.equal(C.latestState().players.find((p) => p.id === 'pC').coins, cCoinsBefore);

  // Advance clock across watchdog ticks (900ms, 1800ms, 2700ms, 3600ms) + claim delay (150ms)
  clock.advanceBy(4000);

  // B must have promoted and executed C's replayed queued command
  assert.equal(B.client.isServerlessHost(), true);
  assert.equal(B.migrations[0].role, 'promoted');
  assert.equal(C.latestState().hostId, 'pB');
  assert.equal(C.latestState().players.find((p) => p.id === 'pC').coins, cCoinsBefore + 1);
  assert.equal(C.latestState().players[C.latestState().turnIndex].id, 'pA');

  B.client.destroy();
  C.client.destroy();
});

test('Chained host migration A -> B -> A: returning A syncs, marked connected across peers, and receives fresh snapshot to re-takeover', () => {
  const clock = new FakeClock();
  const bus = new FakeRelayBus(clock);

  const A = createPeerHarness(bus, clock, 'pA');
  const B = createPeerHarness(bus, clock, 'pB');
  const C = createPeerHarness(bus, clock, 'pC');

  A.client.createP2PRoom('Alice', false);
  const code = A.client.getRoomCode();
  B.client.joinP2PRoom(code, 'Bob');
  C.client.joinP2PRoom(code, 'Charlie');
  A.client.sendCommand('start_game');

  // A leaves via handoff -> B becomes host (epoch 2)
  A.client.hostTransport.triggerVisibilityHidden();
  A.peerState.offline = true;
  clock.advanceBy(800);
  assert.equal(B.client.isServerlessHost(), true);
  assert.equal(C.latestState().players.find((p) => p.id === 'pA').connected, false);

  // A returns, wakes, demotes, and sends sync to B -> B marks A connected & broadcasts
  A.peerState.offline = false;
  A.client.hostTransport.triggerReconnect();
  clock.advanceBy(50);
  assert.equal(A.client.isHost(), false);
  assert.equal(C.latestState().players.find((p) => p.id === 'pA').connected, true);
  assert.equal(A.latestState().players.find((p) => p.id === 'pA').connected, true);

  // Advance turns deterministically until A acts once under B so snapshot version moves forward
  assert.equal(advanceTurnsUntil({ pA: A, pB: B, pC: C }, 'pA'), true);
  const aCoinsBefore = A.latestState().players.find((p) => p.id === 'pA').coins;
  A.client.sendCommand('declare_action', { actionId: 'income' });
  const versionAfterA = C.latestState().stateVersion;
  assert.ok(versionAfterA > 0);
  assert.equal(A.latestState().players.find((p) => p.id === 'pA').coins, aCoinsBefore + 1);

  // Now B leaves via handoff -> C is next after B, or if C also disconnects, A promotes at epoch 3
  C.peerState.offline = true;
  B.client.hostTransport.triggerVisibilityHidden();
  B.peerState.offline = true;
  clock.advanceBy(2000);

  assert.equal(A.client.isServerlessHost(), true);
  assert.equal(A.client.currentEpoch, 3);
  assert.equal(A.latestState().players.find((p) => p.id === 'pA').coins, aCoinsBefore + 1);

  A.client.destroy();
  B.client.destroy();
  C.client.destroy();
});

test('Obai Edition V2 snapshot round-trip preserves inquisitor mode, activeDecree, series, examinePool, and spectators', () => {
  const room = new CoupRoom('V2SNAP', 'p1', 'Alice');
  assert.equal(
    room.setSettings('p1', { mode: 'inquisitor', royalDecrees: true, seriesRounds: 3 }).ok,
    true
  );
  room.addPlayer('p2', 'Bob', false);
  room.addSpectator('spec_1', 'Watcher');
  assert.equal(room.startGame().ok, true);

  room.activeDecree = { id: 'cheap_blood', turnsRemaining: 3 };
  room.state = 'AWAITING_EXAMINE_DECISION';
  room.examinePool = {
    actorId: 'p1',
    targetId: 'p2',
    cardIndex: 0,
    role: room.getPlayer('p2').influences[0].role,
  };

  const snap = room.exportSnapshot();
  const restored = CoupRoom.fromSnapshot(snap);

  assert.equal(restored.settings.mode, 'inquisitor');
  assert.equal(restored.settings.royalDecrees, true);
  assert.equal(restored.settings.seriesRounds, 3);
  assert.deepEqual(restored.activeDecree, room.activeDecree);
  assert.deepEqual(restored.series, room.series);
  assert.deepEqual(restored.examinePool, room.examinePool);
  assert.deepEqual(restored.spectators, room.spectators);

  const specState = restored.getStateForPlayer('spec_1');
  assert.equal(specState.isSpectator, true);
  assert.equal(specState.examinePool.role, 'hidden');
  assert.equal(restored.getStateForPlayer('p1').examinePool.role, room.examinePool.role);
  assert.equal(restored.getStateForPlayer('p2').examinePool.role, room.examinePool.role);
});

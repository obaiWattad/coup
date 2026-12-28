/**
 * COUP Online — SessionClient (Socket.IO + Serverless P2P/MQTT + Authoritative Host Failover)
 */
import { CoupRoom } from '../engine/index.js';
import { createHost } from './relayHost.js';
import { joinRoom } from './relayClient.js';
import { randomId } from './relayConfig.js';
import {
  computeCandidateOrder,
  compareHostAuthority,
  shouldYieldToRemoteHost,
  getClaimDelayMs,
  encodeSnapshot,
  decodeSnapshot,
} from './hostFailover.js';

function generateP2PRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
  return code;
}

function sanitizeRoomCode(raw) {
  return String(raw || '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6);
}

export class SessionClient {
  constructor({
    myPlayerId,
    getLang = () => 'en',
    onState = () => {},
    onReaction = () => {},
    onJoinError = () => {},
    onConnectionChange = () => {},
    onHostStatusChange = () => {},
    onHostMigrated = () => {},
    onClientConnectingStatus = () => {},
    onLeaveComplete = () => {},
    relayFactory = null,
    nowFn = () => Date.now(),
    timerFns = null,
  } = {}) {
    this.myPlayerId = myPlayerId;
    this.getLang = getLang;
    this.onState = onState;
    this.onReaction = onReaction;
    this.onJoinError = onJoinError;
    this.onConnectionChange = onConnectionChange;
    this.onHostStatusChange = onHostStatusChange;
    this.onHostMigrated = onHostMigrated;
    this.onClientConnectingStatus = onClientConnectingStatus;
    this.onLeaveComplete = onLeaveComplete;

    this.relayFactory = relayFactory || { createHost, joinRoom };
    this.nowFn = nowFn;
    this.timerFns = timerFns || {
      setTimeout: (...args) => globalThis.setTimeout(...args),
      clearTimeout: (id) => globalThis.clearTimeout(id),
      setInterval: (...args) => globalThis.setInterval(...args),
      clearInterval: (id) => globalThis.clearInterval(id),
    };

    this.transportMode = 'p2p';
    this.socket = null;

    // Room & transport state
    this.localRoom = null;
    this.soloBots = false;
    this.hostTransport = null;
    this.clientTransport = null;
    this.currentRoomCode = null;
    this.myPlayerName = null;

    // Host timers
    this.localBotTimer = null;
    this.localTimeoutInterval = null;
    this.hostHeartbeatTimer = null;
    this.wakeProbeTimer = null;
    this.wakeProbeActive = false;
    this.processedMsgCache = new Map();
    this.processedMsgOrder = [];

    // Client failover state (kept private on instance, never window/localStorage)
    this.latestSnapshotMeta = null; // { epoch, stateVersion, hostId, snapshot }
    this.latestRoomState = null;
    this.lastHostSeenAt = 0;
    this.currentEpoch = 1;
    this.currentHostId = null;
    this.leavingHostId = null;
    this.pendingCommands = []; // [{ msgId, action, payload, firstSentAt, lastSentAt, attempts }]
    this.claimTimer = null;
    this.clientWatchdogTimer = null;
  }

  initTransport() {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      this.transportMode = 'p2p';
      this.onConnectionChange('p2p');
      return;
    }

    const host = window.location ? window.location.hostname : '';
    const isStaticHost =
      host.endsWith('github.io') ||
      host.endsWith('netlify.app') ||
      host.endsWith('vercel.app') ||
      host.endsWith('web.app') ||
      host.endsWith('firebaseapp.com') ||
      host.endsWith('pages.dev');

    if (isStaticHost) {
      this.transportMode = 'p2p';
      this.onConnectionChange('p2p');
      return;
    }

    const script = document.createElement('script');
    script.src = 'socket.io/socket.io.js';
    script.onload = () => {
      if (typeof window.io === 'function') {
        try {
          this.socket = window.io({ reconnectionAttempts: 2, timeout: 1800 });
          this.socket.on('connect', () => {
            this.transportMode = 'socketio';
            this.onConnectionChange('socketio');
          });
          this.socket.on('connect_error', () => {
            if (this.transportMode !== 'socketio') {
              this.transportMode = 'p2p';
              this.socket.disconnect();
              this.onConnectionChange('p2p');
            }
          });
          this.socket.on('room_state', (state) => {
            this.latestRoomState = state;
            this.onState(state);
          });
          this.socket.on('player_reaction', (payload) => this.onReaction(payload));
        } catch (e) {
          this.transportMode = 'p2p';
          this.onConnectionChange('p2p');
        }
      } else {
        this.transportMode = 'p2p';
        this.onConnectionChange('p2p');
      }
    };
    script.onerror = () => {
      this.transportMode = 'p2p';
      this.onConnectionChange('p2p');
    };
    document.head.appendChild(script);
  }

  getTransportMode() {
    return this.transportMode;
  }

  isHost() {
    return Boolean(this.localRoom);
  }

  isServerlessHost() {
    return Boolean(this.localRoom && this.hostTransport);
  }

  getRoomCode() {
    if (this.localRoom) return this.localRoom.roomCode;
    return this.currentRoomCode;
  }

  _stopHostTimers() {
    if (this.localBotTimer) {
      this.timerFns.clearTimeout(this.localBotTimer);
      this.localBotTimer = null;
    }
    if (this.localTimeoutInterval) {
      this.timerFns.clearInterval(this.localTimeoutInterval);
      this.localTimeoutInterval = null;
    }
    if (this.hostHeartbeatTimer) {
      this.timerFns.clearInterval(this.hostHeartbeatTimer);
      this.hostHeartbeatTimer = null;
    }
    if (this.wakeProbeTimer) {
      this.timerFns.clearTimeout(this.wakeProbeTimer);
      this.wakeProbeTimer = null;
    }
    this.wakeProbeActive = false;
  }

  _stopClientTimers() {
    if (this.claimTimer) {
      this.timerFns.clearTimeout(this.claimTimer);
      this.claimTimer = null;
    }
    if (this.clientWatchdogTimer) {
      this.timerFns.clearInterval(this.clientWatchdogTimer);
      this.clientWatchdogTimer = null;
    }
  }

  _cacheProcessedMsg(msgId, ackPayload) {
    if (!msgId) return;
    if (!this.processedMsgCache.has(msgId)) {
      this.processedMsgOrder.push(msgId);
      if (this.processedMsgOrder.length > 250) {
        this.processedMsgCache.delete(this.processedMsgOrder.shift());
      }
    }
    this.processedMsgCache.set(msgId, ackPayload);
  }

  _ensureLocalTimeoutLoop() {
    if (this.localTimeoutInterval) return;
    this.localTimeoutInterval = this.timerFns.setInterval(() => {
      if (!this.localRoom || !this.localRoom.phaseDeadline) return;
      const acted = this.localRoom.handleTimeout();
      if (acted) this._broadcastLocalRoomState();
    }, 500);
  }

  _startHostHeartbeatLoop() {
    if (this.hostHeartbeatTimer || this.soloBots) return;
    this.hostHeartbeatTimer = this.timerFns.setInterval(() => {
      if (!this.localRoom || !this.hostTransport || this.soloBots || this.wakeProbeActive) return;
      this.hostTransport.publishControl({
        type: 'host_heartbeat',
        hostId: this.myPlayerId,
        epoch: this.currentEpoch,
        stateVersion: this.localRoom.stateVersion || 0,
      });
    }, 2500);
  }

  _scheduleLocalBotStep() {
    if (!this.localRoom) return;
    if (this.localBotTimer) {
      this.timerFns.clearTimeout(this.localBotTimer);
      this.localBotTimer = null;
    }
    if (this.localRoom.state === 'LOBBY' || this.localRoom.state === 'GAME_OVER') return;
    this.localBotTimer = this.timerFns.setTimeout(() => {
      this.localBotTimer = null;
      if (!this.localRoom) return;
      const acted = this.localRoom.StepBot();
      if (acted) this._broadcastLocalRoomState();
    }, 1000);
  }

  _broadcastLocalRoomState() {
    if (!this.localRoom) return;
    const hostState = this.localRoom.getStateForPlayer(this.myPlayerId);
    this.latestRoomState = hostState;
    this.onState(hostState);

    if (this.hostTransport && !this.soloBots) {
      for (const p of this.localRoom.players) {
        if (!p.isBot && p.id !== this.myPlayerId) {
          this.hostTransport.sendToPlayer(p.id, {
            type: 'room_state',
            state: this.localRoom.getStateForPlayer(p.id),
          });
        }
      }
      const snap = this.localRoom.exportSnapshot();
      const encoded = encodeSnapshot(snap);
      const stateVersion = this.localRoom.stateVersion || 0;
      this.latestSnapshotMeta = {
        epoch: this.currentEpoch,
        stateVersion,
        hostId: this.myPlayerId,
        snapshot: encoded,
      };
      this.hostTransport.broadcast({
        type: 'room_snapshot',
        epoch: this.currentEpoch,
        stateVersion,
        hostId: this.myPlayerId,
        snapshot: encoded,
      });
    }
    this._scheduleLocalBotStep();
  }

  _createHostTransport(roomCode, epoch) {
    return this.relayFactory.createHost(roomCode, {
      epoch,
      onStatus: (status) => this.onHostStatusChange(status),
      onVisibilityHidden: () => {
        if (!this.localRoom || !this.hostTransport || this.soloBots) return;
        const hasOtherHuman = this.localRoom.players.some(
          (p) => !p.isBot && p.id !== this.myPlayerId
        );
        if (!hasOtherHuman) return;
        this.hostTransport.publishControl({
          type: 'host_handoff',
          hostId: this.myPlayerId,
          epoch: this.currentEpoch,
          stateVersion: this.localRoom.stateVersion || 0,
          snapshot: encodeSnapshot(this.localRoom.exportSnapshot()),
        });
      },
      onReconnect: (reason = 'wake') => {
        if (!this.localRoom || !this.hostTransport || this.soloBots) return;
        if (reason === 'connect') {
          if (this.currentEpoch > 1) {
            this.hostTransport.publishControl({
              type: 'host_claim',
              hostId: this.myPlayerId,
              epoch: this.currentEpoch,
              stateVersion: this.localRoom.stateVersion || 0,
            });
          }
          this._broadcastLocalRoomState();
          return;
        }
        if (this.wakeProbeTimer) {
          this.timerFns.clearTimeout(this.wakeProbeTimer);
          this.wakeProbeTimer = null;
        }
        this.wakeProbeActive = true;
        this.hostTransport.publishControl({
          type: 'host_probe',
          playerId: this.myPlayerId,
          epoch: this.currentEpoch,
          stateVersion: this.localRoom.stateVersion || 0,
        });
        this.wakeProbeTimer = this.timerFns.setTimeout(() => {
          this.wakeProbeTimer = null;
          this.wakeProbeActive = false;
          if (!this.localRoom || !this.hostTransport) return;
          this._broadcastLocalRoomState();
          this._startHostHeartbeatLoop();
          this._ensureLocalTimeoutLoop();
        }, 450);
      },
      onControl: (_channel, msg) => this._handleHostControl(msg),
      onMessage: (playerId, msg, replyFn) => this._handleRelayClientMessage(playerId, msg, replyFn),
    });
  }

  _handleHostControl(msg) {
    if (!this.localRoom || !this.hostTransport || !msg) return;

    if (msg.type === 'host_suspect') {
      if (msg.hostId === this.myPlayerId) {
        this.hostTransport.publishControl({
          type: 'host_announce',
          hostId: this.myPlayerId,
          epoch: this.currentEpoch,
          stateVersion: this.localRoom.stateVersion || 0,
        });
      }
      return;
    }

    if (msg.type === 'host_probe') {
      if (msg.playerId === this.myPlayerId) return;
      this.hostTransport.publishControl({
        type: 'host_announce',
        hostId: this.myPlayerId,
        epoch: this.currentEpoch,
        stateVersion: this.localRoom.stateVersion || 0,
      });
      if (msg.playerId && this.localRoom.getPlayer(msg.playerId)) {
        const changed = this.localRoom.markPlayerConnected(msg.playerId, true);
        this.hostTransport.sendToPlayer(msg.playerId, {
          type: 'room_state',
          state: this.localRoom.getStateForPlayer(msg.playerId),
        });
        if (changed) {
          this._broadcastLocalRoomState();
        }
      }
      return;
    }

    if (
      msg.type === 'host_claim' ||
      msg.type === 'host_heartbeat' ||
      msg.type === 'host_announce'
    ) {
      if (!msg.hostId || msg.hostId === this.myPlayerId) return;
      const localMeta = {
        epoch: this.currentEpoch,
        stateVersion: this.localRoom.stateVersion || 0,
        hostId: this.myPlayerId,
      };
      const remoteMeta = {
        epoch: msg.epoch || 1,
        stateVersion: msg.stateVersion || 0,
        hostId: msg.hostId,
      };
      if (shouldYieldToRemoteHost(localMeta, remoteMeta)) {
        this._demoteToClient(remoteMeta);
      }
    }
  }

  _executeRemoteAction(playerId, action, payload = {}) {
    if (!this.localRoom) return { error: 'NO_ROOM' };
    if (action === 'declare_action') {
      return this.localRoom.declareAction(playerId, payload.actionId, payload.targetId);
    }
    if (action === 'pass_reaction') return this.localRoom.passReaction(playerId);
    if (action === 'declare_block') {
      return this.localRoom.declareBlock(playerId, payload.claimedRole);
    }
    if (action === 'declare_challenge') return this.localRoom.declareChallenge(playerId);
    if (action === 'choose_loss') {
      return this.localRoom.chooseInfluenceToLose(playerId, payload.cardIndex);
    }
    if (action === 'complete_exchange') {
      return this.localRoom.completeExchange(playerId, payload.selectedIndices);
    }
    if (action === 'choose_examine_card') {
      return this.localRoom.chooseExamineCard(playerId, payload.cardIndex);
    }
    if (action === 'resolve_examine') {
      return this.localRoom.resolveExamine(playerId, Boolean(payload.forceSwap));
    }
    if (action === 'set_settings') return this.localRoom.setSettings(playerId, payload);
    if (action === 'replace_with_bot') {
      return this.localRoom.replaceDisconnectedWithBot(playerId, payload.targetId);
    }
    return { error: 'UNKNOWN_ACTION' };
  }

  _handleRelayClientMessage(playerId, msg, replyFn) {
    if (!this.localRoom || !msg) return;
    const { action, payload = {}, msgId } = msg;

    const sendAck = (error = null) => {
      if (!msgId || !replyFn) return;
      const ack = { type: 'cmd_ack', msgId, error };
      this._cacheProcessedMsg(msgId, ack);
      replyFn(ack);
    };

    if (action !== 'join' && action !== 'sync' && msgId && this.processedMsgCache.has(msgId)) {
      if (replyFn) replyFn(this.processedMsgCache.get(msgId));
      return;
    }

    if (action === 'join') {
      const existing = this.localRoom.getPlayer(playerId);
      if (!existing && (this.localRoom.state !== 'LOBBY' || Boolean(payload.spectate))) {
        const sRes = this.localRoom.addSpectator(playerId, payload.playerName);
        if (sRes.error) {
          if (replyFn) replyFn({ type: 'join_error', error: sRes.error });
          sendAck(sRes.error);
          return;
        }
        sendAck(null);
        this._broadcastLocalRoomState();
        return;
      }
      const res = this.localRoom.addPlayer(playerId, payload.playerName, false);
      if (res.error) {
        if (replyFn) replyFn({ type: 'join_error', error: res.error });
        sendAck(res.error);
        return;
      }
      sendAck(null);
      this._broadcastLocalRoomState();
      return;
    }

    if (action === 'sync') {
      if (this.localRoom.getPlayer(playerId)) {
        const changed = this.localRoom.markPlayerConnected(playerId, true);
        if (changed) {
          this._broadcastLocalRoomState();
        } else if (replyFn) {
          replyFn({
            type: 'room_state',
            state: this.localRoom.getStateForPlayer(playerId),
          });
          replyFn({
            type: 'room_snapshot',
            epoch: this.currentEpoch,
            stateVersion: this.localRoom.stateVersion || 0,
            hostId: this.myPlayerId,
            snapshot: encodeSnapshot(this.localRoom.exportSnapshot()),
          });
        }
        sendAck(null);
      } else if (this.localRoom.getSpectator(playerId)) {
        if (replyFn) {
          replyFn({
            type: 'room_state',
            state: this.localRoom.getStateForPlayer(playerId),
          });
        }
        sendAck(null);
      } else {
        sendAck('INVALID_PLAYER');
      }
      return;
    }

    if (action === 'leave') {
      this.localRoom.removePlayer(playerId);
      sendAck(null);
      this._broadcastLocalRoomState();
      return;
    }

    if (action === 'send_reaction') {
      const p = this.localRoom.getPlayer(playerId) || this.localRoom.getSpectator(playerId);
      if (p) {
        const toastPayload = {
          playerId: p.id,
          playerName: p.name,
          playerColor: p.color || '#14b8a6',
          emoji: payload.emoji,
          text: payload.text,
        };
        this.onReaction(toastPayload);
        if (this.hostTransport) {
          this.hostTransport.broadcast({ type: 'player_reaction', payload: toastPayload });
        }
      }
      sendAck(null);
      return;
    }

    const res = this._executeRemoteAction(playerId, action, payload);
    sendAck(res && res.error ? res.error : null);
    if (res && res.error) return;
    this._broadcastLocalRoomState();
    this._ensureLocalTimeoutLoop();
  }

  createP2PRoom(playerName, withBots = false) {
    this.destroyServerless();
    const roomCode = generateP2PRoomCode();
    this.soloBots = Boolean(withBots);
    this.currentRoomCode = roomCode;
    this.myPlayerName = playerName;
    this.currentEpoch = 1;
    this.currentHostId = this.myPlayerId;
    this.localRoom = new CoupRoom(roomCode, this.myPlayerId, playerName);

    if (withBots) {
      this.localRoom.addBot();
      this.localRoom.addBot();
      this.localRoom.addBot();
      this.localRoom.startGame();
    } else {
      this.hostTransport = this._createHostTransport(roomCode, this.currentEpoch);
      this._startHostHeartbeatLoop();
    }

    this._broadcastLocalRoomState();
    this._ensureLocalTimeoutLoop();
  }

  _startClientWatchdog() {
    if (this.clientWatchdogTimer) return;
    this.clientWatchdogTimer = this.timerFns.setInterval(() => {
      if (!this.clientTransport || this.localRoom) return;
      const now = this.nowFn();

      let hasTimedOutCmd = false;
      for (const cmd of this.pendingCommands) {
        if (now - cmd.lastSentAt >= 1500 && cmd.attempts < 4) {
          cmd.attempts += 1;
          cmd.lastSentAt = now;
          this.clientTransport.sendCommand(cmd.action, cmd.payload, cmd.msgId);
        }
        if (now - cmd.firstSentAt >= 2800) {
          hasTimedOutCmd = true;
        }
      }

      if (hasTimedOutCmd) {
        if (!this.claimTimer && this.currentHostId) {
          this.clientTransport.publishControl({
            type: 'host_suspect',
            hostId: this.currentHostId,
            epoch: this.currentEpoch,
            suspectBy: this.myPlayerId,
          });
        }
        this._scheduleHostTakeover('command_timeout');
        return;
      }

      if (this.latestSnapshotMeta && now - this.lastHostSeenAt >= 5500) {
        const snap = decodeSnapshot(this.latestSnapshotMeta.snapshot);
        const players = (snap && snap.players) || (this.latestRoomState && this.latestRoomState.players) || [];
        const otherHumansOrBots = players.filter((p) => p && p.id !== this.latestSnapshotMeta.hostId);
        if (otherHumansOrBots.length > 0) {
          this._scheduleHostTakeover('heartbeat_timeout');
        }
      }
    }, 900);
  }

  _scheduleHostTakeover(reason) {
    if (!this.latestSnapshotMeta || this.localRoom || this.claimTimer) return;
    const snap = decodeSnapshot(this.latestSnapshotMeta.snapshot);
    const players = (snap && snap.players) || (this.latestRoomState && this.latestRoomState.players) || [];
    const excludeHostId = this.leavingHostId || this.latestSnapshotMeta.hostId || this.currentHostId;
    const order = computeCandidateOrder(players, excludeHostId);
    const rank = order.indexOf(this.myPlayerId);
    if (rank === -1) return;

    const delay = getClaimDelayMs(rank, reason);
    this.claimTimer = this.timerFns.setTimeout(() => {
      this.claimTimer = null;
      this._promoteToHost();
    }, delay);
  }

  _handleClientSnapshot(data) {
    if (!data || !data.snapshot) return;
    const incomingMeta = {
      epoch: data.epoch || 1,
      stateVersion: data.stateVersion || 0,
      hostId: data.hostId || '',
      snapshot: data.snapshot,
    };
    if (
      !this.latestSnapshotMeta ||
      compareHostAuthority(incomingMeta, this.latestSnapshotMeta) >= 0
    ) {
      this.latestSnapshotMeta = incomingMeta;
      this.currentEpoch = Math.max(this.currentEpoch, incomingMeta.epoch);
      if (incomingMeta.hostId) {
        this.currentHostId = incomingMeta.hostId;
        if (this.leavingHostId && this.leavingHostId !== incomingMeta.hostId) {
          this.leavingHostId = null;
        }
      }
      this.lastHostSeenAt = this.nowFn();
    }
  }

  _handleClientControl(msg) {
    if (!msg || !this.clientTransport || this.localRoom) return;

    if (msg.type === 'host_suspect') {
      if (
        msg.suspectBy !== this.myPlayerId &&
        msg.hostId &&
        msg.hostId === this.currentHostId &&
        (msg.epoch || 1) >= this.currentEpoch
      ) {
        this._scheduleHostTakeover('command_timeout');
      }
      return;
    }

    if (msg.type === 'host_handoff') {
      if (msg.hostId === this.myPlayerId) return;
      this.leavingHostId = msg.hostId || this.currentHostId;
      if (msg.snapshot) {
        this._handleClientSnapshot({
          epoch: msg.epoch || this.currentEpoch,
          stateVersion: msg.stateVersion || 0,
          hostId: msg.hostId || this.currentHostId,
          snapshot: msg.snapshot,
        });
      }
      if (this.latestRoomState && Array.isArray(this.latestRoomState.players)) {
        const leaving = this.latestRoomState.players.find((p) => p.id === this.leavingHostId);
        if (leaving) leaving.connected = false;
      }
      this._scheduleHostTakeover('handoff');
      return;
    }

    if (
      msg.type === 'host_claim' ||
      msg.type === 'host_heartbeat' ||
      msg.type === 'host_announce'
    ) {
      if (!msg.hostId || msg.hostId === this.myPlayerId) return;
      const remoteMeta = {
        epoch: msg.epoch || 1,
        stateVersion: msg.stateVersion || 0,
        hostId: msg.hostId,
      };
      const currentMeta = {
        epoch: this.currentEpoch,
        stateVersion: this.latestSnapshotMeta ? this.latestSnapshotMeta.stateVersion : 0,
        hostId: this.currentHostId || '',
      };

      const outranksCurrent = compareHostAuthority(remoteMeta, currentMeta) >= 0;
      const claimBeatsLeaving =
        msg.type === 'host_claim' &&
        remoteMeta.epoch >= this.currentEpoch &&
        msg.hostId !== this.leavingHostId;

      if (!outranksCurrent && !claimBeatsLeaving) return;

      if (this.claimTimer) {
        this.timerFns.clearTimeout(this.claimTimer);
        this.claimTimer = null;
      }

      const hostChanged =
        this.currentHostId !== msg.hostId || this.currentEpoch !== remoteMeta.epoch;
      this.currentEpoch = Math.max(this.currentEpoch, remoteMeta.epoch);
      this.currentHostId = msg.hostId;
      if (this.leavingHostId && this.leavingHostId !== msg.hostId) {
        this.leavingHostId = null;
      }
      this.lastHostSeenAt = this.nowFn();

      if (hostChanged) {
        this.clientTransport.sendSync();
      }
      if (this.pendingCommands.length > 0) {
        const now = this.nowFn();
        for (const cmd of this.pendingCommands) {
          cmd.lastSentAt = now;
          this.clientTransport.sendCommand(cmd.action, cmd.payload, cmd.msgId);
        }
      }
    }
  }

  _promoteToHost() {
    if (this.localRoom || !this.latestSnapshotMeta) return;
    const snap = decodeSnapshot(this.latestSnapshotMeta.snapshot);
    if (!snap) return;

    const room = CoupRoom.fromSnapshot(snap);
    const transferRes = room.transferHost(this.myPlayerId, { markPreviousDisconnected: true });
    if (transferRes && transferRes.error) return;

    const nextEpoch = Math.max(this.currentEpoch, this.latestSnapshotMeta.epoch || 1) + 1;
    this.currentEpoch = nextEpoch;
    this.currentHostId = this.myPlayerId;
    this.leavingHostId = null;
    this.soloBots = false;

    this._stopClientTimers();
    if (this.clientTransport) {
      this.clientTransport.destroy();
      this.clientTransport = null;
    }

    this.localRoom = room;
    this.currentRoomCode = room.roomCode;
    this.hostTransport = this._createHostTransport(room.roomCode, nextEpoch);

    this.hostTransport.publishControl({
      type: 'host_claim',
      hostId: this.myPlayerId,
      epoch: nextEpoch,
      stateVersion: room.stateVersion || 0,
    });

    if (this.pendingCommands.length > 0) {
      const queued = this.pendingCommands.splice(0, this.pendingCommands.length);
      for (const cmd of queued) {
        this._executeLocalOwnerOrRemoteCommand(cmd.action, cmd.payload);
      }
    }

    this._broadcastLocalRoomState();
    this._ensureLocalTimeoutLoop();
    this._startHostHeartbeatLoop();
    this.onHostMigrated({ role: 'promoted', hostId: this.myPlayerId, epoch: nextEpoch });
  }

  _demoteToClient(remoteMeta) {
    if (!this.localRoom) return;
    const roomCode = this.localRoom.roomCode;
    const me = this.localRoom.getPlayer(this.myPlayerId);
    const playerName = (me && me.name) || this.myPlayerName || 'Player';

    this._stopHostTimers();
    if (this.hostTransport) {
      this.hostTransport.destroy();
      this.hostTransport = null;
    }
    this.localRoom = null;
    this.soloBots = false;

    this.currentEpoch = remoteMeta.epoch;
    this.currentHostId = remoteMeta.hostId;
    this.leavingHostId = null;
    this.lastHostSeenAt = this.nowFn();

    this._setupClientTransport(roomCode, playerName, {
      skipInitialJoin: true,
      epoch: remoteMeta.epoch,
    });
    if (this.clientTransport) {
      this.clientTransport.sendSync();
    }
    this._startClientWatchdog();
    this.onHostMigrated({
      role: 'demoted',
      hostId: remoteMeta.hostId,
      epoch: remoteMeta.epoch,
    });
  }

  _setupClientTransport(roomCode, playerName, { skipInitialJoin = false, epoch = 1, spectate = false } = {}) {
    let hasJoined = skipInitialJoin;
    this.clientTransport = this.relayFactory.joinRoom(roomCode, {
      playerId: this.myPlayerId,
      playerName,
      spectate: Boolean(spectate),
      epoch,
      skipInitialJoin,
      onState: (state) => {
        if (!hasJoined) {
          hasJoined = true;
          this.onClientConnectingStatus('joined');
        }
        this.latestRoomState = state;
        this.lastHostSeenAt = this.nowFn();
        if (state && state.hostId) {
          this.currentHostId = state.hostId;
        }
        this.onState(state);
      },
      onSnapshot: (data) => this._handleClientSnapshot(data),
      onAck: (data) => {
        this.lastHostSeenAt = this.nowFn();
        if (data && data.msgId) {
          this.pendingCommands = this.pendingCommands.filter((c) => c.msgId !== data.msgId);
        }
      },
      onControl: (_channel, msg) => this._handleClientControl(msg),
      onStatus: (status) => {
        if (!hasJoined) {
          this.onClientConnectingStatus(status);
        }
      },
      onReaction: (payload) => this.onReaction(payload),
      onJoinError: (err) => {
        this._stopClientTimers();
        this.onJoinError(err);
      },
      onDisconnect: () => {
        const lang = this.getLang();
        if (this.latestRoomState && this.latestRoomState.state !== 'GAME_OVER') {
          this.onReaction({
            playerName: 'System',
            playerColor: '#ef4444',
            emoji: '⚠️',
            text: lang === 'ar' ? 'انقطع الاتصال بالمضيف!' : 'Disconnected from room host!',
          });
        }
      },
    });
  }

  joinP2PRoom(roomCode, playerName, options = {}) {
    this.destroyServerless();
    this.localRoom = null;
    this.soloBots = false;
    const cleanCode = sanitizeRoomCode(roomCode);
    this.currentRoomCode = cleanCode;
    this.myPlayerName = playerName;
    this.currentEpoch = 1;
    this.currentHostId = null;
    this.leavingHostId = null;
    this.latestSnapshotMeta = null;
    this.latestRoomState = null;
    this.pendingCommands = [];
    this.lastHostSeenAt = this.nowFn();

    this.onClientConnectingStatus('connecting');
    this._setupClientTransport(cleanCode, playerName, {
      skipInitialJoin: false,
      epoch: 1,
      spectate: Boolean(options && options.spectate),
    });
    this._startClientWatchdog();
  }

  _executeLocalOwnerOrRemoteCommand(eventName, payload = {}) {
    if (!this.localRoom) return { error: 'NO_ROOM' };
    let res = { ok: true };
    if (eventName === 'add_bot') res = this.localRoom.addBot();
    else if (eventName === 'remove_bot') res = this.localRoom.removeBot(payload.botId);
    else if (eventName === 'reorder_players') res = this.localRoom.reorderPlayers(payload.orderIds);
    else if (eventName === 'start_game') res = this.localRoom.startGame();
    else if (eventName === 'back_to_lobby') res = this.localRoom.returnToLobby();
    else res = this._executeRemoteAction(this.myPlayerId, eventName, payload);
    return res;
  }

  sendCommand(eventName, payload = {}, cb) {
    if (this.localRoom) {
      if (eventName === 'send_reaction') {
        const me = this.localRoom.getPlayer(this.myPlayerId);
        if (me) {
          const toastData = {
            playerId: me.id,
            playerName: me.name,
            playerColor: me.color,
            emoji: payload.emoji,
            text: payload.text,
          };
          this.onReaction(toastData);
          if (this.hostTransport && !this.soloBots) {
            this.hostTransport.broadcast({ type: 'player_reaction', payload: toastData });
          }
        }
        return;
      }

      const res = this._executeLocalOwnerOrRemoteCommand(eventName, payload);
      if (typeof cb === 'function') cb(res);
      if (res && res.error) {
        const lang = this.getLang();
        this.onReaction({
          playerName: 'System',
          playerColor: '#ef4444',
          emoji: '⚠️',
          text:
            lang === 'ar'
              ? `تعذر تنفيذ الحركة: ${res.error}`
              : `Action error: ${res.error}`,
        });
        return;
      }
      this._broadcastLocalRoomState();
      return;
    }

    if (this.clientTransport) {
      if (eventName === 'send_reaction') {
        this.clientTransport.sendCommand(eventName, payload);
        return;
      }
      const msgId = randomId('cmd');
      const now = this.nowFn();
      this.pendingCommands.push({
        msgId,
        action: eventName,
        payload,
        firstSentAt: now,
        lastSentAt: now,
        attempts: 1,
      });
      this.clientTransport.sendCommand(eventName, payload, msgId);
      return;
    }

    if (this.socket && this.socket.connected) {
      this.socket.emit(eventName, payload, cb);
    }
  }

  destroyServerless({ sendLeave = false } = {}) {
    this._stopHostTimers();
    this._stopClientTimers();
    if (this.clientTransport) {
      if (sendLeave) this.clientTransport.leave();
      this.clientTransport.destroy();
      this.clientTransport = null;
    }
    if (this.hostTransport) {
      this.hostTransport.destroy();
      this.hostTransport = null;
    }
    this.localRoom = null;
    this.soloBots = false;
    this.currentRoomCode = null;
    this.latestSnapshotMeta = null;
    this.latestRoomState = null;
    this.pendingCommands = [];
    this.leavingHostId = null;
    this.processedMsgCache.clear();
    this.processedMsgOrder = [];
    this.onHostStatusChange('idle');
    if (sendLeave) {
      this.onLeaveComplete();
    }
  }

  destroy() {
    this.destroyServerless();
    if (this.socket) {
      try {
        this.socket.disconnect();
      } catch (e) {}
      this.socket = null;
    }
  }
}

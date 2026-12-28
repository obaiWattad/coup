/**
 * COUP Online — Serverless Hybrid Client Transport (3x MQTT + PeerJS Backup)
 */
import {
  BROKERS,
  PEER_CONFIG,
  mqttTopic,
  randomId,
  safeParse,
  isForcedPeer,
  createMqttClient,
  createDeduper,
} from './relayConfig.js';

export function joinRoom(roomCode, options = {}) {
  const code = String(roomCode || '').trim().toUpperCase();
  const {
    playerId,
    playerName,
    spectate = false,
    epoch = 1,
    skipInitialJoin = false,
    onState = () => {},
    onSnapshot = () => {},
    onAck = () => {},
    onControl = () => {},
    onReaction = () => {},
    onJoinError = () => {},
    onStatus = () => {},
    onDisconnect = () => {},
  } = options;

  const forcePeer = isForcedPeer();
  const peerHostId = epoch > 1 ? `coup-online-room-${code}-e${epoch}` : `coup-online-room-${code}`;

  let destroyed = false;
  let joined = false;
  let activeMode = null; // 'mqtt0' | 'mqtt1' | 'mqtt2' | 'peer'
  let activeMqtt = null;
  let peerConn = null;
  let peer = null;

  const mqttClients = {};
  const c2hMqtt = mqttTopic(code, 'c2h');
  const h2cMqtt = mqttTopic(code, `h2c/${playerId}`);
  const bcMqtt = mqttTopic(code, 'broadcast');
  const controlMqtt = mqttTopic(code, 'control');
  const isControlDuplicate = createDeduper(250);
  const isReactionDuplicate = createDeduper(100);

  let joinRetryTimer = null;
  let peerStartTimer = null;
  let waitingHintTimer = null;
  let joinTimeoutTimer = null;

  function stopTimers() {
    if (joinRetryTimer) {
      clearInterval(joinRetryTimer);
      joinRetryTimer = null;
    }
    if (peerStartTimer) {
      clearTimeout(peerStartTimer);
      peerStartTimer = null;
    }
    if (waitingHintTimer) {
      clearTimeout(waitingHintTimer);
      waitingHintTimer = null;
    }
    if (joinTimeoutTimer) {
      clearTimeout(joinTimeoutTimer);
      joinTimeoutTimer = null;
    }
  }

  function closePeerOnly() {
    if (peerConn) {
      try {
        peerConn.close();
      } catch (e) {}
      peerConn = null;
    }
    if (peer) {
      try {
        peer.destroy();
      } catch (e) {}
      peer = null;
    }
  }

  function ensureMqttAlive() {
    if (destroyed || forcePeer) return;
    if (typeof window === 'undefined' || !window.mqtt) return;
    BROKERS.forEach((_, idx) => {
      const key = `mqtt${idx}`;
      const existing = mqttClients[key];
      if (!existing) {
        startMqtt(idx);
      } else if (!existing.connected) {
        try {
          existing.reconnect();
        } catch (e) {}
      }
    });
  }

  function handlePayload(source, data) {
    if (destroyed || !data) return;

    if (data.type === 'control' || data.channel === 'control') {
      if (data.msgId && isControlDuplicate(data.msgId)) return;
      onControl(source, data);
      return;
    }

    if (data.type === 'room_state') {
      if (!joined) {
        joined = true;
        activeMode = source;
        if (source.startsWith('mqtt')) {
          activeMqtt = mqttClients[source];
        }
        stopTimers();
        if (source !== 'peer') {
          closePeerOnly();
        }
        onStatus('ready', { mode: source });
      } else if (source.startsWith('mqtt')) {
        // Keep activeMqtt synced if host migrated onto another MQTT broker
        activeMode = source;
        activeMqtt = mqttClients[source];
      }
      onState(data.state);
    } else if (data.type === 'room_snapshot') {
      onSnapshot(data);
    } else if (data.type === 'cmd_ack') {
      onAck(data);
    } else if (data.type === 'player_reaction') {
      if (data.msgId && isReactionDuplicate(data.msgId)) return;
      if (!joined || activeMode === source || source.startsWith('mqtt')) {
        onReaction(data.payload);
      }
    } else if (data.type === 'join_error' && !joined) {
      stopTimers();
      destroy();
      onJoinError(data.error);
    }
  }

  function sendRaw(msg) {
    if (destroyed) return;
    const packet = { ...msg, msgId: msg.msgId || randomId('m') };
    const serialized = JSON.stringify(packet);

    if (joined) {
      if (activeMqtt && activeMqtt.connected) {
        try {
          activeMqtt.publish(c2hMqtt, serialized, { qos: 0 });
          return;
        } catch (e) {}
      }
      if (peerConn && peerConn.open) {
        try {
          peerConn.send(packet);
          return;
        } catch (e) {}
      }
    }

    // While joining or if primary route dropped during failover, send across all open channels
    Object.values(mqttClients).forEach((c) => {
      if (c && c.connected) {
        try {
          c.publish(c2hMqtt, serialized, { qos: 0 });
        } catch (e) {}
      }
    });
    if (peerConn && peerConn.open) {
      try {
        peerConn.send(packet);
      } catch (e) {}
    }
  }

  function sendJoin() {
    sendRaw({ action: 'join', playerId, payload: { playerName, spectate: Boolean(spectate) } });
  }

  function sendSync() {
    sendRaw({ action: 'sync', playerId, payload: {} });
  }

  function publishControl(data) {
    if (destroyed || !data) return;
    const packet = { ...data, msgId: data.msgId || randomId('ctrl') };
    const serialized = JSON.stringify(packet);
    Object.values(mqttClients).forEach((c) => {
      if (c && c.connected) {
        try {
          c.publish(controlMqtt, serialized, { qos: 0 });
        } catch (e) {}
      }
    });
    if (peerConn && peerConn.open) {
      try {
        peerConn.send({ ...packet, channel: 'control' });
      } catch (e) {}
    }
  }

  function startMqtt(idx) {
    if (destroyed || forcePeer) return;
    const key = `mqtt${idx}`;
    if (mqttClients[key]) return;
    const client = createMqttClient(BROKERS[idx], randomId(`coup_c${idx}`));
    if (!client) return;
    mqttClients[key] = client;

    client.on('connect', () => {
      if (destroyed) return;
      client.subscribe([h2cMqtt, bcMqtt, controlMqtt], { qos: 0 }, (err) => {
        if (destroyed || err) return;
        if (skipInitialJoin) {
          sendSync();
        } else if (!joined) {
          sendJoin();
        } else if (activeMode === key) {
          sendSync();
        }
      });
    });

    client.on('message', (topic, payload) => {
      if (destroyed) return;
      const parsed = safeParse(payload);
      if (!parsed) return;
      if (topic === controlMqtt) {
        if (parsed.msgId && isControlDuplicate(parsed.msgId)) return;
        onControl(key, parsed);
        return;
      }
      if (topic === h2cMqtt || topic === bcMqtt) {
        handlePayload(key, parsed);
      }
    });

    client.on('error', () => {});
  }

  function startPeerBackup() {
    if (destroyed || joined || typeof window === 'undefined' || typeof window.Peer !== 'function') {
      return;
    }
    try {
      peer = new window.Peer(undefined, PEER_CONFIG);
      peer.on('open', () => {
        if (destroyed || joined) return;
        const conn = peer.connect(peerHostId, {
          reliable: true,
          serialization: 'json',
        });
        peerConn = conn;
        conn.on('open', () => {
          if (destroyed || joined) return;
          try {
            conn.send({
              action: skipInitialJoin ? 'sync' : 'join',
              playerId,
              msgId: randomId('m'),
              payload: skipInitialJoin ? {} : { playerName },
            });
          } catch (e) {}
        });
        conn.on('data', (data) => handlePayload('peer', data));
        conn.on('close', () => {
          if (destroyed) return;
          if (joined && activeMode === 'peer') {
            ensureMqttAlive();
            onDisconnect();
          }
        });
        conn.on('error', () => {});
      });
      peer.on('error', () => {});
    } catch (e) {}
  }

  function handleWake() {
    if (destroyed) return;
    ensureMqttAlive();
    if (joined) {
      if (activeMqtt && activeMqtt.connected) {
        sendSync();
      } else {
        Object.values(mqttClients).forEach((c) => {
          if (c && c.connected) sendSync();
        });
      }
    } else if (skipInitialJoin) {
      sendSync();
    } else {
      sendJoin();
    }
  }

  function onVisibilityChange() {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      handleWake();
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stopTimers();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleWake);
    }
    Object.values(mqttClients).forEach((c) => {
      try {
        c.end(true);
      } catch (e) {}
    });
    closePeerOnly();
  }

  const hasMqtt = typeof window !== 'undefined' && Boolean(window.mqtt);
  const hasPeer = typeof window !== 'undefined' && typeof window.Peer === 'function';

  if (!hasMqtt && !hasPeer) {
    onJoinError('UNAVAILABLE');
    return {
      sendCommand: () => {},
      publishControl: () => {},
      sendSync: () => {},
      leave: () => {},
      destroy: () => {},
    };
  }

  onStatus('connecting');

  if (forcePeer || !hasMqtt) {
    startPeerBackup();
  } else {
    BROKERS.forEach((_, idx) => startMqtt(idx));
    peerStartTimer = setTimeout(() => {
      if (!destroyed && !joined) startPeerBackup();
    }, 1800);
  }

  joinRetryTimer = setInterval(() => {
    if (!destroyed && !joined) {
      if (skipInitialJoin) sendSync();
      else sendJoin();
    }
  }, 1500);

  waitingHintTimer = setTimeout(() => {
    if (!destroyed && !joined) onStatus('waiting_host');
  }, 5000);

  joinTimeoutTimer = setTimeout(() => {
    if (destroyed || joined) return;
    stopTimers();
    destroy();
    onJoinError('TIMEOUT');
  }, 22000);

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleWake);
  }

  return {
    sendCommand(action, payload = {}, msgId) {
      sendRaw({ action, playerId, payload, ...(msgId ? { msgId } : {}) });
    },
    publishControl,
    sendSync,
    leave() {
      sendRaw({ action: 'leave', playerId, payload: {} });
    },
    destroy,
  };
}

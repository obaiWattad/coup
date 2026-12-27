/**
 * COUP Online — 4-Channel Serverless Hybrid Multiplayer Transport
 * Channels running simultaneously on host (first working wins on client):
 *   1. mqtt0 — wss://broker.emqx.io:8084/mqtt
 *   2. mqtt1 — wss://broker.hivemq.com:8884/mqtt
 *   3. mqtt2 — wss://test.mosquitto.org:8081
 *   4. peer  — PeerJS WebRTC + OpenRelay TURN/TURNS on ports 80 & 443 (JSON + auto-reconnect)
 */
(function () {
  const BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081',
  ];
  const TOPIC_PREFIX = 'coup-obaitech/v3';
  const PEER_CONFIG = {
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:global.stun.twilio.com:3478' },
        { urls: 'stun:openrelay.metered.ca:80' },
        {
          urls: 'turn:openrelay.metered.ca:80',
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
        {
          urls: 'turn:openrelay.metered.ca:443',
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
        {
          urls: 'turns:openrelay.metered.ca:443?transport=tcp',
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
      ],
    },
  };

  function mqttTopic(code, suffix) {
    return `${TOPIC_PREFIX}/${code}/${suffix}`;
  }

  function randomId(prefix) {
    return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
  }

  function safeParse(raw) {
    try {
      return JSON.parse(typeof raw === 'string' ? raw : raw.toString());
    } catch (e) {
      return null;
    }
  }

  function isForcedPeer() {
    try {
      return new URLSearchParams(window.location.search).get('relay') === 'peer';
    } catch (e) {
      return false;
    }
  }

  function createMqttClient(url, clientId) {
    if (!window.mqtt || typeof window.mqtt.connect !== 'function') return null;
    try {
      return window.mqtt.connect(url, {
        clientId,
        clean: true,
        keepalive: 25,
        reconnectPeriod: 1500,
        connectTimeout: 6000,
      });
    } catch (e) {
      return null;
    }
  }

  function createDeduper(maxSize = 250) {
    const seen = new Set();
    const order = [];
    return function isDuplicate(id) {
      if (!id) return false;
      if (seen.has(id)) return true;
      seen.add(id);
      order.push(id);
      if (order.length > maxSize) {
        seen.delete(order.shift());
      }
      return false;
    };
  }

  function createHost(roomCode, handlers = {}) {
    const code = String(roomCode || '').trim().toUpperCase();
    const { onMessage = () => {}, onStatus = () => {}, onReconnect = () => {} } = handlers;

    let destroyed = false;
    const mqttClients = {};
    const readyChannels = new Set();
    const playerRoutes = new Map(); // playerId -> 'mqtt0' | 'mqtt1' | 'mqtt2' | 'peer'
    const peerConns = new Map();
    const isDuplicate = createDeduper(250);

    let peer = null;
    const c2hMqtt = mqttTopic(code, 'c2h');

    function syncStatus() {
      if (destroyed) return;
      if (readyChannels.size > 0) {
        onStatus('ready', { channels: Array.from(readyChannels) });
      } else {
        onStatus('connecting', { channels: [] });
      }
    }

    function sendViaChannel(channel, playerId, data) {
      if (destroyed || !playerId) return false;
      if (channel.startsWith('mqtt')) {
        const c = mqttClients[channel];
        if (c && c.connected) {
          try {
            c.publish(mqttTopic(code, `h2c/${playerId}`), JSON.stringify(data), { qos: 0 });
            return true;
          } catch (e) {}
        }
        return false;
      }
      if (channel === 'peer') {
        const conn = peerConns.get(playerId);
        if (conn && conn.open) {
          try {
            conn.send(data);
            return true;
          } catch (e) {}
        }
        return false;
      }
      return false;
    }

    function sendToPlayer(playerId, data) {
      if (destroyed || !playerId) return;
      const preferred = playerRoutes.get(playerId);
      if (preferred && sendViaChannel(preferred, playerId, data)) {
        return;
      }
      // Fallback: try every active channel
      for (const ch of ['mqtt0', 'mqtt1', 'mqtt2', 'peer']) {
        if (ch !== preferred && sendViaChannel(ch, playerId, data)) {
          return;
        }
      }
    }

    function broadcast(data) {
      if (destroyed) return;
      const serialized = JSON.stringify(data);
      BROKERS.forEach((_, idx) => {
        const c = mqttClients[`mqtt${idx}`];
        if (c && c.connected) {
          try {
            c.publish(mqttTopic(code, 'broadcast'), serialized, { qos: 0 });
          } catch (e) {}
        }
      });
      for (const conn of peerConns.values()) {
        if (conn && conn.open) {
          try {
            conn.send(data);
          } catch (e) {}
        }
      }
    }

    function handleIncoming(channel, msg) {
      if (destroyed || !msg || !msg.playerId) return;
      playerRoutes.set(msg.playerId, channel);
      if (msg.action !== 'join' && msg.action !== 'sync' && isDuplicate(msg.msgId)) {
        return;
      }
      onMessage(msg.playerId, msg, (replyData) => sendToPlayer(msg.playerId, replyData));
    }

    function startMqtt(idx) {
      if (destroyed) return;
      const key = `mqtt${idx}`;
      const client = createMqttClient(BROKERS[idx], randomId(`coup_h${idx}`));
      if (!client) return;
      mqttClients[key] = client;

      client.on('connect', () => {
        if (destroyed) return;
        client.subscribe(c2hMqtt, { qos: 0 }, (err) => {
          if (destroyed) return;
          if (!err) {
            readyChannels.add(key);
            syncStatus();
            onReconnect();
          }
        });
      });

      client.on('message', (topic, payload) => {
        if (destroyed || topic !== c2hMqtt) return;
        handleIncoming(key, safeParse(payload));
      });

      client.on('offline', () => {
        if (destroyed) return;
        readyChannels.delete(key);
        syncStatus();
      });

      client.on('error', () => {});
    }

    function initPeerBackup() {
      if (typeof window.Peer !== 'function') return;
      try {
        peer = new window.Peer(`coup-online-room-${code}`, PEER_CONFIG);
        peer.on('open', () => {
          if (destroyed) return;
          readyChannels.add('peer');
          syncStatus();
        });
        peer.on('disconnected', () => {
          if (destroyed) return;
          readyChannels.delete('peer');
          syncStatus();
          if (peer && !peer.destroyed) {
            try {
              peer.reconnect();
            } catch (e) {}
          }
        });
        peer.on('connection', (conn) => {
          let boundPid = null;
          conn.on('data', (msg) => {
            if (destroyed || !msg || !msg.playerId) return;
            boundPid = msg.playerId;
            peerConns.set(boundPid, conn);
            handleIncoming('peer', msg);
          });
          conn.on('close', () => {
            if (boundPid && peerConns.get(boundPid) === conn) {
              peerConns.delete(boundPid);
            }
          });
        });
        peer.on('error', () => {});
      } catch (e) {}
    }

    function handleWake() {
      if (destroyed) return;
      BROKERS.forEach((_, idx) => {
        const c = mqttClients[`mqtt${idx}`];
        if (c && !c.connected) {
          try {
            c.reconnect();
          } catch (e) {}
        }
      });
      if (peer && !peer.destroyed && peer.disconnected) {
        try {
          peer.reconnect();
        } catch (e) {}
      }
      onReconnect();
    }

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') handleWake();
    }

    onStatus('connecting', { channels: [] });
    // Connect to all 3 MQTT brokers + PeerJS(TURN:443) simultaneously on host
    if (window.mqtt) {
      BROKERS.forEach((_, idx) => startMqtt(idx));
    }
    initPeerBackup();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', handleWake);

    return {
      sendToPlayer,
      broadcast,
      getActiveChannels: () => Array.from(readyChannels),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('online', handleWake);
        Object.values(mqttClients).forEach((c) => {
          try {
            c.end(true);
          } catch (e) {}
        });
        peerConns.clear();
        if (peer) {
          try {
            peer.destroy();
          } catch (e) {}
          peer = null;
        }
      },
    };
  }

  function joinRoom(roomCode, options = {}) {
    const code = String(roomCode || '').trim().toUpperCase();
    const {
      playerId,
      playerName,
      onState = () => {},
      onReaction = () => {},
      onJoinError = () => {},
      onStatus = () => {},
      onDisconnect = () => {},
    } = options;

    const forcePeer = isForcedPeer();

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

    function cleanupLosers(winner) {
      BROKERS.forEach((_, idx) => {
        const key = `mqtt${idx}`;
        if (key !== winner && mqttClients[key]) {
          try {
            mqttClients[key].end(true);
          } catch (e) {}
          delete mqttClients[key];
        }
      });
      if (winner !== 'peer') {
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
    }

    function handlePayload(source, data) {
      if (destroyed || !data) return;
      if (data.type === 'room_state') {
        if (!joined) {
          joined = true;
          activeMode = source;
          if (source.startsWith('mqtt')) {
            activeMqtt = mqttClients[source];
          }
          stopTimers();
          cleanupLosers(source);
          onStatus('ready', { mode: source });
        } else if (activeMode !== source) {
          return;
        }
        onState(data.state);
      } else if (data.type === 'player_reaction') {
        if (!joined || activeMode === source) {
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
          } catch (e) {}
        } else if (peerConn && peerConn.open) {
          try {
            peerConn.send(packet);
          } catch (e) {}
        }
        return;
      }

      // While joining, send across all open candidate channels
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
      sendRaw({ action: 'join', playerId, payload: { playerName } });
    }

    function sendSync() {
      if (joined) {
        sendRaw({ action: 'sync', playerId, payload: {} });
      }
    }

    function startMqtt(idx) {
      if (destroyed || joined || forcePeer) return;
      const key = `mqtt${idx}`;
      if (mqttClients[key]) return;
      const client = createMqttClient(BROKERS[idx], randomId(`coup_c${idx}`));
      if (!client) return;
      mqttClients[key] = client;

      client.on('connect', () => {
        if (destroyed) return;
        client.subscribe([h2cMqtt, bcMqtt], { qos: 0 }, (err) => {
          if (destroyed || err) return;
          if (!joined) {
            sendJoin();
          } else if (activeMode === key) {
            sendSync();
          }
        });
      });

      client.on('message', (topic, payload) => {
        if (destroyed || (topic !== h2cMqtt && topic !== bcMqtt)) return;
        handlePayload(key, safeParse(payload));
      });

      client.on('error', () => {});
    }

    function startPeerBackup() {
      if (destroyed || joined || typeof window.Peer !== 'function') return;
      try {
        peer = new window.Peer(undefined, PEER_CONFIG);
        peer.on('open', () => {
          if (destroyed || joined) return;
          const conn = peer.connect(`coup-online-room-${code}`, {
            reliable: true,
            serialization: 'json',
          });
          peerConn = conn;
          conn.on('open', () => {
            if (destroyed || joined) return;
            try {
              conn.send({
                action: 'join',
                playerId,
                msgId: randomId('m'),
                payload: { playerName },
              });
            } catch (e) {}
          });
          conn.on('data', (data) => handlePayload('peer', data));
          conn.on('close', () => {
            if (joined && activeMode === 'peer' && !destroyed) {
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
      if (joined) {
        if (activeMqtt && !activeMqtt.connected) {
          try {
            activeMqtt.reconnect();
          } catch (e) {}
        } else if (activeMqtt && activeMqtt.connected) {
          sendSync();
        }
      } else {
        sendJoin();
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') handleWake();
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      stopTimers();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', handleWake);
      Object.values(mqttClients).forEach((c) => {
        try {
          c.end(true);
        } catch (e) {}
      });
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

    if (!window.mqtt && typeof window.Peer !== 'function') {
      onJoinError('UNAVAILABLE');
      return {
        sendCommand: () => {},
        leave: () => {},
        destroy: () => {},
      };
    }

    onStatus('connecting');

    if (forcePeer || !window.mqtt) {
      startPeerBackup();
    } else {
      // Race all 3 MQTT brokers immediately in parallel
      BROKERS.forEach((_, idx) => startMqtt(idx));
      // Launch PeerJS + TURN:443 fallback quickly if MQTT hasn't completed
      peerStartTimer = setTimeout(() => {
        if (!destroyed && !joined) startPeerBackup();
      }, 1800);
    }

    joinRetryTimer = setInterval(() => {
      if (!destroyed && !joined) sendJoin();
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

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', handleWake);

    return {
      sendCommand(action, payload = {}) {
        sendRaw({ action, playerId, payload });
      },
      leave() {
        sendRaw({ action: 'leave', playerId, payload: {} });
      },
      destroy,
    };
  }

  window.CoupRelayTransport = {
    BROKERS,
    TOPIC_PREFIX,
    createHost,
    joinRoom,
  };
})();

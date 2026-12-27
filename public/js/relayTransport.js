/**
 * COUP Online — Serverless Hybrid Multiplayer Transport
 * Primary: MQTT-over-WSS (works across 4G/5G CGNAT, strict Wi-Fi, and WhatsApp WebViews)
 * Backup:  PeerJS WebRTC (JSON serialization + auto-reconnect)
 */
(function () {
  const BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
  ];
  const TOPIC_PREFIX = 'coup-obaitech/v2';
  const PEER_CONFIG = {
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        { urls: 'stun:global.stun.twilio.com:3478' },
      ],
    },
  };

  function topicFor(code, suffix) {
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

  function createHost(roomCode, handlers = {}) {
    const code = String(roomCode || '').trim().toUpperCase();
    const { onMessage = () => {}, onStatus = () => {}, onReconnect = () => {} } = handlers;

    let destroyed = false;
    let activeBrokerIdx = 0;
    let mqttClient = null;
    let failoverTimer = null;
    let mqttReady = false;
    let peer = null;
    const peerConns = new Map();

    const c2hTopic = topicFor(code, 'c2h');

    function emitStatus(state, info = {}) {
      if (destroyed) return;
      onStatus(state, { brokerIdx: activeBrokerIdx, mqttReady, ...info });
    }

    function sendPeer(pid, data) {
      const c = peerConns.get(pid);
      if (c && c.open) {
        try {
          c.send(data);
        } catch (e) {}
      }
    }

    function sendToPlayer(playerId, data) {
      if (destroyed || !playerId) return;
      if (mqttClient && mqttClient.connected) {
        try {
          mqttClient.publish(topicFor(code, `h2c/${playerId}`), JSON.stringify(data), { qos: 0 });
        } catch (e) {}
      }
      sendPeer(playerId, data);
    }

    function broadcast(data) {
      if (destroyed) return;
      if (mqttClient && mqttClient.connected) {
        try {
          mqttClient.publish(topicFor(code, 'broadcast'), JSON.stringify(data), { qos: 0 });
        } catch (e) {}
      }
      for (const c of peerConns.values()) {
        if (c && c.open) {
          try {
            c.send(data);
          } catch (e) {}
        }
      }
    }

    function connectBroker(idx) {
      if (destroyed) return;
      if (failoverTimer) {
        clearTimeout(failoverTimer);
        failoverTimer = null;
      }
      if (mqttClient) {
        try {
          mqttClient.end(true);
        } catch (e) {}
        mqttClient = null;
      }

      activeBrokerIdx = idx;
      const client = createMqttClient(BROKERS[idx], randomId('coup_h'));
      if (!client) {
        if (idx === 0 && BROKERS.length > 1) {
          connectBroker(1);
        } else {
          emitStatus('error');
        }
        return;
      }
      mqttClient = client;

      let connectedOnce = false;
      if (idx === 0 && BROKERS.length > 1) {
        failoverTimer = setTimeout(() => {
          failoverTimer = null;
          if (!destroyed && !connectedOnce) {
            connectBroker(1);
          }
        }, 4500);
      }

      client.on('connect', () => {
        if (destroyed || mqttClient !== client) return;
        connectedOnce = true;
        if (failoverTimer) {
          clearTimeout(failoverTimer);
          failoverTimer = null;
        }
        client.subscribe(c2hTopic, { qos: 0 }, (err) => {
          if (destroyed || mqttClient !== client) return;
          if (!err) {
            mqttReady = true;
            emitStatus('ready');
            onReconnect();
          }
        });
      });

      client.on('message', (topic, payload) => {
        if (destroyed || topic !== c2hTopic) return;
        const msg = safeParse(payload);
        if (!msg || !msg.playerId) return;
        onMessage(msg.playerId, msg, (replyData) => sendToPlayer(msg.playerId, replyData));
      });

      client.on('offline', () => {
        if (destroyed || mqttClient !== client) return;
        mqttReady = false;
        emitStatus('connecting');
      });

      client.on('error', () => {
        if (destroyed || mqttClient !== client) return;
        if (!connectedOnce && idx === 0 && BROKERS.length > 1) {
          connectBroker(1);
        } else if (!connectedOnce) {
          emitStatus('error');
        }
      });
    }

    function initPeerBackup() {
      if (typeof window.Peer !== 'function') return;
      try {
        peer = new window.Peer(`coup-online-room-${code}`, PEER_CONFIG);
        peer.on('open', () => {
          if (!destroyed && !mqttReady) {
            emitStatus('ready', { peerOnly: true });
          }
        });
        peer.on('disconnected', () => {
          if (!destroyed && peer && !peer.destroyed) {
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
            onMessage(boundPid, msg, (replyData) => sendToPlayer(boundPid, replyData));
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
      if (mqttClient && !mqttClient.connected) {
        try {
          mqttClient.reconnect();
        } catch (e) {}
      }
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

    emitStatus('connecting');
    connectBroker(0);
    initPeerBackup();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', handleWake);

    return {
      sendToPlayer,
      broadcast,
      getBrokerIdx: () => activeBrokerIdx,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (failoverTimer) clearTimeout(failoverTimer);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('online', handleWake);
        if (mqttClient) {
          try {
            mqttClient.end(true);
          } catch (e) {}
          mqttClient = null;
        }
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

    let destroyed = false;
    let joined = false;
    let activeMode = null; // 'mqtt0' | 'mqtt1' | 'peer'
    let activeMqtt = null;
    let peerConn = null;
    let peer = null;

    const mqttClients = {};
    const c2hTopic = topicFor(code, 'c2h');
    const h2cTopic = topicFor(code, `h2c/${playerId}`);
    const broadcastTopic = topicFor(code, 'broadcast');

    let joinRetryTimer = null;
    let backupStartTimer = null;
    let joinTimeoutTimer = null;

    function stopTimers() {
      if (joinRetryTimer) {
        clearInterval(joinRetryTimer);
        joinRetryTimer = null;
      }
      if (backupStartTimer) {
        clearTimeout(backupStartTimer);
        backupStartTimer = null;
      }
      if (joinTimeoutTimer) {
        clearTimeout(joinTimeoutTimer);
        joinTimeoutTimer = null;
      }
    }

    function cleanupLosers(winner) {
      ['mqtt0', 'mqtt1'].forEach((key) => {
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
          if (source === 'mqtt0' || source === 'mqtt1') {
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
      const serialized = JSON.stringify(msg);
      if (joined) {
        if (activeMqtt && activeMqtt.connected) {
          try {
            activeMqtt.publish(c2hTopic, serialized, { qos: 0 });
          } catch (e) {}
        } else if (peerConn && peerConn.open) {
          try {
            peerConn.send(msg);
          } catch (e) {}
        }
        return;
      }

      // While joining, broadcast join attempt across all connected candidate transports
      Object.values(mqttClients).forEach((c) => {
        if (c && c.connected) {
          try {
            c.publish(c2hTopic, serialized, { qos: 0 });
          } catch (e) {}
        }
      });
      if (peerConn && peerConn.open) {
        try {
          peerConn.send(msg);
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
      if (destroyed || joined) return;
      const key = `mqtt${idx}`;
      if (mqttClients[key]) return;
      const client = createMqttClient(BROKERS[idx], randomId(`coup_c${idx}`));
      if (!client) return;
      mqttClients[key] = client;

      client.on('connect', () => {
        if (destroyed) return;
        client.subscribe([h2cTopic, broadcastTopic], { qos: 0 }, (err) => {
          if (destroyed || err) return;
          if (!joined) {
            sendJoin();
          } else if (activeMode === key) {
            sendSync();
          }
        });
      });

      client.on('message', (topic, payload) => {
        if (destroyed || (topic !== h2cTopic && topic !== broadcastTopic)) return;
        const data = safeParse(payload);
        handlePayload(key, data);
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
              conn.send({ action: 'join', playerId, payload: { playerName } });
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
      if (joined && activeMqtt && !activeMqtt.connected) {
        try {
          activeMqtt.reconnect();
        } catch (e) {}
      } else if (joined && activeMqtt && activeMqtt.connected) {
        sendSync();
      }
      if (!joined) {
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
    if (window.mqtt) {
      startMqtt(0);
    } else {
      startPeerBackup();
    }

    joinRetryTimer = setInterval(() => {
      if (!destroyed && !joined) sendJoin();
    }, 1500);

    backupStartTimer = setTimeout(() => {
      if (destroyed || joined) return;
      if (BROKERS.length > 1) startMqtt(1);
      startPeerBackup();
    }, 3000);

    joinTimeoutTimer = setTimeout(() => {
      if (destroyed || joined) return;
      stopTimers();
      destroy();
      onJoinError('TIMEOUT');
    }, 16000);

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

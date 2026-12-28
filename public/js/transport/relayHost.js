/**
 * COUP Online — Serverless Hybrid Host Transport (3x MQTT + PeerJS Backup)
 */
import {
  BROKERS,
  PEER_CONFIG,
  mqttTopic,
  randomId,
  safeParse,
  createMqttClient,
  createDeduper,
} from './relayConfig.js';

export function createHost(roomCode, handlers = {}) {
  const code = String(roomCode || '').trim().toUpperCase();
  const {
    epoch = 1,
    onMessage = () => {},
    onControl = () => {},
    onStatus = () => {},
    onReconnect = () => {},
    onVisibilityHidden = () => {},
  } = handlers;

  let destroyed = false;
  const mqttClients = {};
  const readyChannels = new Set();
  const playerRoutes = new Map(); // playerId -> 'mqtt0' | 'mqtt1' | 'mqtt2' | 'peer'
  const peerConns = new Map();
  const isDuplicate = createDeduper(250);
  const isControlDuplicate = createDeduper(250);
  const cachedAcks = new Map(); // msgId -> last ack payload for idempotent retry replies
  const cachedAckOrder = [];

  let peer = null;
  const c2hMqtt = mqttTopic(code, 'c2h');
  const controlMqtt = mqttTopic(code, 'control');
  const peerHostId = epoch > 1 ? `coup-online-room-${code}-e${epoch}` : `coup-online-room-${code}`;

  function cacheReply(msgId, replyData) {
    if (!msgId || !replyData) return;
    if (!cachedAcks.has(msgId)) {
      cachedAckOrder.push(msgId);
      if (cachedAckOrder.length > 250) {
        cachedAcks.delete(cachedAckOrder.shift());
      }
    }
    cachedAcks.set(msgId, replyData);
  }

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

  function publishControl(data) {
    if (destroyed || !data) return;
    const packet = { ...data, msgId: data.msgId || randomId('ctrl') };
    const serialized = JSON.stringify(packet);
    BROKERS.forEach((_, idx) => {
      const c = mqttClients[`mqtt${idx}`];
      if (c && c.connected) {
        try {
          c.publish(controlMqtt, serialized, { qos: 0 });
        } catch (e) {}
      }
    });
    const peerPacket = { ...packet, channel: 'control' };
    for (const conn of peerConns.values()) {
      if (conn && conn.open) {
        try {
          conn.send(peerPacket);
        } catch (e) {}
      }
    }
  }

  function handleIncoming(channel, msg) {
    if (destroyed || !msg || !msg.playerId) return;
    playerRoutes.set(msg.playerId, channel);
    if (msg.action !== 'join' && msg.action !== 'sync' && isDuplicate(msg.msgId)) {
      const cached = msg.msgId ? cachedAcks.get(msg.msgId) : null;
      if (cached) {
        sendToPlayer(msg.playerId, cached);
      }
      return;
    }
    onMessage(msg.playerId, msg, (replyData) => {
      if (msg.msgId && replyData && replyData.type === 'cmd_ack') {
        cacheReply(msg.msgId, replyData);
      }
      sendToPlayer(msg.playerId, replyData);
    });
  }

  function handleControl(channel, msg) {
    if (destroyed || !msg) return;
    if (msg.msgId && isControlDuplicate(msg.msgId)) return;
    onControl(channel, msg);
  }

  function startMqtt(idx) {
    if (destroyed) return;
    const key = `mqtt${idx}`;
    const client = createMqttClient(BROKERS[idx], randomId(`coup_h${idx}`));
    if (!client) return;
    mqttClients[key] = client;

    client.on('connect', () => {
      if (destroyed) return;
      client.subscribe([c2hMqtt, controlMqtt], { qos: 0 }, (err) => {
        if (destroyed) return;
        if (!err) {
          readyChannels.add(key);
          syncStatus();
          onReconnect('connect');
        }
      });
    });

    client.on('message', (topic, payload) => {
      if (destroyed) return;
      if (topic === c2hMqtt) {
        handleIncoming(key, safeParse(payload));
      } else if (topic === controlMqtt) {
        handleControl(key, safeParse(payload));
      }
    });

    client.on('offline', () => {
      if (destroyed) return;
      readyChannels.delete(key);
      syncStatus();
    });

    client.on('error', () => {});
  }

  function initPeerBackup() {
    if (typeof window === 'undefined' || typeof window.Peer !== 'function') return;
    try {
      peer = new window.Peer(peerHostId, PEER_CONFIG);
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
          if (destroyed || !msg) return;
          if (msg.type === 'control' || msg.channel === 'control') {
            handleControl('peer', msg);
            return;
          }
          if (!msg.playerId) return;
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
    onReconnect('wake');
  }

  function onVisibilityChange() {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') {
      onVisibilityHidden();
    } else if (document.visibilityState === 'visible') {
      handleWake();
    }
  }

  function onPageHide() {
    if (!destroyed) onVisibilityHidden();
  }

  onStatus('connecting', { channels: [] });

  if (typeof window !== 'undefined' && window.mqtt) {
    BROKERS.forEach((_, idx) => startMqtt(idx));
  }
  initPeerBackup();

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('online', handleWake);
  }

  return {
    sendToPlayer,
    broadcast,
    publishControl,
    getActiveChannels: () => Array.from(readyChannels),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', onPageHide);
        window.removeEventListener('online', handleWake);
      }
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

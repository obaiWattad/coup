/**
 * COUP Online — Relay Transport Configuration & Shared Utilities
 */
export const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081',
];

export const TOPIC_PREFIX = 'coup-obaitech/v3';

export const PEER_CONFIG = {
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

export function mqttTopic(code, suffix) {
  return `${TOPIC_PREFIX}/${code}/${suffix}`;
}

export function randomId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

export function safeParse(raw) {
  try {
    return JSON.parse(typeof raw === 'string' ? raw : raw.toString());
  } catch (e) {
    return null;
  }
}

export function isForcedPeer() {
  try {
    if (typeof window === 'undefined' || !window.location) return false;
    return new URLSearchParams(window.location.search).get('relay') === 'peer';
  } catch (e) {
    return false;
  }
}

export function createMqttClient(url, clientId) {
  if (typeof window === 'undefined' || !window.mqtt || typeof window.mqtt.connect !== 'function') {
    return null;
  }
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

export function createDeduper(maxSize = 250) {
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

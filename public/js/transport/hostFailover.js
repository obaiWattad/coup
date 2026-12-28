/**
 * COUP Online — Pure Authoritative Host Failover Helpers (Node + Browser safe)
 */

/**
 * Compute deterministic failover candidate order excluding bots and leaving host.
 * Rotates starting right after excludeHostId's index, prioritizing:
 *   1) connected && alive
 *   2) connected
 *   3) others
 */
export function computeCandidateOrder(players = [], excludeHostId = null) {
  if (!Array.isArray(players) || players.length === 0) return [];
  const len = players.length;
  const excludeIdx = excludeHostId ? players.findIndex((p) => p && p.id === excludeHostId) : -1;
  const startIdx = excludeIdx >= 0 ? (excludeIdx + 1) % len : 0;

  const tier0 = []; // connected && alive
  const tier1 = []; // connected && !alive
  const tier2 = []; // disconnected

  for (let i = 0; i < len; i++) {
    const p = players[(startIdx + i) % len];
    if (!p || p.isBot || p.id === excludeHostId) continue;
    if (p.connected && p.alive) {
      tier0.push(p.id);
    } else if (p.connected) {
      tier1.push(p.id);
    } else {
      tier2.push(p.id);
    }
  }

  return [...tier0, ...tier1, ...tier2];
}

/**
 * Total order on { epoch, stateVersion, hostId }.
 * Returns > 0 if `a` outranks `b`, < 0 if `b` outranks `a`, 0 if equal.
 * Tie-breaker: higher epoch > higher stateVersion > lexicographically smaller hostId.
 */
export function compareHostAuthority(a, b) {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;

  const epochA = Number(a.epoch || 0);
  const epochB = Number(b.epoch || 0);
  if (epochA !== epochB) return epochA > epochB ? 1 : -1;

  const verA = Number(a.stateVersion || 0);
  const verB = Number(b.stateVersion || 0);
  if (verA !== verB) return verA > verB ? 1 : -1;

  const idA = String(a.hostId || '');
  const idB = String(b.hostId || '');
  if (idA === idB) return 0;
  return idA < idB ? 1 : -1;
}

export function shouldYieldToRemoteHost(localMeta, remoteMeta) {
  if (!localMeta || !remoteMeta) return false;
  if (localMeta.hostId && remoteMeta.hostId && localMeta.hostId === remoteMeta.hostId) {
    return false;
  }
  return compareHostAuthority(remoteMeta, localMeta) > 0;
}

export function getClaimDelayMs(rank, reason = 'heartbeat_timeout') {
  const safeRank = Math.max(0, Number(rank) || 0);
  if (reason === 'command_timeout') {
    return 150 + safeRank * 650;
  }
  if (reason === 'handoff') {
    return 700 + safeRank * 700;
  }
  return safeRank * 850;
}

export function encodeSnapshot(snap) {
  const json = JSON.stringify(snap);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(json, 'utf8').toString('base64');
  }
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeSnapshot(encoded) {
  if (typeof encoded !== 'string' || !encoded) return null;
  try {
    let json;
    if (typeof Buffer !== 'undefined') {
      json = Buffer.from(encoded, 'base64').toString('utf8');
    } else {
      const binary = atob(encoded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      json = new TextDecoder().decode(bytes);
    }
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (e) {
    return null;
  }
}

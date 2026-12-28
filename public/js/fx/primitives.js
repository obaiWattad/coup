/**
 * COUP Online — GPU-Composited FX Primitives & Geometry Helpers
 * Strictly transform/opacity animations, pointer-events: none, and reduced-motion aware.
 */
import { escapeHtml } from '../shared/roles.js';

let _calloutTimer = null;
let _calloutCleanupTimer = null;

function _getLayer() {
  return document.getElementById('fx-stage-layer');
}

function _schedule(fn, delay, schedule) {
  if (typeof schedule === 'function') {
    return schedule(fn, delay);
  }
  const id = setTimeout(fn, delay);
  if (Array.isArray(schedule)) {
    schedule.push(id);
  }
  return id;
}

export function isReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function getCenterRect() {
  return {
    left: window.innerWidth / 2 - 20,
    top: window.innerHeight / 2 - 20,
    width: 40,
    height: 40,
  };
}

export function getTreasuryRect() {
  const target =
    document.getElementById('btn-card-tracker') ||
    document.getElementById('deck-count-badge') ||
    document.getElementById('game-status-banner');
  if (target) {
    const r = target.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return r;
  }
  return { left: window.innerWidth / 2 - 20, top: 60, width: 40, height: 40 };
}

export function getPlayerRect(playerId, myPlayerId) {
  if (playerId) {
    const seat = document.querySelector(`[data-seat-player-id="${playerId}"]`);
    if (seat) {
      const r = seat.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return r;
    }
    if (playerId === myPlayerId) {
      const hand = document.querySelector('.my-hand-bar');
      if (hand) {
        const hr = hand.getBoundingClientRect();
        if (hr.width > 0 && hr.height > 0) return hr;
      }
    }
  }
  return getTreasuryRect();
}

export function centerOf(rect) {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

export function flyCoins(fromRect, toRect, count = 1, schedule) {
  if (isReducedMotion()) return;
  const layer = _getLayer();
  if (!layer || !fromRect || !toRect) return;
  const start = centerOf(fromRect);
  const end = centerOf(toRect);
  const n = Math.max(1, Math.min(3, count));
  for (let i = 0; i < n; i++) {
    const coin = document.createElement('div');
    coin.className = 'fx-coin-token';
    coin.textContent = '🪙';
    layer.appendChild(coin);
    const arcY = -44 - i * 16;
    const spreadX = (i - (n - 1) / 2) * 20;
    const anim = coin.animate(
      [
        {
          transform: `translate3d(${start.x - 18}px, ${start.y - 18}px, 0) scale(0.85) rotateY(0deg)`,
          opacity: 0,
        },
        {
          transform: `translate3d(${(start.x + end.x) / 2 + spreadX - 18}px, ${
            Math.min(start.y, end.y) + arcY - 18
          }px, 0) scale(1.28) rotateY(180deg)`,
          opacity: 1,
          offset: 0.45,
        },
        {
          transform: `translate3d(${end.x - 18}px, ${end.y - 18}px, 0) scale(0.8) rotateY(360deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 620,
        delay: i * 90,
        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
        fill: 'forwards',
      }
    );
    anim.onfinish = () => coin.remove();
  }
}

export function floatDelta(rect, text, tone = 'gold', schedule) {
  const layer = _getLayer();
  if (!layer || !rect) return;
  const c = centerOf(rect);
  const pill = document.createElement('div');
  pill.className = `fx-delta-pill tone-${tone}`;
  pill.textContent = text;
  layer.appendChild(pill);
  const dy = isReducedMotion() ? 0 : -52;
  const anim = pill.animate(
    [
      { transform: `translate3d(${c.x - 32}px, ${c.y - 20}px, 0) scale(0.9)`, opacity: 0 },
      {
        transform: `translate3d(${c.x - 32}px, ${c.y - 20 + dy * 0.45}px, 0) scale(1.1)`,
        opacity: 1,
        offset: 0.24,
      },
      { transform: `translate3d(${c.x - 32}px, ${c.y - 20 + dy}px, 0) scale(0.96)`, opacity: 0 },
    ],
    {
      duration: 1120,
      easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
      fill: 'forwards',
    }
  );
  anim.onfinish = () => pill.remove();
}

export function burstSparks(rect, color = '#fbbf24', count = 12, schedule) {
  if (isReducedMotion()) return;
  const layer = _getLayer();
  if (!layer || !rect) return;
  const c = centerOf(rect);
  for (let i = 0; i < count; i++) {
    const spark = document.createElement('div');
    spark.className = 'fx-spark';
    spark.style.background = color;
    spark.style.boxShadow = `0 0 10px ${color}`;
    layer.appendChild(spark);
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const dist = 70 + Math.random() * 115;
    const tx = Math.cos(angle) * dist;
    const ty = Math.sin(angle) * dist;
    const anim = spark.animate(
      [
        {
          transform: `translate3d(${c.x - 4}px, ${c.y - 4}px, 0) scale(1.15) rotate(${angle}rad)`,
          opacity: 1,
        },
        {
          transform: `translate3d(${c.x + tx - 4}px, ${c.y + ty - 4}px, 0) scale(0.45) rotate(${angle}rad)`,
          opacity: 0,
        },
      ],
      {
        duration: 460 + Math.random() * 220,
        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
        fill: 'forwards',
      }
    );
    anim.onfinish = () => spark.remove();
  }
}

export function launchActionTrail(fromRect, toRect, kind = 'assassinate', schedule) {
  if (isReducedMotion()) return;
  const layer = _getLayer();
  if (!layer || !fromRect || !toRect) return;
  const s = centerOf(fromRect);
  const e = centerOf(toRect);
  const dx = e.x - s.x;
  const dy = e.y - s.y;
  const dist = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;

  const beam = document.createElement('div');
  beam.className = `fx-trail-beam kind-${kind}`;
  beam.style.width = `${Math.max(40, dist)}px`;
  beam.style.transformOrigin = '0 50%';
  layer.appendChild(beam);

  const anim = beam.animate(
    [
      { transform: `translate3d(${s.x}px, ${s.y}px, 0) rotate(${angle}deg) scaleX(0.08)`, opacity: 0.95 },
      { transform: `translate3d(${s.x}px, ${s.y}px, 0) rotate(${angle}deg) scaleX(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate3d(${s.x}px, ${s.y}px, 0) rotate(${angle}deg) scaleX(1)`, opacity: 0 },
    ],
    {
      duration: kind === 'coup' ? 560 : 440,
      easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
      fill: 'forwards',
    }
  );
  anim.onfinish = () => beam.remove();

  if (kind === 'coup') {
    shakeTable(schedule);
  }
}

export function shakeTable(schedule) {
  if (isReducedMotion()) return;
  const table = document.querySelector('.clean-table-container');
  if (!table) return;
  table.classList.remove('fx-table-shake');
  void table.offsetWidth;
  table.classList.add('fx-table-shake');
  _schedule(() => table.classList.remove('fx-table-shake'), 380, schedule);
}

export function pulseTarget(playerId, myPlayerId, cls, schedule) {
  let node = playerId ? document.querySelector(`[data-seat-player-id="${playerId}"]`) : null;
  if (!node || getComputedStyle(node).display === 'none') {
    if (playerId === myPlayerId) node = document.querySelector('.my-hand-bar');
  }
  if (!node) return;
  node.classList.remove(cls);
  void node.offsetWidth;
  node.classList.add(cls);
  _schedule(() => node.classList.remove(cls), 650, schedule);
}

export function showCallout(badge, title, subtitle = '', tone = 'gold', setCalloutTimer) {
  const slot = document.getElementById('fx-callout-slot');
  if (!slot) return;
  if (_calloutTimer) {
    clearTimeout(_calloutTimer);
    _calloutTimer = null;
  }
  if (_calloutCleanupTimer) {
    clearTimeout(_calloutCleanupTimer);
    _calloutCleanupTimer = null;
  }

  slot.innerHTML = `
    <div class="fx-callout-card tone-${tone}">
      <span class="fx-callout-icon">${escapeHtml(badge)}</span>
      <div class="fx-callout-text">
        <div class="fx-callout-title">${escapeHtml(title)}</div>
        ${subtitle ? `<div class="fx-callout-sub">${escapeHtml(subtitle)}</div>` : ''}
      </div>
    </div>
  `;
  const card = slot.firstElementChild;
  requestAnimationFrame(() => {
    if (card) card.classList.add('is-visible');
  });

  const scheduleCallout = (fn, delay) => {
    if (typeof setCalloutTimer === 'function') {
      if (setCalloutTimer.length >= 2) {
        return setCalloutTimer(fn, delay);
      }
      const id = setTimeout(fn, delay);
      setCalloutTimer(id);
      return id;
    }
    const id = setTimeout(fn, delay);
    if (Array.isArray(setCalloutTimer)) {
      setCalloutTimer.push(id);
    }
    return id;
  };

  _calloutTimer = scheduleCallout(() => {
    _calloutTimer = null;
    if (card) card.classList.remove('is-visible');
    _calloutCleanupTimer = scheduleCallout(() => {
      _calloutCleanupTimer = null;
      if (slot.firstElementChild === card) slot.innerHTML = '';
    }, 220);
  }, 2200);
}

export function burstConfetti(schedule) {
  if (isReducedMotion()) return;
  const layer = _getLayer();
  if (!layer) return;
  const colors = ['#fbbf24', '#d946ef', '#38bdf8', '#10b981', '#ef4444', '#f8fafc'];
  const w = window.innerWidth;
  for (let i = 0; i < 72; i++) {
    const piece = document.createElement('div');
    piece.className = 'fx-confetti';
    piece.style.background = colors[i % colors.length];
    piece.style.left = `${Math.random() * 100}%`;
    layer.appendChild(piece);
    const drift = (Math.random() - 0.5) * Math.min(340, w * 0.58);
    const rot = (Math.random() - 0.5) * 900;
    const anim = piece.animate(
      [
        { transform: `translate3d(0, -18px, 0) rotate(0deg)`, opacity: 1 },
        {
          transform: `translate3d(${drift}px, ${window.innerHeight * 0.9}px, 0) rotate(${rot}deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 1500 + Math.random() * 1050,
        delay: Math.random() * 420,
        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
        fill: 'forwards',
      }
    );
    anim.onfinish = () => piece.remove();
  }
}

/**
 * COUP Online — Yu-Gi-Oh!-Style Center-Screen Cinematic Duel Stage Controller
 */
import { ROLE_META, getRoleCardSrc, escapeHtml } from '../shared/roles.js';
import {
  isReducedMotion,
  getCenterRect,
  burstSparks,
  shakeTable,
  showCallout,
} from './primitives.js';

export class DuelStageController {
  constructor({ onCallout } = {}) {
    this.duelTimer = null;
    this._timers = [];
    this._queue = [];
    this._playingDuel = false;
    this._onCallout = typeof onCallout === 'function' ? onCallout : showCallout;
    this.cinemaEnabled = true;
    try {
      if (typeof localStorage !== 'undefined' && localStorage.getItem('coup_fx') === '0') {
        this.cinemaEnabled = false;
      }
    } catch (e) {}
    this._preloaded = false;
    this._preloadImages();
  }

  _schedule(fn, delay) {
    const id = setTimeout(() => {
      this._timers = this._timers.filter((t) => t !== id);
      fn();
    }, delay);
    this._timers.push(id);
    return id;
  }

  _preloadImages() {
    if (this._preloaded || typeof Image === 'undefined') return;
    this._preloaded = true;
    const list = ['assets/cards/back.jpg'];
    for (const role of Object.keys(ROLE_META)) {
      const meta = ROLE_META[role];
      list.push((meta && meta.originalImg) || getRoleCardSrc(role, 'original'));
    }
    list.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }

  getCardImage(role, cardStyle = 'original') {
    if (!role || !ROLE_META[role]) return 'assets/cards/back.jpg';
    return getRoleCardSrc(role, cardStyle);
  }

  setCinemaEnabled(flag) {
    this.cinemaEnabled = Boolean(flag);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('coup_fx', this.cinemaEnabled ? '1' : '0');
      }
    } catch (e) {}
    if (!this.cinemaEnabled) {
      this.clear();
    }
  }

  clear() {
    if (this.duelTimer) {
      clearTimeout(this.duelTimer);
      this.duelTimer = null;
    }
    this._timers.forEach((t) => clearTimeout(t));
    this._timers = [];
    this._queue = [];
    this._playingDuel = false;
    const stage = document.getElementById('fx-duel-stage');
    if (stage) stage.innerHTML = '';
  }

  reset() {
    this.clear();
  }

  enqueueDuel(opts) {
    if (!this.cinemaEnabled) {
      this._onCallout(opts.icon || '⚡', opts.title || opts.eyebrow, opts.impact || '', opts.tone || 'gold');
      return;
    }
    if (this._queue.length >= 3) {
      this._queue.shift();
    }
    this._queue.push(opts);
    if (!this._playingDuel) {
      this._runNextDuel();
    }
  }

  _runNextDuel() {
    const stage = document.getElementById('fx-duel-stage');
    if (!stage || this._queue.length === 0) {
      this._playingDuel = false;
      return;
    }
    this._playingDuel = true;
    const opts = this._queue.shift();
    this.playDuelShowdown(opts, stage);

    const dur = opts.duration || 1350;
    this.duelTimer = setTimeout(() => {
      const arena = stage.querySelector('.duel-arena');
      const backdrop = stage.querySelector('.duel-backdrop');
      if (arena) arena.classList.add('is-exiting');
      if (backdrop) backdrop.classList.add('is-exiting');
      this._schedule(() => {
        stage.innerHTML = '';
        this._playingDuel = false;
        if (this._queue.length > 0) this._runNextDuel();
      }, 230);
    }, dur);
  }

  playDuelShowdown(opts, stage) {
    const {
      variant = 'summon',
      accent = '#fbbf24',
      role = null,
      cardStyle = 'original',
      icon = '⚡',
      eyebrow = '',
      actorName = '',
      actorColor = '#fbbf24',
      targetName = '',
      targetColor = '#f87171',
      arrow = '→',
      title = '',
      impact = '',
      stamp = '',
      stampTone = 'danger',
      sparks = 0,
    } = opts;

    const reduced = isReducedMotion();
    const roleMeta = role ? ROLE_META[role] : null;
    const cardInner = roleMeta
      ? `
        <div class="duel-card-frame" style="--duel-accent:${accent};">
          <img src="${this.getCardImage(role, cardStyle)}" alt="${escapeHtml(roleMeta.en)}" />
          <div class="duel-card-sheen"></div>
          <div class="duel-card-label">${roleMeta.icon} ${escapeHtml(opts.lang === 'ar' ? roleMeta.ar : roleMeta.en)}</div>
          ${variant === 'bluff' || variant === 'destroy' ? '<div class="duel-fracture-overlay"></div>' : ''}
        </div>
      `
      : `
        <div class="duel-emblem-card" style="--duel-accent:${accent};">
          <div class="duel-emblem-icon">${escapeHtml(icon)}</div>
          <div class="duel-emblem-title">${escapeHtml(title || eyebrow)}</div>
          <div class="duel-card-sheen"></div>
        </div>
      `;

    const orbitCards =
      variant === 'exchange'
        ? `
          <div class="duel-orbit-card left"><img src="assets/cards/back.jpg" alt="" /></div>
          <div class="duel-orbit-card right"><img src="assets/cards/back.jpg" alt="" /></div>
        `
        : '';

    const slashFx = variant === 'slash' ? '<div class="duel-slash-cut"></div>' : '';
    const shieldFx = variant === 'trap' ? '<div class="duel-shield-dome"></div>' : '';
    const extraRing =
      variant === 'coup' || variant === 'trap' || variant === 'victory'
        ? '<div class="duel-energy-ring ring-2"></div>'
        : '';
    const stampHtml = stamp
      ? `<div class="duel-verdict-stamp stamp-${stampTone}">${escapeHtml(stamp)}</div>`
      : '';

    const flowHtml = actorName
      ? `
        <div class="duel-flow-line">
          <span class="duel-player-chip"><span class="duel-dot" style="background:${actorColor};"></span>${escapeHtml(actorName)}</span>
          ${
            targetName
              ? `<span class="duel-flow-arrow">${escapeHtml(arrow)}</span><span class="duel-player-chip"><span class="duel-dot" style="background:${targetColor};"></span>${escapeHtml(targetName)}</span>`
              : ''
          }
        </div>
      `
      : `<div class="duel-flow-line">${escapeHtml(title)}</div>`;

    stage.innerHTML = `
      <div class="duel-backdrop" style="--duel-accent:${accent};"></div>
      <div class="duel-arena variant-${variant}" style="--duel-accent:${accent};">
        <div class="duel-energy-ring"></div>
        ${extraRing}
        ${shieldFx}
        <div class="duel-card-wrap">
          ${orbitCards}
          ${cardInner}
          ${slashFx}
          ${stampHtml}
        </div>
        <div class="duel-banner">
          ${eyebrow ? `<div class="duel-eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
          ${flowHtml}
          ${impact ? `<div class="duel-impact-pill">${escapeHtml(impact)}</div>` : ''}
        </div>
      </div>
    `;

    const scheduleFn = (fn, delay) => this._schedule(fn, delay);
    if (!reduced && sparks > 0) {
      this._schedule(() => burstSparks(getCenterRect(), accent, sparks, scheduleFn), 90);
    }
    if (!reduced && variant === 'coup') {
      shakeTable(scheduleFn);
    }
  }
}

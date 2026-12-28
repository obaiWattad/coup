/**
 * COUP Online — Yu-Gi-Oh!-Style Center-Screen Cinematic Card Showdown & FX Director
 * Strictly GPU-composited (transform/opacity), non-blocking (pointer-events: none),
 * and respectful of prefers-reduced-motion.
 */
(function (root) {
  const ROLE_LABELS = {
    duke: { ar: 'الدوق', en: 'Duke', icon: '👑', color: '#d946ef' },
    assassin: { ar: 'القاتل', en: 'Assassin', icon: '🗡️', color: '#ef4444' },
    captain: { ar: 'القبطان', en: 'Captain', icon: '⚓', color: '#38bdf8' },
    ambassador: { ar: 'السفير', en: 'Ambassador', icon: '🔄', color: '#a3e635' },
    contessa: { ar: 'الكونتيسا', en: 'Contessa', icon: '💎', color: '#fb7185' },
  };

  const ACTION_META = {
    income: { ar: 'دخل', en: 'Income', icon: '💰', role: null, accent: '#fbbf24' },
    foreign_aid: { ar: 'مساعدة خارجية', en: 'Foreign Aid', icon: '🤝', role: null, accent: '#fbbf24' },
    coup: { ar: 'انقلاب', en: 'COUP', icon: '⚡', role: null, accent: '#f59e0b' },
    tax: { ar: 'ضريبة الدوق', en: 'Tax', icon: '👑', role: 'duke', accent: '#d946ef' },
    assassinate: { ar: 'اغتيال', en: 'Assassinate', icon: '🗡️', role: 'assassin', accent: '#ef4444' },
    steal: { ar: 'سرقة', en: 'Steal', icon: '⚓', role: 'captain', accent: '#38bdf8' },
    exchange: { ar: 'تبديل بطاقات', en: 'Exchange', icon: '🔄', role: 'ambassador', accent: '#a3e635' },
  };

  const ESC = (v) =>
    String(v || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  class CoupFXEngine {
    constructor() {
      this.lastSeq = null;
      this.lastRoomCode = null;
      this.calloutTimer = null;
      this.duelTimer = null;
      this._timers = [];
      this._queue = [];
      this._playingDuel = false;
      this.cinemaEnabled = true;
      try {
        if (typeof localStorage !== 'undefined' && localStorage.getItem('coup_fx') === '0') {
          this.cinemaEnabled = false;
        }
      } catch (e) {}
      this._preloaded = false;
      this._preloadImages();
    }

    _preloadImages() {
      if (this._preloaded || typeof Image === 'undefined') return;
      this._preloaded = true;
      const list = [
        'assets/cards/back.jpg',
        'assets/cards/modern-duke.jpg',
        'assets/cards/modern-assassin.jpg',
        'assets/cards/modern-captain.jpg',
        'assets/cards/modern-ambassador.jpg',
        'assets/cards/modern-contessa.jpg',
      ];
      list.forEach((src) => {
        const img = new Image();
        img.src = src;
      });
    }

    setCinemaEnabled(flag) {
      this.cinemaEnabled = Boolean(flag);
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('coup_fx', this.cinemaEnabled ? '1' : '0');
        }
      } catch (e) {}
      if (!this.cinemaEnabled) {
        this._clearDuelStage();
      }
    }

    getCardImage(role, cardStyle = 'original') {
      if (!role || !ROLE_LABELS[role]) return 'assets/cards/back.jpg';
      return cardStyle === 'hd' ? `assets/cards/${role}.jpg` : `assets/cards/modern-${role}.jpg`;
    }

    _clearDuelStage() {
      if (this.duelTimer) {
        clearTimeout(this.duelTimer);
        this.duelTimer = null;
      }
      this._queue = [];
      this._playingDuel = false;
      const stage = document.getElementById('fx-duel-stage');
      if (stage) stage.innerHTML = '';
    }

    reset() {
      this.lastSeq = null;
      this.lastRoomCode = null;
      this._timers.forEach((t) => clearTimeout(t));
      this._timers = [];
      if (this.calloutTimer) {
        clearTimeout(this.calloutTimer);
        this.calloutTimer = null;
      }
      this._clearDuelStage();
      const slot = document.getElementById('fx-callout-slot');
      if (slot) slot.innerHTML = '';
      const layer = document.getElementById('fx-stage-layer');
      if (layer) layer.innerHTML = '';
    }

    _reducedMotion() {
      return (
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    }

    _getLayer() {
      return document.getElementById('fx-stage-layer');
    }

    getCenterRect() {
      return {
        left: window.innerWidth / 2 - 20,
        top: window.innerHeight / 2 - 20,
        width: 40,
        height: 40,
      };
    }

    getTreasuryRect() {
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

    getPlayerRect(playerId, myPlayerId) {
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
      return this.getTreasuryRect();
    }

    _centerOf(rect) {
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }

    flyCoins(fromRect, toRect, count = 1) {
      if (this._reducedMotion()) return;
      const layer = this._getLayer();
      if (!layer || !fromRect || !toRect) return;
      const start = this._centerOf(fromRect);
      const end = this._centerOf(toRect);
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

    floatDelta(rect, text, tone = 'gold') {
      const layer = this._getLayer();
      if (!layer || !rect) return;
      const c = this._centerOf(rect);
      const pill = document.createElement('div');
      pill.className = `fx-delta-pill tone-${tone}`;
      pill.textContent = text;
      layer.appendChild(pill);
      const dy = this._reducedMotion() ? 0 : -52;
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

    burstSparks(rect, color = '#fbbf24', count = 12) {
      if (this._reducedMotion()) return;
      const layer = this._getLayer();
      if (!layer || !rect) return;
      const c = this._centerOf(rect);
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

    launchActionTrail(fromRect, toRect, kind = 'assassinate') {
      if (this._reducedMotion()) return;
      const layer = this._getLayer();
      if (!layer || !fromRect || !toRect) return;
      const s = this._centerOf(fromRect);
      const e = this._centerOf(toRect);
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
        this.shakeTable();
      }
    }

    shakeTable() {
      if (this._reducedMotion()) return;
      const table = document.querySelector('.clean-table-container');
      if (!table) return;
      table.classList.remove('fx-table-shake');
      void table.offsetWidth;
      table.classList.add('fx-table-shake');
      setTimeout(() => table.classList.remove('fx-table-shake'), 380);
    }

    pulseTarget(playerId, myPlayerId, cls) {
      let node = playerId ? document.querySelector(`[data-seat-player-id="${playerId}"]`) : null;
      if (!node || getComputedStyle(node).display === 'none') {
        if (playerId === myPlayerId) node = document.querySelector('.my-hand-bar');
      }
      if (!node) return;
      node.classList.remove(cls);
      void node.offsetWidth;
      node.classList.add(cls);
      setTimeout(() => node.classList.remove(cls), 650);
    }

    showCallout(badge, title, subtitle = '', tone = 'gold') {
      const slot = document.getElementById('fx-callout-slot');
      if (!slot) return;
      if (this.calloutTimer) clearTimeout(this.calloutTimer);

      slot.innerHTML = `
        <div class="fx-callout-card tone-${tone}">
          <span class="fx-callout-icon">${ESC(badge)}</span>
          <div class="fx-callout-text">
            <div class="fx-callout-title">${ESC(title)}</div>
            ${subtitle ? `<div class="fx-callout-sub">${ESC(subtitle)}</div>` : ''}
          </div>
        </div>
      `;
      const card = slot.firstElementChild;
      requestAnimationFrame(() => {
        if (card) card.classList.add('is-visible');
      });

      this.calloutTimer = setTimeout(() => {
        if (card) card.classList.remove('is-visible');
        setTimeout(() => {
          if (slot.firstElementChild === card) slot.innerHTML = '';
        }, 220);
      }, 2200);
    }

    burstConfetti() {
      if (this._reducedMotion()) return;
      const layer = this._getLayer();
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

    enqueueDuel(opts) {
      if (!this.cinemaEnabled) {
        this.showCallout(opts.icon || '⚡', opts.title || opts.eyebrow, opts.impact || '', opts.tone || 'gold');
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
        setTimeout(() => {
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

      const reduced = this._reducedMotion();
      const roleMeta = role ? ROLE_LABELS[role] : null;
      const cardInner = roleMeta
        ? `
          <div class="duel-card-frame" style="--duel-accent:${accent};">
            <img src="${this.getCardImage(role, cardStyle)}" alt="${ESC(roleMeta.en)}" />
            <div class="duel-card-sheen"></div>
            <div class="duel-card-label">${roleMeta.icon} ${ESC(opts.lang === 'ar' ? roleMeta.ar : roleMeta.en)}</div>
            ${variant === 'bluff' || variant === 'destroy' ? '<div class="duel-fracture-overlay"></div>' : ''}
          </div>
        `
        : `
          <div class="duel-emblem-card" style="--duel-accent:${accent};">
            <div class="duel-emblem-icon">${ESC(icon)}</div>
            <div class="duel-emblem-title">${ESC(title || eyebrow)}</div>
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
        ? `<div class="duel-verdict-stamp stamp-${stampTone}">${ESC(stamp)}</div>`
        : '';

      const flowHtml = actorName
        ? `
          <div class="duel-flow-line">
            <span class="duel-player-chip"><span class="duel-dot" style="background:${actorColor};"></span>${ESC(actorName)}</span>
            ${
              targetName
                ? `<span class="duel-flow-arrow">${ESC(arrow)}</span><span class="duel-player-chip"><span class="duel-dot" style="background:${targetColor};"></span>${ESC(targetName)}</span>`
                : ''
            }
          </div>
        `
        : `<div class="duel-flow-line">${ESC(title)}</div>`;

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
            ${eyebrow ? `<div class="duel-eyebrow">${ESC(eyebrow)}</div>` : ''}
            ${flowHtml}
            ${impact ? `<div class="duel-impact-pill">${ESC(impact)}</div>` : ''}
          </div>
        </div>
      `;

      if (!reduced && sparks > 0) {
        setTimeout(() => this.burstSparks(this.getCenterRect(), accent, sparks), 90);
      }
      if (!reduced && variant === 'coup') {
        this.shakeTable();
      }
    }

    _player(state, id) {
      return (state.players || []).find((pl) => pl.id === id) || null;
    }

    _playerName(state, id) {
      const p = this._player(state, id);
      return p ? p.name : '';
    }

    _playerColor(state, id, fallback = '#fbbf24') {
      const p = this._player(state, id);
      return p && p.color ? p.color : fallback;
    }

    _roleLabel(role, lang) {
      const meta = ROLE_LABELS[role];
      if (!meta) return String(role || '').toUpperCase();
      return lang === 'ar' ? meta.ar : meta.en;
    }

    processState(state, { myPlayerId, lang = 'ar', soundEngine, cardStyle = 'original' } = {}) {
      if (!state) return;
      if (state.roomCode !== this.lastRoomCode) {
        this.reset();
        this.lastRoomCode = state.roomCode;
      }

      const events = state.recentEvents || [];
      if (this.lastSeq === null) {
        this.lastSeq = events.length ? events[events.length - 1].seq : 0;
        return;
      }

      const newEvents = events.filter((e) => e.seq > this.lastSeq);
      if (newEvents.length === 0) return;
      this.lastSeq = newEvents[newEvents.length - 1].seq;

      // Coalesce paired events (coin_spend+action_declared, challenge_bluff+coin_refund, income)
      const consumed = new Set();
      const pairedMeta = {};

      for (let i = 0; i < newEvents.length; i++) {
        const cur = newEvents[i];
        const next = newEvents[i + 1];
        if (!next) continue;

        if (
          cur.kind === 'coin_spend' &&
          next.kind === 'action_declared' &&
          cur.actorId === next.actorId &&
          cur.actionId === next.actionId
        ) {
          pairedMeta[next.seq] = { spendAmount: cur.amount };
        } else if (
          cur.kind === 'challenge_bluff' &&
          next.kind === 'coin_refund' &&
          cur.claimedId === next.actorId
        ) {
          pairedMeta[cur.seq] = { refundAmount: next.amount };
          consumed.add(next.seq);
          // Still fly refund coins immediately
          const treasury = this.getTreasuryRect();
          const actorRect = this.getPlayerRect(next.actorId, myPlayerId);
          this.flyCoins(treasury, actorRect, Math.min(3, next.amount || 3));
          this.floatDelta(actorRect, `+${next.amount} 🪙`, 'mint');
        }
      }

      newEvents.forEach((ev) => {
        if (consumed.has(ev.seq)) return;
        this._playEvent(ev, state, myPlayerId, lang, soundEngine, cardStyle, pairedMeta[ev.seq] || {});
      });
    }

    _playEvent(ev, state, myPlayerId, lang, sfx, cardStyle, meta = {}) {
      if (sfx && typeof sfx.playForEvent === 'function') {
        sfx.playForEvent(ev);
      }

      const ar = lang === 'ar';
      const arrow = ar ? '←' : '→';
      const treasury = this.getTreasuryRect();
      const actorRect = ev.actorId ? this.getPlayerRect(ev.actorId, myPlayerId) : null;
      const targetRect = ev.targetId ? this.getPlayerRect(ev.targetId, myPlayerId) : null;
      const actorName = this._playerName(state, ev.actorId);
      const targetName = this._playerName(state, ev.targetId);
      const actorColor = this._playerColor(state, ev.actorId, '#fbbf24');
      const targetColor = this._playerColor(state, ev.targetId, '#f87171');

      switch (ev.kind) {
        case 'match_start':
          this.enqueueDuel({
            variant: 'start',
            accent: '#fbbf24',
            icon: '⚔️',
            eyebrow: ar ? 'بدأت المواجهة!' : 'DUEL START!',
            title: ar ? 'انطلاق لعبة الانقلاب' : 'COUP MATCH BEGINS',
            impact: ar ? 'بطاقتان سريتان + عملتان لكل لاعب' : '2 secret cards & 2 coins each',
            sparks: 16,
            duration: 1200,
            lang,
            tone: 'gold',
          });
          break;

        case 'coin_gain':
          this.flyCoins(treasury, actorRect, Math.min(3, ev.amount || 1));
          this.floatDelta(actorRect, `+${ev.amount} 🪙`, 'gold');
          this.pulseTarget(ev.actorId, myPlayerId, 'fx-gold');
          break;

        case 'coin_spend':
          this.flyCoins(actorRect, treasury, Math.min(3, ev.amount || 1));
          this.floatDelta(actorRect, `-${ev.amount} 🪙`, 'danger');
          break;

        case 'coin_refund':
          this.flyCoins(treasury, actorRect, Math.min(3, ev.amount || 3));
          this.floatDelta(actorRect, `+${ev.amount} 🪙`, 'mint');
          this.pulseTarget(ev.actorId, myPlayerId, 'fx-truth');
          break;

        case 'coin_steal':
          this.flyCoins(targetRect, actorRect, Math.min(2, ev.amount || 1));
          if (ev.amount > 0) {
            this.floatDelta(actorRect, `+${ev.amount} 🪙`, 'cyan');
            this.floatDelta(targetRect, `-${ev.amount} 🪙`, 'danger');
          }
          this.pulseTarget(ev.actorId, myPlayerId, 'fx-gold');
          this.burstSparks(targetRect, '#38bdf8', 10);
          break;

        case 'action_declared': {
          const act = ACTION_META[ev.actionId] || { ar: ev.actionId, en: ev.actionId, icon: '⚡', role: null, accent: '#fbbf24' };
          if (ev.actionId === 'income') {
            this.showCallout('💰', ar ? `${actorName} أخذ دخل` : `${actorName} takes Income`, '+1 🪙', 'gold');
            return;
          }

          if (ev.actionId === 'coup') {
            if (actorRect && targetRect) this.launchActionTrail(actorRect, targetRect, 'coup');
            this.pulseTarget(ev.targetId, myPlayerId, 'fx-hit');
            this.enqueueDuel({
              variant: 'coup',
              accent: '#f59e0b',
              icon: '⚡',
              eyebrow: ar ? 'انقلاب حاسم!' : 'COUP STRIKE!',
              actorName,
              actorColor,
              targetName,
              targetColor,
              arrow,
              impact: ar ? 'دفع 7 عملات — لا يمكن الصد!' : '-7 Coins — Unblockable!',
              sparks: 18,
              duration: 1450,
              lang,
              tone: 'gold',
            });
          } else if (ev.actionId === 'assassinate') {
            if (actorRect && targetRect) this.launchActionTrail(actorRect, targetRect, 'assassinate');
            this.pulseTarget(ev.targetId, myPlayerId, 'fx-hit');
            this.enqueueDuel({
              variant: 'slash',
              accent: '#ef4444',
              role: 'assassin',
              cardStyle,
              eyebrow: ar ? '🗡️ استدعاء القاتل — اغتيال!' : '🗡️ ASSASSINATE!',
              actorName,
              actorColor,
              targetName,
              targetColor,
              arrow,
              impact: meta.spendAmount
                ? ar
                  ? `-${meta.spendAmount} 🪙 | هل لديك الكونتيسا؟`
                  : `-${meta.spendAmount} 🪙 | Counter with Contessa?`
                : ar
                ? 'هل لديك الكونتيسا؟'
                : 'Counter with Contessa?',
              sparks: 14,
              duration: 1380,
              lang,
              tone: 'danger',
            });
          } else if (ev.actionId === 'steal') {
            if (actorRect && targetRect) this.launchActionTrail(actorRect, targetRect, 'steal');
            this.enqueueDuel({
              variant: 'steal',
              accent: '#38bdf8',
              role: 'captain',
              cardStyle,
              eyebrow: ar ? '⚓ استدعاء القبطان — سرقة!' : '⚓ CAPTAIN — STEAL!',
              actorName,
              actorColor,
              targetName,
              targetColor,
              arrow,
              impact: ar ? 'محاولة سرقة 2 🪙' : 'Stealing up to 2 🪙',
              sparks: 10,
              duration: 1280,
              lang,
              tone: 'cyan',
            });
          } else if (ev.actionId === 'tax') {
            this.enqueueDuel({
              variant: 'summon',
              accent: '#d946ef',
              role: 'duke',
              cardStyle,
              eyebrow: ar ? '👑 استدعاء الدوق — ضريبة!' : '👑 DUKE — TAX!',
              actorName,
              actorColor,
              impact: ar ? 'جمع +3 عملات من الخزينة' : 'Collecting +3 coins',
              sparks: 10,
              duration: 1220,
              lang,
              tone: 'violet',
            });
          } else if (ev.actionId === 'exchange') {
            if (actorRect) this.launchActionTrail(actorRect, treasury, 'exchange');
            this.enqueueDuel({
              variant: 'exchange',
              accent: '#a3e635',
              role: 'ambassador',
              cardStyle,
              eyebrow: ar ? '🔄 استدعاء السفير — تبديل!' : '🔄 AMBASSADOR — EXCHANGE!',
              actorName,
              actorColor,
              impact: ar ? 'سحب وتبديل بطاقتين مع الكومة' : 'Swapping cards with Court Deck',
              sparks: 8,
              duration: 1240,
              lang,
              tone: 'mint',
            });
          } else if (ev.actionId === 'foreign_aid') {
            this.enqueueDuel({
              variant: 'summon',
              accent: '#fbbf24',
              icon: '🤝',
              eyebrow: ar ? 'مساعدة خارجية' : 'FOREIGN AID',
              actorName,
              actorColor,
              impact: ar ? '+2 🪙 (يمكن للدوق الصد)' : '+2 🪙 (Blockable by Duke)',
              duration: 1100,
              lang,
              tone: 'gold',
            });
          }
          break;
        }

        case 'block_declared': {
          this.pulseTarget(ev.actorId, myPlayerId, 'fx-shield');
          this.burstSparks(actorRect, '#a855f7', 12);
          this.enqueueDuel({
            variant: 'trap',
            accent: '#a855f7',
            role: ev.claimedRole,
            cardStyle,
            eyebrow: ar ? '🛡️ تفعيل بطاقة صد!' : '🛡️ COUNTER TRAP!',
            actorName,
            actorColor,
            targetName,
            targetColor,
            arrow,
            impact: ar
              ? `يدّعي ${this._roleLabel(ev.claimedRole, lang)} لإيقاف الهجوم`
              : `Blocks with ${this._roleLabel(ev.claimedRole, lang)}`,
            sparks: 12,
            duration: 1350,
            lang,
            tone: 'violet',
          });
          break;
        }

        case 'block_succeeded':
          this.pulseTarget(ev.actorId, myPlayerId, 'fx-shield');
          this.showCallout(
            '🛡️',
            ar ? 'نجح الصد!' : 'Block Succeeded!',
            ar ? `تم إيقاف حركة ${targetName}` : `${targetName}'s action stopped`,
            'violet'
          );
          break;

        case 'challenge_bluff': {
          const challengerName = this._playerName(state, ev.challengerId);
          const challengerColor = this._playerColor(state, ev.challengerId, '#10b981');
          const claimedName = this._playerName(state, ev.claimedId);
          const claimedColor = this._playerColor(state, ev.claimedId, '#ef4444');
          this.pulseTarget(ev.claimedId, myPlayerId, 'fx-hit');
          this.enqueueDuel({
            variant: 'bluff',
            accent: '#ef4444',
            role: ev.claimedRole,
            cardStyle,
            eyebrow: ar ? '🚨 تحدي ناجح!' : '🚨 CHALLENGE WON!',
            actorName: challengerName,
            actorColor: challengerColor,
            targetName: claimedName,
            targetColor: claimedColor,
            arrow,
            stamp: ar ? 'كذاب! ✕' : 'BLUFF! ✕',
            stampTone: 'danger',
            impact: meta.refundAmount
              ? ar
                ? `انكشفت الكذبة — أُعيدت ${meta.refundAmount} 🪙`
                : `Caught bluffing — ${meta.refundAmount} 🪙 refunded`
              : ar
              ? `لا يملك ${this._roleLabel(ev.claimedRole, lang)}!`
              : `Did not have ${this._roleLabel(ev.claimedRole, lang)}!`,
            sparks: 18,
            duration: 1550,
            lang,
            tone: 'danger',
          });
          break;
        }

        case 'challenge_truth': {
          const challengerName = this._playerName(state, ev.challengerId);
          const challengerColor = this._playerColor(state, ev.challengerId, '#ef4444');
          const claimedName = this._playerName(state, ev.claimedId);
          const claimedColor = this._playerColor(state, ev.claimedId, '#10b981');
          this.pulseTarget(ev.claimedId, myPlayerId, 'fx-truth');
          this.pulseTarget(ev.challengerId, myPlayerId, 'fx-hit');
          this.enqueueDuel({
            variant: 'truth',
            accent: '#10b981',
            role: ev.claimedRole,
            cardStyle,
            eyebrow: ar ? '✅ إثبات البطاقة!' : '✅ ROLE PROVEN!',
            actorName: claimedName,
            actorColor: claimedColor,
            targetName: challengerName,
            targetColor: challengerColor,
            arrow,
            stamp: ar ? 'صادق! ✓' : 'PROVEN! ✓',
            stampTone: 'truth',
            impact: ar
              ? `كان يملك ${this._roleLabel(ev.claimedRole, lang)} — خسر ${challengerName} التحدي!`
              : `Really had ${this._roleLabel(ev.claimedRole, lang)} — challenger loses a card!`,
            sparks: 14,
            duration: 1480,
            lang,
            tone: 'mint',
          });
          break;
        }

        case 'card_lost': {
          const pName = this._playerName(state, ev.playerId);
          const pColor = this._playerColor(state, ev.playerId, '#ef4444');
          const pRect = this.getPlayerRect(ev.playerId, myPlayerId);
          this.pulseTarget(ev.playerId, myPlayerId, 'fx-hit');
          this.floatDelta(pRect, `-${this._roleLabel(ev.role, lang)}`, 'danger');
          this.burstSparks(pRect, '#ef4444', 12);
          this.enqueueDuel({
            variant: 'destroy',
            accent: '#dc2626',
            role: ev.role,
            cardStyle,
            eyebrow: ar ? '💔 سقوط نفوذ' : '💔 INFLUENCE LOST',
            actorName: pName,
            actorColor: pColor,
            stamp: ar ? 'خاسرة' : 'OUT',
            stampTone: 'danger',
            impact: ar ? ev.reasonAr : ev.reasonEn,
            sparks: 14,
            duration: 1380,
            lang,
            tone: 'danger',
          });
          break;
        }

        case 'player_eliminated': {
          const pName = this._playerName(state, ev.playerId);
          const pColor = this._playerColor(state, ev.playerId, '#94a3b8');
          this.pulseTarget(ev.playerId, myPlayerId, 'fx-eliminated');
          this.enqueueDuel({
            variant: 'eliminated',
            accent: '#ef4444',
            icon: '💀',
            eyebrow: ar ? 'إقصاء من القصر' : 'EXILED',
            actorName: pName,
            actorColor: pColor,
            impact: ar ? 'خسر جميع بطاقاته!' : 'Lost all influences!',
            sparks: 14,
            duration: 1300,
            lang,
            tone: 'danger',
          });
          break;
        }

        case 'victory': {
          const wName = this._playerName(state, ev.winnerId);
          const wColor = this._playerColor(state, ev.winnerId, '#fbbf24');
          this.burstConfetti();
          this.enqueueDuel({
            variant: 'victory',
            accent: '#fbbf24',
            icon: '👑',
            eyebrow: ar ? '🏆 بطل الانقلاب' : '🏆 COUP CHAMPION',
            actorName: wName,
            actorColor: wColor,
            impact: ar ? 'الناجي الأخير في الساحة!' : 'Last player standing!',
            sparks: 22,
            duration: 1900,
            lang,
            tone: 'gold',
          });
          break;
        }

        default:
          break;
      }
    }
  }

  root.CoupFXEngine = new CoupFXEngine();
})(typeof self !== 'undefined' ? self : this);

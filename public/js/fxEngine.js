/**
 * COUP Online — GPU-Only Visual FX & Theatrical Event Director
 * Uses transform/opacity WAAPI animations and respects prefers-reduced-motion.
 */
(function (root) {
  const ROLE_LABELS = {
    duke: { ar: 'الدوق', en: 'Duke', icon: '👑', color: '#d946ef' },
    assassin: { ar: 'القاتل', en: 'Assassin', icon: '🗡️', color: '#94a3b8' },
    captain: { ar: 'القبطان', en: 'Captain', icon: '⚓', color: '#38bdf8' },
    ambassador: { ar: 'السفير', en: 'Ambassador', icon: '🔄', color: '#a3e635' },
    contessa: { ar: 'الكونتيسا', en: 'Contessa', icon: '💎', color: '#ef4444' },
  };

  class CoupFXEngine {
    constructor() {
      this.lastSeq = null;
      this.lastRoomCode = null;
      this.calloutTimer = null;
      this._timers = [];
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

    getTreasuryRect() {
      const target =
        document.getElementById('btn-card-tracker') ||
        document.getElementById('deck-count-badge') ||
        document.getElementById('game-status-banner');
      if (target) {
        const r = target.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return r;
      }
      return {
        left: window.innerWidth / 2 - 20,
        top: 60,
        width: 40,
        height: 40,
      };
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
        const arcY = -36 - i * 14;
        const spreadX = (i - (n - 1) / 2) * 16;
        const anim = coin.animate(
          [
            { transform: `translate3d(${start.x - 14}px, ${start.y - 14}px, 0) scale(0.85)`, opacity: 0 },
            {
              transform: `translate3d(${(start.x + end.x) / 2 + spreadX - 14}px, ${
                Math.min(start.y, end.y) + arcY - 14
              }px, 0) scale(1.15)`,
              opacity: 1,
              offset: 0.45,
            },
            { transform: `translate3d(${end.x - 14}px, ${end.y - 14}px, 0) scale(0.75)`, opacity: 0 },
          ],
          {
            duration: 560,
            delay: i * 85,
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
      const dy = this._reducedMotion() ? 0 : -46;
      const anim = pill.animate(
        [
          { transform: `translate3d(${c.x - 28}px, ${c.y - 18}px, 0) scale(0.9)`, opacity: 0 },
          { transform: `translate3d(${c.x - 28}px, ${c.y - 18 + dy * 0.45}px, 0) scale(1.06)`, opacity: 1, offset: 0.25 },
          { transform: `translate3d(${c.x - 28}px, ${c.y - 18 + dy}px, 0) scale(0.98)`, opacity: 0 },
        ],
        {
          duration: 1050,
          easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
          fill: 'forwards',
        }
      );
      anim.onfinish = () => pill.remove();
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
          duration: kind === 'coup' ? 540 : 420,
          easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
          fill: 'forwards',
        }
      );
      anim.onfinish = () => beam.remove();

      if (kind === 'coup') {
        const table = document.querySelector('.clean-table-container');
        if (table) {
          table.classList.remove('fx-table-shake');
          void table.offsetWidth;
          table.classList.add('fx-table-shake');
          setTimeout(() => table.classList.remove('fx-table-shake'), 380);
        }
      }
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

      const safe = (v) =>
        String(v || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');

      slot.innerHTML = `
        <div class="fx-callout-card tone-${tone}">
          <span class="fx-callout-icon">${safe(badge)}</span>
          <div class="fx-callout-text">
            <div class="fx-callout-title">${safe(title)}</div>
            ${subtitle ? `<div class="fx-callout-sub">${safe(subtitle)}</div>` : ''}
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
      }, 2350);
    }

    burstConfetti() {
      if (this._reducedMotion()) return;
      const layer = this._getLayer();
      if (!layer) return;
      const colors = ['#fbbf24', '#d946ef', '#38bdf8', '#10b981', '#ef4444', '#f8fafc'];
      const w = window.innerWidth;
      for (let i = 0; i < 40; i++) {
        const piece = document.createElement('div');
        piece.className = 'fx-confetti';
        piece.style.background = colors[i % colors.length];
        piece.style.left = `${Math.random() * 100}%`;
        layer.appendChild(piece);
        const drift = (Math.random() - 0.5) * Math.min(260, w * 0.45);
        const rot = (Math.random() - 0.5) * 720;
        const anim = piece.animate(
          [
            { transform: `translate3d(0, -16px, 0) rotate(0deg)`, opacity: 1 },
            { transform: `translate3d(${drift}px, ${window.innerHeight * 0.85}px, 0) rotate(${rot}deg)`, opacity: 0 },
          ],
          {
            duration: 1400 + Math.random() * 900,
            delay: Math.random() * 350,
            easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
            fill: 'forwards',
          }
        );
        anim.onfinish = () => piece.remove();
      }
    }

    _playerName(state, id) {
      const p = (state.players || []).find((pl) => pl.id === id);
      return p ? p.name : '';
    }

    _roleLabel(role, lang) {
      const meta = ROLE_LABELS[role];
      if (!meta) return String(role || '').toUpperCase();
      return lang === 'ar' ? meta.ar : meta.en;
    }

    processState(state, { myPlayerId, lang = 'ar', soundEngine } = {}) {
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

      newEvents.slice(-4).forEach((ev, idx) => {
        const delay = Math.min(idx * 220, 440);
        const t = setTimeout(() => {
          this._playEvent(ev, state, myPlayerId, lang, soundEngine);
        }, delay);
        this._timers.push(t);
      });
    }

    _playEvent(ev, state, myPlayerId, lang, sfx) {
      if (sfx && typeof sfx.playForEvent === 'function') {
        sfx.playForEvent(ev);
      }

      const treasury = this.getTreasuryRect();
      const actorRect = ev.actorId ? this.getPlayerRect(ev.actorId, myPlayerId) : null;
      const targetRect = ev.targetId ? this.getPlayerRect(ev.targetId, myPlayerId) : null;
      const actorName = this._playerName(state, ev.actorId);
      const targetName = this._playerName(state, ev.targetId);

      switch (ev.kind) {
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
          break;
        case 'action_declared':
          if (ev.actionId === 'coup' && actorRect && targetRect) {
            this.launchActionTrail(actorRect, targetRect, 'coup');
            this.pulseTarget(ev.targetId, myPlayerId, 'fx-hit');
            this.showCallout(
              '⚡',
              lang === 'ar' ? `انقلاب ضد ${targetName}!` : `COUP on ${targetName}!`,
              lang === 'ar' ? `${actorName} دفع 7 عملات` : `${actorName} paid 7 coins`,
              'gold'
            );
          } else if (ev.actionId === 'assassinate' && actorRect && targetRect) {
            this.launchActionTrail(actorRect, targetRect, 'assassinate');
            this.pulseTarget(ev.targetId, myPlayerId, 'fx-hit');
          } else if (ev.actionId === 'steal' && actorRect && targetRect) {
            this.launchActionTrail(actorRect, targetRect, 'steal');
          } else if (ev.actionId === 'exchange' && actorRect) {
            this.launchActionTrail(actorRect, treasury, 'exchange');
          }
          break;
        case 'block_declared':
          this.pulseTarget(ev.actorId, myPlayerId, 'fx-shield');
          this.showCallout(
            '🛡️',
            lang === 'ar'
              ? `${actorName} يصد بـ ${this._roleLabel(ev.claimedRole, lang)}`
              : `${actorName} blocks with ${this._roleLabel(ev.claimedRole, lang)}`,
            lang === 'ar' ? `ضد حركة ${targetName}` : `Countering ${targetName}`,
            'violet'
          );
          break;
        case 'block_succeeded':
          this.pulseTarget(ev.actorId, myPlayerId, 'fx-shield');
          this.showCallout(
            '🛡️',
            lang === 'ar' ? `نجح الصد!` : `Block Succeeded!`,
            lang === 'ar' ? `تم إيقاف حركة ${targetName}` : `${targetName}'s action was stopped`,
            'violet'
          );
          break;
        case 'challenge_bluff': {
          const challengerName = this._playerName(state, ev.challengerId);
          const claimedName = this._playerName(state, ev.claimedId);
          this.pulseTarget(ev.claimedId, myPlayerId, 'fx-hit');
          this.showCallout(
            '🚨',
            lang === 'ar' ? `كُشفت الكذبة!` : `BLUFF CAUGHT!`,
            lang === 'ar'
              ? `${challengerName} كشف ${claimedName} (${this._roleLabel(ev.claimedRole, lang)})`
              : `${challengerName} caught ${claimedName} bluffing ${this._roleLabel(ev.claimedRole, lang)}`,
            'danger'
          );
          break;
        }
        case 'challenge_truth': {
          const challengerName = this._playerName(state, ev.challengerId);
          const claimedName = this._playerName(state, ev.claimedId);
          this.pulseTarget(ev.claimedId, myPlayerId, 'fx-truth');
          this.pulseTarget(ev.challengerId, myPlayerId, 'fx-hit');
          this.showCallout(
            '✅',
            lang === 'ar' ? `${claimedName} كان صادقاً!` : `${claimedName} told the TRUTH!`,
            lang === 'ar'
              ? `خسر ${challengerName} التحدي`
              : `${challengerName} lost the challenge`,
            'mint'
          );
          break;
        }
        case 'card_lost': {
          const pName = this._playerName(state, ev.playerId);
          const pRect = this.getPlayerRect(ev.playerId, myPlayerId);
          this.pulseTarget(ev.playerId, myPlayerId, 'fx-hit');
          this.floatDelta(pRect, `-${this._roleLabel(ev.role, lang)}`, 'danger');
          this.showCallout(
            '💔',
            lang === 'ar'
              ? `${pName} خسر ${this._roleLabel(ev.role, lang)}`
              : `${pName} lost ${this._roleLabel(ev.role, lang)}`,
            lang === 'ar' ? ev.reasonAr : ev.reasonEn,
            'danger'
          );
          break;
        }
        case 'player_eliminated': {
          const pName = this._playerName(state, ev.playerId);
          this.pulseTarget(ev.playerId, myPlayerId, 'fx-eliminated');
          this.showCallout(
            '💀',
            lang === 'ar' ? `خرج ${pName} من اللعبة!` : `${pName} was eliminated!`,
            '',
            'danger'
          );
          break;
        }
        case 'victory': {
          const wName = this._playerName(state, ev.winnerId);
          this.burstConfetti();
          this.showCallout(
            '👑',
            lang === 'ar' ? `فاز ${wName} بالانقلاب!` : `${wName} wins the Coup!`,
            '',
            'gold'
          );
          break;
        }
        default:
          break;
      }
    }
  }

  root.CoupFXEngine = new CoupFXEngine();
})(typeof self !== 'undefined' ? self : this);

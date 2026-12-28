/**
 * COUP Online — FX Director
 * Coordinates state-event diffs with GPU primitives, callouts, and Yu-Gi-Oh! duel showdowns.
 */
import { ROLE_META, ACTION_META, ROYAL_DECREES, roleLabel, getRoleCardSrc } from '../shared/roles.js';
import {
  getCenterRect,
  getTreasuryRect,
  getPlayerRect,
  flyCoins,
  floatDelta,
  burstSparks,
  launchActionTrail,
  shakeTable,
  pulseTarget,
  showCallout as primitiveShowCallout,
  burstConfetti as primitiveBurstConfetti,
} from './primitives.js';
import { DuelStageController } from './duelStage.js';

export class CoupFXEngine {
  constructor() {
    this.lastSeq = null;
    this.lastRoomCode = null;
    this.calloutTimer = null;
    this._timers = [];
    this.duelStage = new DuelStageController({
      onCallout: (badge, title, subtitle, tone) => this.showCallout(badge, title, subtitle, tone),
    });
  }

  get cinemaEnabled() {
    return this.duelStage.cinemaEnabled;
  }

  set cinemaEnabled(flag) {
    this.duelStage.cinemaEnabled = Boolean(flag);
  }

  _schedule(fn, delay) {
    const id = setTimeout(() => {
      this._timers = this._timers.filter((t) => t !== id);
      fn();
    }, delay);
    this._timers.push(id);
    return id;
  }

  setCinemaEnabled(flag) {
    this.duelStage.setCinemaEnabled(flag);
  }

  getCardImage(role, cardStyle = 'original') {
    if (!role || !ROLE_META[role]) return 'assets/cards/back.jpg';
    return getRoleCardSrc(role, cardStyle);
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
    this.duelStage.reset();
    const slot = document.getElementById('fx-callout-slot');
    if (slot) slot.innerHTML = '';
    const layer = document.getElementById('fx-stage-layer');
    if (layer) layer.innerHTML = '';
  }

  getCenterRect() {
    return getCenterRect();
  }

  getTreasuryRect() {
    return getTreasuryRect();
  }

  getPlayerRect(playerId, myPlayerId) {
    return getPlayerRect(playerId, myPlayerId);
  }

  flyCoins(fromRect, toRect, count = 1) {
    flyCoins(fromRect, toRect, count, (fn, delay) => this._schedule(fn, delay));
  }

  floatDelta(rect, text, tone = 'gold') {
    floatDelta(rect, text, tone, (fn, delay) => this._schedule(fn, delay));
  }

  burstSparks(rect, color = '#fbbf24', count = 12) {
    burstSparks(rect, color, count, (fn, delay) => this._schedule(fn, delay));
  }

  launchActionTrail(fromRect, toRect, kind = 'assassinate') {
    launchActionTrail(fromRect, toRect, kind, (fn, delay) => this._schedule(fn, delay));
  }

  shakeTable() {
    shakeTable((fn, delay) => this._schedule(fn, delay));
  }

  pulseTarget(playerId, myPlayerId, cls) {
    pulseTarget(playerId, myPlayerId, cls, (fn, delay) => this._schedule(fn, delay));
  }

  showCallout(badge, title, subtitle = '', tone = 'gold') {
    if (this.calloutTimer) {
      clearTimeout(this.calloutTimer);
      this.calloutTimer = null;
    }
    primitiveShowCallout(badge, title, subtitle, tone, (fn, delay) => {
      const id = this._schedule(fn, delay);
      if (delay >= 2000) this.calloutTimer = id;
      return id;
    });
  }

  burstConfetti() {
    primitiveBurstConfetti((fn, delay) => this._schedule(fn, delay));
  }

  enqueueDuel(opts) {
    this.duelStage.enqueueDuel(opts);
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
    return roleLabel(role, lang);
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
            accent: act.accent || '#f59e0b',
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
          this.burstSparks(this.getCenterRect(), act.accent || '#ef4444', 14);
        } else if (ev.actionId === 'steal') {
          if (actorRect && targetRect) this.launchActionTrail(actorRect, targetRect, 'steal');
          this.burstSparks(this.getCenterRect(), act.accent || '#38bdf8', 10);
        } else if (ev.actionId === 'tax') {
          this.burstSparks(this.getCenterRect(), act.accent || '#d946ef', 10);
        } else if (ev.actionId === 'exchange') {
          if (actorRect) this.launchActionTrail(actorRect, treasury, 'exchange');
          this.burstSparks(this.getCenterRect(), act.accent || '#a3e635', 8);
        } else if (ev.actionId === 'examine') {
          if (actorRect && targetRect) this.launchActionTrail(actorRect, targetRect, 'steal');
          this.pulseTarget(ev.targetId, myPlayerId, 'fx-shield');
          this.enqueueDuel({
            variant: 'summon',
            accent: '#14b8a6',
            role: 'inquisitor',
            cardStyle,
            eyebrow: ar ? '👁️ فحص سري!' : '👁️ Examine!',
            actorName,
            actorColor,
            targetName,
            targetColor,
            arrow,
            impact: ar ? `يفحص بطاقة من ${targetName}` : `Inspecting ${targetName}'s card`,
            sparks: 12,
            duration: 1350,
            lang,
            tone: 'cyan',
          });
        } else if (ev.actionId === 'foreign_aid') {
          this.burstSparks(this.getCenterRect(), act.accent || '#fbbf24', 8);
        }
        break;
      }

      case 'royal_decree': {
        const decreeMeta = ROYAL_DECREES[ev.decreeId];
        if (decreeMeta) {
          this.showCallout(
            decreeMeta.icon,
            ar ? `مرسوم: ${decreeMeta.ar}` : `Decree: ${decreeMeta.en}`,
            ar ? decreeMeta.descAr : decreeMeta.descEn,
            'gold'
          );
          this.burstSparks(this.getCenterRect(), decreeMeta.color || '#fbbf24', 18);
        }
        if (sfx && typeof sfx.playForEvent !== 'function') {
          sfx.royalDecree?.();
        }
        break;
      }

      case 'examine_resolved': {
        this.showCallout(
          '👁️',
          actorName,
          ev.forcedSwap
            ? ar
              ? `أجبر ${targetName} على تبديل بطاقته!`
              : `Forced ${targetName} to swap!`
            : ar
            ? `سمح لـ ${targetName} بإبقاء بطاقته`
            : `Let ${targetName} keep the card`,
          'cyan'
        );
        break;
      }

      case 'faction_converted': {
        const subjectId = ev.targetId || ev.playerId || ev.actorId;
        const subjectName = this._playerName(state, subjectId);
        const subjectRect = subjectId ? this.getPlayerRect(subjectId, myPlayerId) : null;
        const faction = ev.newFaction || ev.faction || 'loyalist';
        const isLoyalist = faction === 'loyalist';
        const icon = isLoyalist ? '🛡️' : '🔥';
        const factionLabel = isLoyalist
          ? (ar ? 'الموالون' : 'Loyalist')
          : (ar ? 'الإصلاحيون' : 'Reformist');
        this.pulseTarget(subjectId, myPlayerId, 'fx-shield');
        this.burstSparks(subjectRect || this.getCenterRect(), isLoyalist ? '#3b82f6' : '#f97316', 12);
        this.showCallout(icon, subjectName, `${icon} ${factionLabel}`, isLoyalist ? 'cyan' : 'gold');
        if (sfx && typeof sfx.playForEvent !== 'function') {
          sfx.factionConvert?.();
        }
        break;
      }

      case 'treasury_embezzled': {
        const amount = Number(ev.amount || 0);
        this.flyCoins(treasury, actorRect, Math.min(5, Math.max(1, amount)));
        if (amount > 0) {
          this.floatDelta(actorRect, `+${amount} 🪙`, 'gold');
        }
        this.pulseTarget(ev.actorId, myPlayerId, 'fx-gold');
        this.burstSparks(actorRect || this.getCenterRect(), '#fbbf24', 18);
        this.showCallout(
          '🏛️',
          actorName,
          ar ? `🏛️ +${amount} 🪙 من الخزانة` : `🏛️ +${amount} 🪙 Embezzled`,
          'gold'
        );
        if (sfx && typeof sfx.playForEvent !== 'function') {
          sfx.embezzle?.();
        }
        break;
      }

      case 'block_declared': {
        this.pulseTarget(ev.actorId, myPlayerId, 'fx-shield');
        this.burstSparks(actorRect, '#a855f7', 12);
        this.burstSparks(this.getCenterRect(), '#a855f7', 12);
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

export const fxEngine = new CoupFXEngine();
export default fxEngine;

import { soundEngine } from '../audio/soundEngine.js';
import { fxEngine } from '../fx/fxDirector.js';
import {
  store,
  el,
  triggerHaptic,
  copyTextToClipboard,
  sanitizeRoomCode,
  showHomeError,
  showReactionToast,
  shareGameUrl,
  updateHomeTabUI,
  updateSoundLabel,
  updateFxModeLabel,
} from './store.js';
import { openCardInspector, updateCardStyleLabel, updatePeekButtonUI } from './cards.js';

export function initBindings(actions = {}) {
  const params = new URLSearchParams(window.location.search);
  const urlRoom = params.get('room');
  const pathRoomMatch = window.location.pathname.match(/\/room\/([A-Za-z0-9]+)/i);
  const cleanUrlRoom = sanitizeRoomCode(urlRoom || (pathRoomMatch ? pathRoomMatch[1] : ''));

  if (cleanUrlRoom) {
    store.activeTab = 'join';
    const roomInput = el('input-room-code');
    if (roomInput) roomInput.value = cleanUrlRoom;
  } else if (window.location.pathname.includes('/join')) {
    store.activeTab = 'join';
  } else if (window.location.pathname.includes('/create')) {
    store.activeTab = 'create';
  }

  const nameInput = el('input-player-name');
  if (store.myPlayerName && nameInput) {
    nameInput.value = store.myPlayerName;
  }

  actions.applyLanguage?.();

  if (cleanUrlRoom) {
    const subTitle = el('home-sub-title');
    if (subTitle) {
      subTitle.textContent =
        store.lang === 'ar'
          ? `تمت دعوتك للغرفة ${cleanUrlRoom} — اكتب اسمك واضغط انضمام!`
          : `You were invited to room ${cleanUrlRoom} — enter your name to join!`;
    }
    setTimeout(() => {
      el('input-player-name')?.focus();
    }, 100);
  }

  // Strip spaces, dashes, or WhatsApp RTL invisible characters automatically
  el('input-room-code')?.addEventListener('input', (e) => {
    const cleaned = sanitizeRoomCode(e.target.value);
    if (e.target.value !== cleaned) e.target.value = cleaned;
  });

  // Settings Dropdown Toggle
  el('btn-toggle-settings')?.addEventListener('click', (e) => {
    e.stopPropagation();
    el('settings-menu')?.classList.toggle('open');
  });

  // Emoji Popover Toggle
  el('btn-toggle-emojis')?.addEventListener('click', (e) => {
    e.stopPropagation();
    el('emoji-popover')?.classList.toggle('open');
  });

  // Card Tracker Popover Toggle
  const trackerBtn = el('btn-card-tracker');
  if (trackerBtn) {
    trackerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const pop = el('card-tracker-popover');
      if (pop) {
        const isOpen = pop.classList.toggle('open');
        store.trackerOpen = isOpen;
      }
    });
  }

  document.addEventListener('click', () => {
    el('settings-menu')?.classList.remove('open');
    el('emoji-popover')?.classList.remove('open');
    const tp = el('card-tracker-popover');
    if (tp) {
      tp.classList.remove('open');
      store.trackerOpen = false;
    }
  });

  el('card-tracker-popover')?.addEventListener('click', (e) => e.stopPropagation());
  el('settings-menu')?.addEventListener('click', (e) => e.stopPropagation());

  // Keyboard shortcuts: Esc closes overlays/target mode, Space passes reaction
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
      el('settings-menu')?.classList.remove('open');
      el('emoji-popover')?.classList.remove('open');
      const tp = el('card-tracker-popover');
      if (tp) {
        tp.classList.remove('open');
        store.trackerOpen = false;
      }
      if (store.selectedAction) {
        store.selectedAction = null;
        actions.rerender?.();
      }
    } else if (e.key === ' ' && store.roomState) {
      const passBtn = el('btn-pass-reaction') || el('btn-accept-block');
      if (passBtn && !passBtn.disabled) {
        e.preventDefault();
        passBtn.click();
      }
    }
  });

  // Language Switch
  el('btn-toggle-lang')?.addEventListener('click', () => {
    store.lang = store.lang === 'ar' ? 'en' : 'ar';
    try {
      localStorage.setItem('coup_lang', store.lang);
    } catch (e) {}
    actions.applyLanguage?.();
  });

  // Card Style Switch
  el('btn-toggle-card-style')?.addEventListener('click', () => {
    store.cardStyle = store.cardStyle === 'original' ? 'hd' : 'original';
    try {
      localStorage.setItem('coup_card_style', store.cardStyle);
    } catch (e) {}
    updateCardStyleLabel();
    actions.rerender?.();
  });

  // Card Privacy Peek Toggle
  el('btn-toggle-peek')?.addEventListener('click', () => {
    store.peekActive = !store.peekActive;
    triggerHaptic(8);
    updatePeekButtonUI();
    if (store.roomState && store.roomState.state !== 'LOBBY') {
      actions.rerender?.();
    }
  });

  // Clickable Latest Log Ticker opens full Event Log
  const logTicker = el('latest-log-ticker');
  if (logTicker) {
    logTicker.addEventListener('click', () => el('modal-log')?.classList.add('open'));
    logTicker.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el('modal-log')?.classList.add('open');
      }
    });
  }

  // Enter-key submit on Home inputs
  ['input-player-name', 'input-room-code'].forEach((id) => {
    const inp = el(id);
    if (inp) {
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          inp.blur();
          el('btn-submit-room')?.click();
        }
      });
    }
  });

  // Sound Toggle (persisted)
  el('btn-toggle-sound')?.addEventListener('click', () => {
    const next = !soundEngine.enabled;
    if (typeof soundEngine.setEnabled === 'function') soundEngine.setEnabled(next);
    else soundEngine.enabled = next;
    store.soundEnabled = next;
    try {
      localStorage.setItem('coup_sound', next ? '1' : '0');
    } catch (e) {}
    updateSoundLabel();
    if (next) soundEngine.coin();
  });

  // Cinematic Duel FX Toggle (persisted)
  el('btn-toggle-fx')?.addEventListener('click', () => {
    if (!fxEngine) return;
    const next = !fxEngine.cinemaEnabled;
    fxEngine.setCinemaEnabled(next);
    store.fxEnabled = next;
    updateFxModeLabel();
    if (next) {
      fxEngine.enqueueDuel({
        variant: 'summon',
        accent: '#d946ef',
        role: 'duke',
        cardStyle: store.cardStyle,
        eyebrow: store.lang === 'ar' ? '🎬 العرض السينمائي مفعّل!' : '🎬 Cinematic FX ON!',
        actorName: store.myPlayerName || (store.lang === 'ar' ? 'أنت' : 'You'),
        actorColor: '#d946ef',
        impact: store.lang === 'ar' ? 'ستظهر البطاقات والتأثيرات هنا!' : 'Cards & impacts appear here!',
        sparks: 10,
        duration: 1150,
        lang: store.lang,
        tone: 'violet',
      });
    }
  });

  // Modals
  el('btn-open-rules')?.addEventListener('click', () => el('modal-rules')?.classList.add('open'));
  el('btn-open-cheatsheet')?.addEventListener('click', () =>
    el('modal-cheatsheet')?.classList.add('open')
  );
  el('btn-open-log')?.addEventListener('click', () => el('modal-log')?.classList.add('open'));
  el('btn-open-credits')?.addEventListener('click', () => {
    el('settings-menu')?.classList.remove('open');
    el('modal-credits')?.classList.add('open');
  });

  el('btn-share-game')?.addEventListener('click', () => {
    el('settings-menu')?.classList.remove('open');
    const code = store.roomState ? store.roomState.roomCode : null;
    const isHost = Boolean(store.roomState && store.roomState.hostId === store.myPlayerId);
    shareGameUrl(code, isHost);
  });
  el('btn-home-share')?.addEventListener('click', () => shareGameUrl(null, false));

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      el(btn.getAttribute('data-close-modal'))?.classList.remove('open');
    });
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.remove('open');
    });
  });

  // Clicking fan cards opens Card Inspector for that specific card
  document.querySelectorAll('#hero-card-fan .fan-card').forEach((fc) => {
    fc.addEventListener('click', () => openCardInspector(fc.getAttribute('data-role')));
  });

  // Home Tabs
  el('tab-create')?.addEventListener('click', () => {
    store.activeTab = 'create';
    updateHomeTabUI();
  });
  el('tab-join')?.addEventListener('click', () => {
    store.activeTab = 'join';
    updateHomeTabUI();
  });

  // Create / Join Submit
  el('btn-submit-room')?.addEventListener('click', () => {
    soundEngine.init();
    const rawName = el('input-player-name')?.value.trim();
    const nameVal = rawName || (store.lang === 'ar' ? 'أبي (Obai)' : 'Obai');
    store.myPlayerName = nameVal;
    try {
      localStorage.setItem('coup_player_name', nameVal);
    } catch (e) {}

    if (store.activeTab === 'create') {
      actions.createRoom?.(nameVal, false);
    } else {
      const codeInput = el('input-room-code');
      const codeVal = sanitizeRoomCode(codeInput ? codeInput.value : '');
      if (codeInput) codeInput.value = codeVal;
      if (codeVal.length < 4) {
        showHomeError(
          store.lang === 'ar' ? 'أدخل كود الغرفة المكون من 6 أحرف' : 'Enter 6-char room code'
        );
        return;
      }
      actions.joinRoom?.(codeVal, nameVal);
    }
  });

  // Quick Practice vs Bots
  el('btn-quick-bot-match')?.addEventListener('click', () => {
    soundEngine.init();
    const rawName = el('input-player-name')?.value.trim();
    const nameVal = rawName || (store.lang === 'ar' ? 'أبي (Obai)' : 'Obai');
    store.myPlayerName = nameVal;
    try {
      localStorage.setItem('coup_player_name', nameVal);
    } catch (e) {}
    actions.createRoom?.(nameVal, true);
  });

  // Lobby Controls
  el('btn-copy-code')?.addEventListener('click', () => {
    if (!store.roomState) return;
    copyTextToClipboard(store.roomState.roomCode);
    triggerHaptic(10);
    showReactionToast({
      playerName: 'System',
      playerColor: '#10b981',
      emoji: '📋',
      text:
        store.lang === 'ar'
          ? `تم نسخ الكود: ${store.roomState.roomCode}`
          : `Copied: ${store.roomState.roomCode}`,
    });
  });

  el('btn-copy-link')?.addEventListener('click', () => {
    if (!store.roomState) return;
    const baseUrl = window.location.href.split('?')[0].split('#')[0];
    const url = `${baseUrl}?room=${store.roomState.roomCode}`;
    copyTextToClipboard(url);
    triggerHaptic(10);
    showReactionToast({
      playerName: 'System',
      playerColor: '#38bdf8',
      emoji: '🔗',
      text: store.lang === 'ar' ? 'تم نسخ رابط الدعوة!' : 'Invite link copied!',
    });
  });

  el('btn-whatsapp-invite')?.addEventListener('click', () => {
    if (!store.roomState) return;
    const baseUrl = window.location.href.split('?')[0].split('#')[0];
    const url = `${baseUrl}?room=${store.roomState.roomCode}`;
    const msg =
      store.lang === 'ar'
        ? `تعال العب معي لعبة COUP أونلاين! 🔥\nكود الغرفة: ${store.roomState.roomCode}\nاضغط للانضمام فوراً: ${url}`
        : `Join my COUP Online game! 🔥\nRoom Code: ${store.roomState.roomCode}\nJoin here: ${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  });

  el('btn-add-bot')?.addEventListener('click', () => actions.sendCommand?.('add_bot'));

  // Lobby Timer Selector
  document.querySelectorAll('#lobby-timer-selector .timer-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (chip.disabled) return;
      const sec = Number(chip.getAttribute('data-timer-sec'));
      actions.sendCommand?.('set_settings', { turnTimerSec: sec });
    });
  });

  el('btn-shuffle-order')?.addEventListener('click', () => {
    if (!store.roomState) return;
    const ids = store.roomState.players.map((p) => p.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    actions.sendCommand?.('reorder_players', { orderIds: ids });
  });

  el('btn-start-game')?.addEventListener('click', () => actions.sendCommand?.('start_game'));

  el('btn-leave-lobby')?.addEventListener('click', () => actions.leaveRoom?.());

  el('btn-home-logo')?.addEventListener('click', () => {
    if (
      !store.roomState ||
      confirm(store.lang === 'ar' ? 'العودة للصفحة الرئيسية؟' : 'Leave game?')
    ) {
      actions.leaveRoom?.();
    }
  });

  // Emoji Reactions
  document.querySelectorAll('#emoji-popover .emoji-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      el('emoji-popover')?.classList.remove('open');
      actions.sendCommand?.('send_reaction', {
        emoji: btn.getAttribute('data-emoji'),
        text: btn.getAttribute('data-text'),
      });
    });
  });
}

import { escapeHtml, BOT_PERSONALITIES } from '../shared/roles.js';
import { t } from '../shared/i18n.js';
import { soundEngine } from '../audio/soundEngine.js';
import { store, el } from './store.js';

export function updateLobbyHostStatus(
  status = store.hostTransportStatus,
  isServerlessHost = store.isServerlessHost
) {
  store.hostTransportStatus = status;
  store.isServerlessHost = Boolean(isServerlessHost);
  const pill = el('lobby-host-status');
  if (!pill) return;

  if (!store.isServerlessHost || status === 'idle') {
    pill.style.display = 'none';
    return;
  }

  pill.style.display = 'inline-flex';
  pill.className = `lobby-status-pill ${status}`;
  if (status === 'ready') {
    pill.textContent =
      store.lang === 'ar'
        ? '🟢 الغرفة جاهزة — أبقِ الصفحة مفتوحة لانضمام أصدقائك'
        : '🟢 Room ready — keep this page open while friends join';
  } else if (status === 'connecting') {
    pill.textContent =
      store.lang === 'ar'
        ? '🟡 جاري فتح الاتصال بالغرفة...'
        : '🟡 Opening room connection...';
  } else {
    pill.textContent =
      store.lang === 'ar'
        ? '🔴 تعذر فتح الاتصال، جرّب إعادة إنشاء الغرفة'
        : '🔴 Connection failed — try creating a new room';
  }
}

export function renderLobby(state, actions = {}) {
  const roomCodeEl = el('lobby-room-code');
  if (roomCodeEl) roomCodeEl.textContent = state.roomCode;
  const countEl = el('lobby-player-count');
  if (countEl) countEl.textContent = state.players.length;
  const settings = state.settings || {};
  const maxPlayersEl = el('lobby-max-players');
  if (maxPlayersEl) {
    maxPlayersEl.textContent = state.maxPlayers || (settings.reformation ? 10 : 6);
  }

  const isHost = state.hostId === store.myPlayerId;
  const hostControls = el('lobby-host-controls');
  if (hostControls) hostControls.style.display = isHost ? 'flex' : 'none';
  updateLobbyHostStatus();
  const timerSec = settings.turnTimerSec || 0;
  document.querySelectorAll('#lobby-timer-selector .timer-chip').forEach((chip) => {
    const val = Number(chip.getAttribute('data-timer-sec'));
    chip.classList.toggle('active', val === timerSec);
    chip.disabled = !isHost;
    if (val === 0) chip.textContent = store.lang === 'ar' ? 'بدون' : 'Off';
    else chip.textContent = store.lang === 'ar' ? `${val}ث` : `${val}s`;
  });

  const mode = settings.mode || 'classic';
  document.querySelectorAll('#lobby-mode-selector .setting-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.getAttribute('data-mode') === mode);
    chip.disabled = !isHost;
  });

  const decrees = settings.royalDecrees ? '1' : '0';
  document.querySelectorAll('#lobby-decrees-selector .setting-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.getAttribute('data-decrees') === decrees);
    chip.disabled = !isHost;
  });

  const reformation = settings.reformation ? '1' : '0';
  document.querySelectorAll('#lobby-reformation-selector .setting-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.getAttribute('data-reformation') === reformation);
    chip.disabled = !isHost;
  });

  const seriesRounds = Number(settings.seriesRounds) || 1;
  document.querySelectorAll('#lobby-series-selector .setting-chip').forEach((chip) => {
    chip.classList.toggle('active', Number(chip.getAttribute('data-series')) === seriesRounds);
    chip.disabled = !isHost;
  });

  const specBar = el('lobby-spectators-bar');
  if (specBar) {
    const specs = state.spectators || [];
    if (specs.length > 0) {
      specBar.style.display = 'flex';
      specBar.innerHTML =
        `<span>👁️ ${store.lang === 'ar' ? 'مشاهدون:' : 'Spectators:'}</span> ` +
        specs.map((s) => `<span class="spectator-count-pill">${escapeHtml(s.name)}</span>`).join('');
    } else {
      specBar.style.display = 'none';
      specBar.innerHTML = '';
    }
  }

  const startBtn = el('btn-start-game');
  if (startBtn) {
    startBtn.disabled = !isHost || state.players.length < 2;
    startBtn.innerHTML = isHost
      ? `<span>🔥</span><span data-i18n="btn_start_game">${t(store.lang, 'btn_start_game')}</span>`
      : `<span>⏳</span><span>${
          store.lang === 'ar' ? 'بانتظار المضيف لبدء اللعبة...' : 'Waiting for host to start...'
        }</span>`;
  }

  const listEl = el('lobby-players-list');
  if (!listEl) return;

  listEl.innerHTML = state.players
    .map((p, idx) => {
      const isMe = p.id === store.myPlayerId;
      const isRoomHost = p.id === state.hostId;
      const pers = p.isBot && p.botPersonality ? BOT_PERSONALITIES[p.botPersonality] : null;
      const persBadge = pers
        ? `<span class="bot-personality-pill" style="--pers-color:${pers.color};">${pers.icon} ${
            store.lang === 'ar' ? pers.ar : pers.en
          }</span>`
        : '';
      return `
        <div class="lobby-player-row">
          <div class="lobby-player-info">
            <div class="player-avatar-dot" style="background: ${p.color};">${idx + 1}</div>
            <div>
              <div style="font-weight: 800; font-size: 0.96rem; display:flex; align-items:center; gap:0.35rem; flex-wrap:wrap;">
                <span>${escapeHtml(p.name)}</span>
                ${isMe ? `<span style="color: #38bdf8; font-size: 0.78rem;">(${store.lang === 'ar' ? 'أنت' : 'You'})</span>` : ''}
                ${isRoomHost ? `<span style="color: #fbbf24; font-size: 0.78rem;">👑</span>` : ''}
                ${persBadge}
              </div>
            </div>
          </div>
          <div>
            ${
              isHost && p.isBot
                ? `<button class="secondary-btn compact btn-remove-bot" data-bot-id="${p.id}" style="color: #f87171;">✖</button>`
                : `<span style="font-size: 0.78rem; color: var(--text-muted);">${p.wins ? `🏆 ${p.wins}` : ''}</span>`
            }
          </div>
        </div>
      `;
    })
    .join('');

  listEl.querySelectorAll('.btn-remove-bot').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (typeof soundEngine.uiClick === 'function') soundEngine.uiClick();
      actions.sendCommand?.('remove_bot', { botId: btn.getAttribute('data-bot-id') });
    });
  });
}

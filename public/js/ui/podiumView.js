import { ROLE_META, escapeHtml } from '../shared/roles.js';
import { store, el, showReactionToast } from './store.js';
import { buildCardHTML } from './cards.js';
import { THEMES, getProfile } from './profileStore.js';

const CANVAS_THEMES = {
  obsidian: {
    bgTop: '#070b14',
    bgMid: '#131b2e',
    bgBot: '#090d16',
    glow: 'rgba(251, 191, 36, 0.20)',
    borderOuter: '#d97706',
    borderInner: 'rgba(251, 191, 36, 0.45)',
    tileBg: 'rgba(15, 23, 42, 0.78)',
    tileBorder: 'rgba(251, 191, 36, 0.28)',
    accent: '#fbbf24',
    accentSoft: '#fde68a',
    text: '#f8fafc',
    muted: '#94a3b8',
    scandalBg: 'rgba(239, 68, 68, 0.14)',
    scandalBorder: 'rgba(239, 68, 68, 0.45)',
    scandalText: '#fecaca',
  },
  arabian: {
    bgTop: '#0a0712',
    bgMid: '#241630',
    bgBot: '#0d0914',
    glow: 'rgba(230, 179, 77, 0.22)',
    borderOuter: '#c88a2e',
    borderInner: 'rgba(230, 179, 77, 0.45)',
    tileBg: 'rgba(26, 17, 36, 0.80)',
    tileBorder: 'rgba(230, 179, 77, 0.30)',
    accent: '#e6b34d',
    accentSoft: '#f5d996',
    text: '#faf5ff',
    muted: '#c4b5fd',
    scandalBg: 'rgba(239, 68, 68, 0.16)',
    scandalBorder: 'rgba(248, 113, 113, 0.45)',
    scandalText: '#fecaca',
  },
  emerald: {
    bgTop: '#04100d',
    bgMid: '#0b3025',
    bgBot: '#051510',
    glow: 'rgba(52, 211, 153, 0.20)',
    borderOuter: '#d4af37',
    borderInner: 'rgba(52, 211, 153, 0.42)',
    tileBg: 'rgba(6, 30, 23, 0.80)',
    tileBorder: 'rgba(52, 211, 153, 0.30)',
    accent: '#fbbf24',
    accentSoft: '#6ee7b7',
    text: '#ecfdf5',
    muted: '#a7f3d0',
    scandalBg: 'rgba(239, 68, 68, 0.16)',
    scandalBorder: 'rgba(248, 113, 113, 0.45)',
    scandalText: '#fecaca',
  },
};

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function resolveChampion(state) {
  const championId = state.series?.championId;
  if (!championId) return state.winner || null;
  return state.players?.find((p) => p.id === championId) || state.winner || null;
}

function formatScandalText(scandal, lang) {
  const name = scandal.playerName || '';
  const count = scandal.count || 0;
  const roleMeta = scandal.topRole ? ROLE_META[scandal.topRole] : null;
  if (lang === 'ar') {
    const base = `🎭 فضيحة المباراة: ${name} خدع ${count} مرات!`;
    return roleMeta ? `${base} (الأكثر ادعاءً: ${roleMeta.icon} ${roleMeta.ar})` : base;
  }
  const base = `🎭 Match Scandal: ${name} bluffed ${count} times!`;
  return roleMeta ? `${base} (Most claimed: ${roleMeta.icon} ${roleMeta.en})` : base;
}

export function generateVictoryCardCanvas(state, lang = store.lang) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const profileTheme = getProfile().theme;
  const validTheme = THEMES.some((t) => t.id === profileTheme) ? profileTheme : 'obsidian';
  const palette = CANVAS_THEMES[validTheme] || CANVAS_THEMES.obsidian;
  const isAr = lang === 'ar';

  // Rich gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, 1080, 1350);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(0.5, palette.bgMid);
  bgGrad.addColorStop(1, palette.bgBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1080, 1350);

  // Radial crown glow
  const glowGrad = ctx.createRadialGradient(540, 290, 20, 540, 290, 420);
  glowGrad.addColorStop(0, palette.glow);
  glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, 1080, 1350);

  // Subtle double gold border frame
  ctx.strokeStyle = palette.borderOuter;
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 32, 32, 1016, 1286, 28);
  ctx.stroke();

  ctx.strokeStyle = palette.borderInner;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 48, 48, 984, 1254, 20);
  ctx.stroke();

  // Top emblem
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.accent;
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('COUP ONLINE — OBAITECH', 540, 108);

  ctx.strokeStyle = palette.borderInner;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(280, 142);
  ctx.lineTo(800, 142);
  ctx.stroke();

  // Crown + Winner Name + Champion Badge
  ctx.font = '88px system-ui, -apple-system, sans-serif';
  ctx.fillText('👑', 540, 224);

  const winnerName = state.winner?.name || (isAr ? 'الفائز' : 'Winner');
  ctx.fillStyle = palette.text;
  ctx.font = '900 56px system-ui, -apple-system, sans-serif';
  ctx.fillText(winnerName, 540, 316, 900);

  ctx.fillStyle = palette.accentSoft;
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(isAr ? 'الناجي الأخير في البلاط' : 'Last Survivor of the Court', 540, 368);

  const isSeriesCompleted = Boolean(state.series && state.series.totalRounds > 1 && state.series.completed);
  let cursorY = 420;
  if (isSeriesCompleted) {
    const champ = resolveChampion(state);
    const champLabel = isAr
      ? `🏆 بطل البطولة: ${champ?.name || winnerName}`
      : `🏆 Series Champion: ${champ?.name || winnerName}`;
    ctx.fillStyle = palette.tileBg;
    drawRoundedRect(ctx, 210, cursorY, 660, 58, 29);
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = palette.accent;
    ctx.font = '800 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(champLabel, 540, cursorY + 30, 620);
    cursorY += 86;
  } else {
    cursorY += 16;
  }

  // 4 Stat Tiles
  const stats = state.stats || {};
  const statTiles = [
    { val: String(stats.bluffsCaught || 0), lbl: isAr ? 'كشف كذب' : 'Bluffs' },
    { val: String(stats.blocksSucceeded || 0), lbl: isAr ? 'صد ناجح' : 'Blocks' },
    { val: String((stats.assassinations || 0) + (stats.coups || 0)), lbl: isAr ? 'انقلاب/اغتيال' : 'Strikes' },
    { val: String(state.turnNumber || 1), lbl: isAr ? 'عدد الأدوار' : 'Turns' },
  ];

  const tileW = 216;
  const tileH = 128;
  const gap = 20;
  const startX = (1080 - (tileW * 4 + gap * 3)) / 2;

  statTiles.forEach((tile, idx) => {
    const x = startX + idx * (tileW + gap);
    ctx.fillStyle = palette.tileBg;
    drawRoundedRect(ctx, x, cursorY, tileW, tileH, 18);
    ctx.fill();
    ctx.strokeStyle = palette.tileBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = palette.accent;
    ctx.font = '900 44px system-ui, -apple-system, sans-serif';
    ctx.fillText(tile.val, x + tileW / 2, cursorY + 48);

    ctx.fillStyle = palette.muted;
    ctx.font = '700 21px system-ui, -apple-system, sans-serif';
    ctx.fillText(tile.lbl, x + tileW / 2, cursorY + 94, tileW - 20);
  });

  cursorY += tileH + 34;

  // Scandal Callout Box
  const scandal = state.matchSummary?.scandal;
  if (scandal) {
    ctx.fillStyle = palette.scandalBg;
    drawRoundedRect(ctx, 88, cursorY, 904, 86, 18);
    ctx.fill();
    ctx.strokeStyle = palette.scandalBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = palette.scandalText;
    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(formatScandalText(scandal, lang), 540, cursorY + 44, 860);
    cursorY += 116;
  }

  // Up to 4 Awards rows
  const awards = Array.isArray(state.matchSummary?.awards)
    ? state.matchSummary.awards.slice(0, 4)
    : [];
  if (awards.length) {
    const rowH = 82;
    const rowGap = 16;
    awards.forEach((aw, idx) => {
      const y = cursorY + idx * (rowH + rowGap);
      ctx.fillStyle = palette.tileBg;
      drawRoundedRect(ctx, 88, y, 904, rowH, 16);
      ctx.fill();
      ctx.strokeStyle = palette.tileBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const title = isAr ? aw.titleAr : aw.titleEn;
      const unit = isAr ? aw.unitAr : aw.unitEn;

      ctx.textAlign = 'left';
      ctx.fillStyle = palette.accent;
      ctx.font = '800 25px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${aw.icon || '🏅'} ${title}`, 122, y + 41, 440);

      ctx.textAlign = 'right';
      ctx.fillStyle = palette.text;
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${aw.playerName || ''}  •  ${aw.value} ${unit}`, 958, y + 41, 420);
    });
    ctx.textAlign = 'center';
  }

  // Footer
  ctx.fillStyle = palette.muted;
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('obaiwattad.github.io/coup', 540, 1252);

  return canvas;
}

async function shareVictoryCard(state, lang) {
  const canvas = generateVictoryCardCanvas(state, lang);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;

  const file = new File([blob], 'coup-victory.png', { type: 'image/png' });
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file], title: 'COUP Online' });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'coup-victory.png';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  showReactionToast({
    playerName: 'COUP Online',
    playerColor: '#fbbf24',
    emoji: '📸',
    text: lang === 'ar' ? 'تم تحميل بطاقة الفوز!' : 'Victory card downloaded!',
  });
}

export function renderGameOverPodium({ state, container, actions }) {
  const lang = store.lang;
  const isAr = lang === 'ar';
  const isHost = state.hostId === store.myPlayerId;
  const winnerObj = state.players.find((p) => p.id === state.winner?.id);
  const winnerCards = winnerObj
    ? winnerObj.influences
        .map((inf) => buildCardHTML(inf.role, { size: 'mini', revealed: inf.revealed }))
        .join('')
    : '';
  const stats = state.stats || {};
  const seriesActive = Boolean(state.series && state.series.totalRounds > 1);
  const seriesCompleted = Boolean(seriesActive && state.series.completed);

  let seriesBannerHTML = '';
  if (seriesActive) {
    if (seriesCompleted) {
      const champion = resolveChampion(state);
      const champName = escapeHtml(champion?.name || state.winner?.name || '');
      seriesBannerHTML = `
        <div class="podium-series-banner">
          ${isAr ? `🏆 بطل البطولة: ${champName}` : `🏆 Series Champion: ${champName}`}
        </div>
      `;
    } else {
      const cur = state.series.currentRound || 1;
      const tot = state.series.totalRounds;
      seriesBannerHTML = `
        <div class="podium-series-banner">
          ${isAr ? `الجولة ${cur} من ${tot}` : `Round ${cur} of ${tot}`}
        </div>
      `;
    }
  }

  const scandal = state.matchSummary?.scandal;
  let scandalHTML = '';
  if (scandal) {
    const roleMeta = scandal.topRole ? ROLE_META[scandal.topRole] : null;
    const roleMention = roleMeta
      ? isAr
        ? ` — الأكثر ادعاءً: ${roleMeta.icon} ${roleMeta.ar}`
        : ` — Most claimed: ${roleMeta.icon} ${roleMeta.en}`
      : '';
    scandalHTML = `
      <div class="podium-scandal-card">
        ${
          isAr
            ? `🎭 فضيحة المباراة: <strong>${escapeHtml(scandal.playerName)}</strong> خدع ${scandal.count} مرات!${roleMention}`
            : `🎭 Match Scandal: <strong>${escapeHtml(scandal.playerName)}</strong> bluffed ${scandal.count} times!${roleMention}`
        }
      </div>
    `;
  }

  const awards = state.matchSummary?.awards;
  const awardsHTML =
    Array.isArray(awards) && awards.length
      ? `
      <div class="podium-awards-grid">
        ${awards
          .map((aw) => {
            const title = isAr ? aw.titleAr : aw.titleEn;
            const unit = isAr ? aw.unitAr : aw.unitEn;
            return `
              <div class="podium-award-badge">
                <div><strong>${aw.icon} ${escapeHtml(title)}</strong></div>
                <div>${escapeHtml(aw.playerName)}</div>
                <div style="color: var(--gold-bright);">${aw.value} ${escapeHtml(unit)}</div>
              </div>
            `;
          })
          .join('')}
      </div>
    `
      : '';

  const scores = state.series?.scores || {};
  const sortedBoard = [...state.players].sort((a, b) => {
    if (seriesActive) {
      const diff = (scores[b.id] || 0) - (scores[a.id] || 0);
      if (diff !== 0) return diff;
    }
    return (b.wins || 0) - (a.wins || 0);
  });

  const rematchLabel =
    seriesActive && !seriesCompleted
      ? isAr
        ? 'الجولة التالية'
        : 'Next Round'
      : isAr
      ? 'جولة جديدة'
      : 'Play Again';

  container.innerHTML = `
    <div class="reaction-panel victory-podium">
      ${seriesBannerHTML}
      <div class="podium-crown">👑</div>
      <div class="podium-title">
        ${
          isAr
            ? `فاز ${escapeHtml(state.winner?.name || '')} بالجولة!`
            : `${escapeHtml(state.winner?.name || '')} Won!`
        }
      </div>
      ${winnerCards ? `<div class="podium-cards-row">${winnerCards}</div>` : ''}
      <div class="podium-stats-grid">
        <div class="podium-stat-box">
          <div class="podium-stat-val">${stats.bluffsCaught || 0}</div>
          <div class="podium-stat-lbl">${isAr ? 'كشف كذب' : 'Bluffs'}</div>
        </div>
        <div class="podium-stat-box">
          <div class="podium-stat-val">${stats.blocksSucceeded || 0}</div>
          <div class="podium-stat-lbl">${isAr ? 'صد ناجح' : 'Blocks'}</div>
        </div>
        <div class="podium-stat-box">
          <div class="podium-stat-val">${(stats.assassinations || 0) + (stats.coups || 0)}</div>
          <div class="podium-stat-lbl">${isAr ? 'انقلاب/اغتيال' : 'Strikes'}</div>
        </div>
        <div class="podium-stat-box">
          <div class="podium-stat-val">${state.turnNumber || 1}</div>
          <div class="podium-stat-lbl">${isAr ? 'عدد الأدوار' : 'Turns'}</div>
        </div>
      </div>
      ${scandalHTML}
      ${awardsHTML}
      <div class="podium-leaderboard">
        ${sortedBoard
          .map((p, i) => {
            const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '•';
            const scoreVal = seriesActive
              ? `⭐ ${scores[p.id] || 0} • 🏆 ${p.wins || 0}`
              : `🏆 ${p.wins || 0}`;
            return `
              <div class="podium-leader-row">
                <span>${medal} ${escapeHtml(p.name)}</span>
                <span style="color:#fde68a;">${scoreVal}</span>
              </div>
            `;
          })
          .join('')}
      </div>
      <div class="reaction-buttons-row">
        ${
          isHost
            ? `
              <button class="react-btn pass" id="btn-rematch-now">
                🔄 ${rematchLabel}
              </button>
              <button class="secondary-btn" id="btn-return-lobby">
                ⚙️ ${isAr ? 'صالة الانتظار' : 'Lobby'}
              </button>
            `
            : `<span style="color: var(--text-muted);">${
                isAr ? 'بانتظار المضيف لبدء جولة جديدة...' : 'Waiting for host...'
              }</span>`
        }
        <button class="btn-share-victory" id="btn-share-victory-card">
          ${isAr ? '📸 مشاركة بطاقة الفوز' : '📸 Share Victory Card'}
        </button>
      </div>
    </div>
  `;

  const btnRematch = el('btn-rematch-now');
  if (btnRematch) btnRematch.addEventListener('click', () => actions.sendCommand?.('start_game'));
  const btnLobby = el('btn-return-lobby');
  if (btnLobby) btnLobby.addEventListener('click', () => actions.sendCommand?.('back_to_lobby'));
  const btnShare = el('btn-share-victory-card');
  if (btnShare) btnShare.addEventListener('click', () => shareVictoryCard(state, lang));
}

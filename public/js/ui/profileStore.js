/**
 * Local progression, rank, theme, and card-frame store.
 * Persisted in localStorage under 'coup_obai_profile_v1' with Node/SSR guards.
 */

const STORAGE_KEY = 'coup_obai_profile_v1';
const MAX_RECORDED_KEYS = 40;
const MAX_SOLVED_PUZZLES = 100;

export const THEMES = [
  {
    id: 'obsidian',
    nameAr: 'الأوبسيديان والذهب',
    nameEn: 'Obsidian & Gold',
    swatch: 'linear-gradient(135deg, #0b0f19 0%, #1e293b 55%, #fbbf24 100%)',
    descAr: 'الطابع الملكي الكلاسيكي لبلاط الانقلاب.',
    descEn: 'The classic obsidian and gilded court aesthetic.',
    unlockTextAr: 'متاح دائماً',
    unlockTextEn: 'Always unlocked',
  },
  {
    id: 'arabian',
    nameAr: 'ديوان القصر',
    nameEn: 'Arabian Noir',
    swatch: 'linear-gradient(135deg, #0d0a14 0%, #271a30 55%, #e6b34d 100%)',
    descAr: 'ليلٌ دمشقي عميق ونحاس أثري مع زخارف المشربية.',
    descEn: 'Nocturnal indigo, antique brass, and mashrabiya geometry.',
    unlockTextAr: 'متاح للجميع',
    unlockTextEn: 'Unlocked for everyone',
  },
  {
    id: 'emerald',
    nameAr: 'الزمرد الملكي',
    nameEn: 'Royal Emerald',
    swatch: 'linear-gradient(135deg, #061310 0%, #0d3b2e 55%, #34d399 100%)',
    descAr: 'زمرد القصور السرية بحواف ذهبية مصقولة.',
    descEn: 'Deep emerald vault with jade and gold accents.',
    unlockTextAr: 'فز بمباراتين أو العب 3 مباريات',
    unlockTextEn: 'Win 2 matches or play 3 matches',
  },
];

export const CARD_FRAMES = [
  {
    id: 'classic',
    nameAr: 'كلاسيكي',
    nameEn: 'Classic',
    previewClass: 'frame-preview-classic',
    unlockTextAr: 'متاح دائماً',
    unlockTextEn: 'Always unlocked',
  },
  {
    id: 'gilded',
    nameAr: 'مذهّب',
    nameEn: 'Gilded',
    previewClass: 'frame-preview-gilded',
    unlockTextAr: 'فز بمباراة واحدة أو نفّذ 3 خدع ناجحة',
    unlockTextEn: 'Win 1 match or pull off 3 bluffs',
  },
  {
    id: 'shadow',
    nameAr: 'الظل القرمزي',
    nameEn: 'Crimson Shadow',
    previewClass: 'frame-preview-shadow',
    unlockTextAr: 'فز بـ 3 مباريات أو اكشف 3 خدع',
    unlockTextEn: 'Win 3 matches or catch 3 bluffs',
  },
];

export const RANKS = [
  { minXp: 0, ar: 'مبتدئ البلاط', en: 'Court Initiate', icon: '♟️' },
  { minXp: 120, ar: 'متآمر صاعد', en: 'Rising Schemer', icon: '🗝️' },
  { minXp: 300, ar: 'داهية المجلس', en: 'Council Tactician', icon: '🎭' },
  { minXp: 600, ar: 'سيد الظلال', en: 'Shadow Master', icon: '🗡️' },
  { minXp: 1000, ar: 'سلطان الانقلاب', en: 'Sovereign of Coup', icon: '👑' },
];

function createDefaultProfile() {
  return {
    matchesPlayed: 0,
    wins: 0,
    currentStreak: 0,
    bestStreak: 0,
    bluffsSucceeded: 0,
    bluffsCaught: 0,
    coups: 0,
    assassinations: 0,
    inquisitorGames: 0,
    seriesWon: 0,
    roleWins: {},
    puzzlesSolved: 0,
    dailyPuzzleStreak: 0,
    bestPuzzleStreak: 0,
    lastDailyPuzzleDate: null,
    solvedPuzzleIds: [],
    theme: 'obsidian',
    cardFrame: 'classic',
    recordedMatchKeys: [],
  };
}

function readStorage() {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStorage(profile) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

function normalizeProfile(raw) {
  const base = createDefaultProfile();
  if (!raw || typeof raw !== 'object') return base;

  return {
    matchesPlayed: Math.max(0, Number(raw.matchesPlayed) || 0),
    wins: Math.max(0, Number(raw.wins) || 0),
    currentStreak: Math.max(0, Number(raw.currentStreak) || 0),
    bestStreak: Math.max(0, Number(raw.bestStreak) || 0),
    bluffsSucceeded: Math.max(0, Number(raw.bluffsSucceeded) || 0),
    bluffsCaught: Math.max(0, Number(raw.bluffsCaught) || 0),
    coups: Math.max(0, Number(raw.coups) || 0),
    assassinations: Math.max(0, Number(raw.assassinations) || 0),
    inquisitorGames: Math.max(0, Number(raw.inquisitorGames) || 0),
    seriesWon: Math.max(0, Number(raw.seriesWon) || 0),
    roleWins: raw.roleWins && typeof raw.roleWins === 'object' && !Array.isArray(raw.roleWins)
      ? { ...raw.roleWins }
      : {},
    puzzlesSolved: Math.max(0, Number(raw.puzzlesSolved) || 0),
    dailyPuzzleStreak: Math.max(0, Number(raw.dailyPuzzleStreak) || 0),
    bestPuzzleStreak: Math.max(0, Number(raw.bestPuzzleStreak) || 0),
    lastDailyPuzzleDate: typeof raw.lastDailyPuzzleDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastDailyPuzzleDate)
      ? raw.lastDailyPuzzleDate
      : null,
    solvedPuzzleIds: Array.isArray(raw.solvedPuzzleIds)
      ? raw.solvedPuzzleIds.filter((id) => typeof id === 'string' && id.length > 0).slice(-MAX_SOLVED_PUZZLES)
      : [],
    theme: typeof raw.theme === 'string' && THEMES.some((t) => t.id === raw.theme)
      ? raw.theme
      : 'obsidian',
    cardFrame: typeof raw.cardFrame === 'string' && CARD_FRAMES.some((f) => f.id === raw.cardFrame)
      ? raw.cardFrame
      : 'classic',
    recordedMatchKeys: Array.isArray(raw.recordedMatchKeys)
      ? raw.recordedMatchKeys.slice(-MAX_RECORDED_KEYS)
      : [],
  };
}

export function getProfile() {
  const raw = readStorage();
  if (!raw) return createDefaultProfile();
  try {
    return normalizeProfile(JSON.parse(raw));
  } catch {
    return createDefaultProfile();
  }
}

export function isThemeUnlocked(id, profile = getProfile()) {
  if (id === 'obsidian' || id === 'arabian') return true;
  if (id === 'emerald') {
    return profile.wins >= 2 || profile.matchesPlayed >= 3;
  }
  return false;
}

export function isFrameUnlocked(id, profile = getProfile()) {
  if (id === 'classic') return true;
  if (id === 'gilded') {
    return profile.wins >= 1 || profile.bluffsSucceeded >= 3;
  }
  if (id === 'shadow') {
    return profile.wins >= 3 || profile.bluffsCaught >= 3;
  }
  return false;
}

export function applyVisualTheme(profile = getProfile()) {
  try {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const theme = isThemeUnlocked(profile.theme, profile) ? profile.theme : 'obsidian';
    const frame = isFrameUnlocked(profile.cardFrame, profile) ? profile.cardFrame : 'classic';
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.cardFrame = frame;
  } catch {
    // No-op in restricted environments
  }
}

export function setTheme(id) {
  const profile = getProfile();
  if (!THEMES.some((t) => t.id === id) || !isThemeUnlocked(id, profile)) {
    return false;
  }
  profile.theme = id;
  writeStorage(profile);
  applyVisualTheme(profile);
  return true;
}

export function setCardFrame(id) {
  const profile = getProfile();
  if (!CARD_FRAMES.some((f) => f.id === id) || !isFrameUnlocked(id, profile)) {
    return false;
  }
  profile.cardFrame = id;
  writeStorage(profile);
  applyVisualTheme(profile);
  return true;
}

export function computeRank(profile = getProfile()) {
  const p = normalizeProfile(profile);
  const xp =
    p.matchesPlayed * 25 +
    p.wins * 60 +
    p.bluffsCaught * 20 +
    p.bluffsSucceeded * 15 +
    p.seriesWon * 80 +
    p.puzzlesSolved * 35;

  let idx = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].minXp) idx = i;
  }

  const current = RANKS[idx];
  const next = idx + 1 < RANKS.length ? RANKS[idx + 1] : null;
  const progressPct = next
    ? Math.min(100, Math.max(0, Math.round(((xp - current.minXp) / (next.minXp - current.minXp)) * 100)))
    : 100;

  return { xp, current, next, progressPct };
}

export function recordMatchResult(state, myPlayerId) {
  const profile = getProfile();
  if (!state || state.isSpectator || state.state !== 'GAME_OVER') {
    return { recorded: false, profile };
  }

  const me = Array.isArray(state.players)
    ? state.players.find((p) => p.id === myPlayerId)
    : null;
  if (!me) {
    return { recorded: false, profile };
  }

  const roundNum = state.series?.currentRound || 1;
  const matchKey = `${state.roomCode}:${state.turnNumber}:${state.winner?.id}:${roundNum}`;
  if (profile.recordedMatchKeys.includes(matchKey)) {
    return { recorded: false, profile };
  }

  const won = state.winner?.id === myPlayerId;
  const stats = me.stats || {};

  profile.matchesPlayed += 1;
  if (won) {
    profile.wins += 1;
    profile.currentStreak += 1;
    profile.bestStreak = Math.max(profile.bestStreak, profile.currentStreak);

    const aliveRoles = new Set(
      (Array.isArray(me.cards) ? me.cards : [])
        .filter((c) => !c.dead && c.role)
        .map((c) => c.role)
    );
    for (const role of aliveRoles) {
      profile.roleWins[role] = (profile.roleWins[role] || 0) + 1;
    }
  } else {
    profile.currentStreak = 0;
  }

  profile.bluffsSucceeded += Math.max(0, Number(stats.bluffsSucceeded ?? me.bluffsSucceeded ?? 0) || 0);
  profile.bluffsCaught += Math.max(0, Number(stats.bluffsCaught ?? me.bluffsCaught ?? 0) || 0);
  profile.coups += Math.max(0, Number(stats.coups ?? me.coups ?? 0) || 0);
  profile.assassinations += Math.max(0, Number(stats.assassinations ?? me.assassinations ?? 0) || 0);

  if (
    state.settings?.useInquisitor ||
    state.useInquisitor ||
    state.settings?.roleMode === 'inquisitor' ||
    state.variant === 'inquisitor'
  ) {
    profile.inquisitorGames += 1;
  }

  const wonSeries =
    state.series?.winnerId === myPlayerId ||
    (won &&
      Number(state.series?.targetWins) > 1 &&
      (Number(state.series?.scores?.[myPlayerId]) || 0) >= Number(state.series.targetWins));
  if (wonSeries) {
    profile.seriesWon += 1;
  }

  profile.recordedMatchKeys = [...profile.recordedMatchKeys, matchKey].slice(-MAX_RECORDED_KEYS);
  writeStorage(profile);

  return { recorded: true, profile };
}

function getPreviousUtcDayKey(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
  if (!match) return null;
  const prev = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) - 86400000);
  const yyyy = prev.getUTCFullYear();
  const mm = String(prev.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(prev.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function recordPuzzleResult({ dateKey, puzzleId, isDaily = true } = {}) {
  const profile = getProfile();
  if (!puzzleId) {
    return {
      recorded: false,
      alreadySolved: false,
      streak: profile.dailyPuzzleStreak,
      xpGained: 0,
      profile,
    };
  }

  if (isDaily && dateKey && profile.lastDailyPuzzleDate === dateKey) {
    return {
      recorded: false,
      alreadySolved: true,
      streak: profile.dailyPuzzleStreak,
      xpGained: 0,
      profile,
    };
  }

  if (!isDaily && profile.solvedPuzzleIds.includes(puzzleId)) {
    return {
      recorded: false,
      alreadySolved: true,
      streak: profile.dailyPuzzleStreak,
      xpGained: 0,
      profile,
    };
  }

  if (isDaily && dateKey) {
    const prevDayKey = getPreviousUtcDayKey(dateKey);
    if (prevDayKey && profile.lastDailyPuzzleDate === prevDayKey) {
      profile.dailyPuzzleStreak += 1;
    } else {
      profile.dailyPuzzleStreak = 1;
    }
    profile.bestPuzzleStreak = Math.max(profile.bestPuzzleStreak, profile.dailyPuzzleStreak);
    profile.lastDailyPuzzleDate = dateKey;
  }

  let xpGained = 0;
  if (!profile.solvedPuzzleIds.includes(puzzleId)) {
    profile.solvedPuzzleIds = [...profile.solvedPuzzleIds, puzzleId].slice(-MAX_SOLVED_PUZZLES);
    profile.puzzlesSolved += 1;
    xpGained = 35;
  }

  writeStorage(profile);
  return {
    recorded: true,
    alreadySolved: false,
    streak: profile.dailyPuzzleStreak,
    xpGained,
    profile,
  };
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderProfileModal(containerEl, lang = 'ar', onThemeChanged) {
  if (!containerEl) return;

  const isAr = lang === 'ar';
  const profile = getProfile();
  const rank = computeRank(profile);
  const winRate = profile.matchesPlayed > 0
    ? Math.round((profile.wins / profile.matchesPlayed) * 100)
    : 0;

  const statsList = [
    {
      label: isAr ? 'المباريات' : 'Matches',
      value: profile.matchesPlayed,
      sub: isAr ? `${winRate}% نسبة الفوز` : `${winRate}% win rate`,
    },
    {
      label: isAr ? 'الانتصارات' : 'Wins',
      value: profile.wins,
      sub: isAr ? `سلاسل: ${profile.seriesWon}` : `Series: ${profile.seriesWon}`,
    },
    {
      label: isAr ? 'أفضل سلسلة فوز' : 'Best Streak',
      value: profile.bestStreak,
      sub: isAr ? `الحالية: ${profile.currentStreak}` : `Current: ${profile.currentStreak}`,
    },
    {
      label: isAr ? 'خدع ناجحة' : 'Bluffs Pulled',
      value: profile.bluffsSucceeded,
      sub: isAr ? 'بدون كشف' : 'Unchallenged',
    },
    {
      label: isAr ? 'خدع مكشوفة' : 'Bluffs Caught',
      value: profile.bluffsCaught,
      sub: isAr ? 'تحديات صائبة' : 'Calls won',
    },
    {
      label: isAr ? 'انقلابات واغتيالات' : 'Coups & Hits',
      value: profile.coups + profile.assassinations,
      sub: isAr
        ? `${profile.coups} انقلاب · ${profile.assassinations} اغتيال`
        : `${profile.coups} Coups · ${profile.assassinations} Hits`,
    },
    {
      label: isAr ? 'ألغاز يومية' : 'Daily Puzzles',
      value: profile.puzzlesSolved,
      sub: isAr ? `سلسلة: ${profile.dailyPuzzleStreak}` : `Streak: ${profile.dailyPuzzleStreak}`,
    },
  ];

  const rankTitle = isAr ? rank.current.ar : rank.current.en;
  const nextRankLabel = rank.next
    ? (isAr
        ? `التالي: ${rank.next.icon} ${rank.next.ar} (${rank.next.minXp} XP)`
        : `Next: ${rank.next.icon} ${rank.next.en} (${rank.next.minXp} XP)`)
    : (isAr ? 'أعلى رتبة في البلاط' : 'Maximum Court Rank');

  const themesHtml = THEMES.map((t) => {
    const unlocked = isThemeUnlocked(t.id, profile);
    const active = profile.theme === t.id;
    const name = isAr ? t.nameAr : t.nameEn;
    const desc = isAr ? t.descAr : t.descEn;
    const unlockText = isAr ? t.unlockTextAr : t.unlockTextEn;
    const badge = active
      ? (isAr ? 'مفعّل' : 'Active')
      : unlocked
        ? (isAr ? 'اختيار' : 'Select')
        : (isAr ? 'مقفل' : 'Locked');

    return `
      <button type="button"
        class="theme-option-card${active ? ' is-active' : ''}${unlocked ? '' : ' is-locked'}"
        data-theme-id="${escapeHtml(t.id)}"
        ${unlocked ? '' : 'disabled'}>
        <span class="theme-swatch" style="background:${escapeHtml(t.swatch)}"></span>
        <span class="theme-option-info">
          <span class="theme-option-head">
            <strong>${escapeHtml(name)}</strong>
            <span class="theme-status-pill">${escapeHtml(badge)}</span>
          </span>
          <span class="theme-option-desc">${escapeHtml(unlocked ? desc : unlockText)}</span>
        </span>
      </button>
    `;
  }).join('');

  const framesHtml = CARD_FRAMES.map((f) => {
    const unlocked = isFrameUnlocked(f.id, profile);
    const active = profile.cardFrame === f.id;
    const name = isAr ? f.nameAr : f.nameEn;
    const unlockText = isAr ? f.unlockTextAr : f.unlockTextEn;
    const status = active
      ? (isAr ? 'مفعّل' : 'Active')
      : unlocked
        ? (isAr ? 'متاح' : 'Ready')
        : unlockText;

    return `
      <button type="button"
        class="frame-option-card${active ? ' is-active' : ''}${unlocked ? '' : ' is-locked'}"
        data-frame-id="${escapeHtml(f.id)}"
        ${unlocked ? '' : 'disabled'}>
        <span class="frame-preview-box ${escapeHtml(f.previewClass)}"></span>
        <span class="frame-option-name">${escapeHtml(name)}</span>
        <span class="frame-option-meta">${escapeHtml(status)}</span>
      </button>
    `;
  }).join('');

  containerEl.innerHTML = `
    <div class="profile-modal-body" dir="${isAr ? 'rtl' : 'ltr'}">
      <div class="profile-rank-card">
        <div class="profile-rank-top">
          <div class="profile-rank-identity">
            <span class="profile-rank-icon">${escapeHtml(rank.current.icon)}</span>
            <div>
              <div class="profile-rank-title">${escapeHtml(rankTitle)}</div>
              <div class="profile-rank-next">${escapeHtml(nextRankLabel)}</div>
            </div>
          </div>
          <div class="profile-xp-badge">${rank.xp} XP</div>
        </div>
        <div class="profile-xp-bar" role="progressbar" aria-valuenow="${rank.progressPct}" aria-valuemin="0" aria-valuemax="100">
          <div class="profile-xp-fill" style="width:${rank.progressPct}%"></div>
        </div>
      </div>

      <div class="profile-stats-grid">
        ${statsList.map((s) => `
          <div class="profile-stat-tile">
            <div class="profile-stat-value">${escapeHtml(s.value)}</div>
            <div class="profile-stat-label">${escapeHtml(s.label)}</div>
            <div class="profile-stat-sub">${escapeHtml(s.sub)}</div>
          </div>
        `).join('')}
      </div>

      <div class="profile-section">
        <h4 class="profile-section-title">${isAr ? 'مظهر الطاولة' : 'Tabletop Theme'}</h4>
        <div class="theme-picker-grid">${themesHtml}</div>
      </div>

      <div class="profile-section">
        <h4 class="profile-section-title">${isAr ? 'إطار البطاقات' : 'Card Frame'}</h4>
        <div class="frame-picker-grid">${framesHtml}</div>
      </div>
    </div>
  `;

  containerEl.querySelectorAll('[data-theme-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-theme-id');
      if (!id || !setTheme(id)) return;
      renderProfileModal(containerEl, lang, onThemeChanged);
      if (typeof onThemeChanged === 'function') {
        onThemeChanged(getProfile());
      }
    });
  });

  containerEl.querySelectorAll('[data-frame-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-frame-id');
      if (!id || !setCardFrame(id)) return;
      renderProfileModal(containerEl, lang, onThemeChanged);
      if (typeof onThemeChanged === 'function') {
        onThemeChanged(getProfile());
      }
    });
  });
}

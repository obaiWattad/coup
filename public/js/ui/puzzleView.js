import {
  getRoleCardSrc,
  ROLE_META,
  ROYAL_DECREES,
  escapeHtml,
} from '../shared/roles.js';
import * as rolesShared from '../shared/roles.js';
import {
  getTodayKey,
  getDailyPuzzle,
  getPracticePuzzle,
  buildPuzzleShareText,
} from '../shared/dailyPuzzle.js';
import { getProfile, recordPuzzleResult } from './profileStore.js';
import { soundEngine } from '../audio/soundEngine.js';
import { copyTextToClipboard, showReactionToast, el } from './store.js';

const LOCAL_FACTIONS = {
  loyalist: { id: 'loyalist', icon: '🛡️', ar: 'موالٍ', en: 'Loyalist', color: '#38bdf8' },
  reformist: { id: 'reformist', icon: '🔥', ar: 'إصلاحي', en: 'Reformist', color: '#f59e0b' },
};

function getFactionsMap() {
  return rolesShared.FACTIONS || LOCAL_FACTIONS;
}

const DIFFICULTY_META = {
  easy: { ar: 'سهل', en: 'Easy', cls: 'diff-easy' },
  medium: { ar: 'متوسط', en: 'Medium', cls: 'diff-medium' },
  hard: { ar: 'صعب', en: 'Hard', cls: 'diff-hard' },
};

const CATEGORY_META = {
  bluff_spotter: { ar: 'عدّ الورق وكشف الخداع', en: 'Bluff Spotter' },
  endgame_math: { ar: 'حسابات النهاية', en: 'Endgame Math' },
  inquisitor: { ar: 'تكتيك المحقّق', en: 'Inquisitor Tactics' },
  reformation: { ar: 'إصلاح البلاط', en: 'Reformation' },
  royal_decree: { ar: 'مراسيم ملكية', en: 'Royal Decree' },
};

let practiceCounter = 0;

export function updateDailyPuzzleHomeBadge(lang = 'ar') {
  const badge = el('daily-puzzle-badge');
  if (!badge) return;
  const profile = getProfile();
  const today = getTodayKey();
  if (profile.lastDailyPuzzleDate === today) {
    badge.textContent = '✅';
    badge.classList.add('is-solved');
  } else if (profile.dailyPuzzleStreak > 0) {
    badge.textContent = `🔥 ${profile.dailyPuzzleStreak}`;
    badge.classList.remove('is-solved');
  } else {
    badge.textContent = lang === 'en' ? 'NEW' : 'جديد';
    badge.classList.remove('is-solved');
  }
}

export function openDailyPuzzleModal({
  lang = 'ar',
  cardStyle = 'original',
  onProfileUpdated,
} = {}) {
  const modal = el('modal-daily-puzzle');
  const body = el('daily-puzzle-body');
  if (!modal || !body) return;

  modal.classList.add('open');

  const session = {
    mode: 'daily', // 'daily' | 'practice'
    dailyData: getDailyPuzzle(),
    practicePuzzle: null,
    seenPracticeIds: [],
    attempts: 0,
    wrongIds: new Set(),
    solved: false,
    revealedAnswer: false,
    lastRecordResult: null,
  };

  function getActivePuzzleInfo() {
    if (session.mode === 'daily') {
      return {
        isDaily: true,
        dateKey: session.dailyData.dateKey,
        puzzleNumber: session.dailyData.puzzleNumber,
        puzzle: session.dailyData.puzzle,
      };
    }
    if (!session.practicePuzzle) {
      const profile = getProfile();
      const excludes = [
        ...(profile.solvedPuzzleIds || []),
        ...session.seenPracticeIds,
        session.dailyData.puzzle.id,
      ];
      session.practicePuzzle = getPracticePuzzle(excludes, practiceCounter);
      session.seenPracticeIds.push(session.practicePuzzle.id);
    }
    return {
      isDaily: false,
      dateKey: session.dailyData.dateKey,
      puzzleNumber: session.dailyData.puzzleNumber,
      puzzle: session.practicePuzzle,
    };
  }

  function startPracticePuzzle() {
    practiceCounter += 1;
    const profile = getProfile();
    const excludes = [
      ...(profile.solvedPuzzleIds || []),
      ...session.seenPracticeIds,
      session.dailyData.puzzle.id,
    ];
    let nextPuzzle = getPracticePuzzle(excludes, practiceCounter);
    if (session.practicePuzzle && nextPuzzle.id === session.practicePuzzle.id) {
      nextPuzzle = getPracticePuzzle([session.practicePuzzle.id], practiceCounter + 1);
    }
    session.mode = 'practice';
    session.practicePuzzle = nextPuzzle;
    if (!session.seenPracticeIds.includes(nextPuzzle.id)) {
      session.seenPracticeIds.push(nextPuzzle.id);
    }
    session.attempts = 0;
    session.wrongIds = new Set();
    session.solved = false;
    session.revealedAnswer = false;
    session.lastRecordResult = null;
    render();
  }

  function switchToDaily() {
    session.mode = 'daily';
    session.dailyData = getDailyPuzzle();
    session.attempts = 0;
    session.wrongIds = new Set();
    session.solved = false;
    session.revealedAnswer = false;
    session.lastRecordResult = null;
    render();
  }

  function render() {
    const isAr = lang !== 'en';
    const profile = getProfile();
    const factions = getFactionsMap();
    const { isDaily, dateKey, puzzleNumber, puzzle } = getActivePuzzleInfo();
    const ts = puzzle.tableState || {};
    const diffMeta = DIFFICULTY_META[puzzle.difficulty] || DIFFICULTY_META.medium;
    const catMeta = CATEGORY_META[puzzle.category] || { ar: puzzle.category, en: puzzle.category };
    const dailyAlreadyDone = isDaily && profile.lastDailyPuzzleDate === dateKey;

    const opponentsHtml = (ts.opponents || [])
      .map((opp) => {
        const fMeta = opp.faction ? factions[opp.faction] : null;
        const factionBadge = fMeta
          ? `<span class="puzzle-faction-badge" style="border-color:${escapeHtml(fMeta.color)}55; color:${escapeHtml(fMeta.color)};">${escapeHtml(fMeta.icon)} ${escapeHtml(isAr ? fMeta.ar : fMeta.en)}</span>`
          : '';
        const claim = isAr ? opp.lastClaimAr : opp.lastClaimEn;
        return `
          <div class="puzzle-opp-card">
            <div class="puzzle-opp-head">
              <strong>${escapeHtml(opp.name)}</strong>
              <span class="puzzle-opp-stats">🪙 ${escapeHtml(opp.coins)} · 🎴 ×${escapeHtml(opp.cardsLeft)}</span>
            </div>
            ${factionBadge ? `<div class="puzzle-opp-faction">${factionBadge}</div>` : ''}
            <div class="puzzle-opp-quote">“${escapeHtml(claim)}”</div>
          </div>
        `;
      })
      .join('');

    const revealedHtml =
      Array.isArray(ts.revealedCards) && ts.revealedCards.length > 0
        ? ts.revealedCards
            .map((role) => {
              const meta = ROLE_META[role] || {};
              const label = isAr ? meta.ar || role : meta.en || role;
              return `<span class="puzzle-revealed-chip" style="border-color:${escapeHtml(meta.color || '#64748b')}55;">${escapeHtml(meta.icon || '🃏')} ${escapeHtml(label)}</span>`;
            })
            .join('')
        : `<span class="puzzle-empty-note">${isAr ? 'لا توجد أوراق مكشوفة' : 'No revealed cards'}</span>`;

    const metaChips = [
      `<span class="puzzle-meta-chip">🃏 ${isAr ? 'الكومة:' : 'Deck:'} <strong>${escapeHtml(ts.deckCount ?? 0)}</strong></span>`,
    ];
    if (ts.treasury !== null && ts.treasury !== undefined) {
      metaChips.push(
        `<span class="puzzle-meta-chip puzzle-chip-treasury">🏛️ ${isAr ? 'الخزينة:' : 'Treasury:'} <strong>${escapeHtml(ts.treasury)}</strong></span>`
      );
    }
    if (ts.yourFaction && factions[ts.yourFaction]) {
      const yf = factions[ts.yourFaction];
      metaChips.push(
        `<span class="puzzle-meta-chip" style="border-color:${escapeHtml(yf.color)}66; color:${escapeHtml(yf.color)};">${escapeHtml(yf.icon)} ${isAr ? 'طائفتك:' : 'Your Faction:'} <strong>${escapeHtml(isAr ? yf.ar : yf.en)}</strong></span>`
      );
    }
    if (ts.decree && ROYAL_DECREES[ts.decree]) {
      const dec = ROYAL_DECREES[ts.decree];
      metaChips.push(
        `<span class="puzzle-meta-chip puzzle-chip-decree" style="border-color:${escapeHtml(dec.color)}66; color:${escapeHtml(dec.color)};">${escapeHtml(dec.icon)} ${escapeHtml(isAr ? dec.ar : dec.en)}</span>`
      );
    }

    const handCardsHtml = (ts.yourCards || [])
      .map((role) => {
        const meta = ROLE_META[role] || {};
        const label = isAr ? meta.ar || role : meta.en || role;
        const src = getRoleCardSrc(role, cardStyle);
        return `
          <div class="puzzle-hand-card">
            <img src="${escapeHtml(src)}" alt="${escapeHtml(label)}" loading="lazy" />
            <span class="puzzle-hand-card-name">${escapeHtml(meta.icon || '')} ${escapeHtml(label)}</span>
          </div>
        `;
      })
      .join('');

    const finished = session.solved || session.revealedAnswer;
    const optionsHtml = (puzzle.options || [])
      .map((opt) => {
        const isWrong = session.wrongIds.has(opt.id);
        const isCorrect = finished && opt.id === puzzle.correctId;
        const classes = [
          'puzzle-option-btn',
          isWrong ? 'is-wrong' : '',
          isCorrect ? 'is-correct' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const disabled = finished || isWrong ? 'disabled' : '';
        return `
          <button type="button" class="${classes}" data-option-id="${escapeHtml(opt.id)}" ${disabled}>
            <span class="puzzle-option-icon">${escapeHtml(opt.icon || '🎯')}</span>
            <span class="puzzle-option-label">${escapeHtml(isAr ? opt.labelAr : opt.labelEn)}</span>
          </button>
        `;
      })
      .join('');

    const showRevealBtn = !finished && session.attempts >= 1;
    const xpEarned = session.lastRecordResult?.recorded ? session.lastRecordResult.xpGained : 0;

    const verdictHtml = finished
      ? `
        <div class="puzzle-verdict-box ${session.solved ? 'is-win' : 'is-reveal'}">
          <div class="puzzle-verdict-head">
            <strong>${
              session.solved
                ? isAr
                  ? '✅ تحليل صائب!'
                  : '✅ Sharp Read!'
                : isAr
                ? '💡 الإجابة الصحيحة'
                : '💡 Solution'
            }</strong>
            ${
              xpEarned > 0
                ? `<span class="puzzle-xp-pill">+${escapeHtml(xpEarned)} XP</span>`
                : dailyAlreadyDone && isDaily
                ? `<span class="puzzle-done-pill">${isAr ? 'مكتمل اليوم ✓' : 'Daily Completed ✓'}</span>`
                : ''
            }
          </div>
          <p class="puzzle-verdict-text">${escapeHtml(isAr ? puzzle.explanationAr : puzzle.explanationEn)}</p>
          <div class="puzzle-verdict-actions">
            ${
              isDaily
                ? `<button type="button" class="btn-secondary puzzle-share-btn" data-puzzle-action="share">📣 ${isAr ? 'مشاركة النتيجة' : 'Share Result'}</button>`
                : ''
            }
            <button type="button" class="btn-primary puzzle-next-btn" data-puzzle-action="next-practice">
              🎲 ${isAr ? 'لغز تدريبي جديد' : 'Next Practice Puzzle'}
            </button>
            ${
              !isDaily
                ? `<button type="button" class="btn-secondary" data-puzzle-action="back-daily">📅 ${isAr ? 'العودة للغز اليوم' : 'Back to Daily'}</button>`
                : ''
            }
          </div>
        </div>
      `
      : '';

    body.innerHTML = `
      <div class="puzzle-shell" dir="${isAr ? 'rtl' : 'ltr'}">
        <div class="puzzle-mode-tabs">
          <button type="button" class="puzzle-mode-tab${isDaily ? ' is-active' : ''}" data-puzzle-mode="daily">
            📅 ${isAr ? `لغز اليوم #${puzzleNumber}` : `Daily #${puzzleNumber}`}
            ${profile.lastDailyPuzzleDate === dateKey ? ' ✅' : ''}
          </button>
          <button type="button" class="puzzle-mode-tab${!isDaily ? ' is-active' : ''}" data-puzzle-mode="practice">
            🎯 ${isAr ? 'تدريب حر' : 'Practice'}
          </button>
        </div>

        <div class="puzzle-header-strip">
          <div class="puzzle-badges-row">
            <span class="puzzle-num-pill">${isDaily ? `#${escapeHtml(puzzleNumber)}` : isAr ? 'تدريب' : 'Practice'}</span>
            <span class="puzzle-diff-pill ${escapeHtml(diffMeta.cls)}">${escapeHtml(isAr ? diffMeta.ar : diffMeta.en)}</span>
            <span class="puzzle-cat-pill">${escapeHtml(isAr ? catMeta.ar : catMeta.en)}</span>
          </div>
          <span class="puzzle-streak-pill">🔥 ${escapeHtml(profile.dailyPuzzleStreak)}</span>
        </div>

        <h3 class="puzzle-title">${escapeHtml(isAr ? puzzle.titleAr : puzzle.titleEn)}</h3>

        <div class="puzzle-tabletop">
          <div class="puzzle-section-label">${isAr ? 'الخصوم على الطاولة' : 'Opponents at the Table'}</div>
          <div class="puzzle-opponents-grid">${opponentsHtml}</div>

          <div class="puzzle-meta-row">${metaChips.join('')}</div>

          <div class="puzzle-revealed-strip">
            <span class="puzzle-revealed-title">${isAr ? 'الأوراق المكشوفة:' : 'Revealed:'}</span>
            <div class="puzzle-revealed-list">${revealedHtml}</div>
          </div>

          <div class="puzzle-hand-box">
            <div class="puzzle-hand-header">
              <span>${isAr ? 'يدك السرية' : 'Your Secret Hand'}</span>
              <span class="puzzle-your-coins">🪙 ${escapeHtml(ts.yourCoins ?? 0)}</span>
            </div>
            <div class="puzzle-hand-cards">${handCardsHtml}</div>
          </div>
        </div>

        <div class="puzzle-situation-box">
          ${escapeHtml(isAr ? ts.situationAr : ts.situationEn)}
        </div>

        <div class="puzzle-options-list">${optionsHtml}</div>

        ${
          showRevealBtn
            ? `<div class="puzzle-helper-row">
                <button type="button" class="btn-secondary puzzle-reveal-btn" data-puzzle-action="reveal">
                  💡 ${isAr ? 'إظهار الحل' : 'Show Answer'}
                </button>
              </div>`
            : ''
        }

        ${verdictHtml}
      </div>
    `;

    body.querySelectorAll('[data-puzzle-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-puzzle-mode');
        if (mode === 'daily' && session.mode !== 'daily') {
          switchToDaily();
        } else if (mode === 'practice' && session.mode !== 'practice') {
          startPracticePuzzle();
        }
      });
    });

    body.querySelectorAll('[data-option-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (session.solved || session.revealedAnswer) return;
        const chosenId = btn.getAttribute('data-option-id');
        if (!chosenId || session.wrongIds.has(chosenId)) return;

        session.attempts += 1;
        if (chosenId === puzzle.correctId) {
          session.solved = true;
          if (typeof soundEngine.victory === 'function') {
            soundEngine.victory();
          } else if (typeof soundEngine.coin === 'function') {
            soundEngine.coin();
          }
          const result = recordPuzzleResult({
            dateKey,
            puzzleId: puzzle.id,
            isDaily,
          });
          session.lastRecordResult = result;
          updateDailyPuzzleHomeBadge(lang);
          if (typeof onProfileUpdated === 'function') {
            onProfileUpdated(result.profile);
          }
        } else {
          session.wrongIds.add(chosenId);
          if (typeof soundEngine.uiClick === 'function') {
            soundEngine.uiClick();
          }
        }
        render();
      });
    });

    const revealBtn = body.querySelector('[data-puzzle-action="reveal"]');
    if (revealBtn) {
      revealBtn.addEventListener('click', () => {
        session.revealedAnswer = true;
        render();
      });
    }

    const nextBtn = body.querySelector('[data-puzzle-action="next-practice"]');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => startPracticePuzzle());
    }

    const backDailyBtn = body.querySelector('[data-puzzle-action="back-daily"]');
    if (backDailyBtn) {
      backDailyBtn.addEventListener('click', () => switchToDaily());
    }

    const shareBtn = body.querySelector('[data-puzzle-action="share"]');
    if (shareBtn) {
      shareBtn.addEventListener('click', () => {
        const latestProfile = getProfile();
        const text = buildPuzzleShareText({
          puzzleNumber,
          solved: session.solved,
          attempts: Math.max(1, session.attempts),
          streak: latestProfile.dailyPuzzleStreak,
          lang,
        });
        copyTextToClipboard(text);
        showReactionToast({
          playerName: isAr ? 'لغز الخداع اليومي' : 'Daily Bluff Puzzle',
          playerColor: '#fbbf24',
          emoji: '🎭',
          text: isAr ? 'تم نسخ النتيجة بدون حرق الحل!' : 'Spoiler-free result copied!',
        });
      });
    }
  }

  render();
}

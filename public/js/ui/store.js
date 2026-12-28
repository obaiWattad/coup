import { TRANSLATIONS, t, applyTranslationsToDOM } from '../shared/i18n.js';
import { escapeHtml } from '../shared/roles.js';
import { soundEngine } from '../audio/soundEngine.js';
import { fxEngine } from '../fx/fxDirector.js';

function readStorage(storage, key, fallback = '') {
  try {
    return storage.getItem(key) ?? fallback;
  } catch (e) {
    return fallback;
  }
}

function writeStorage(storage, key, value) {
  try {
    storage.setItem(key, value);
  } catch (e) {}
}

function resolvePlayerId() {
  let id = readStorage(typeof sessionStorage !== 'undefined' ? sessionStorage : null, 'coup_player_id', '');
  if (!id) {
    id = 'p_' + Math.random().toString(36).slice(2, 10);
    if (typeof sessionStorage !== 'undefined') {
      writeStorage(sessionStorage, 'coup_player_id', id);
    }
  }
  return id;
}

const initialLang =
  typeof localStorage !== 'undefined' ? readStorage(localStorage, 'coup_lang', 'ar') || 'ar' : 'ar';
const initialCardStyle =
  typeof localStorage !== 'undefined'
    ? readStorage(localStorage, 'coup_card_style', 'original') || 'original'
    : 'original';
const initialName =
  typeof localStorage !== 'undefined' ? readStorage(localStorage, 'coup_player_name', '') : '';

export const RULES_HTML = {
  ar: `
    <div class="info-card green">
      <strong>🎯 الهدف من اللعبة:</strong>
      <p>يبدأ كل لاعب بـ <strong>عملتين</strong> و<strong>بطاقتين سريتين</strong>. آخر لاعب تبقى لديه بطاقة غير مكشوفة يفوز!</p>
    </div>
    <div class="info-card">
      <strong>🤥 الخداع والتحدي (Bluff & Challenge):</strong>
      <p>في دورك يمكنك تنفيذ حركة أي شخصية حتى لو لم تكن تملك بطاقتها! إذا شك فيك أحد اللاعبين وضغط <strong>تحدي (Challenge)</strong>:</p>
      <ul style="padding-inline-start: 1.2rem; margin-top: 0.3rem;">
        <li>إذا كنت <strong>تملك البطاقة فعلاً</strong>: يخسر المتحدي بطاقة، وتُبدّل بطاقتك بأخرى جديدة من الكومة.</li>
        <li>إذا كنت <strong>تكذب</strong>: تخسر أنت بطاقة وتُلغى حركتك!</li>
      </ul>
    </div>
    <div class="info-card gold">
      <strong>🛡️ الصد (Block):</strong>
      <p>يمكن صد بعض الحركات (مثل منع المساعدة الخارجية بالدوق، أو منع السرقة بالقبطان/السفير، أو منع الاغتيال بالكونتيسا). ويمكن أيضاً تحدي اللاعب الذي يقوم بالصد!</p>
    </div>
    <div class="info-card" style="border-inline-start-color: #ef4444;">
      <strong>🗡️ قواعد الاغتيال والكونتيسا (مهم):</strong>
      <ul style="padding-inline-start: 1.2rem; margin-top: 0.3rem;">
        <li>إذا انكشف خداع <strong>القاتل</strong> بالتحدي: يُلغى الاغتيال وتُعاد له الـ <strong>3 عملات</strong>، ويخسر بطاقة.</li>
        <li>إذا صدّت <strong>الكونتيسا</strong> الاغتيال بنجاح: تبقى الـ <strong>3 عملات</strong> مخصومة ولا تعود.</li>
        <li>إذا ادّعى المستهدف <strong>الكونتيسا كذباً</strong> وانكشف بالتحدي: يخسر <strong>بطاقتين</strong> (بطاقة لكشف الكذبة + بطاقة لتنفيذ الاغتيال).</li>
      </ul>
    </div>
    <div class="info-card" style="border-inline-start-color: #14b8a6;">
      <strong>👁️ طور المحقّق ومراسيم البلاط (Obai Edition):</strong>
      <ul style="padding-inline-start: 1.2rem; margin-top: 0.3rem;">
        <li><strong>المحقّق (Inquisitor):</strong> يستبدل السفير؛ يمكنه <strong>فحص بطاقة خصم سراً</strong> وإجباره على تبديلها أو إبقائها، أو تبديل بطاقة واحدة من الكومة، ويصد السرقة.</li>
        <li><strong>مراسيم البلاط:</strong> قوانين مؤقتة تقلب الجولة (دماء رخيصة، حظر المساعدات، ثمن الكذب مضاعف، انقلاب عاجل).</li>
        <li><strong>رادار الشك السري:</strong> اضغط على أي بطاقة مخفية للخصم لوضع تخمين لا يراه غيرك!</li>
      </ul>
    </div>
    <div class="info-card" style="border-inline-start-color: #f97316;">
      <strong>⚖️ الإصلاح والفصائل (10 لاعبين) ولغز الخداع اليومي:</strong>
      <ul style="padding-inline-start: 1.2rem; margin-top: 0.3rem;">
        <li><strong>الفصائل (🛡️ الموالون vs 🔥 الإصلاحيون):</strong> لا يمكنك استهداف لاعب من نفس فصيلك طالما يوجد خصم من الفصيل الآخر (الاستهداف يفتح للجميع عند توحد الفصيل).</li>
        <li><strong>تغيير الانتماء والاختلاس:</strong> ادفع 1 🪙 لتبديل فصيلك أو 2 🪙 لتحويل خصم إلى الخزانة. يمكنك أيضاً <strong>اختلاس الخزانة</strong> بالادعاء أنك لا تملك الدوق!</li>
        <li><strong>🧩 لغز الخداع اليومي:</strong> لغز تكتيكي يومي جديد مع وضع تدريب وحفظ لسلسلة الانتصارات.</li>
      </ul>
    </div>
  `,
  en: `
    <div class="info-card green">
      <strong>🎯 Objective:</strong>
      <p>Every player starts with <strong>2 coins</strong> and <strong>2 secret cards</strong>. Be the last player with an unrevealed card to win!</p>
    </div>
    <div class="info-card">
      <strong>🤥 Bluffing & Challenges:</strong>
      <p>You can claim ANY character's action on your turn, even if you don't hold that card! If another player clicks <strong>Challenge</strong>:</p>
      <ul style="padding-inline-start: 1.2rem; margin-top: 0.3rem;">
        <li>If you <strong>have the card</strong>: the challenger loses a card, and you draw a fresh replacement card.</li>
        <li>If you <strong>were bluffing</strong>: you lose a card and your action fails!</li>
      </ul>
    </div>
    <div class="info-card gold">
      <strong>🛡️ Blocking:</strong>
      <p>Foreign Aid, Steal, and Assassinate can be blocked by claiming Duke, Captain/Ambassador, or Contessa. Blocks can also be challenged!</p>
    </div>
    <div class="info-card" style="border-inline-start-color: #ef4444;">
      <strong>🗡️ Assassinate & Contessa Rules:</strong>
      <ul style="padding-inline-start: 1.2rem; margin-top: 0.3rem;">
        <li>If an <strong>Assassin</strong> bluff is caught by a challenge: the assassination fails, the <strong>3 coins are refunded</strong>, and the bluffer loses 1 card.</li>
        <li>If <strong>Contessa</strong> blocks successfully: the <strong>3 coins remain spent</strong>.</li>
        <li>If a target <strong>bluffs Contessa</strong> and gets caught: they lose <strong>2 cards</strong> (1 for the failed bluff + 1 for the assassination resolving).</li>
      </ul>
    </div>
    <div class="info-card" style="border-inline-start-color: #14b8a6;">
      <strong>👁️ Inquisitor Mode & Royal Decrees (Obai Edition):</strong>
      <ul style="padding-inline-start: 1.2rem; margin-top: 0.3rem;">
        <li><strong>Inquisitor:</strong> Replaces Ambassador. Can <strong>secretly examine</strong> an opponent card and force a swap or keep it, swap 1 card from the deck, and block Steal.</li>
        <li><strong>Royal Decrees:</strong> Rotating court rules (Cheap Blood, Aid Embargo, Double Bounty, Swift Coup).</li>
        <li><strong>Private Bluff Notes:</strong> Tap any hidden opponent card to pin a private guess only you can see.</li>
      </ul>
    </div>
    <div class="info-card" style="border-inline-start-color: #f97316;">
      <strong>⚖️ Reformation Factions (10 Players) & Daily Bluff Puzzle:</strong>
      <ul style="padding-inline-start: 1.2rem; margin-top: 0.3rem;">
        <li><strong>Factions (🛡️ Loyalist vs 🔥 Reformist):</strong> You cannot target allies of the same faction while an opponent from the other faction is alive (all targeting unlocks once everyone shares a faction).</li>
        <li><strong>Convert & Embezzle:</strong> Pay 1 🪙 to switch your faction or 2 🪙 to convert another player into the Treasury. Claim <strong>NO Duke</strong> to <strong>Embezzle</strong> the Treasury reserve!</li>
        <li><strong>🧩 Daily Bluff Puzzle:</strong> A fresh daily tactical puzzle plus Practice mode with streak tracking.</li>
      </ul>
    </div>
  `,
};

export const store = {
  lang: initialLang,
  cardStyle: initialCardStyle,
  peekActive: false,
  soundEnabled: soundEngine.enabled,
  fxEnabled: fxEngine.cinemaEnabled,
  myPlayerId: resolvePlayerId(),
  myPlayerName: initialName,
  transportMode: 'detecting',
  isServerlessHost: false,
  hostTransportStatus: 'idle',
  roomState: null,
  activeTab: 'create',
  selectedAction: null,
  selectedTargetId: null,
  exchangeSelection: [],
  lastRenderedState: null,
  lastMyTurn: false,
  prevCoinsMap: {},
  prevPhaseKey: '',
  trackerOpen: false,
  prevLogTopId: null,
  prevAlertSig: '',
  lastArenaCardSig: '',
  bluffNotes: {},
  activeNoteTarget: null,
  profileSyncedMatchKey: '',
  lastMatchStateName: '',
};

export const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

export function triggerHaptic(pattern) {
  try {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(pattern);
    }
  } catch (e) {}
}

function fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand('copy');
    ta.remove();
  } catch (e) {}
}

export function copyTextToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  }
  fallbackCopy(text);
  return Promise.resolve();
}

export function sanitizeRoomCode(raw) {
  return String(raw || '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6);
}

export function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  const target = el(screenId);
  if (target) target.classList.add('active');
  const inGame = screenId === 'screen-game';
  document.body.classList.toggle('in-game', inGame);
  if (!inGame) {
    document.body.classList.remove('has-active-prompt');
    store.lastArenaCardSig = '';
  }
  if (!inGame && store.peekActive) {
    store.peekActive = false;
    const btn = el('btn-toggle-peek');
    const icon = el('peek-icon');
    if (btn && icon) {
      btn.setAttribute('aria-pressed', 'false');
      icon.textContent = '👁️';
      const label = btn.querySelector('.peek-label');
      if (label) label.textContent = t(store.lang, 'btn_hide_cards');
    }
  }
  window.scrollTo(0, 0);
}

export function showHomeError(msg) {
  const box = el('home-error-msg');
  if (!box) return;
  if (!msg) {
    box.style.display = 'none';
    return;
  }
  box.textContent = msg;
  box.style.display = 'block';
}

export function showSeatBubble(playerId, emoji, text) {
  if (!playerId || typeof document === 'undefined') return;
  const seat = document.querySelector(`.player-seat-card[data-seat-player-id="${playerId}"]`);
  if (!seat) return;
  const existing = seat.querySelector('.seat-speech-bubble');
  if (existing) existing.remove();
  const bubble = document.createElement('div');
  bubble.className = 'seat-speech-bubble';
  const shortText = String(text || '').slice(0, 26);
  bubble.innerHTML = `<span>${escapeHtml(emoji || '💬')}</span> <span>${escapeHtml(shortText)}</span>`;
  seat.appendChild(bubble);
  setTimeout(() => bubble.remove(), 2900);
}

export function showReactionToast({ playerId, playerName, playerColor, emoji, text, isCallout } = {}) {
  const container = el('toast-container');
  if (!container) return;
  const item = document.createElement('div');
  item.className = 'reaction-toast';
  item.innerHTML = `
    <span style="font-size: 1.3rem;">${escapeHtml(emoji || '💬')}</span>
    <div>
      <div style="font-size: 0.75rem; color: ${playerColor || '#38bdf8'};">${escapeHtml(playerName || 'Player')}</div>
      <div style="font-size: 0.85rem;">${escapeHtml(text || '')}</div>
    </div>
  `;
  container.appendChild(item);
  if (isCallout && typeof soundEngine.callout === 'function') soundEngine.callout();
  else if (typeof soundEngine.emoji === 'function') soundEngine.emoji();
  else soundEngine.card();
  if (playerId && document.body.classList.contains('in-game')) {
    showSeatBubble(playerId, emoji, text);
  }
  setTimeout(() => item.remove(), 3500);
}

export function shareGameUrl(customRoomCode, _isHost) {
  const baseUrl = window.location.href.split('?')[0].split('#')[0];
  const shareUrl = customRoomCode ? `${baseUrl}?room=${customRoomCode}` : baseUrl;
  const shareText = customRoomCode
    ? store.lang === 'ar'
      ? `تعال العب معي لعبة COUP أونلاين! كود الغرفة: ${customRoomCode}\n${shareUrl}`
      : `Join my COUP Online room! Code: ${customRoomCode}\n${shareUrl}`
    : store.lang === 'ar'
    ? `العب لعبة COUP الخداع الجماعية أونلاين مجاناً مع أصدقائك:\n${shareUrl}`
    : `Play COUP Online with friends for free:\n${shareUrl}`;

  if (typeof navigator !== 'undefined' && navigator.share) {
    navigator
      .share({
        title: 'COUP Online — ObaiTech',
        text: shareText,
        url: shareUrl,
      })
      .catch(() => {});
  } else {
    copyTextToClipboard(shareUrl);
    showReactionToast({
      playerName: 'ObaiTech',
      playerColor: '#d946ef',
      emoji: '📣',
      text: store.lang === 'ar' ? 'تم نسخ رابط اللعبة! أرسله لأصدقائك' : 'Game link copied!',
    });
  }
}

export function updateConnectionBadge(mode = store.transportMode) {
  if (mode) store.transportMode = mode;
  const txtEl = el('connection-mode-text');
  if (!txtEl) return;
  if (store.transportMode === 'socketio') {
    txtEl.textContent = store.lang === 'ar' ? 'متصل بالخادم (Server)' : 'Server Online';
  } else {
    txtEl.textContent = store.lang === 'ar' ? 'متصل أونلاين (P2P)' : 'P2P Online Ready';
  }
}

export function updateHomeTabUI() {
  const isCreate = store.activeTab === 'create';
  const tabCreate = el('tab-create');
  const tabJoin = el('tab-join');
  const joinCodeGroup = el('join-code-group');
  const submitRoomText = el('submit-room-text');
  if (tabCreate) tabCreate.classList.toggle('active', isCreate);
  if (tabJoin) tabJoin.classList.toggle('active', !isCreate);
  if (joinCodeGroup) joinCodeGroup.style.display = isCreate ? 'none' : 'block';
  if (submitRoomText) {
    const dict = TRANSLATIONS[store.lang] || TRANSLATIONS.ar;
    submitRoomText.textContent = isCreate ? dict.btn_create_room : dict.btn_join_room;
  }
  showHomeError('');
}

export function updateSoundLabel() {
  const iconEl = el('sound-icon');
  if (!iconEl) return;
  store.soundEnabled = Boolean(soundEngine.enabled);
  iconEl.textContent = store.soundEnabled
    ? store.lang === 'ar'
      ? 'مفعّل'
      : 'ON'
    : store.lang === 'ar'
    ? 'صامت'
    : 'OFF';
}

export function updateFxModeLabel() {
  const labelEl = el('fx-mode-label');
  if (!labelEl) return;
  const on = Boolean(fxEngine && fxEngine.cinemaEnabled);
  store.fxEnabled = on;
  labelEl.textContent = on
    ? store.lang === 'ar'
      ? 'مفعّل'
      : 'ON'
    : store.lang === 'ar'
    ? 'خفيف'
    : 'Light';
}

export function applyLanguage(onAfterApply) {
  applyTranslationsToDOM(store.lang);
  const langLabel = el('lang-label');
  if (langLabel) langLabel.textContent = store.lang === 'ar' ? 'English' : 'العربية';

  const rulesBody = el('rules-modal-body');
  if (rulesBody) rulesBody.innerHTML = RULES_HTML[store.lang] || RULES_HTML.ar;

  updateSoundLabel();
  updateFxModeLabel();
  updateHomeTabUI();
  updateConnectionBadge();
  if (typeof onAfterApply === 'function') onAfterApply();
}

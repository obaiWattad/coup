export const CLASSIC_ROLES = ['duke', 'assassin', 'captain', 'ambassador', 'contessa'];
export const INQUISITOR_ROLES = ['duke', 'assassin', 'captain', 'inquisitor', 'contessa'];
export const ALL_ROLES = ['duke', 'assassin', 'captain', 'ambassador', 'inquisitor', 'contessa'];
export const ROLES = CLASSIC_ROLES;

export const BOT_PERSONALITIES = {
  reckless: {
    id: 'reckless',
    icon: '🔥',
    ar: 'متهور',
    en: 'Reckless',
    color: '#ef4444',
    bluffRate: 0.42,
    challengeRate: 0.16,
    aggression: 0.85,
  },
  skeptic: {
    id: 'skeptic',
    icon: '🧐',
    ar: 'شكّاك',
    en: 'Skeptic',
    color: '#f59e0b',
    bluffRate: 0.18,
    challengeRate: 0.34,
    aggression: 0.55,
  },
  diplomat: {
    id: 'diplomat',
    icon: '🕊️',
    ar: 'دبلوماسي',
    en: 'Diplomat',
    color: '#34d399',
    bluffRate: 0.2,
    challengeRate: 0.1,
    aggression: 0.4,
  },
  calculator: {
    id: 'calculator',
    icon: '🧠',
    ar: 'حاسب',
    en: 'Calculator',
    color: '#38bdf8',
    bluffRate: 0.24,
    challengeRate: 0.2,
    aggression: 0.65,
  },
};

export const ROYAL_DECREES = {
  cheap_blood: {
    id: 'cheap_blood',
    icon: '🩸',
    ar: 'دماء رخيصة',
    en: 'Cheap Blood',
    descAr: 'الاغتيال يكلّف عملتين فقط بدل 3',
    descEn: 'Assassinate costs 2 coins instead of 3',
    color: '#ef4444',
  },
  aid_embargo: {
    id: 'aid_embargo',
    icon: '🚫',
    ar: 'حظر المساعدات',
    en: 'Aid Embargo',
    descAr: 'المساعدة الخارجية ممنوعة حالياً',
    descEn: 'Foreign Aid is banned this decree',
    color: '#f59e0b',
  },
  double_bounty: {
    id: 'double_bounty',
    icon: '⚖️',
    ar: 'ثمن الكذب مضاعف',
    en: 'Double Bounty',
    descAr: 'كاشف الكذبة يأخذ حتى عملتين من الكاذب',
    descEn: 'Catching a bluff steals up to 2 coins',
    color: '#d946ef',
  },
  coup_discount: {
    id: 'coup_discount',
    icon: '⚡',
    ar: 'انقلاب عاجل',
    en: 'Swift Coup',
    descAr: 'الانقلاب يكلّف 6 عملات فقط بدل 7',
    descEn: 'Coup costs 6 coins instead of 7',
    color: '#fbbf24',
  },
};

export const FACTIONS = {
  loyalist: { id: 'loyalist', icon: '🛡️', ar: 'الموالون', en: 'Loyalist', color: '#3b82f6' },
  reformist: { id: 'reformist', icon: '🔥', ar: 'الإصلاحيون', en: 'Reformist', color: '#f97316' },
};

export const PLAYER_COLORS = [
  '#f59e0b', // Amber/Gold
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#10b981', // Emerald
  '#ef4444', // Crimson
  '#f97316', // Orange
  '#14b8a6', // Teal
  '#6366f1', // Indigo
  '#eab308', // Yellow
];

export const ROLE_META = {
  duke: {
    en: 'Duke',
    ar: 'الدوق',
    icon: '👑',
    color: '#d946ef',
    fxColor: '#d946ef',
    originalImg: 'assets/cards/modern-duke.jpg',
    hdImg: 'assets/cards/duke.jpg',
    actionAr: 'ضريبة (Tax): يسحب 3 عملات من الخزينة فوراً.',
    actionEn: 'Tax: Collect 3 coins from the treasury.',
    blockAr: 'يمنع أي لاعب آخر من أخذ المساعدة الخارجية (Foreign Aid).',
    blockEn: 'Blocks Foreign Aid (+2 coins).',
    tipAr: 'أقوى بطاقة لجمع العملات بسرعة في بداية اللعبة!',
    tipEn: 'The fastest way to build wealth early in the game.',
  },
  assassin: {
    en: 'Assassin',
    ar: 'القاتل',
    icon: '🗡️',
    color: '#64748b',
    fxColor: '#ef4444',
    originalImg: 'assets/cards/modern-assassin.jpg',
    hdImg: 'assets/cards/assassin.jpg',
    actionAr: 'اغتيال (Assassinate): ادفع 3 عملات لإجبار خصم على خسارة بطاقة.',
    actionEn: 'Assassinate: Pay 3 coins to force a target to lose an influence.',
    blockAr: 'لا يصد أي حركة.',
    blockEn: 'Cannot block any action.',
    tipAr: 'احذر: يمكن للكونتيسا (Contessa) صد الاغتيال وتضيع عليك الـ 3 عملات!',
    tipEn: 'Can be blocked by Contessa. Challenging a real Assassin costs 2 cards!',
  },
  captain: {
    en: 'Captain',
    ar: 'القبطان',
    icon: '⚓',
    color: '#38bdf8',
    fxColor: '#38bdf8',
    originalImg: 'assets/cards/modern-captain.jpg',
    hdImg: 'assets/cards/captain.jpg',
    actionAr: 'سرقة (Steal): اسرق عملتين من أي لاعب آخر.',
    actionEn: 'Steal: Take up to 2 coins from another player.',
    blockAr: 'يمنع القبطان الآخر من سرقة عملاتك.',
    blockEn: 'Blocks another player from stealing from you.',
    tipAr: 'رائع لإبطاء اللاعبين الأغنياء ومنعهم من الوصول لـ 7 عملات.',
    tipEn: 'Great for slowing down rich opponents while boosting your coins.',
  },
  ambassador: {
    en: 'Ambassador',
    ar: 'السفير',
    icon: '🔄',
    color: '#a3e635',
    fxColor: '#a3e635',
    originalImg: 'assets/cards/modern-ambassador.jpg',
    hdImg: 'assets/cards/ambassador.jpg',
    actionAr: 'تبديل (Exchange): اسحب بطاقتين من الكومة، اختر ما تريد، وأرجع الباقي.',
    actionEn: 'Exchange: Draw 2 cards from the Court Deck and swap with your hand.',
    blockAr: 'يمنع القبطان من سرقة عملاتك.',
    blockEn: 'Blocks another player from stealing from you.',
    tipAr: 'يمنحك معرفة بالبطاقات الموجودة في الكومة ويحميك من السرقة!',
    tipEn: 'Lets you cycle weak cards and protects your coins from Captains.',
  },
  contessa: {
    en: 'Contessa',
    ar: 'الكونتيسا',
    icon: '💎',
    color: '#ef4444',
    fxColor: '#ef4444',
    originalImg: 'assets/cards/modern-contessa.jpg',
    hdImg: 'assets/cards/contessa.jpg',
    actionAr: 'لا تملك حركة هجومية في دورك.',
    actionEn: 'No active turn action.',
    blockAr: 'تمنع وتصد حركة الاغتيال (Assassinate) الموجهة ضدك!',
    blockEn: 'Blocks an Assassination attempt against you.',
    tipAr: 'درعك الواقي ضد القاتل! كثيراً ما يدّعيها اللاعبون خداعاً لإنقاذ آخر بطاقة لديهم.',
    tipEn: 'Your ultimate shield against Assassins—frequently bluffed when in danger!',
  },
  inquisitor: {
    en: 'Inquisitor',
    ar: 'المحقّق',
    icon: '👁️',
    color: '#14b8a6',
    fxColor: '#14b8a6',
    originalImg: 'assets/cards/modern-inquisitor.jpg',
    hdImg: 'assets/cards/inquisitor.jpg',
    actionAr: 'فحص سري: انظر لبطاقة خصم وأجبره على تبديلها أو إبقائها، أو بدّل بطاقة واحدة من الكومة.',
    actionEn: 'Examine: Secretly inspect 1 opponent card and force a swap or let them keep it, OR exchange 1 card with the deck.',
    blockAr: 'يمنع القبطان من سرقة عملاتك.',
    blockEn: 'Blocks another player from stealing from you.',
    tipAr: 'يكشف الكاذبين بلا مخاطرة تحدي! بديل السفير في طور المحقّق.',
    tipEn: 'Exposes bluffs without risking a challenge! Replaces Ambassador in Inquisitor mode.',
  },
};

export const ACTION_META = {
  income: { ar: 'دخل', en: 'Income', icon: '💰', role: null, accent: '#fbbf24' },
  foreign_aid: { ar: 'مساعدة خارجية', en: 'Foreign Aid', icon: '🤝', role: null, accent: '#fbbf24' },
  coup: { ar: 'انقلاب', en: 'COUP', icon: '⚡', role: null, accent: '#f59e0b' },
  tax: { ar: 'ضريبة الدوق', en: 'Tax', icon: '👑', role: 'duke', accent: '#d946ef' },
  assassinate: { ar: 'اغتيال', en: 'Assassinate', icon: '🗡️', role: 'assassin', accent: '#ef4444' },
  steal: { ar: 'سرقة', en: 'Steal', icon: '⚓', role: 'captain', accent: '#38bdf8' },
  exchange: { ar: 'تبديل بطاقات', en: 'Exchange', icon: '🔄', role: 'ambassador', accent: '#a3e635' },
  examine: { ar: 'فحص سري', en: 'Examine', icon: '👁️', role: 'inquisitor', accent: '#14b8a6' },
  convert_self: { ar: 'تغيير الانتماء', en: 'Convert Self', icon: '⚖️', role: null, accent: '#f97316' },
  convert_other: { ar: 'تحويل لاعب', en: 'Convert Player', icon: '🔀', role: null, accent: '#3b82f6' },
  embezzle: { ar: 'اختلاس الخزانة', en: 'Embezzle', icon: '🏛️', role: 'duke', accent: '#fbbf24' },
};

export function roleAr(role) {
  return ROLE_META[role]?.ar || String(role || '').toUpperCase();
}

export function roleLabel(role, lang = 'ar') {
  const meta = ROLE_META[role];
  if (!meta) return String(role || '').toUpperCase();
  return lang === 'en' ? meta.en : meta.ar;
}

export function getRoleCardSrc(role, cardStyle = 'original') {
  const meta = ROLE_META[role];
  if (!meta) return 'assets/cards/back.jpg';
  return cardStyle === 'hd' ? meta.hdImg : meta.originalImg;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const ROLES = ['duke', 'assassin', 'captain', 'ambassador', 'contessa'];

export const PLAYER_COLORS = [
  '#f59e0b', // Amber/Gold
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#10b981', // Emerald
  '#ef4444', // Crimson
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
};

export const ACTION_META = {
  income: { ar: 'دخل', en: 'Income', icon: '💰', role: null, accent: '#fbbf24' },
  foreign_aid: { ar: 'مساعدة خارجية', en: 'Foreign Aid', icon: '🤝', role: null, accent: '#fbbf24' },
  coup: { ar: 'انقلاب', en: 'COUP', icon: '⚡', role: null, accent: '#f59e0b' },
  tax: { ar: 'ضريبة الدوق', en: 'Tax', icon: '👑', role: 'duke', accent: '#d946ef' },
  assassinate: { ar: 'اغتيال', en: 'Assassinate', icon: '🗡️', role: 'assassin', accent: '#ef4444' },
  steal: { ar: 'سرقة', en: 'Steal', icon: '⚓', role: 'captain', accent: '#38bdf8' },
  exchange: { ar: 'تبديل بطاقات', en: 'Exchange', icon: '🔄', role: 'ambassador', accent: '#a3e635' },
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

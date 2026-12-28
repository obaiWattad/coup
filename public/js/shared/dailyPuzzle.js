/**
 * Daily Bluff Puzzle (لغز الخداع اليومي)
 * Pure, zero-DOM ES module with 18 handcrafted Coup tactical puzzles.
 */

const VALID_ROLES = new Set([
  'duke',
  'assassin',
  'captain',
  'ambassador',
  'inquisitor',
  'contessa',
]);

export const PUZZLE_BANK = [
  // ================= 5 BLUFF SPOTTER =================
  {
    id: 'bs-1',
    difficulty: 'easy',
    category: 'bluff_spotter',
    titleAr: 'الدوق المستحيل',
    titleEn: 'The Impossible Duke',
    tableState: {
      yourCoins: 3,
      yourCards: ['duke', 'captain'],
      revealedCards: ['duke', 'duke', 'assassin'],
      deckCount: 6,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Zaid',
          coins: 2,
          cardsLeft: 2,
          faction: null,
          lastClaimAr: 'أطالب بالضريبة (+3) بصفتي الدوق!',
          lastClaimEn: 'I claim Tax (+3) as the Duke!',
        },
        {
          name: 'Tariq',
          coins: 3,
          cardsLeft: 2,
          faction: null,
          lastClaimAr: 'أخذتُ دخلاً عادياً (+1)',
          lastClaimEn: 'Took Income (+1)',
        },
      ],
      situationAr: 'أعلن زيد أخذ ضريبة الدوق (+3 عملات). انظر ليدك والبطاقات المكشوفة على الطاولة — ماذا تفعل؟',
      situationEn: 'Zaid just declared Duke Tax (+3 coins). Check your hand and the revealed cards on the table — what is your move?',
    },
    options: [
      { id: 'challenge', icon: '⚡', labelAr: 'تحدّي زيد فوراً!', labelEn: 'Challenge Zaid immediately!' },
      { id: 'pass', icon: '🤝', labelAr: 'السماح له بالضريبة', labelEn: 'Let Tax resolve' },
      { id: 'steal_later', icon: '⚓', labelAr: 'انتظر دورك واسرق منه', labelEn: 'Wait and Steal on your turn' },
    ],
    correctId: 'challenge',
    explanationAr: 'الورق يكشف المستور: هناك 3 نسخ فقط من الدوق في اللعبة (1 في يدك + 2 مكشوفة). زيد يكذب بنسبة 100% — تحدّيه يُفقده بطاقة بلا أي مخاطرة!',
    explanationEn: 'Pure card counting: only 3 Dukes exist in the deck (1 in your hand + 2 revealed). Zaid is 100% bluffing — challenging guarantees he loses an influence!',
  },
  {
    id: 'bs-2',
    difficulty: 'easy',
    category: 'bluff_spotter',
    titleAr: 'صفر كونتيسا متبقية',
    titleEn: 'Zero Contessas Left',
    tableState: {
      yourCoins: 4,
      yourCards: ['assassin', 'contessa'],
      revealedCards: ['contessa', 'contessa', 'duke'],
      deckCount: 8,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Layla',
          coins: 2,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'أصدّ الاغتيال بالكونتيسا!',
          lastClaimEn: 'I block Assassinate with Contessa!',
        },
        {
          name: 'Omar',
          coins: 4,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'تبديل السفير',
          lastClaimEn: 'Used Ambassador Exchange',
        },
      ],
      situationAr: 'دفعتَ 3 عملات لاغتيال ليلى (تملك بطاقة واحدة أخيرة)، فادّعت الكونتيسا للصد! ما القرار الحاسم؟',
      situationEn: 'You paid 3 coins to Assassinate Layla (1 card left), and she claims Contessa to block! What is the winning call?',
    },
    options: [
      { id: 'challenge_block', icon: '⚡', labelAr: 'تحدّي صد الكونتيسا!', labelEn: 'Challenge her Contessa block!' },
      { id: 'accept_block', icon: '😔', labelAr: 'قبول الصد وخسارة 3 عملات', labelEn: 'Accept the block and lose 3 coins' },
      { id: 'coup_next', icon: '👑', labelAr: 'تجاهلها والانتظار لانقلاب', labelEn: 'Ignore and save for Coup' },
    ],
    correctId: 'challenge_block',
    explanationAr: 'أنت تحمل كونتيسا واحدة وهناك اثنتان مكشوفتان على الطاولة = كل الـ 3 نسخ محسوبة! ليلى عاجزة عن امتلاك الكونتيسا وتحدّيها يُخرجها فوراً.',
    explanationEn: 'You hold 1 Contessa and 2 are already revealed = all 3 copies are accounted for! Layla cannot hold Contessa, so challenging eliminates her on the spot.',
  },
  {
    id: 'bs-3',
    difficulty: 'medium',
    category: 'bluff_spotter',
    titleAr: 'القبطان الشبح',
    titleEn: 'The Phantom Captain',
    tableState: {
      yourCoins: 3,
      yourCards: ['captain', 'duke'],
      revealedCards: ['captain', 'captain', 'assassin'],
      deckCount: 6,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Noor',
          coins: 4,
          cardsLeft: 2,
          faction: null,
          lastClaimAr: 'أسرق عملتين منك بصفتي القبطان!',
          lastClaimEn: 'Stealing 2 coins from you as Captain!',
        },
        {
          name: 'Tariq',
          coins: 2,
          cardsLeft: 2,
          faction: null,
          lastClaimAr: 'مساعدة خارجية (+2)',
          lastClaimEn: 'Took Foreign Aid (+2)',
        },
      ],
      situationAr: 'نور تحاول سرقة عملتين منك مدّعية القبطان. يمكنك الصد بقبطانك الحقيقي أو التحدي — أيهما الأفضل؟',
      situationEn: 'Noor claims Captain to steal 2 coins from you. You can block with your Captain or Challenge — which play is strictly better?',
    },
    options: [
      { id: 'challenge', icon: '⚡', labelAr: 'تحدّي نور (كذبة مؤكدة!)', labelEn: 'Challenge Noor (100% Bluff!)' },
      { id: 'block_captain', icon: '🛡️', labelAr: 'صد السرقة بالقبطان', labelEn: 'Block Steal with Captain' },
      { id: 'allow', icon: '💸', labelAr: 'السماح بالسرقة', labelEn: 'Allow the Steal' },
    ],
    correctId: 'challenge',
    explanationAr: 'قبطانان مكشوفان + قبطان في يدك = 3/3 قباطنة! الصد يمنع السرقة فقط ويبقي بطاقتَي نور، أما التحدي فيضمن إفقادها بطاقة بلا أي خطر.',
    explanationEn: '2 Captains revealed + 1 in your hand = all 3 Captains accounted for! Blocking only stops the steal, while Challenging guarantees Noor loses an influence with zero risk.',
  },
  {
    id: 'bs-4',
    difficulty: 'medium',
    category: 'bluff_spotter',
    titleAr: 'سفير من العدم',
    titleEn: 'Ambassador From Thin Air',
    tableState: {
      yourCoins: 4,
      yourCards: ['ambassador', 'captain'],
      revealedCards: ['ambassador', 'ambassador', 'duke', 'assassin'],
      deckCount: 6,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Kareem',
          coins: 5,
          cardsLeft: 2,
          faction: null,
          lastClaimAr: 'أصدّ سرقتك بالسفير!',
          lastClaimEn: 'I block your Steal with Ambassador!',
        },
        {
          name: 'Salma',
          coins: 2,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'دخل (+1)',
          lastClaimEn: 'Took Income (+1)',
        },
      ],
      situationAr: 'أعلنتَ السرقة على كريم (5 عملات)، فاختار الصد مدّعياً السفير تحديداً! ماذا تفعل الآن؟',
      situationEn: 'You targeted Kareem (5 coins) with Steal, and he specifically claimed Ambassador to block! Your move?',
    },
    options: [
      { id: 'challenge_amb', icon: '⚡', labelAr: 'تحدّي السفير (كذبة مؤكدة!)', labelEn: 'Challenge Ambassador (100% Bluff!)' },
      { id: 'let_block', icon: '🤝', labelAr: 'اتركه يصد وتراجع', labelEn: 'Respect the block' },
      { id: 'pass_turn', icon: '⏭️', labelAr: 'انتظر لعلّه يبدّل لاحقاً', labelEn: 'Wait for next turn' },
    ],
    correctId: 'challenge_amb',
    explanationAr: 'أنت تملك سفيراً وهناك سفيران مكشوفان (المجموع 3/3). بتحدي صدّه تربح العملتين وتُفقد كريم بطاقة فوراً!',
    explanationEn: 'You hold 1 Ambassador and 2 are revealed (3/3 total). Challenging his block wins both the 2 stolen coins and forces Kareem to lose a card!',
  },
  {
    id: 'bs-5',
    difficulty: 'hard',
    category: 'bluff_spotter',
    titleAr: 'قاتل نهاية الجولة',
    titleEn: 'Late-Game Assassin Bluff',
    tableState: {
      yourCoins: 4,
      yourCards: ['duke', 'assassin'],
      revealedCards: ['assassin', 'assassin', 'captain', 'contessa', 'ambassador', 'duke'],
      deckCount: 6,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Rami',
          coins: 3,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'أدفع 3 عملات لاغتيالك بالقاتل!',
          lastClaimEn: 'Paying 3 coins to Assassinate you!',
        },
      ],
      situationAr: 'مواجهة 1 ضد 1! رامي (بطاقة واحدة و3 عملات) يعلن اغتيالك بالقاتل. كيف تحسم المباراة فوراً؟',
      situationEn: '1v1 showdown! Rami (1 card left, 3 coins) declares Assassinate against you. How do you win on the spot?',
    },
    options: [
      { id: 'challenge_assassin', icon: '⚡', labelAr: 'تحدّي القاتل = فوز فوري!', labelEn: 'Challenge Assassin = Instant Win!' },
      { id: 'bluff_contessa', icon: '💎', labelAr: 'خادع بالكونتيسا للصد', labelEn: 'Bluff Contessa to block' },
      { id: 'take_hit', icon: '💔', labelAr: 'تحمّل الضربة وبادلها بانقلاب', labelEn: 'Take the hit and Coup later' },
    ],
    correctId: 'challenge_assassin',
    explanationAr: 'القاتلان المكشوفان + القاتل في يدك = 3/3 قتلة! رامي لا يملك القاتل بالتأكيد؛ الخداع بالكونتيسا يترك له فرصة، أما التحدي فيُنهي المباراة فوراً لصالحك.',
    explanationEn: '2 Assassins revealed + 1 in your hand = all 3 Assassins accounted for! Bluffing Contessa lets him survive, whereas Challenging ends the match immediately.',
  },

  // ================= 4 ENDGAME MATH =================
  {
    id: 'em-1',
    difficulty: 'easy',
    category: 'endgame_math',
    titleAr: 'قانون الـ 10 عملات الإلزامي',
    titleEn: 'Forced Coup at 10 Coins',
    tableState: {
      yourCoins: 10,
      yourCards: ['assassin', 'duke'],
      revealedCards: ['duke', 'captain', 'captain', 'ambassador', 'contessa', 'assassin'],
      deckCount: 6,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Sami',
          coins: 4,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'ألمّح بأنني أملك الكونتيسا...',
          lastClaimEn: 'Hinting that I hold Contessa...',
        },
      ],
      situationAr: 'معك 10 عملات تماماً، وسامي ببطاقة أخيرة يلمّح أنه يملك الكونتيسا. ما الخطوة القانونية والمضمونة؟',
      situationEn: 'You have 10 coins and Sami (1 card left) is hinting at Contessa. What is the legal, guaranteed winning play?',
    },
    options: [
      { id: 'coup', icon: '💥', labelAr: 'انقلاب (Coup) على سامي (-7 عملات)', labelEn: 'Coup Sami (-7 coins)' },
      { id: 'assassinate', icon: '🗡️', labelAr: 'اغتيال سامي (-3 عملات)', labelEn: 'Assassinate Sami (-3 coins)' },
      { id: 'tax', icon: '👑', labelAr: 'ضريبة الدوق (+3 عملات)', labelEn: 'Duke Tax (+3 coins)' },
    ],
    correctId: 'coup',
    explanationAr: 'عندما تبدأ دورك بـ 10 عملات أو أكثر يُلزمك القانون بتنفيذ الانقلاب (Coup) حصراً — والأجمل أنه لا يُصد ولا يُتحدى ويفوز باللعبة فوراً!',
    explanationEn: 'Starting your turn with 10+ coins legally forces you to Coup — and Coup cannot be blocked or challenged, locking in the win!',
  },
  {
    id: 'em-2',
    difficulty: 'medium',
    category: 'endgame_math',
    titleAr: 'فخ الخسارة المزدوجة',
    titleEn: 'The Double-Loss Assassination Trap',
    tableState: {
      yourCoins: 2,
      yourCards: ['duke', 'captain'],
      revealedCards: ['assassin', 'duke', 'ambassador', 'captain'],
      deckCount: 7,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Lina',
          coins: 3,
          cardsLeft: 2,
          faction: null,
          lastClaimAr: 'أدفع 3 عملات لاغتيالك!',
          lastClaimEn: 'Paying 3 coins to Assassinate you!',
        },
      ],
      situationAr: 'مباراة 1 ضد 1! معك بطاقتان (بلا كونتيسا) ولينا تهاجمك بالاغتيال ومعها بطاقتان. بقي قاتلان مخفيان. ما أسلم قرار؟',
      situationEn: '1v1! You have 2 cards (no Contessa) and Lina (2 cards) targets you with Assassinate. 2 Assassins remain unseen. Safest play?',
    },
    options: [
      { id: 'accept_hit', icon: '🛡️', labelAr: 'تقبّل الضربة (تخسر بطاقة وتبقى حياً)', labelEn: 'Accept the hit (lose 1 card, stay alive)' },
      { id: 'challenge', icon: '⚡', labelAr: 'تحدّي لينا على القاتل', labelEn: 'Challenge Lina’s Assassin' },
      { id: 'bluff_contessa', icon: '💎', labelAr: 'ادّعاء الكونتيسا خداعاً', labelEn: 'Bluff Contessa to block' },
    ],
    correctId: 'accept_hit',
    explanationAr: 'لو تحدّيتَ القاتل أو خدعتَ بالكونتيسا وتم كشفك، ستخسر بطاقتين معاً (بطاقة للتحدي الخاسر + بطاقة للاغتيال) وتخرج فوراً! تقبّل الضربة يبقيك في اللعبة ببطاقة واحدة.',
    explanationEn: 'Challenging a real Assassin or getting caught bluffing Contessa costs 2 cards at once (1 for the failed challenge + 1 for the assassination) = instant death! Taking the hit keeps you alive.',
  },
  {
    id: 'em-3',
    difficulty: 'hard',
    category: 'endgame_math',
    titleAr: 'سباق العملات الحرج',
    titleEn: 'Critical Coin-Race Math',
    tableState: {
      yourCoins: 5,
      yourCards: ['captain'],
      revealedCards: ['ambassador', 'ambassador', 'ambassador', 'captain', 'captain', 'duke', 'duke', 'contessa'],
      deckCount: 5,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Ziad',
          coins: 6,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'أجمع لـ 7 عملات في دوري القادم!',
          lastClaimEn: 'One coin away from 7 next turn!',
        },
      ],
      situationAr: '1 ضد 1 وبطاقة واحدة لكلٍّ منكما! زيد معه 6 عملات وسيصل لـ 7 (انقلاب قاتل) في دوره القادم إن لم توقفه. ما حركتك الوحيدة للفوز؟',
      situationEn: '1v1, 1 card each! Ziad sits at 6 coins and will reach 7 to Coup you next turn unless stopped. What is your only winning move?',
    },
    options: [
      { id: 'steal', icon: '⚓', labelAr: 'اسرق عملتين من زيد بالقبطان!', labelEn: 'Steal 2 coins from Ziad!' },
      { id: 'foreign_aid', icon: '🤝', labelAr: 'خذ مساعدة خارجية (+2 -> 7 عملات)', labelEn: 'Take Foreign Aid (+2 -> 7 coins)' },
      { id: 'income', icon: '💰', labelAr: 'خذ دخلاً (+1 -> 6 عملات)', labelEn: 'Take Income (+1 -> 6 coins)' },
    ],
    correctId: 'steal',
    explanationAr: 'كل الـ 3 سفراء مكشوفون وكل الـ 3 قباطنة محسوبون (2 مكشوفان + 1 بيدك)! السرقة غير قابلة للصد، وتُهبط زيد من 6 إلى 4 عملات بينما ترفعك إلى 7 عملات لانقلاب مضمون!',
    explanationEn: 'All 3 Ambassadors and all 3 Captains are accounted for (2 revealed + yours)! Steal is 100% unblockable, dropping Ziad 6→4 and lifting you 5→7 for a guaranteed Coup!',
  },
  {
    id: 'em-4',
    difficulty: 'hard',
    category: 'endgame_math',
    titleAr: 'قاعدة استرجاع العملات',
    titleEn: 'The Assassinate Refund Rule',
    tableState: {
      yourCoins: 5,
      yourCards: ['contessa', 'captain'],
      revealedCards: ['duke', 'duke', 'ambassador', 'assassin'],
      deckCount: 6,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Tariq',
          coins: 3,
          cardsLeft: 2,
          faction: null,
          lastClaimAr: 'أدفع 3 عملات لاغتيالك بالقاتل!',
          lastClaimEn: 'Paying 3 coins to Assassinate you!',
        },
        {
          name: 'Noor',
          coins: 6,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'أراقب بصمت',
          lastClaimEn: 'Watching silently',
        },
      ],
      situationAr: 'طارق (بطاقتان و3 عملات) أعلن اغتيالك، وأنت تحمل الكونتيسا فعلاً! لماذا الصد بالكونتيسا أفضل من التحدي حتى لو كان طارق يكذب؟',
      situationEn: 'Tariq (2 cards, 3 coins) Assassinates you, and you actually hold Contessa! Why is Blocking better than Challenging even if Tariq might be bluffing?',
    },
    options: [
      { id: 'block_contessa', icon: '💎', labelAr: 'الصد بالكونتيسا (يخسر الـ 3 عملات للأبد + أمان 100%)', labelEn: 'Block with Contessa (burns his 3 coins + 100% safe)' },
      { id: 'challenge_tariq', icon: '⚡', labelAr: 'تحدّي طارق على القاتل', labelEn: 'Challenge Tariq’s Assassin' },
      { id: 'allow_hit', icon: '💔', labelAr: 'قبول الضربة لعدم كشف الكونتيسا', labelEn: 'Accept hit to hide Contessa' },
    ],
    correctId: 'block_contessa',
    explanationAr: 'إذا تحدّيتَ وخدع طارق تُعاد له الـ 3 عملات، وإن صدق تخسر بطاقتين! أما الصد بالكونتيسا فيحرق عملاته الـ 3 للأبد (يصير 0) بأمان كامل 100%.',
    explanationEn: 'If you challenge a bluffer, his 3 coins get refunded — and if he has Assassin, you lose 2 cards! Blocking with your real Contessa permanently drains his 3 coins with zero risk.',
  },

  // ================= 4 INQUISITOR =================
  {
    id: 'inq-1',
    difficulty: 'easy',
    category: 'inquisitor',
    titleAr: 'درع المحقّق ضد السرقة',
    titleEn: 'Inquisitor Blocks Steal',
    tableState: {
      yourCoins: 4,
      yourCards: ['inquisitor', 'contessa'],
      revealedCards: ['duke', 'duke', 'assassin', 'captain'],
      deckCount: 5,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Omar',
          coins: 4,
          cardsLeft: 2,
          faction: null,
          lastClaimAr: 'أسرق عملتين منك بالقبطان!',
          lastClaimEn: 'Stealing 2 coins from you as Captain!',
        },
        {
          name: 'Lina',
          coins: 3,
          cardsLeft: 2,
          faction: null,
          lastClaimAr: 'دخل (+1)',
          lastClaimEn: 'Took Income (+1)',
        },
      ],
      situationAr: 'في طور المحقّق (بدل السفير)، عمر يحاول سرقة عملتين منك بالقبطان. ما التصرف الأمثل بلا مخاطرة؟',
      situationEn: 'In Inquisitor mode (replacing Ambassador), Omar tries to Steal 2 coins from you. What is the zero-risk defense?',
    },
    options: [
      { id: 'block_inq', icon: '👁️', labelAr: 'الصد بالمحقّق (حماية 100%)', labelEn: 'Block Steal with Inquisitor (100% safe)' },
      { id: 'challenge_cap', icon: '⚡', labelAr: 'تحدّي القبطان (رغم بقاء نسختين)', labelEn: 'Challenge Captain (2 copies still unseen)' },
      { id: 'allow_steal', icon: '💸', labelAr: 'السماح بالسرقة (المحقّق لا يصد)', labelEn: 'Allow Steal (Inquisitor cannot block)' },
    ],
    correctId: 'block_inq',
    explanationAr: 'تماماً كالسفير، يصدّ المحقّق محاولات السرقة! وبما أنك تملك المحقّق فعلاً، فالصد مضمون 100% مقارنة بمخاطرة تحدي قبطان لا يزال له نسختان مخفيتان.',
    explanationEn: 'Just like Ambassador, the Inquisitor blocks Steal! Since you actually hold Inquisitor, blocking is 100% safe compared to gambling on a Captain challenge.',
  },
  {
    id: 'inq-2',
    difficulty: 'medium',
    category: 'inquisitor',
    titleAr: 'فحص سري: إجبار التبديل',
    titleEn: 'Examine: Force the Swap',
    tableState: {
      yourCoins: 3,
      yourCards: ['inquisitor', 'assassin'],
      revealedCards: ['contessa', 'contessa', 'duke', 'duke', 'captain', 'assassin'],
      deckCount: 5,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Kareem',
          coins: 6,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'فحصتَ بطاقته سراً فوجدتها: 💎 الكونتيسا',
          lastClaimEn: 'You secretly examined his card: 💎 Contessa',
        },
        {
          name: 'Salma',
          coins: 2,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'دخل (+1)',
          lastClaimEn: 'Took Income (+1)',
        },
      ],
      situationAr: 'استخدمتَ الفحص السري (Examine) على كريم (بطاقة واحدة، 6 عملات) فرأيتَ أنه يملك «الكونتيسا»، وهناك كونتيسايتان مكشوفتان! ماذا تختار؟',
      situationEn: 'You used Examine on Kareem (1 card, 6 coins) and saw Contessa — while 2 Contessas are already revealed! Force swap or let him keep it?',
    },
    options: [
      { id: 'force_swap', icon: '🔄', labelAr: 'أجبره على تبديل الكونتيسا!', labelEn: 'Force him to swap Contessa!' },
      { id: 'let_keep', icon: '✅', labelAr: 'اتركها له لأنك عرفتها', labelEn: 'Let him keep it since you know it' },
      { id: 'switch_target', icon: '🎯', labelAr: 'اتركها وركز على سلمى', labelEn: 'Let him keep and focus on Salma' },
    ],
    correctId: 'force_swap',
    explanationAr: 'كريم يملك آخر كونتيسا في اللعبة (2 مكشوفتان + 1 معه = 3/3)! إجباره على تبديلها يعني احتمال 0% لسحب كونتيسا جديدة، فتصبح ضربتك بالقاتل (3 عملات) قاتلة بلا صد!',
    explanationEn: 'Kareem holds the LAST Contessa in the entire game (2 revealed + his 1 = 3/3)! Forcing a swap gives him a 0% chance to redraw Contessa, leaving him wide open to your 3-coin Assassin.',
  },
  {
    id: 'inq-3',
    difficulty: 'medium',
    category: 'inquisitor',
    titleAr: 'فحص سري: الإبقاء أذكى',
    titleEn: 'Examine: Smart Keep',
    tableState: {
      yourCoins: 5,
      yourCards: ['inquisitor', 'captain'],
      revealedCards: ['captain', 'captain', 'inquisitor', 'duke', 'assassin', 'contessa'],
      deckCount: 5,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Rami',
          coins: 4,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'فحصتَ بطاقته سراً فوجدتها: 👑 الدوق',
          lastClaimEn: 'You secretly examined his card: 👑 Duke',
        },
        {
          name: 'Lina',
          coins: 2,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'دخل (+1)',
          lastClaimEn: 'Took Income (+1)',
        },
      ],
      situationAr: 'فحصتَ بطاقة رامي (4 عملات) فوجدتها «الدوق»، بينما لا يزال هناك محقّق واحد وقاتلان في الكومة. هل تجبره على التبديل أم تبقيها؟',
      situationEn: 'You examined Rami (4 coins) and saw Duke, while 1 Inquisitor and 2 Assassins remain in the deck. Force swap or let him keep Duke?',
    },
    options: [
      { id: 'let_keep', icon: '🔒', labelAr: 'أبقِ له الدوق (مكشوف وضعيف ضد السرقة)', labelEn: 'Let him keep Duke (exposed to Steal)' },
      { id: 'force_swap', icon: '🔄', labelAr: 'أجبره على التبديل فوراً', labelEn: 'Force swap immediately' },
      { id: 'bluff_assassinate', icon: '🗡️', labelAr: 'حاول إرباكه بالتبديل', labelEn: 'Swap to confuse him' },
    ],
    correctId: 'let_keep',
    explanationAr: 'أنت متأكد الآن أن رامي لا يملك المحقّق أو القبطان لصدّ سرقتك، ولا يملك القاتل رغم امتلاكه 4 عملات! إجباره على التبديل قد يهديه المحقّق الأخير أو القاتل.',
    explanationEn: 'Keeping Duke locks him out of blocking your Captain Steal and leaves his 4 coins harmless. Forcing a swap risks handing him the final Inquisitor or an Assassin!',
  },
  {
    id: 'inq-4',
    difficulty: 'hard',
    category: 'inquisitor',
    titleAr: 'المحقّق المزدوج والصيد المضمون',
    titleEn: 'Double Inquisitor & Guaranteed Draw',
    tableState: {
      yourCoins: 3,
      yourCards: ['inquisitor', 'inquisitor'],
      revealedCards: ['duke', 'duke', 'duke', 'contessa', 'contessa', 'contessa'],
      deckCount: 5,
      treasury: null,
      decree: null,
      opponents: [
        {
          name: 'Noor',
          coins: 6,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'معي 6 عملات وعلى وشك الانقلاب!',
          lastClaimEn: 'Sitting at 6 coins, ready to Coup!',
        },
        {
          name: 'Tariq',
          coins: 2,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'دخل (+1)',
          lastClaimEn: 'Took Income (+1)',
        },
      ],
      situationAr: 'معك بطاقتا محقّق و3 عملات، بينما نُفي كل الدوقات وكل الكونتيسات (6 مكشوفة)! نور عندها 6 عملات. ما أفضل استخدام للمحقّق الآن؟',
      situationEn: 'You hold double Inquisitor and 3 coins, while ALL Dukes & Contessas are dead (6 revealed)! Noor is at 6 coins. Best Inquisitor move?',
    },
    options: [
      { id: 'swap_one', icon: '🔄', labelAr: 'بدّل بطاقة واحدة (تضمن قبطاناً أو قاتلاً!)', labelEn: '1-Card Swap (guaranteed Captain or Assassin!)' },
      { id: 'examine_noor', icon: '👁️', labelAr: 'افحص بطاقة نور فقط', labelEn: 'Examine Noor only' },
      { id: 'income', icon: '💰', labelAr: 'خذ دخلاً (+1 عملة)', labelEn: 'Take Income (+1 coin)' },
    ],
    correctId: 'swap_one',
    explanationAr: 'الفحص وحده لن يمنع نور من الوصول لـ 7 عملات في دورها! وبما أن كل الدوقات والكونتيسات مكشوفة ولا يوجد سوى محقّق واحد غيرك، فتبديل بطاقة واحدة يضمن لك قاتلاً (اغتيال غير قابل للصد بـ 3 عملات) أو قبطاناً!',
    explanationEn: 'Examining alone won’t stop Noor from reaching 7 coins next turn! Since all Dukes and Contessas are dead, swapping 1 card digs into a pool of almost pure Assassins & Captains (and 0 Contessas can block)!',
  },

  // ================= 3 REFORMATION =================
  {
    id: 'ref-1',
    difficulty: 'easy',
    category: 'reformation',
    titleAr: 'قفل الطائفة في الإصلاح',
    titleEn: 'Faction Targeting Lock',
    tableState: {
      yourCoins: 9,
      yourFaction: 'loyalist',
      yourCards: ['duke', 'contessa'],
      revealedCards: ['duke', 'captain', 'assassin', 'ambassador'],
      deckCount: 6,
      treasury: 1,
      decree: null,
      opponents: [
        {
          name: 'Tariq',
          coins: 2,
          cardsLeft: 1,
          faction: 'loyalist',
          lastClaimAr: 'نفس طائفتك: موالٍ 🛡️',
          lastClaimEn: 'Same faction: Loyalist 🛡️',
        },
        {
          name: 'Salma',
          coins: 1,
          cardsLeft: 2,
          faction: 'reformist',
          lastClaimAr: 'طائفة مختلفة: إصلاحية 🔥',
          lastClaimEn: 'Different faction: Reformist 🔥',
        },
      ],
      situationAr: 'طور الإصلاح (Reformation): أنت «موالٍ» ومعك 9 عملات. تريد تنفيذ انقلاب على طارق (موالٍ أيضاً) لأن لديه بطاقة واحدة — هل تستطيع مباشرة؟',
      situationEn: 'Reformation Mode: You are Loyalist with 9 coins and want to Coup Tariq (also Loyalist, 1 card left). Can you target him directly?',
    },
    options: [
      { id: 'convert_first', icon: '⚖️', labelAr: 'لا! غيّر طائفتك (1) أو طائفته (2) بالتحويل أولاً', labelEn: 'No! Convert yourself (1) or Tariq (2) first' },
      { id: 'coup_direct', icon: '💥', labelAr: 'نعم، الانقلاب يتجاهل الطائفة دائماً', labelEn: 'Yes, Coup always ignores factions' },
      { id: 'steal_tariq', icon: '⚓', labelAr: 'اسرق من طارق بدلاً من الانقلاب', labelEn: 'Steal from Tariq instead' },
    ],
    correctId: 'convert_first',
    explanationAr: 'في طور الإصلاح لا يمكنك استهداف لاعب من نفس طائفتك ما دام هناك لاعب حي من الطائفة الأخرى (سلمى). ادفع عملة لتحويل نفسك أو عملتين لتحويل طارق لفتح الاستهداف!',
    explanationEn: 'In Reformation, you cannot target a same-faction player while an opposing faction (Salma) is still alive. Pay 1 coin to Convert yourself (or 2 to Convert Tariq) first!',
  },
  {
    id: 'ref-2',
    difficulty: 'medium',
    category: 'reformation',
    titleAr: 'فخ الاختلاس العكسي',
    titleEn: 'The Inverse-Duke Embezzle Trap',
    tableState: {
      yourCoins: 2,
      yourFaction: 'loyalist',
      yourCards: ['duke', 'captain'],
      revealedCards: ['duke', 'assassin', 'captain', 'contessa'],
      deckCount: 5,
      treasury: 6,
      decree: null,
      opponents: [
        {
          name: 'Layla',
          coins: 3,
          cardsLeft: 2,
          faction: 'reformist',
          lastClaimAr: 'تختلس من الخزينة؟',
          lastClaimEn: 'Watching the Treasury closely',
        },
        {
          name: 'Omar',
          coins: 2,
          cardsLeft: 2,
          faction: 'loyalist',
          lastClaimAr: 'تبرّع للتحويل (+1 للخزينة)',
          lastClaimEn: 'Paid Convert to Treasury',
        },
      ],
      situationAr: 'في الخزينة (Treasury) 6 عملات مغرية! في يدك «الدوق» و«القبطان». هل يجوز لك إعلان الاختلاس (Embezzle) لأخذ الـ 6 عملات؟',
      situationEn: 'The Treasury holds a juicy 6 coins! You hold Duke and Captain. Should you declare Embezzle to grab all 6 coins?',
    },
    options: [
      { id: 'tax_instead', icon: '👑', labelAr: 'لا! الاختلاس يتطلب ألا تملك الدوق — خذ الضريبة (+3)', labelEn: 'No! Embezzle requires NOT having Duke — take Tax (+3)' },
      { id: 'embezzle_yes', icon: '🏛️', labelAr: 'نعم، الدوق يثبت حقك بالخزينة', labelEn: 'Yes, Duke proves your claim to Treasury' },
      { id: 'convert_layla', icon: '⚖️', labelAr: 'حوّل ليلى أولاً لتفتح الاختلاس', labelEn: 'Convert Layla first to unlock Embezzle' },
    ],
    correctId: 'tax_instead',
    explanationAr: 'الاختلاس (Embezzle) قاعدته معكوسة: ادّعاء بأنك «لا تملك» الدوق! لو تحدّاك أحد وأنت تحمل الدوق، تنكشف كذبتك وتخسر بطاقة فوراً. اكتفِ بضريبة الدوق (+3) الآمنة!',
    explanationEn: 'Embezzle is an inverse claim: you claim you do NOT hold a Duke! If challenged while holding Duke, you lose an influence. Take the safe +3 Duke Tax instead!',
  },
  {
    id: 'ref-3',
    difficulty: 'hard',
    category: 'reformation',
    titleAr: 'اختلاس مضمون وفخ تحدّي',
    titleEn: 'Guaranteed Embezzle Trap',
    tableState: {
      yourCoins: 3,
      yourFaction: 'loyalist',
      yourCards: ['captain', 'contessa'],
      revealedCards: ['duke', 'duke', 'duke', 'assassin', 'ambassador'],
      deckCount: 5,
      treasury: 5,
      decree: null,
      opponents: [
        {
          name: 'Ziad',
          coins: 5,
          cardsLeft: 1,
          faction: 'loyalist',
          lastClaimAr: 'تحدّي الاختلاس يغري بعض اللاعبين...',
          lastClaimEn: 'Tempted to challenge Treasury grabs...',
        },
        {
          name: 'Noor',
          coins: 2,
          cardsLeft: 2,
          faction: 'reformist',
          lastClaimAr: 'إصلاحية 🔥',
          lastClaimEn: 'Reformist 🔥',
        },
      ],
      situationAr: 'في الخزينة 5 عملات، وكل الدوقات الـ 3 مكشوفة، وأنت لا تملك الدوق! زيد معه بطاقة أخيرة. ما أقوى حركة الآن؟',
      situationEn: 'Treasury holds 5 coins, all 3 Dukes are revealed, and you hold NO Duke! Ziad has 1 card left. What is your strongest play?',
    },
    options: [
      { id: 'embezzle', icon: '🏛️', labelAr: 'اختلس الخزينة (+5 عملات -> 8 عملات وبلا أي مخاطرة!)', labelEn: 'Embezzle Treasury (+5 -> 8 coins, 100% legal!)' },
      { id: 'steal_noor', icon: '⚓', labelAr: 'اسرق عملتين من نور', labelEn: 'Steal 2 coins from Noor' },
      { id: 'convert_self', icon: '⚖️', labelAr: 'حوّل طائفتك بعملة واحدة', labelEn: 'Convert yourself for 1 coin' },
    ],
    correctId: 'embezzle',
    explanationAr: 'أنت لا تملك الدوق فعلاً، فالاختلاس شرعي 100% ويرفعك من 3 إلى 8 عملات (جاهز للانقلاب!)، وإن تجرأ زيد على تحدّيك تكشف يدك وتُخرجه فوراً!',
    explanationEn: 'Since you genuinely have no Duke, Embezzle is 100% legal, catapulting you from 3 to 8 coins (Coup-ready!) — and if Ziad dares challenge, you reveal your hand and eliminate him!',
  },

  // ================= 2 ROYAL DECREE =================
  {
    id: 'rd-1',
    difficulty: 'easy',
    category: 'royal_decree',
    titleAr: 'مرسوم: انقلاب عاجل',
    titleEn: 'Decree: Swift Coup',
    tableState: {
      yourCoins: 6,
      yourCards: ['ambassador', 'contessa'],
      revealedCards: ['duke', 'duke', 'captain', 'assassin', 'ambassador'],
      deckCount: 5,
      treasury: null,
      decree: 'coup_discount',
      opponents: [
        {
          name: 'Rami',
          coins: 5,
          cardsLeft: 1,
          faction: null,
          lastClaimAr: 'تظن أنك بحاجة لـ 7 عملات للانقلاب عليّ؟',
          lastClaimEn: 'Think you need 7 coins to Coup me?',
        },
        {
          name: 'Lina',
          coins: 2,
          cardsLeft: 2,
          faction: null,
          lastClaimAr: 'دخل (+1)',
          lastClaimEn: 'Took Income (+1)',
        },
      ],
      situationAr: 'المرسوم الملكي النشط: ⚡ «انقلاب عاجل» (يكلف 6 عملات بدل 7). معك 6 عملات ورامي ببطاقة واحدة أخيرة. ماذا تفعل؟',
      situationEn: 'Active Royal Decree: ⚡ Swift Coup (Coup costs 6 coins instead of 7). You have 6 coins and Rami has 1 card left. Your move?',
    },
    options: [
      { id: 'swift_coup', icon: '⚡', labelAr: 'نفّذ انقلاباً عاجلاً على رامي (6 عملات)!', labelEn: 'Launch Swift Coup on Rami (6 coins)!' },
      { id: 'income_wait', icon: '💰', labelAr: 'خذ دخلاً لتصل إلى 7 عملات', labelEn: 'Take Income to reach 7 coins' },
      { id: 'exchange', icon: '🔄', labelAr: 'بدّل بالسفير بحثاً عن قاتل', labelEn: 'Exchange to hunt for Assassin' },
    ],
    correctId: 'swift_coup',
    explanationAr: 'تحت مرسوم «انقلاب عاجل» تصبح الـ 6 عملات كافية لانقلاب فوري غير قابل للصد أو التحدي! لا تؤجل وتمنح رامي دوراً إضافياً.',
    explanationEn: 'Under the Swift Coup decree, 6 coins is enough for an immediate, unblockable Coup! Never take Income and give Rami another turn.',
  },
  {
    id: 'rd-2',
    difficulty: 'hard',
    category: 'royal_decree',
    titleAr: 'مرسوم: ثمن الكذب مضاعف',
    titleEn: 'Decree: Double Bounty',
    tableState: {
      yourCoins: 5,
      yourCards: ['duke', 'captain'],
      revealedCards: ['duke', 'duke', 'assassin', 'ambassador'],
      deckCount: 5,
      treasury: null,
      decree: 'double_bounty',
      opponents: [
        {
          name: 'Kareem',
          coins: 4,
          cardsLeft: 2,
          faction: null,
          lastClaimAr: 'أطالب بالضريبة (+3) بصفتي الدوق!',
          lastClaimEn: 'Claiming Tax (+3) as the Duke!',
        },
        {
          name: 'Salma',
          coins: 3,
          cardsLeft: 2,
          faction: null,
          lastClaimAr: 'دخل (+1)',
          lastClaimEn: 'Took Income (+1)',
        },
      ],
      situationAr: 'المرسوم النشط: ⚖️ «ثمن الكذب مضاعف» (كشف الكذبة يسرق عملتين من الكاذب!). كريم ادّعى الدوق، وأنت معك 5 عملات. ما المكسب المزدوج هنا؟',
      situationEn: 'Active Decree: ⚖️ Double Bounty (catching a bluff steals 2 coins from the bluffer!). Kareem just claimed Duke while you hold 5 coins. What happens if you Challenge?',
    },
    options: [
      { id: 'challenge_bounty', icon: '⚖️', labelAr: 'تحدّي كريم (+عملتان -> 7 عملات + خسارة بطاقة له!)', labelEn: 'Challenge Kareem (+2 coins -> 7 coins + he loses a card!)' },
      { id: 'let_tax', icon: '🤝', labelAr: 'اتركه يأخذ الضريبة ثم اسرقه', labelEn: 'Let him Tax then Steal next turn' },
      { id: 'claim_contessa', icon: '💎', labelAr: 'الصد بالكونتيسا لمنع الضريبة', labelEn: 'Block Tax with Contessa' },
    ],
    correctId: 'challenge_bounty',
    explanationAr: 'كل الدوقات الـ 3 محسوبة (2 مكشوفان + 1 في يدك)! بتحدّي كريم تخطف عملتين بموجب مرسوم «ثمن الكذب مضاعف» فتصل فوراً إلى 7 عملات للانقلاب، ويخسر كريم بطاقة!',
    explanationEn: 'All 3 Dukes are accounted for (2 revealed + yours)! Challenging Kareem triggers Double Bounty, stealing 2 coins to push you straight to 7 coins for a Coup while costing him a card!',
  },
];

const EPOCH_2026_UTC_MS = Date.UTC(2026, 0, 1);
const MS_PER_DAY = 86400000;

export function getTodayKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function parseUtcDateKeyMs(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
  if (!match) return EPOCH_2026_UTC_MS;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function getDailyPuzzleIndex(dateKey, total = PUZZLE_BANK.length) {
  const safeTotal = Math.max(0, Number(total) || 0);
  const targetMs = parseUtcDateKeyMs(dateKey);
  const diffDays = Math.floor((targetMs - EPOCH_2026_UTC_MS) / MS_PER_DAY);
  const puzzleNumber = Math.max(1, diffDays + 1);
  if (safeTotal === 0) {
    return { index: 0, puzzleNumber };
  }
  // Stride of 7 is coprime to 18 so consecutive days cycle cleanly without repeats
  const stride = safeTotal === 18 ? 7 : 1;
  const index = (((puzzleNumber - 1) * stride) % safeTotal + safeTotal) % safeTotal;
  return { index, puzzleNumber };
}

export function getDailyPuzzle(dateKey = getTodayKey()) {
  const resolvedKey = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))
    ? String(dateKey)
    : getTodayKey();
  const { index, puzzleNumber } = getDailyPuzzleIndex(resolvedKey, PUZZLE_BANK.length);
  const puzzle = PUZZLE_BANK[index] || PUZZLE_BANK[0];
  return { puzzleNumber, dateKey: resolvedKey, puzzle };
}

export function getPracticePuzzle(excludeIds = [], seed = 0) {
  const excluded = new Set(Array.isArray(excludeIds) ? excludeIds : []);
  const pool = PUZZLE_BANK.filter((p) => !excluded.has(p.id));
  const candidates = pool.length > 0 ? pool : PUZZLE_BANK;
  const idx = Math.abs(Math.floor(Number(seed) || 0)) % candidates.length;
  return candidates[idx];
}

export function buildPuzzleShareText({ puzzleNumber, solved, attempts, streak, lang = 'ar' } = {}) {
  const num = Math.max(1, Number(puzzleNumber) || 1);
  const tries = Math.max(1, Number(attempts) || 1);
  const s = Math.max(0, Number(streak) || 0);
  const isAr = lang !== 'en';

  if (isAr) {
    const status = solved ? '✅ حُلّ' : '❌ لم يُحل';
    return `🎭 COUP — لغز الخداع اليومي #${num}\nالنتيجة: ${status} | المحاولات: ${tries} | 🔥 السلسلة: ${s}`;
  }
  const status = solved ? '✅ Solved' : '❌ Missed';
  return `🎭 COUP — Daily Bluff Puzzle #${num}\nResult: ${status} | Attempts: ${tries} | 🔥 Streak: ${s}`;
}

export function validatePuzzleBank(bank = PUZZLE_BANK) {
  for (const p of bank) {
    const ts = p.tableState;
    const allVisible = [...(ts.yourCards || []), ...(ts.revealedCards || [])];
    const hasAmb = allVisible.includes('ambassador');
    const hasInq = allVisible.includes('inquisitor');
    if (hasAmb && hasInq) {
      throw new Error(`Puzzle ${p.id} mixes ambassador and inquisitor`);
    }
    const counts = {};
    for (const r of allVisible) {
      if (!VALID_ROLES.has(r)) {
        throw new Error(`Puzzle ${p.id} has invalid role ${r}`);
      }
      counts[r] = (counts[r] || 0) + 1;
      if (counts[r] > 3) {
        throw new Error(`Puzzle ${p.id} exceeds 3 copies of ${r}`);
      }
    }
    const oppCards = (ts.opponents || []).reduce((sum, o) => sum + (o.cardsLeft || 0), 0);
    const totalCards = (ts.yourCards?.length || 0) + (ts.revealedCards?.length || 0) + oppCards + (ts.deckCount || 0);
    if (totalCards !== 15) {
      throw new Error(`Puzzle ${p.id} card sum is ${totalCards}, expected 15`);
    }
    if (!p.options.some((o) => o.id === p.correctId)) {
      throw new Error(`Puzzle ${p.id} missing correctId ${p.correctId}`);
    }
  }
  return true;
}

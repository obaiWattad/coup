/**
 * COUP Online - Simplified, Clean Progressive-Disclosure UI
 */
(function () {
  // ================= SOUND EFFECTS ENGINE (delegated to soundEngine.js) =================
  const noopSfx = {
    enabled: true,
    setEnabled() {},
    coin() {},
    card() {},
    challenge() {},
    block() {},
    eliminate() {},
    victory() {},
    turnChime() {},
    emoji() {},
    uiClick() {},
    playForEvent() {},
  };
  const sfx = window.CoupSoundEngine || noopSfx;
  const fx = window.CoupFXEngine || null;

  // ================= CARD ROLE METADATA (With Deep On-Demand Details) =================
  const ROLE_META = {
    duke: {
      en: 'Duke',
      ar: 'الدوق',
      icon: '👑',
      color: '#d946ef',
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

  const ACTION_META = {
    income: {
      icon: '💰',
      ar: 'دخل (+1)',
      en: 'Income (+1)',
      shortAr: 'دخل',
      shortEn: 'Income',
      claimedRole: null,
    },
    foreign_aid: {
      icon: '🤝',
      ar: 'مساعدة خارجية (+2)',
      en: 'Foreign Aid (+2)',
      shortAr: 'مساعدة',
      shortEn: 'Foreign Aid',
      claimedRole: null,
    },
    coup: {
      icon: '⚡',
      ar: 'انقلاب (-7)',
      en: 'Coup (-7)',
      shortAr: 'انقلاب',
      shortEn: 'Coup',
      claimedRole: null,
    },
    tax: {
      icon: '👑',
      ar: 'ضريبة الدوق (+3)',
      en: 'Duke Tax (+3)',
      shortAr: 'ضريبة الدوق',
      shortEn: 'Tax (Duke)',
      claimedRole: 'duke',
    },
    assassinate: {
      icon: '🗡️',
      ar: 'اغتيال (-3)',
      en: 'Assassinate (-3)',
      shortAr: 'اغتيال',
      shortEn: 'Assassinate',
      claimedRole: 'assassin',
    },
    steal: {
      icon: '⚓',
      ar: 'سرقة القبطان (+2)',
      en: 'Captain Steal (+2)',
      shortAr: 'سرقة',
      shortEn: 'Steal',
      claimedRole: 'captain',
    },
    exchange: {
      icon: '🔄',
      ar: 'تبديل السفير',
      en: 'Ambassador Exchange',
      shortAr: 'تبديل',
      shortEn: 'Exchange',
      claimedRole: 'ambassador',
    },
  };

  // ================= TRANSLATIONS =================
  const I18N = {
    ar: {
      app_title: 'انقلاب | COUP',
      nav_cheatsheet: 'جدول الحركات',
      nav_rules: 'القوانين',
      nav_settings: 'الإعدادات',
      home_welcome: 'العب Coup مع أصدقائك أونلاين',
      home_sub: 'أنشئ غرفة أو ادخل كود الغرفة للعب مباشرة',
      tab_create: 'إنشاء غرفة',
      tab_join: 'انضمام بكود',
      label_your_name: 'اسمك',
      label_room_code: 'كود الغرفة (6 أحرف)',
      btn_create_room: 'إنشاء غرفة جديدة',
      btn_join_room: 'انضمام للغرفة الآن',
      btn_quick_bots: 'تجربة سريعة ضد الكمبيوتر (Bots)',
      btn_share_app: 'مشاركة رابط اللعبة مع أصدقائك',
      room_code_label: 'كود الغرفة لمشاركته مع أصدقائك',
      btn_copy_code: 'نسخ الكود',
      btn_copy_link: 'نسخ رابط الدعوة',
      btn_whatsapp_invite: 'دعوة واتساب',
      players_in_room: 'اللاعبون',
      btn_add_bot: '+ بوت',
      btn_shuffle_order: 'خلط الدور',
      btn_leave_room: 'خروج',
      btn_start_game: 'ابدأ اللعب!',
      btn_log: 'السجل',
      choose_action_title: '🎯 دورك الآن — اختر حركة للعب:',
      coins_word: 'عملات',
      click_card_hint: '💡 اضغط على أي بطاقة لفتح شرحها الكامل',
      btn_react: 'تفاعل',
      btn_hide_cards: 'إخفاء',
      btn_show_cards: 'إظهار',
      cs_modal_title: '📋 جدول الحركات والبطاقات (Cheat Sheet)',
      cs_col_influence: 'البطاقة',
      cs_col_action: 'الحركة',
      cs_col_effect: 'التأثير',
      cs_col_counter: 'الصد (Block)',
      cs_eff_income: 'اجمع 1 عملة',
      cs_eff_fa: 'اجمع عملتين',
      cs_eff_coup: 'ادفع 7 عملات — إسقاط بطاقة لاعب',
      cs_eff_tax: 'اجمع 3 عملات',
      cs_cnt_duke: 'يمنع المساعدة الخارجية',
      cs_eff_assassin: 'ادفع 3 عملات — إسقاط بطاقة لاعب',
      cs_eff_ambassador: 'اسحب بطاقتين وبدّل مع الكومة',
      cs_cnt_steal: 'يمنع السرقة',
      cs_eff_captain: 'اسرق عملتين من لاعب آخر',
      cs_cnt_contessa: 'تمنع الاغتيال',
      event_log_title: '📜 سجل أحداث الجولة',
      rules_modal_title: 'ℹ️ قوانين لعبة الانقلاب (Coup)',
      footer_rights: '© 2026 جميع الحقوق محفوظة — تطوير',
      contact_portfolio: 'موقعي وأعمالي',
      credits_modal_title: '👨‍💻 عن مطور اللعبة والتواصل',
      credits_bio: 'مطور برمجيات، مواقع ويب، متاجر إلكترونية، وتطبيقات هواتف ذكية. تم تصميم وتطوير هذه النسخة من لعبة COUP لتعمل أونلاين مجاناً مع الأصدقاء من أي مكان.',
      visit_portfolio: 'زيارة موقعي الشخصي (ObaiTech)',
      contact_wa: 'تواصل عبر واتساب (WhatsApp)',
    },
    en: {
      app_title: 'COUP ONLINE',
      nav_cheatsheet: 'Cheat Sheet',
      nav_rules: 'Rules',
      nav_settings: 'Settings',
      home_welcome: 'Play Coup Online with Friends',
      home_sub: 'Create a room or enter a 6-digit code to join',
      tab_create: 'Create Room',
      tab_join: 'Join Room',
      label_your_name: 'Your Name',
      label_room_code: 'Room Code (6 chars)',
      btn_create_room: 'Create New Room',
      btn_join_room: 'Join Room Now',
      btn_quick_bots: 'Quick Practice vs AI Bots',
      btn_share_app: 'Share Game Link',
      room_code_label: 'SHARE THIS ROOM CODE WITH FRIENDS',
      btn_copy_code: 'Copy Code',
      btn_copy_link: 'Copy Invite Link',
      btn_whatsapp_invite: 'WhatsApp Invite',
      players_in_room: 'Players',
      btn_add_bot: '+ Bot',
      btn_shuffle_order: 'Shuffle Order',
      lobby_timer_label: 'Auto Turn Timer',
      btn_leave_room: 'Leave',
      btn_start_game: 'Start Game!',
      btn_log: 'Log',
      choose_action_title: '🎯 Your Turn — Choose an Action:',
      coins_word: 'Coins',
      click_card_hint: '💡 Click any card to view its abilities',
      btn_react: 'React',
      btn_hide_cards: 'Hide',
      btn_show_cards: 'Show',
      cs_modal_title: '📋 Coup Cheat Sheet',
      cs_col_influence: 'Influence',
      cs_col_action: 'Action',
      cs_col_effect: 'Effect',
      cs_col_counter: 'Counteraction',
      cs_eff_income: 'Collect 1 coin',
      cs_eff_fa: 'Collect 2 coins',
      cs_eff_coup: 'Pay 7 coins — Player loses influence',
      cs_eff_tax: 'Collect 3 coins',
      cs_cnt_duke: 'Blocks Foreign Aid',
      cs_eff_assassin: 'Pay 3 coins — Player loses influence',
      cs_eff_ambassador: 'Swap 2 cards with Court Deck',
      cs_cnt_steal: 'Blocks Stealing',
      cs_eff_captain: 'Steal 2 coins from a player',
      cs_cnt_contessa: 'Blocks Assassination',
      event_log_title: '📜 Match Event Log',
      rules_modal_title: 'ℹ️ How to Play Coup',
      footer_rights: '© 2026 All Rights Reserved — Developed by',
      contact_portfolio: 'Portfolio',
      credits_modal_title: '👨‍💻 About Developer & Contact',
      credits_bio: 'Software developer building websites, online stores, and mobile apps. This modern Coup Online edition is crafted to let friends play together seamlessly for free.',
      visit_portfolio: 'Visit Portfolio (ObaiTech)',
      contact_wa: 'Message on WhatsApp',
    },
  };

  const RULES_HTML = {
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
    `,
  };

  // ================= CLIENT STATE =================
  let lang = localStorage.getItem('coup_lang') || 'ar';
  let cardStyle = localStorage.getItem('coup_card_style') || 'original';
  let activeTab = 'create';
  let myPlayerId = null;
  try {
    myPlayerId = sessionStorage.getItem('coup_player_id');
    if (!myPlayerId) {
      myPlayerId = 'p_' + Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem('coup_player_id', myPlayerId);
    }
  } catch (e) {
    myPlayerId = 'p_' + Math.random().toString(36).slice(2, 10);
  }
  let myPlayerName = localStorage.getItem('coup_player_name') || '';

  let transportMode = 'detecting';
  let socket = null;

  let hostTransport = null;
  let clientTransport = null;
  let hostTransportStatus = 'idle';
  let localRoom = null;
  let localBotTimer = null;
  let localTimeoutInterval = null;
  let phaseTimerInterval = null;
  let phaseTimerEndAt = 0;
  let phaseTimerTotalMs = 0;

  let roomState = null;
  let pendingTargetAction = null;
  let selectedExchangeIndices = [];
  let prevLogTopId = null;
  let hideMyCards = false;
  let prevAlertSig = '';
  let lastArenaCardSig = '';

  // Restore saved sound preference
  if (typeof sfx.setEnabled === 'function') {
    sfx.setEnabled(localStorage.getItem('coup_sound') !== '0');
  } else {
    sfx.enabled = localStorage.getItem('coup_sound') !== '0';
  }

  function triggerHaptic(pattern) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) {}
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    fallbackCopy(text);
    return Promise.resolve();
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

  function updateSoundLabel() {
    const iconEl = el('sound-icon');
    if (!iconEl) return;
    iconEl.textContent = sfx.enabled
      ? lang === 'ar'
        ? 'مفعّل'
        : 'ON'
      : lang === 'ar'
      ? 'صامت'
      : 'OFF';
  }

  function updateFxModeLabel() {
    const labelEl = el('fx-mode-label');
    if (!labelEl) return;
    const on = fx ? fx.cinemaEnabled : false;
    labelEl.textContent = on
      ? lang === 'ar'
        ? 'مفعّل'
        : 'ON'
      : lang === 'ar'
      ? 'خفيف'
      : 'Light';
  }

  function updatePeekButtonUI() {
    const btn = el('btn-toggle-peek');
    const icon = el('peek-icon');
    if (!btn || !icon) return;
    btn.setAttribute('aria-pressed', hideMyCards ? 'true' : 'false');
    icon.textContent = hideMyCards ? '🙈' : '👁️';
    const label = btn.querySelector('.peek-label');
    if (label) {
      label.textContent = hideMyCards ? I18N[lang].btn_show_cards : I18N[lang].btn_hide_cards;
    }
  }

  const el = (id) => document.getElementById(id);

  // ================= ON-DEMAND CARD INSPECTOR =================
  function openCardInspector(role) {
    const meta = ROLE_META[role];
    if (!meta) return;
    const imgSrc = cardStyle === 'original' ? meta.originalImg : meta.hdImg;
    const box = el('card-inspector-content');
    box.innerHTML = `
      <div class="modal-header">
        <h3 style="color: ${meta.color};">${meta.icon} ${meta.ar} (${meta.en})</h3>
        <button class="secondary-btn compact" id="btn-close-inspector">✖</button>
      </div>
      <div class="inspector-layout">
        <div class="coup-card role-${role} inspector-card">
          <img class="coup-card-art" src="${imgSrc}" alt="${meta.en}" />
        </div>
        <div class="inspector-details">
          <div class="info-card" style="border-inline-start-color: ${meta.color};">
            <strong>⚡ ${lang === 'ar' ? 'الحركة في دورك:' : 'Action:'}</strong>
            <div>${lang === 'ar' ? meta.actionAr : meta.actionEn}</div>
          </div>
          <div class="info-card green">
            <strong>🛡️ ${lang === 'ar' ? 'الصد والدفاع:' : 'Counteraction (Block):'}</strong>
            <div>${lang === 'ar' ? meta.blockAr : meta.blockEn}</div>
          </div>
          <div style="font-size: 0.82rem; color: var(--text-muted);">
            💡 ${lang === 'ar' ? meta.tipAr : meta.tipEn}
          </div>
        </div>
      </div>
    `;
    el('modal-card-inspector').classList.add('open');
    el('btn-close-inspector').addEventListener('click', () => {
      el('modal-card-inspector').classList.remove('open');
    });
  }

  function applyLanguage() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.body.dir = lang === 'ar' ? 'rtl' : 'ltr';
    el('lang-label').textContent = lang === 'ar' ? 'English' : 'العربية';

    const dict = I18N[lang];
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const key = node.getAttribute('data-i18n');
      if (dict[key]) node.textContent = dict[key];
    });

    el('rules-modal-body').innerHTML = RULES_HTML[lang];
    updateCardStyleLabel();
    updateSoundLabel();
    updateFxModeLabel();
    updatePeekButtonUI();
    updateHomeTabUI();
    updateConnectionBadge();
    if (roomState) renderRoomState(roomState);
  }

  function updateCardStyleLabel() {
    el('card-style-label').textContent =
      cardStyle === 'original'
        ? lang === 'ar'
          ? 'الأصلية'
          : 'Original'
        : 'HD';

    document.querySelectorAll('#hero-card-fan .fan-card').forEach((cardEl) => {
      const role = cardEl.getAttribute('data-role');
      const img = cardEl.querySelector('img');
      if (img && ROLE_META[role]) {
        img.src = cardStyle === 'original' ? ROLE_META[role].originalImg : ROLE_META[role].hdImg;
      }
    });
  }

  function updateConnectionBadge() {
    const txtEl = el('connection-mode-text');
    if (transportMode === 'socketio') {
      txtEl.textContent = lang === 'ar' ? 'متصل بالخادم (Server)' : 'Server Online';
    } else {
      txtEl.textContent = lang === 'ar' ? 'متصل أونلاين (P2P)' : 'P2P Online Ready';
    }
  }

  function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    const target = el(screenId);
    if (target) target.classList.add('active');
    const inGame = screenId === 'screen-game';
    document.body.classList.toggle('in-game', inGame);
    if (!inGame) {
      document.body.classList.remove('has-active-prompt');
      lastArenaCardSig = '';
    }
    if (!inGame && hideMyCards) {
      hideMyCards = false;
      updatePeekButtonUI();
    }
    window.scrollTo(0, 0);
  }

  function showHomeError(msg) {
    const box = el('home-error-msg');
    if (!msg) {
      box.style.display = 'none';
      return;
    }
    box.textContent = msg;
    box.style.display = 'block';
  }

  function updateHomeTabUI() {
    const isCreate = activeTab === 'create';
    el('tab-create').classList.toggle('active', isCreate);
    el('tab-join').classList.toggle('active', !isCreate);
    el('join-code-group').style.display = isCreate ? 'none' : 'block';
    el('submit-room-text').textContent = isCreate
      ? I18N[lang].btn_create_room
      : I18N[lang].btn_join_room;
    showHomeError('');
  }

  function getRoleCardSrc(role) {
    const meta = ROLE_META[role];
    if (!meta) return 'assets/cards/back.jpg';
    return cardStyle === 'original' ? meta.originalImg : meta.hdImg;
  }

  // ================= CLEAN CARD HTML BUILDER =================
  function buildCardHTML(role, options = {}) {
    const {
      size = 'large',
      revealed = false,
      selectableLoss = false,
      cardIndex = 0,
      selectedExchange = false,
      exchangeIndex = null,
    } = options;

    if (role === 'hidden') {
      return `
        <div class="coup-card ${size}" style="border-color: #64748b; cursor: default;">
          <img class="coup-card-art" src="assets/cards/back.jpg" alt="Coup Card Back" />
        </div>
      `;
    }

    const meta = ROLE_META[role] || ROLE_META.duke;
    const imgSrc = cardStyle === 'original' ? meta.originalImg : meta.hdImg;
    const extraClasses = [
      'coup-card',
      size,
      `role-${role}`,
      revealed ? 'revealed-dead' : '',
      selectableLoss ? 'selectable-loss' : '',
      selectedExchange ? 'selected-exchange' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const dataAttrs = [
      `data-inspect-role="${role}"`,
      selectableLoss ? `data-loss-index="${cardIndex}"` : '',
      exchangeIndex !== null ? `data-exchange-index="${exchangeIndex}"` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const stampHTML = revealed
      ? `<div class="exiled-stamp">${lang === 'ar' ? 'خاسرة' : 'OUT'}</div>`
      : selectedExchange
      ? `<div class="exchange-selected-badge">✓</div>`
      : '';

    const roleTitle = lang === 'ar' ? `${meta.icon} ${meta.ar}` : `${meta.icon} ${meta.en}`;

    return `
      <div class="${extraClasses}" ${dataAttrs} title="${
      lang === 'ar' ? 'اضغط لعرض قدرات البطاقة' : 'Click for card details'
    }">
        <img class="coup-card-art" src="${imgSrc}" alt="${meta.en}" />
        ${stampHTML}
        <div class="coup-card-pill">
          <span>${roleTitle}</span>
        </div>
      </div>
    `;
  }

  // ================= DUAL MULTIPLAYER TRANSPORT =================
  function initTransport() {
    const host = window.location.hostname;
    const isStaticHost =
      host.endsWith('github.io') ||
      host.endsWith('netlify.app') ||
      host.endsWith('vercel.app') ||
      host.endsWith('web.app') ||
      host.endsWith('firebaseapp.com') ||
      host.endsWith('pages.dev');

    if (isStaticHost) {
      transportMode = 'p2p';
      updateConnectionBadge();
      return;
    }

    // Try loading Socket.IO only when running on a Node.js backend
    const script = document.createElement('script');
    script.src = 'socket.io/socket.io.js';
    script.onload = () => {
      if (typeof window.io === 'function') {
        try {
          socket = window.io({ reconnectionAttempts: 2, timeout: 1800 });
          socket.on('connect', () => {
            transportMode = 'socketio';
            updateConnectionBadge();
          });
          socket.on('connect_error', () => {
            if (transportMode !== 'socketio') {
              transportMode = 'p2p';
              socket.disconnect();
              updateConnectionBadge();
            }
          });
          socket.on('room_state', (state) => handleIncomingState(state));
          socket.on('player_reaction', (payload) => showReactionToast(payload));
        } catch (e) {
          transportMode = 'p2p';
          updateConnectionBadge();
        }
      } else {
        transportMode = 'p2p';
        updateConnectionBadge();
      }
    };
    script.onerror = () => {
      transportMode = 'p2p';
      updateConnectionBadge();
    };
    document.head.appendChild(script);
  }

  function generateP2PRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
    return code;
  }

  function sanitizeRoomCode(raw) {
    return String(raw || '')
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 6);
  }

  function updateLobbyHostStatus(status = hostTransportStatus) {
    hostTransportStatus = status;
    const pill = el('lobby-host-status');
    if (!pill) return;
    const isServerlessHost = Boolean(localRoom && hostTransport);
    if (!isServerlessHost || status === 'idle') {
      pill.style.display = 'none';
      return;
    }
    pill.style.display = 'inline-flex';
    pill.className = `lobby-status-pill ${status}`;
    if (status === 'ready') {
      pill.textContent =
        lang === 'ar'
          ? '🟢 الغرفة جاهزة — أبقِ الصفحة مفتوحة لانضمام أصدقائك'
          : '🟢 Room ready — keep this page open while friends join';
    } else if (status === 'connecting') {
      pill.textContent =
        lang === 'ar'
          ? '🟡 جاري فتح الاتصال بالغرفة...'
          : '🟡 Opening room connection...';
    } else {
      pill.textContent =
        lang === 'ar'
          ? '🔴 تعذر فتح الاتصال، جرّب إعادة إنشاء الغرفة'
          : '🔴 Connection failed — try creating a new room';
    }
  }

  function updatePhaseTimerBar(state) {
    const track = el('phase-timer-track');
    const fill = el('phase-timer-fill');
    if (phaseTimerInterval) {
      clearInterval(phaseTimerInterval);
      phaseTimerInterval = null;
    }
    if (!track || !fill) return;
    if (!state || !state.phaseRemainingMs || !state.phaseDurationMs || state.state === 'LOBBY' || state.state === 'GAME_OVER') {
      track.classList.remove('active');
      fill.classList.remove('warning');
      fill.style.transform = 'scaleX(1)';
      return;
    }
    phaseTimerTotalMs = state.phaseDurationMs;
    phaseTimerEndAt = Date.now() + state.phaseRemainingMs;
    track.classList.add('active');
    const tick = () => {
      const rem = Math.max(0, phaseTimerEndAt - Date.now());
      const ratio = Math.max(0, Math.min(1, rem / phaseTimerTotalMs));
      fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
      fill.classList.toggle('warning', rem <= 5000);
      if (rem <= 0 && phaseTimerInterval) {
        clearInterval(phaseTimerInterval);
        phaseTimerInterval = null;
      }
    };
    tick();
    phaseTimerInterval = setInterval(tick, 180);
  }

  function destroyServerlessTransports({ sendLeave = false } = {}) {
    if (localBotTimer) {
      clearTimeout(localBotTimer);
      localBotTimer = null;
    }
    if (localTimeoutInterval) {
      clearInterval(localTimeoutInterval);
      localTimeoutInterval = null;
    }
    if (phaseTimerInterval) {
      clearInterval(phaseTimerInterval);
      phaseTimerInterval = null;
    }
    if (fx && typeof fx.reset === 'function') fx.reset();
    if (clientTransport) {
      if (sendLeave) clientTransport.leave();
      clientTransport.destroy();
      clientTransport = null;
    }
    if (hostTransport) {
      hostTransport.destroy();
      hostTransport = null;
    }
    hostTransportStatus = 'idle';
    updateLobbyHostStatus('idle');
    document.body.classList.remove('phase-my-turn', 'phase-alert', 'phase-block', 'phase-exchange');
  }

  function ensureLocalTimeoutLoop() {
    if (localTimeoutInterval) return;
    localTimeoutInterval = setInterval(() => {
      if (!localRoom || !localRoom.phaseDeadline) return;
      const acted = localRoom.handleTimeout();
      if (acted) broadcastLocalRoomState();
    }, 500);
  }

  function broadcastLocalRoomState() {
    if (!localRoom) return;
    handleIncomingState(localRoom.getStateForPlayer(myPlayerId));
    if (hostTransport) {
      for (const p of localRoom.players) {
        if (!p.isBot && p.id !== myPlayerId) {
          hostTransport.sendToPlayer(p.id, {
            type: 'room_state',
            state: localRoom.getStateForPlayer(p.id),
          });
        }
      }
    }
    scheduleLocalBotStep();
  }

  function scheduleLocalBotStep() {
    if (!localRoom) return;
    if (localBotTimer) {
      clearTimeout(localBotTimer);
      localBotTimer = null;
    }
    if (localRoom.state === 'LOBBY' || localRoom.state === 'GAME_OVER') return;
    localBotTimer = setTimeout(() => {
      localBotTimer = null;
      if (!localRoom) return;
      const acted = localRoom.StepBot();
      if (acted) broadcastLocalRoomState();
    }, 1000);
  }

  function createP2PRoom(playerName, withBots = false) {
    destroyServerlessTransports();
    const roomCode = generateP2PRoomCode();
    localRoom = new window.CoupGameEngine.CoupRoom(roomCode, myPlayerId, playerName);
    if (withBots) {
      localRoom.addBot();
      localRoom.addBot();
      localRoom.addBot();
      localRoom.startGame();
    }

    if (!withBots && window.CoupRelayTransport) {
      hostTransport = window.CoupRelayTransport.createHost(roomCode, {
        onStatus: (state) => updateLobbyHostStatus(state),
        onReconnect: () => {
          if (!localRoom || !hostTransport) return;
          for (const p of localRoom.players) {
            if (!p.isBot && p.id !== myPlayerId) {
              hostTransport.sendToPlayer(p.id, {
                type: 'room_state',
                state: localRoom.getStateForPlayer(p.id),
              });
            }
          }
        },
        onMessage: (playerId, msg, replyFn) => handleRelayClientMessage(playerId, msg, replyFn),
      });
    }
    broadcastLocalRoomState();
    ensureLocalTimeoutLoop();
  }

  function handleRelayClientMessage(playerId, msg, replyFn) {
    if (!localRoom || !msg) return;
    const { action, payload = {} } = msg;

    if (action === 'join') {
      const existing = localRoom.getPlayer(playerId);
      if (!existing && localRoom.state !== 'LOBBY') {
        if (replyFn) replyFn({ type: 'join_error', error: 'GAME_ALREADY_IN_PROGRESS' });
        return;
      }
      const res = localRoom.addPlayer(playerId, payload.playerName, false);
      if (res.error) {
        if (replyFn) replyFn({ type: 'join_error', error: res.error });
        return;
      }
      broadcastLocalRoomState();
      return;
    }

    if (action === 'sync') {
      if (localRoom.getPlayer(playerId) && replyFn) {
        replyFn({ type: 'room_state', state: localRoom.getStateForPlayer(playerId) });
      }
      return;
    }

    if (action === 'leave') {
      localRoom.removePlayer(playerId);
      broadcastLocalRoomState();
      return;
    }

    let res = null;
    if (action === 'declare_action')
      res = localRoom.declareAction(playerId, payload.actionId, payload.targetId);
    else if (action === 'pass_reaction') res = localRoom.passReaction(playerId);
    else if (action === 'declare_block') res = localRoom.declareBlock(playerId, payload.claimedRole);
    else if (action === 'declare_challenge') res = localRoom.declareChallenge(playerId);
    else if (action === 'choose_loss')
      res = localRoom.chooseInfluenceToLose(playerId, payload.cardIndex);
    else if (action === 'complete_exchange')
      res = localRoom.completeExchange(playerId, payload.selectedIndices);
    else if (action === 'set_settings') res = localRoom.setSettings(playerId, payload);
    else if (action === 'replace_with_bot')
      res = localRoom.replaceDisconnectedWithBot(playerId, payload.targetId);
    else if (action === 'send_reaction') {
      const p = localRoom.getPlayer(playerId);
      if (p) {
        const toastPayload = {
          playerId: p.id,
          playerName: p.name,
          playerColor: p.color,
          emoji: payload.emoji,
          text: payload.text,
        };
        showReactionToast(toastPayload);
        if (hostTransport) {
          hostTransport.broadcast({ type: 'player_reaction', payload: toastPayload });
        }
      }
      return;
    }
    if (res && res.error) return;
    broadcastLocalRoomState();
    ensureLocalTimeoutLoop();
  }

  function joinP2PRoom(roomCode, playerName) {
    if (!window.CoupRelayTransport) {
      showHomeError(lang === 'ar' ? 'تعذر الاتصال بالشبكة' : 'Network unavailable');
      return;
    }
    destroyServerlessTransports();
    localRoom = null;

    const cleanCode = sanitizeRoomCode(roomCode);
    const submitBtn = el('btn-submit-room');
    if (submitBtn) submitBtn.disabled = true;
    el('submit-room-text').textContent =
      lang === 'ar' ? 'جاري الاتصال بالغرفة...' : 'Connecting to room...';

    let hasJoined = false;
    const resetSubmitBtn = () => {
      if (submitBtn) submitBtn.disabled = false;
      updateHomeTabUI();
    };

    const errorMap = {
      ROOM_FULL:
        lang === 'ar' ? 'الغرفة ممتلئة (6/6 لاعبين).' : 'Room is full (6/6 players).',
      GAME_ALREADY_IN_PROGRESS:
        lang === 'ar'
          ? 'اللعبة بدأت بالفعل في هذه الغرفة.'
          : 'This game has already started.',
      TIMEOUT:
        lang === 'ar'
          ? 'تعذر الوصول للغرفة. تأكد من الكود وأن المضيف لا يزال فاتحاً الصفحة.'
          : 'Could not reach room. Check the code and ensure host still has the page open.',
      UNAVAILABLE:
        lang === 'ar'
          ? 'تعذر تحميل خدمة الاتصال. أعد تحميل الصفحة.'
          : 'Connection service unavailable. Please refresh the page.',
    };

    clientTransport = window.CoupRelayTransport.joinRoom(cleanCode, {
      playerId: myPlayerId,
      playerName,
      onState: (state) => {
        if (!hasJoined) {
          hasJoined = true;
          resetSubmitBtn();
        }
        handleIncomingState(state);
      },
      onStatus: (status) => {
        if (!hasJoined && status === 'waiting_host') {
          el('submit-room-text').textContent =
            lang === 'ar' ? 'بانتظار رد المضيف...' : 'Waiting for host response...';
        }
      },
      onReaction: (payload) => showReactionToast(payload),
      onJoinError: (err) => {
        resetSubmitBtn();
        showHomeError(errorMap[err] || (lang === 'ar' ? `خطأ: ${err}` : `Error: ${err}`));
      },
      onDisconnect: () => {
        if (roomState && roomState.state !== 'GAME_OVER') {
          showReactionToast({
            playerName: 'System',
            playerColor: '#ef4444',
            emoji: '⚠️',
            text:
              lang === 'ar'
                ? 'انقطع الاتصال بالمضيف!'
                : 'Disconnected from room host!',
          });
        }
      },
    });
  }

  function sendGameCommand(eventName, payload = {}, cb) {
    if (localRoom) {
      let res = { ok: true };
      if (eventName === 'add_bot') res = localRoom.addBot();
      else if (eventName === 'remove_bot') res = localRoom.removeBot(payload.botId);
      else if (eventName === 'reorder_players') res = localRoom.reorderPlayers(payload.orderIds);
      else if (eventName === 'start_game') res = localRoom.startGame();
      else if (eventName === 'back_to_lobby') res = localRoom.returnToLobby();
      else if (eventName === 'set_settings') res = localRoom.setSettings(myPlayerId, payload);
      else if (eventName === 'replace_with_bot')
        res = localRoom.replaceDisconnectedWithBot(myPlayerId, payload.targetId);
      else if (eventName === 'declare_action')
        res = localRoom.declareAction(myPlayerId, payload.actionId, payload.targetId);
      else if (eventName === 'pass_reaction') res = localRoom.passReaction(myPlayerId);
      else if (eventName === 'declare_block')
        res = localRoom.declareBlock(myPlayerId, payload.claimedRole);
      else if (eventName === 'declare_challenge') res = localRoom.declareChallenge(myPlayerId);
      else if (eventName === 'choose_loss')
        res = localRoom.chooseInfluenceToLose(myPlayerId, payload.cardIndex);
      else if (eventName === 'complete_exchange')
        res = localRoom.completeExchange(myPlayerId, payload.selectedIndices);
      else if (eventName === 'send_reaction') {
        const me = localRoom.getPlayer(myPlayerId);
        if (me) {
          const toastData = {
            playerId: me.id,
            playerName: me.name,
            playerColor: me.color,
            emoji: payload.emoji,
            text: payload.text,
          };
          showReactionToast(toastData);
          if (hostTransport) {
            hostTransport.broadcast({ type: 'player_reaction', payload: toastData });
          }
        }
        return;
      }
      if (typeof cb === 'function') cb(res);
      if (res && res.error) {
        showReactionToast({
          playerName: 'System',
          playerColor: '#ef4444',
          emoji: '⚠️',
          text: lang === 'ar' ? `تعذر تنفيذ الحركة: ${res.error}` : `Action error: ${res.error}`,
        });
        return;
      }
      broadcastLocalRoomState();
      return;
    }

    if (clientTransport) {
      clientTransport.sendCommand(eventName, payload);
      return;
    }

    if (socket && socket.connected) {
      socket.emit(eventName, payload, cb);
    }
  }

  // ================= RENDER STATE =================
  function handleIncomingState(state) {
    if (!state) return;

    // Reset FX state when switching rooms
    if (roomState && roomState.roomCode !== state.roomCode && fx) {
      fx.reset();
    }

    // Play structured audio & GPU FX for new events (fallback to legacy log sounds if server lacks recentEvents)
    const hasStructuredEvents = Array.isArray(state.recentEvents);
    if (hasStructuredEvents && fx) {
      fx.processState(state, { myPlayerId, lang, soundEngine: sfx, cardStyle });
    } else if (state.logs && state.logs.length > 0) {
      const topLog = state.logs[0];
      if (topLog.id !== prevLogTopId) {
        prevLogTopId = topLog.id;
        if (topLog.type === 'victory') sfx.victory();
        else if (topLog.type === 'challenge_win' || topLog.type === 'challenge_fail')
          sfx.challenge();
        else if (topLog.type === 'block' || topLog.type === 'block_success') sfx.block();
        else if (topLog.type === 'loss' || topLog.type === 'elimination') sfx.eliminate();
        else if (topLog.type === 'effect' || topLog.actionId === 'income') sfx.coin();
        else sfx.card();
      }
    }

    // Subtle haptics, turn chime & phase-reactive ambient tabletop glow
    const currentP = state.players && state.players[state.turnIndex];
    const isMyTurnNow = state.state === 'TURN_START' && currentP && currentP.id === myPlayerId;
    const mustLoseNow =
      state.state === 'AWAITING_LOSE_INFLUENCE' &&
      state.pendingLoss &&
      state.pendingLoss.playerId === myPlayerId;
    const canReactAction =
      state.state === 'AWAITING_ACTION_REACTION' &&
      (state.eligibleActionReactors || []).includes(myPlayerId) &&
      !(state.passedPlayerIds || []).includes(myPlayerId);
    const canReactBlock =
      state.state === 'AWAITING_BLOCK_REACTION' &&
      (state.eligibleBlockReactors || []).includes(myPlayerId) &&
      !(state.passedPlayerIds || []).includes(myPlayerId);

    document.body.classList.toggle('phase-my-turn', Boolean(isMyTurnNow));
    document.body.classList.toggle('phase-alert', Boolean(mustLoseNow || canReactAction));
    document.body.classList.toggle('phase-block', Boolean(state.state === 'AWAITING_BLOCK_REACTION'));
    document.body.classList.toggle('phase-exchange', Boolean(state.state === 'AWAITING_EXCHANGE'));

    let alertSig = '';
    if (mustLoseNow) alertSig = `loss:${state.turnNumber}:${state.pendingLoss.playerId}`;
    else if (canReactAction) alertSig = `reactA:${state.turnNumber}:${state.pendingAction && state.pendingAction.type}`;
    else if (canReactBlock) alertSig = `reactB:${state.turnNumber}:${state.pendingBlock && state.pendingBlock.blockerId}`;
    else if (isMyTurnNow) alertSig = `turn:${state.turnNumber}`;

    if (alertSig && alertSig !== prevAlertSig) {
      if (mustLoseNow || canReactAction || canReactBlock) triggerHaptic([22, 40, 22]);
      else if (isMyTurnNow) {
        triggerHaptic(18);
        if (typeof sfx.turnChime === 'function') sfx.turnChime();
      }
    }
    prevAlertSig = alertSig;

    updatePhaseTimerBar(state);
    roomState = state;
    renderRoomState(state);
  }

  function renderRoomState(state) {
    if (state.state === 'LOBBY') {
      showScreen('screen-lobby');
      renderLobby(state);
    } else {
      showScreen('screen-game');
      renderGameBoard(state);
    }
  }

  function renderLobby(state) {
    el('lobby-room-code').textContent = state.roomCode;
    el('lobby-player-count').textContent = state.players.length;
    const isHost = state.hostId === myPlayerId;
    el('lobby-host-controls').style.display = isHost ? 'flex' : 'none';
    updateLobbyHostStatus();
    const timerSec = (state.settings && state.settings.turnTimerSec) || 0;
    document.querySelectorAll('#lobby-timer-selector .timer-chip').forEach((chip) => {
      const val = Number(chip.getAttribute('data-timer-sec'));
      chip.classList.toggle('active', val === timerSec);
      chip.disabled = !isHost;
      if (val === 0) chip.textContent = lang === 'ar' ? 'بدون' : 'Off';
      else chip.textContent = lang === 'ar' ? `${val}ث` : `${val}s`;
    });
    const startBtn = el('btn-start-game');
    startBtn.disabled = !isHost || state.players.length < 2;
    startBtn.innerHTML = isHost
      ? `<span>🔥</span><span data-i18n="btn_start_game">${I18N[lang].btn_start_game}</span>`
      : `<span>⏳</span><span>${lang === 'ar' ? 'بانتظار المضيف لبدء اللعبة...' : 'Waiting for host to start...'}</span>`;

    const listEl = el('lobby-players-list');
    listEl.innerHTML = state.players
      .map((p, idx) => {
        const isMe = p.id === myPlayerId;
        const isRoomHost = p.id === state.hostId;
        return `
          <div class="lobby-player-row">
            <div class="lobby-player-info">
              <div class="player-avatar-dot" style="background: ${p.color};">${idx + 1}</div>
              <div>
                <div style="font-weight: 800; font-size: 0.96rem;">
                  ${escapeHtml(p.name)}
                  ${isMe ? `<span style="color: #38bdf8; font-size: 0.78rem;">(${lang === 'ar' ? 'أنت' : 'You'})</span>` : ''}
                  ${isRoomHost ? `<span style="color: #fbbf24; font-size: 0.78rem;">👑</span>` : ''}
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
        sendGameCommand('remove_bot', { botId: btn.getAttribute('data-bot-id') });
      });
    });
  }

  function renderGameBoard(state) {
    const me = state.players.find((p) => p.id === myPlayerId) || state.players[0];
    const currentTurnPlayer = state.players[state.turnIndex];
    const isMyTurn = currentTurnPlayer && currentTurnPlayer.id === myPlayerId;

    el('deck-count-badge').textContent = state.deckCount;

    // 1. Clean Top Status Bar + 1-line Latest Event Ticker
    const banner = el('game-status-banner');
    banner.classList.toggle('my-turn', isMyTurn && state.state === 'TURN_START');
    banner.classList.toggle(
      'alert-reaction',
      state.state === 'AWAITING_ACTION_REACTION' ||
        state.state === 'AWAITING_BLOCK_REACTION' ||
        (state.state === 'AWAITING_LOSE_INFLUENCE' &&
          state.pendingLoss &&
          state.pendingLoss.playerId === myPlayerId)
    );

    const headline = el('turn-headline-text');
    if (state.state === 'GAME_OVER' && state.winner) {
      headline.innerHTML =
        lang === 'ar'
          ? `👑 الفائز هو <span style="color: ${state.winner.color};">${escapeHtml(state.winner.name)}</span>!`
          : `👑 <span style="color: ${state.winner.color};">${escapeHtml(state.winner.name)}</span> Wins!`;
    } else if (isMyTurn && state.state === 'TURN_START') {
      headline.innerHTML =
        lang === 'ar'
          ? `🟢 دورك الآن يا <span style="color: #fbbf24;">${escapeHtml(me.name)}</span>`
          : `🟢 Your Turn, <span style="color: #fbbf24;">${escapeHtml(me.name)}</span>`;
    } else if (currentTurnPlayer) {
      headline.innerHTML =
        lang === 'ar'
          ? `⏳ الدور عند <span style="color: ${currentTurnPlayer.color};">${escapeHtml(currentTurnPlayer.name)}</span>`
          : `⏳ <span style="color: ${currentTurnPlayer.color};">${escapeHtml(currentTurnPlayer.name)}'s</span> Turn`;
    }

    const latestLog = state.logs && state.logs[0];
    el('latest-log-ticker').textContent = latestLog
      ? lang === 'ar'
        ? latestLog.ar
        : latestLog.en
      : '';

    // 2. Clean Players Row (Opponents + You) with Live Seat Status Chips
    const seatsGrid = el('players-seats-grid');
    const isHostViewer = state.hostId === myPlayerId;
    seatsGrid.innerHTML = state.players
      .map((p, idx) => {
        const isTurn = idx === state.turnIndex && state.state !== 'GAME_OVER';
        const isMe = p.id === myPlayerId;
        const canTarget =
          pendingTargetAction &&
          isMyTurn &&
          state.state === 'TURN_START' &&
          p.alive &&
          p.id !== myPlayerId &&
          (pendingTargetAction !== 'steal' || p.coins > 0);

        let chipClass = '';
        let chipText = '';
        if (!p.alive) {
          chipClass = 'eliminated';
          chipText = lang === 'ar' ? '💀 خرج' : '💀 Out';
        } else if (!p.isBot && !p.connected) {
          chipClass = 'offline';
          chipText = lang === 'ar' ? '🔌 منقطع' : '🔌 Offline';
        } else if (state.state === 'AWAITING_LOSE_INFLUENCE' && state.pendingLoss && state.pendingLoss.playerId === p.id) {
          chipClass = 'targeted';
          chipText = lang === 'ar' ? '💔 يخسر بطاقة' : '💔 Losing card';
        } else if (state.state === 'AWAITING_BLOCK_REACTION' && state.pendingBlock && state.pendingBlock.blockerId === p.id) {
          chipClass = 'blocking';
          chipText = lang === 'ar' ? '🛡️ يصد' : '🛡️ Blocking';
        } else if (state.state === 'AWAITING_ACTION_REACTION' && state.pendingAction && state.pendingAction.targetId === p.id) {
          chipClass = 'targeted';
          chipText = lang === 'ar' ? '🎯 مستهدف' : '🎯 Targeted';
        } else if (
          (state.state === 'AWAITING_ACTION_REACTION' || state.state === 'AWAITING_BLOCK_REACTION') &&
          state.passedPlayerIds &&
          state.passedPlayerIds.includes(p.id)
        ) {
          chipClass = 'passed';
          chipText = lang === 'ar' ? '✅ مرّر' : '✅ Passed';
        } else if (
          (state.state === 'AWAITING_ACTION_REACTION' && (state.eligibleActionReactors || []).includes(p.id)) ||
          (state.state === 'AWAITING_BLOCK_REACTION' && (state.eligibleBlockReactors || []).includes(p.id))
        ) {
          chipClass = 'waiting';
          chipText = lang === 'ar' ? '⏳ يقرر' : '⏳ Deciding';
        } else if (isTurn && state.state !== 'GAME_OVER') {
          chipClass = 'acting';
          chipText = lang === 'ar' ? '⚡ دوره' : '⚡ Turn';
        }

        const showBotTakeover =
          isHostViewer && !p.isBot && !p.connected && p.alive && state.state !== 'GAME_OVER';

        const miniCardsHTML = p.influences
          .map((inf) =>
            buildCardHTML(inf.revealed || state.state === 'GAME_OVER' ? inf.role : 'hidden', {
              size: 'mini',
              revealed: inf.revealed,
            })
          )
          .join('');

        return `
          <div class="player-seat-card ${isMe ? 'is-me-seat' : ''} ${isTurn ? 'active-turn' : ''} ${!p.alive ? 'eliminated' : ''} ${canTarget ? 'targetable' : ''}"
               data-seat-player-id="${p.id}"
               data-target-player-id="${canTarget ? p.id : ''}"
               style="border-top: 4px solid ${p.color};">
            <div class="seat-header">
              <div class="seat-name-wrap">
                <span class="seat-color-bar" style="background: ${p.color};"></span>
                <span>${escapeHtml(p.name)}</span>
                ${isMe ? `<span style="font-size: 0.7rem; color: #38bdf8;">(${lang === 'ar' ? 'أنت' : 'You'})</span>` : ''}
              </div>
              <div class="coin-badge">🪙 ${p.coins}</div>
            </div>

            <div class="seat-mini-cards">${miniCardsHTML}</div>

            <div class="seat-status-row">
              ${chipText ? `<span class="seat-status-chip ${chipClass}">${chipText}</span>` : '<span></span>'}
              ${
                showBotTakeover
                  ? `<button type="button" class="seat-bot-takeover-btn" data-replace-bot-id="${p.id}" title="${
                      lang === 'ar' ? 'استبدال ببوت' : 'Replace with bot'
                    }">🤖+</button>`
                  : p.wins
                  ? `<span class="seat-wins-mini">🏆${p.wins}</span>`
                  : ''
              }
            </div>

            ${
              canTarget
                ? `<div style="text-align: center; padding: 0.25rem; border-radius: 7px; background: rgba(239,68,68,0.25); color: #fca5a5; font-weight: 800; font-size: 0.76rem;">
                     🎯 ${lang === 'ar' ? 'اضغط للاستهداف' : 'Click to Target'}
                   </div>`
                : ''
            }
          </div>
        `;
      })
      .join('');

    seatsGrid.querySelectorAll('[data-replace-bot-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        sendGameCommand('replace_with_bot', { targetId: btn.getAttribute('data-replace-bot-id') });
      });
    });

    // 2.5 Render Live Action Spotlight Bar & Court Card Tracker Popover
    renderActionSpotlight(state);
    renderCardTracker(state);

    seatsGrid.querySelectorAll('[data-target-player-id]').forEach((cardEl) => {
      const targetId = cardEl.getAttribute('data-target-player-id');
      if (targetId) {
        cardEl.addEventListener('click', () => {
          const act = pendingTargetAction;
          pendingTargetAction = null;
          el('target-instruction-badge').style.display = 'none';
          sendGameCommand('declare_action', { actionId: act, targetId });
        });
      }
    });

    // Allow clicking revealed mini-cards to inspect their role details
    seatsGrid.querySelectorAll('[data-inspect-role]').forEach((cEl) => {
      cEl.addEventListener('click', (e) => {
        if (pendingTargetAction) return;
        e.stopPropagation();
        openCardInspector(cEl.getAttribute('data-inspect-role'));
      });
    });

    // 3. Center Stage: Show Reaction Prompt OR Your Turn Action Buttons (Never both, never when waiting!)
    renderDynamicPrompt(state, me);
    renderActionButtons(state, me, isMyTurn);

    // 4. Bottom My Hand Bar
    if (me) {
      el('my-color-dot').style.background = me.color;
      el('my-player-tag').textContent = me.name;
      el('my-coins-count').textContent = me.coins;

      const mustChooseLoss =
        state.state === 'AWAITING_LOSE_INFLUENCE' &&
        state.pendingLoss &&
        state.pendingLoss.playerId === myPlayerId;

      const handBar = document.querySelector('.my-hand-bar');
      if (handBar) {
        handBar.classList.toggle('my-turn-active', isMyTurn && state.state === 'TURN_START');
        handBar.classList.toggle('must-lose-active', mustChooseLoss);
      }

      const myCardsContainer = el('my-cards-container');
      myCardsContainer.innerHTML = me.influences
        .map((inf, idx) => {
          const masked = hideMyCards && !inf.revealed && !mustChooseLoss;
          return buildCardHTML(masked ? 'hidden' : inf.role, {
            size: 'large',
            revealed: inf.revealed,
            selectableLoss: mustChooseLoss && !inf.revealed,
            cardIndex: idx,
          });
        })
        .join('');

      myCardsContainer.querySelectorAll('.coup-card').forEach((cardEl) => {
        cardEl.addEventListener('click', () => {
          if (mustChooseLoss && cardEl.hasAttribute('data-loss-index')) {
            const idx = parseInt(cardEl.getAttribute('data-loss-index'), 10);
            triggerHaptic([20, 30, 20]);
            sendGameCommand('choose_loss', { cardIndex: idx });
            return;
          }
          if (hideMyCards && !cardEl.hasAttribute('data-inspect-role')) {
            hideMyCards = false;
            updatePeekButtonUI();
            renderGameBoard(state);
            return;
          }
          const role = cardEl.getAttribute('data-inspect-role');
          if (role) openCardInspector(role);
        });
      });
    }

    // 5. Populate On-Demand Event Log Modal
    const logList = el('event-log-list');
    logList.innerHTML = (state.logs || [])
      .map(
        (item) => `
        <div class="log-item type-${item.type || 'system'}">
          ${escapeHtml(lang === 'ar' ? item.ar : item.en)}
        </div>
      `
      )
      .join('');
  }

  function renderActionSpotlight(state) {
    const bar = el('live-action-spotlight');
    if (!bar) return;

    const getName = (id) => {
      const p = state.players.find((pl) => pl.id === id);
      return p ? escapeHtml(p.name) : '';
    };

    if (state.state === 'AWAITING_ACTION_REACTION' && state.pendingAction) {
      const act = state.pendingAction;
      const meta = ACTION_META[act.type] || { icon: '⚡', ar: act.type, en: act.type };
      const eligible = state.eligibleActionReactors || [];
      const tone = act.type === 'assassinate' || act.type === 'coup' ? 'danger' : act.type === 'steal' ? 'cyan' : 'gold';
      bar.className = `action-spotlight-bar visible tone-${tone}`;
      bar.innerHTML = `
        <div class="spotlight-flow">
          <span class="spotlight-actor">${getName(act.actorId)}</span>
          <span class="spotlight-arrow">${lang === 'ar' ? '←' : '→'}</span>
          <span class="spotlight-action-pill tone-${tone}">${meta.icon} ${lang === 'ar' ? meta.ar : meta.en}</span>
          ${
            act.targetId
              ? `<span class="spotlight-arrow">${lang === 'ar' ? 'ضد' : 'on'}</span><span class="spotlight-actor">${getName(act.targetId)}</span>`
              : ''
          }
        </div>
        <span class="spotlight-meta">${(state.passedPlayerIds || []).length}/${eligible.length} ${lang === 'ar' ? 'مرّر' : 'pass'}</span>
      `;
      return;
    }

    if (state.state === 'AWAITING_BLOCK_REACTION' && state.pendingBlock && state.pendingAction) {
      const blk = state.pendingBlock;
      const rMeta = ROLE_META[blk.claimedRole] || ROLE_META.contessa;
      const eligible = state.eligibleBlockReactors || [];
      bar.className = 'action-spotlight-bar visible tone-violet';
      bar.innerHTML = `
        <div class="spotlight-flow">
          <span class="spotlight-actor">${getName(blk.blockerId)}</span>
          <span class="spotlight-action-pill tone-violet">🛡️ ${lang === 'ar' ? rMeta.ar : rMeta.en}</span>
          <span class="spotlight-arrow">${lang === 'ar' ? 'يصد' : 'blocks'}</span>
          <span class="spotlight-actor">${getName(state.pendingAction.actorId)}</span>
        </div>
        <span class="spotlight-meta">${(state.passedPlayerIds || []).length}/${eligible.length} ${lang === 'ar' ? 'مرّر' : 'pass'}</span>
      `;
      return;
    }

    if (state.state === 'AWAITING_LOSE_INFLUENCE' && state.pendingLoss) {
      bar.className = 'action-spotlight-bar visible tone-danger';
      bar.innerHTML = `
        <div class="spotlight-flow">
          <span class="spotlight-action-pill tone-danger">💔 ${lang === 'ar' ? 'خسارة بطاقة' : 'Lose Influence'}</span>
          <span class="spotlight-actor">${getName(state.pendingLoss.playerId)}</span>
        </div>
        <span class="spotlight-meta">${lang === 'ar' ? 'يختار...' : 'Choosing...'}</span>
      `;
      return;
    }

    if (state.state === 'AWAITING_EXCHANGE') {
      const actor = state.players[state.turnIndex];
      bar.className = 'action-spotlight-bar visible tone-mint';
      bar.innerHTML = `
        <div class="spotlight-flow">
          <span class="spotlight-action-pill">🔄 ${lang === 'ar' ? 'تبديل السفير' : 'Exchange'}</span>
          <span class="spotlight-actor">${actor ? escapeHtml(actor.name) : ''}</span>
        </div>
        <span class="spotlight-meta">${lang === 'ar' ? 'مع الكومة' : 'Deck'}</span>
      `;
      return;
    }

    const latestLog = state.logs && state.logs[0];
    if (latestLog && state.state === 'TURN_START') {
      bar.className = 'action-spotlight-bar visible tone-muted';
      bar.innerHTML = `
        <div class="spotlight-flow" style="font-weight: 700; color: #cbd5e1;">
          <span>${escapeHtml(lang === 'ar' ? latestLog.ar : latestLog.en)}</span>
        </div>
        <span class="spotlight-meta">#${state.turnNumber || 1}</span>
      `;
      return;
    }

    bar.className = 'action-spotlight-bar';
    bar.innerHTML = '';
  }

  function renderCardTracker(state) {
    const pop = el('card-tracker-popover');
    if (!pop) return;
    const revealed = state.revealedCounts || {};
    const roles = ['duke', 'assassin', 'captain', 'ambassador', 'contessa'];
    const rowsHtml = roles
      .map((role) => {
        const meta = ROLE_META[role];
        const dead = Math.min(3, revealed[role] || 0);
        const alive = 3 - dead;
        const pips = Array.from({ length: 3 }, (_, idx) =>
          `<span class="tracker-pip ${idx < alive ? 'alive' : 'dead'}" style="--pip-color:${meta.color};"></span>`
        ).join('');
        return `
          <div class="tracker-role-row">
            <span class="tracker-role-name">${meta.icon} ${lang === 'ar' ? meta.ar : meta.en}</span>
            <span class="tracker-pips">${pips}</span>
            <span class="tracker-count">${alive}/3</span>
          </div>
        `;
      })
      .join('');
    pop.innerHTML = `
      <div class="tracker-header">
        <span>🃏 ${lang === 'ar' ? 'متعقب البطاقات' : 'Card Tracker'}</span>
        <span>${lang === 'ar' ? `الكومة: ${state.deckCount}` : `Deck: ${state.deckCount}`}</span>
      </div>
      ${rowsHtml}
      <div class="tracker-note">${
        lang === 'ar' ? 'النقاط الملوّنة لا تزال سرية أو في الكومة' : 'Lit pips remain hidden or in deck'
      }</div>
    `;
  }

  function renderDynamicPrompt(state, me) {
    const container = el('dynamic-prompt-container');
    const hasPrompt = [
      'GAME_OVER',
      'AWAITING_LOSE_INFLUENCE',
      'AWAITING_EXCHANGE',
      'AWAITING_ACTION_REACTION',
      'AWAITING_BLOCK_REACTION',
    ].includes(state.state);
    document.body.classList.toggle('has-active-prompt', hasPrompt);
    if (state.state !== 'AWAITING_ACTION_REACTION' && state.state !== 'AWAITING_BLOCK_REACTION') {
      lastArenaCardSig = '';
    }

    if (state.state === 'GAME_OVER' && state.winner) {
      const isHost = state.hostId === myPlayerId;
      const winnerObj = state.players.find((p) => p.id === state.winner.id);
      const winnerCards = winnerObj
        ? winnerObj.influences
            .map((inf) => buildCardHTML(inf.role, { size: 'mini', revealed: inf.revealed }))
            .join('')
        : '';
      const stats = state.stats || {};
      const sortedBoard = [...state.players].sort((a, b) => (b.wins || 0) - (a.wins || 0));
      container.innerHTML = `
        <div class="reaction-panel victory-podium">
          <div class="podium-crown">👑</div>
          <div class="podium-title">
            ${
              lang === 'ar'
                ? `فاز ${escapeHtml(state.winner.name)} بالجولة!`
                : `${escapeHtml(state.winner.name)} Won!`
            }
          </div>
          ${winnerCards ? `<div class="podium-cards-row">${winnerCards}</div>` : ''}
          <div class="podium-stats-grid">
            <div class="podium-stat-box">
              <div class="podium-stat-val">${stats.bluffsCaught || 0}</div>
              <div class="podium-stat-lbl">${lang === 'ar' ? 'كشف كذب' : 'Bluffs'}</div>
            </div>
            <div class="podium-stat-box">
              <div class="podium-stat-val">${stats.blocksSucceeded || 0}</div>
              <div class="podium-stat-lbl">${lang === 'ar' ? 'صد ناجح' : 'Blocks'}</div>
            </div>
            <div class="podium-stat-box">
              <div class="podium-stat-val">${(stats.assassinations || 0) + (stats.coups || 0)}</div>
              <div class="podium-stat-lbl">${lang === 'ar' ? 'انقلاب/اغتيال' : 'Strikes'}</div>
            </div>
            <div class="podium-stat-box">
              <div class="podium-stat-val">${state.turnNumber || 1}</div>
              <div class="podium-stat-lbl">${lang === 'ar' ? 'عدد الأدوار' : 'Turns'}</div>
            </div>
          </div>
          <div class="podium-leaderboard">
            ${sortedBoard
              .map(
                (p, i) => `
              <div class="podium-leader-row">
                <span>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '•'} ${escapeHtml(p.name)}</span>
                <span style="color:#fde68a;">🏆 ${p.wins || 0}</span>
              </div>`
              )
              .join('')}
          </div>
          <div class="reaction-buttons-row">
            ${
              isHost
                ? `
                  <button class="react-btn pass" id="btn-rematch-now">
                    🔄 ${lang === 'ar' ? 'جولة جديدة' : 'Play Again'}
                  </button>
                  <button class="secondary-btn" id="btn-return-lobby">
                    ⚙️ ${lang === 'ar' ? 'صالة الانتظار' : 'Lobby'}
                  </button>
                `
                : `<span style="color: var(--text-muted);">${
                    lang === 'ar' ? 'بانتظار المضيف لبدء جولة جديدة...' : 'Waiting for host...'
                  }</span>`
            }
          </div>
        </div>
      `;
      const btnRematch = el('btn-rematch-now');
      if (btnRematch) btnRematch.addEventListener('click', () => sendGameCommand('start_game'));
      const btnLobby = el('btn-return-lobby');
      if (btnLobby) btnLobby.addEventListener('click', () => sendGameCommand('back_to_lobby'));
      return;
    }

    if (state.state === 'AWAITING_LOSE_INFLUENCE' && state.pendingLoss) {
      const victim = state.players.find((p) => p.id === state.pendingLoss.playerId);
      const isMe = victim && victim.id === myPlayerId;
      const reasonText =
        state.pendingLoss.reason && (lang === 'ar' ? state.pendingLoss.reason.ar : state.pendingLoss.reason.en);

      if (isMe && me) {
        const choicesHtml = me.influences
          .map((inf, idx) => {
            if (inf.revealed) return '';
            const rMeta = ROLE_META[inf.role] || ROLE_META.duke;
            const roleLabel = lang === 'ar' ? rMeta.ar : rMeta.en;
            return `
              <div class="loss-card-choice">
                ${buildCardHTML(inf.role, {
                  size: 'large',
                  selectableLoss: true,
                  cardIndex: idx,
                })}
                <button class="loss-confirm-btn" type="button" data-loss-btn-index="${idx}">
                  💔 ${lang === 'ar' ? `خسارة ${roleLabel}` : `Lose ${roleLabel}`}
                </button>
              </div>
            `;
          })
          .join('');

        container.innerHTML = `
          <div class="reaction-panel" style="border-color: #ef4444;">
            <div style="font-weight: 900; color: #fca5a5;">
              💔 ${lang === 'ar' ? 'اختر البطاقة التي ستضحي بها' : 'Choose which card to lose'}
            </div>
            ${reasonText ? `<div style="font-size: 0.78rem; color: #cbd5e1;">${escapeHtml(reasonText)}</div>` : ''}
            <div class="loss-picker-grid">${choicesHtml}</div>
          </div>
        `;

        let lossSubmitted = false;
        container.querySelectorAll('[data-loss-index], [data-loss-btn-index]').forEach((node) => {
          node.addEventListener('click', () => {
            if (lossSubmitted) return;
            const raw =
              node.getAttribute('data-loss-btn-index') ?? node.getAttribute('data-loss-index');
            const idx = parseInt(raw, 10);
            if (!Number.isNaN(idx)) {
              lossSubmitted = true;
              container.querySelectorAll('.loss-confirm-btn').forEach((b) => {
                b.disabled = true;
              });
              triggerHaptic([20, 30, 20]);
              sendGameCommand('choose_loss', { cardIndex: idx });
            }
          });
        });
      } else {
        container.innerHTML = `
          <div class="reaction-panel" style="border-color: #ef4444;">
            <div style="font-weight: 900; color: #fca5a5;">
              💔 ${
                lang === 'ar'
                  ? `بانتظار ${escapeHtml(victim ? victim.name : '')} لاختيار بطاقة...`
                  : `Waiting for ${escapeHtml(victim ? victim.name : '')} to lose a card...`
              }
            </div>
          </div>
        `;
      }
      return;
    }

    if (state.state === 'AWAITING_EXCHANGE') {
      const actor = state.players[state.turnIndex];
      if (state.exchangePool && state.exchangePool.playerId === myPlayerId) {
        const { options, keepCount } = state.exchangePool;
        if (selectedExchangeIndices.length > keepCount) selectedExchangeIndices = [];
        const cardsHtml = options
          .map((role, idx) =>
            buildCardHTML(role, {
              size: 'exchange-card',
              selectedExchange: selectedExchangeIndices.includes(idx),
              exchangeIndex: idx,
            })
          )
          .join('');

        container.innerHTML = `
          <div class="reaction-panel" style="border-color: #a3e635;">
            <div style="font-weight: 900; color: #bef264;">
              🔄 ${
                lang === 'ar'
                  ? `تبديل السفير: اختر ${keepCount} للاحتفاظ بها (${selectedExchangeIndices.length}/${keepCount})`
                  : `Select ${keepCount} card(s) to keep (${selectedExchangeIndices.length}/${keepCount})`
              }
            </div>
            <div class="exchange-cards-grid">
              ${cardsHtml}
            </div>
            <button class="react-btn pass" id="btn-confirm-exchange" ${
              selectedExchangeIndices.length !== keepCount ? 'disabled' : ''
            }>
              ✅ ${lang === 'ar' ? 'تأكيد التبديل' : 'Confirm'}
            </button>
          </div>
        `;

        container.querySelectorAll('[data-exchange-index]').forEach((cEl) => {
          cEl.addEventListener('click', () => {
            const idx = parseInt(cEl.getAttribute('data-exchange-index'), 10);
            if (selectedExchangeIndices.includes(idx)) {
              selectedExchangeIndices = selectedExchangeIndices.filter((i) => i !== idx);
            } else if (selectedExchangeIndices.length < keepCount) {
              selectedExchangeIndices.push(idx);
            } else if (keepCount === 1) {
              selectedExchangeIndices = [idx];
            }
            triggerHaptic(8);
            renderDynamicPrompt(state, me);
          });
        });

        const confirmBtn = el('btn-confirm-exchange');
        if (confirmBtn) {
          confirmBtn.addEventListener('click', () => {
            const chosen = [...selectedExchangeIndices];
            selectedExchangeIndices = [];
            triggerHaptic(14);
            sendGameCommand('complete_exchange', { selectedIndices: chosen });
          });
        }
      } else {
        container.innerHTML = `
          <div class="reaction-panel" style="border-color: #a3e635;">
            <div>🔄 ${
              lang === 'ar'
                ? `${escapeHtml(actor ? actor.name : '')} يبدل بطاقاته مع الكومة...`
                : `${escapeHtml(actor ? actor.name : '')} is exchanging cards...`
            }</div>
          </div>
        `;
      }
      return;
    }

    if (state.state === 'AWAITING_ACTION_REACTION' && state.pendingAction) {
      const act = state.pendingAction;
      const actor = state.players.find((p) => p.id === act.actorId);
      const target = act.targetId ? state.players.find((p) => p.id === act.targetId) : null;
      const spec = window.CoupGameEngine.ACTIONS[act.type];
      const actMeta = ACTION_META[act.type] || { icon: '⚡', ar: act.type, en: act.type };
      const eligibleIds = state.eligibleActionReactors || [];
      const canIReact = me && me.alive && eligibleIds.includes(me.id);
      const haveIPassed = state.passedPlayerIds.includes(myPlayerId);
      const isTargetedMe = act.targetId === myPlayerId;
      const myUnrevealedRoles = me
        ? me.influences.filter((i) => !i.revealed).map((i) => i.role)
        : [];

      const canChallenge =
        canIReact && spec.challengeable && !act.challengeResolved && act.actorId !== myPlayerId;
      const canBlock =
        canIReact &&
        spec.blockableBy.length > 0 &&
        (spec.anyPlayerCanBlock || act.targetId === myPlayerId);

      const blockButtonsHtml = canBlock
        ? spec.blockableBy
            .map((role) => {
              const rMeta = ROLE_META[role];
              const hasRole = myUnrevealedRoles.includes(role);
              return `
                <button class="react-btn block btn-do-block ${hasRole ? 'has-card' : ''}" data-block-role="${role}" ${haveIPassed ? 'disabled' : ''}>
                  <img class="btn-role-thumb" src="${getRoleCardSrc(role)}" alt="" />
                  <span>${lang === 'ar' ? `صد بـ ${rMeta.ar}` : `Block (${rMeta.en})`}${hasRole ? ' ✓' : ''}</span>
                </button>
              `;
            })
            .join('')
        : '';

      const actionLabel = `${actMeta.icon} ${lang === 'ar' ? actMeta.ar : actMeta.en}`;
      const progressBadge =
        eligibleIds.length > 0
          ? `<span class="reaction-progress-pill">${state.passedPlayerIds.length}/${eligibleIds.length} ${
              lang === 'ar' ? 'مرروا' : 'passed'
            }</span>`
          : '';
      const provenBadge = act.challengeResolved
        ? `<span class="reaction-progress-pill" style="color:#6ee7b7; border-color:rgba(16,185,129,0.5);">✅ ${
            lang === 'ar' ? 'تم إثبات البطاقة — صد أو سماح' : 'Proven — Block or Allow'
          }</span>`
        : '';

      const arenaSig = `A:${state.turnNumber}:${act.actorId}:${act.type}:${act.challengeResolved ? 1 : 0}`;
      const isFreshSummon = arenaSig !== lastArenaCardSig;
      lastArenaCardSig = arenaSig;

      const claimedMeta = act.claimedRole ? ROLE_META[act.claimedRole] : null;
      const arenaCardHtml = claimedMeta
        ? `
          <div class="arena-card-stage">
            <div class="arena-active-card role-${act.claimedRole} ${isFreshSummon ? 'animate-summon' : ''} ${
              act.type === 'assassinate' ? 'is-assassinate' : ''
            }" data-inspect-role="${act.claimedRole}" title="${
              lang === 'ar' ? 'اضغط لعرض قدرات البطاقة' : 'Tap for card details'
            }">
              ${isFreshSummon ? '<div class="arena-card-aura"></div>' : ''}
              <img src="${getRoleCardSrc(act.claimedRole)}" alt="${escapeHtml(claimedMeta.en)}" />
              ${isFreshSummon ? '<div class="arena-card-sheen"></div>' : ''}
              ${isFreshSummon && act.type === 'assassinate' ? '<div class="arena-slash-flash"></div>' : ''}
              <div class="arena-card-pill">${claimedMeta.icon} ${lang === 'ar' ? claimedMeta.ar : claimedMeta.en}</div>
            </div>
          </div>
        `
        : `
          <div class="arena-card-stage">
            <div class="arena-emblem-card ${isFreshSummon ? 'animate-summon' : ''}">
              ${isFreshSummon ? '<div class="arena-card-aura"></div>' : ''}
              <span class="arena-emblem-icon">${actMeta.icon}</span>
              <span class="arena-emblem-title">${lang === 'ar' ? actMeta.ar : actMeta.en}</span>
              <span class="arena-emblem-sub">${act.type === 'foreign_aid' ? '+2 🪙' : ''}</span>
            </div>
          </div>
        `;

      container.innerHTML = `
        <div class="reaction-stage-stack">
          ${arenaCardHtml}
          <div class="reaction-panel" ${isTargetedMe ? 'style="border-color: #ef4444;"' : ''}>
            ${
              isTargetedMe
                ? `<span class="target-alert-badge">⚠️ ${lang === 'ar' ? 'أنت المستهدف!' : 'You are targeted!'}</span>`
                : ''
            }
            ${provenBadge}
            <div class="reaction-hero-title" style="text-align:center;">
              ${
                lang === 'ar'
                  ? `${escapeHtml(actor ? actor.name : '')} يلعب ${actionLabel}${
                      target ? ` ضد ${escapeHtml(target.name)}` : ''
                    }`
                  : `${escapeHtml(actor ? actor.name : '')} plays ${actionLabel}${
                      target ? ` on ${escapeHtml(target.name)}` : ''
                    }`
              }
            </div>

            ${
              canIReact
                ? `
                  <div class="reaction-buttons-row">
                    <button class="react-btn pass" id="btn-pass-reaction" ${haveIPassed ? 'disabled' : ''}>
                      ✅ ${
                        haveIPassed
                          ? lang === 'ar'
                            ? 'تم التمرير...'
                            : 'Passed...'
                          : lang === 'ar'
                          ? 'موافقة (Pass)'
                          : 'Allow (Pass)'
                      }
                    </button>
                    ${
                      canChallenge
                        ? `<button class="react-btn challenge" id="btn-challenge-action" ${haveIPassed ? 'disabled' : ''}>
                             🚨 ${lang === 'ar' ? 'تحدي (كذاب)!' : 'Challenge!'}
                           </button>`
                        : ''
                    }
                    ${blockButtonsHtml}
                  </div>
                  ${haveIPassed ? progressBadge : ''}
                `
                : `<div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap; justify-content:center; font-size: 0.8rem; color: #cbd5e1;">
                     <span>⏳ ${lang === 'ar' ? 'بانتظار رد بقية اللاعبين...' : 'Waiting for other players...'}</span>
                     ${progressBadge}
                   </div>`
            }
          </div>
        </div>
      `;

      container.querySelectorAll('[data-inspect-role]').forEach((node) => {
        node.addEventListener('click', () => {
          openCardInspector(node.getAttribute('data-inspect-role'));
        });
      });

      const disableAllReactBtns = () => {
        container.querySelectorAll('.react-btn').forEach((btn) => {
          btn.disabled = true;
        });
      };

      const passBtn = el('btn-pass-reaction');
      if (passBtn) {
        passBtn.addEventListener('click', () => {
          if (passBtn.disabled) return;
          disableAllReactBtns();
          triggerHaptic(10);
          sendGameCommand('pass_reaction');
        });
      }

      const challBtn = el('btn-challenge-action');
      if (challBtn) {
        challBtn.addEventListener('click', () => {
          if (challBtn.disabled) return;
          disableAllReactBtns();
          triggerHaptic(18);
          sendGameCommand('declare_challenge');
        });
      }

      container.querySelectorAll('.btn-do-block').forEach((b) => {
        b.addEventListener('click', () => {
          if (b.disabled) return;
          disableAllReactBtns();
          triggerHaptic(14);
          sendGameCommand('declare_block', { claimedRole: b.getAttribute('data-block-role') });
        });
      });
      return;
    }

    if (state.state === 'AWAITING_BLOCK_REACTION' && state.pendingBlock) {
      const blk = state.pendingBlock;
      const blocker = state.players.find((p) => p.id === blk.blockerId);
      const eligibleIds = state.eligibleBlockReactors || [];
      const canIReact = me && me.alive && eligibleIds.includes(me.id);
      const haveIPassed = state.passedPlayerIds.includes(myPlayerId);
      const rMeta = ROLE_META[blk.claimedRole];
      const progressBadge =
        eligibleIds.length > 0
          ? `<span class="reaction-progress-pill">${state.passedPlayerIds.length}/${eligibleIds.length} ${
              lang === 'ar' ? 'مرروا' : 'passed'
            }</span>`
          : '';

      const arenaSig = `B:${state.turnNumber}:${blk.blockerId}:${blk.claimedRole}`;
      const isFreshSummon = arenaSig !== lastArenaCardSig;
      lastArenaCardSig = arenaSig;

      container.innerHTML = `
        <div class="reaction-stage-stack">
          <div class="arena-card-stage">
            <div class="arena-active-card role-${blk.claimedRole} is-blocking-card ${
              isFreshSummon ? 'animate-summon' : ''
            }" data-inspect-role="${blk.claimedRole}" title="${
              lang === 'ar' ? 'اضغط لعرض قدرات البطاقة' : 'Tap for card details'
            }">
              ${isFreshSummon ? '<div class="arena-shield-ring"></div>' : ''}
              <span class="reaction-shield-badge">🛡️</span>
              <img src="${getRoleCardSrc(blk.claimedRole)}" alt="${escapeHtml(rMeta.en)}" />
              ${isFreshSummon ? '<div class="arena-card-sheen"></div>' : ''}
              <div class="arena-card-pill">${rMeta.icon} ${lang === 'ar' ? rMeta.ar : rMeta.en}</div>
            </div>
          </div>
          <div class="reaction-panel" style="border-color: #a855f7;">
            <div class="reaction-hero-title" style="color: #e9d5ff; text-align:center;">
              ${
                lang === 'ar'
                  ? `${escapeHtml(blocker ? blocker.name : '')} يصد الحركة بـ ${rMeta.ar}!`
                  : `${escapeHtml(blocker ? blocker.name : '')} blocks with ${rMeta.en}!`
              }
            </div>
            ${
              canIReact
                ? `
                  <div class="reaction-buttons-row">
                    <button class="react-btn pass" id="btn-accept-block" ${haveIPassed ? 'disabled' : ''}>
                      ✅ ${
                        haveIPassed
                          ? lang === 'ar'
                            ? 'تم القبول...'
                            : 'Accepted...'
                          : lang === 'ar'
                          ? 'قبول الصد (Pass)'
                          : 'Accept Block'
                      }
                    </button>
                    <button class="react-btn challenge" id="btn-challenge-block" ${haveIPassed ? 'disabled' : ''}>
                      🚨 ${lang === 'ar' ? 'تحدي الصد (كذاب)!' : 'Challenge Block!'}
                    </button>
                  </div>
                  ${haveIPassed ? progressBadge : ''}
                `
                : `<div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap; justify-content:center; font-size: 0.8rem; color: #cbd5e1;">
                     <span>⏳ ${lang === 'ar' ? 'بانتظار رد اللاعبين...' : 'Waiting for players...'}</span>
                     ${progressBadge}
                   </div>`
            }
          </div>
        </div>
      `;

      container.querySelectorAll('[data-inspect-role]').forEach((node) => {
        node.addEventListener('click', () => {
          openCardInspector(node.getAttribute('data-inspect-role'));
        });
      });

      const disableBlockBtns = () => {
        container.querySelectorAll('.react-btn').forEach((btn) => {
          btn.disabled = true;
        });
      };

      const acceptBtn = el('btn-accept-block');
      if (acceptBtn) {
        acceptBtn.addEventListener('click', () => {
          if (acceptBtn.disabled) return;
          disableBlockBtns();
          triggerHaptic(10);
          sendGameCommand('pass_reaction');
        });
      }

      const challBlkBtn = el('btn-challenge-block');
      if (challBlkBtn) {
        challBlkBtn.addEventListener('click', () => {
          if (challBlkBtn.disabled) return;
          disableBlockBtns();
          triggerHaptic(18);
          sendGameCommand('declare_challenge');
        });
      }
      return;
    }

    // Calm Waiting State when another player is choosing their turn action
    const currentTurnPlayer = state.players[state.turnIndex];
    if (state.state === 'TURN_START' && currentTurnPlayer && currentTurnPlayer.id !== myPlayerId) {
      const latestLog = state.logs && state.logs[0];
      container.innerHTML = `
        <div class="waiting-turn-card">
          <div class="waiting-turn-title">
            <span class="waiting-pulse-dot"></span>
            <span>${
              lang === 'ar'
                ? `بانتظار ${escapeHtml(currentTurnPlayer.name)} لاختيار حركته...`
                : `Waiting for ${escapeHtml(currentTurnPlayer.name)}'s move...`
            }</span>
          </div>
          ${
            latestLog
              ? `<div class="waiting-turn-sub">${escapeHtml(lang === 'ar' ? latestLog.ar : latestLog.en)}</div>`
              : ''
          }
        </div>
      `;
      return;
    }

    container.innerHTML = '';
  }

  function renderActionButtons(state, me, isMyTurn) {
    const panel = el('my-turn-actions-panel');
    const grid = el('actions-buttons-grid');
    const canAct = isMyTurn && state.state === 'TURN_START' && me && me.alive;

    // Hide the action buttons completely when it is NOT your turn so the screen stays 100% clean!
    if (!canAct) {
      panel.style.display = 'none';
      pendingTargetAction = null;
      return;
    }

    panel.style.display = 'block';
    const coins = me.coins;
    const mustCoup = coins >= 10;
    const myUnrevealedRoles = me.influences.filter((i) => !i.revealed).map((i) => i.role);
    const hintBadge = el('target-instruction-badge');

    // Dedicated inline thumb-friendly Target Picker when a targeted action is selected
    if (pendingTargetAction) {
      const actMeta = ACTION_META[pendingTargetAction] || {
        icon: '🎯',
        ar: pendingTargetAction,
        en: pendingTargetAction,
      };
      const validTargets = state.players.filter(
        (p) => p.alive && p.id !== myPlayerId && (pendingTargetAction !== 'steal' || p.coins > 0)
      );

      hintBadge.style.display = 'inline-block';
      hintBadge.textContent =
        lang === 'ar' ? 'اختر الهدف بالأسفل أو بالأعلى' : 'Pick a target below or above';

      grid.style.display = 'block';
      grid.innerHTML = `
        <div class="target-picker-wrap">
          <div class="target-picker-title">
            🎯 ${
              lang === 'ar'
                ? `اختر الهدف لـ ${actMeta.icon} ${actMeta.ar}`
                : `Select target for ${actMeta.icon} ${actMeta.en}`
            }
          </div>
          <div class="target-picker-grid">
            ${validTargets
              .map((p) => {
                const cardsLeft = p.influences.filter((i) => !i.revealed).length;
                return `
                  <button class="target-choice-btn" type="button" data-inline-target-id="${p.id}">
                    <span class="target-choice-name">
                      <span class="seat-color-bar" style="background: ${p.color}; flex-shrink: 0;"></span>
                      <span>${escapeHtml(p.name)}</span>
                    </span>
                    <span class="target-choice-meta">
                      <span>🪙 ${p.coins}</span>
                      <span>🃏 ${cardsLeft}</span>
                    </span>
                  </button>
                `;
              })
              .join('')}
          </div>
          <button class="target-cancel-btn" type="button" id="btn-cancel-target">
            ✖ ${lang === 'ar' ? 'إلغاء والعودة للحركات' : 'Cancel'}
          </button>
        </div>
      `;

      grid.querySelectorAll('[data-inline-target-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetId = btn.getAttribute('data-inline-target-id');
          const act = pendingTargetAction;
          pendingTargetAction = null;
          hintBadge.style.display = 'none';
          triggerHaptic(14);
          sendGameCommand('declare_action', { actionId: act, targetId });
        });
      });

      const cancelBtn = el('btn-cancel-target');
      if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
          pendingTargetAction = null;
          hintBadge.style.display = 'none';
          renderGameBoard(state);
        });
      }
      return;
    }

    hintBadge.style.display = 'none';
    grid.style.display = '';

    const actionItems = [
      {
        id: 'income',
        roleClass: 'role-general',
        nameAr: '💰 دخل (Income)',
        nameEn: '💰 Income',
        badgeAr: '+1 عملة',
        badgeEn: '+1 Coin',
        claimedRole: null,
        disabled: mustCoup,
        needsTarget: false,
      },
      {
        id: 'foreign_aid',
        roleClass: 'role-general',
        nameAr: '🤝 مساعدة خارجية',
        nameEn: '🤝 Foreign Aid',
        badgeAr: '+2 عملة',
        badgeEn: '+2 Coins',
        claimedRole: null,
        disabled: mustCoup,
        needsTarget: false,
      },
      {
        id: 'coup',
        roleClass: 'role-general',
        nameAr: '⚡ انقلاب (Coup)',
        nameEn: '⚡ Coup',
        badgeAr: '-7 عملات',
        badgeEn: '-7 Coins',
        claimedRole: null,
        disabled: coins < 7,
        needsTarget: true,
      },
      {
        id: 'tax',
        roleClass: 'role-duke',
        nameAr: '👑 الدوق (Tax)',
        nameEn: '👑 Tax (Duke)',
        badgeAr: '+3 عملات',
        badgeEn: '+3 Coins',
        claimedRole: 'duke',
        disabled: mustCoup,
        needsTarget: false,
      },
      {
        id: 'assassinate',
        roleClass: 'role-assassin',
        nameAr: '🗡️ القاتل',
        nameEn: '🗡️ Assassinate',
        badgeAr: '-3 عملات',
        badgeEn: '-3 Coins',
        claimedRole: 'assassin',
        disabled: mustCoup || coins < 3,
        needsTarget: true,
      },
      {
        id: 'steal',
        roleClass: 'role-captain',
        nameAr: '⚓ القبطان (سرقة)',
        nameEn: '⚓ Steal (Captain)',
        badgeAr: 'سرقة 2 🪙',
        badgeEn: 'Steal 2 🪙',
        claimedRole: 'captain',
        disabled:
          mustCoup || !state.players.some((p) => p.alive && p.id !== myPlayerId && p.coins > 0),
        needsTarget: true,
      },
      {
        id: 'exchange',
        roleClass: 'role-ambassador',
        nameAr: '🔄 السفير (تبديل)',
        nameEn: '🔄 Exchange',
        badgeAr: 'تبديل بطاقتين',
        badgeEn: 'Swap 2 Cards',
        claimedRole: 'ambassador',
        disabled: mustCoup,
        needsTarget: false,
      },
    ];

    const mustCoupBanner = mustCoup
      ? `<div class="must-coup-banner">⚠️ ${
          lang === 'ar'
            ? 'لديك 10 عملات أو أكثر — يجب تنفيذ انقلاب (Coup)!'
            : 'You have 10+ coins — you must launch a Coup!'
        }</div>`
      : '';

    grid.innerHTML =
      mustCoupBanner +
      actionItems
        .map((item) => {
          const hasInHand = item.claimedRole && myUnrevealedRoles.includes(item.claimedRole);
          const coupReady = item.id === 'coup' && coins >= 7;
          const hasThumb = Boolean(item.claimedRole);
          const classes = [
            'action-btn',
            item.roleClass,
            hasInHand ? 'in-hand-action' : '',
            coupReady ? 'coup-ready' : '',
            hasThumb ? 'has-role-thumb' : '',
          ]
            .filter(Boolean)
            .join(' ');
          const badge = hasInHand
            ? `<span class="in-hand-pill">✓ ${lang === 'ar' ? 'معك' : 'Have'}</span>`
            : '';
          const innerHtml = hasThumb
            ? `
              <div class="action-btn-inner">
                <img class="action-role-thumb" src="${getRoleCardSrc(item.claimedRole)}" alt="" />
                <div class="action-btn-copy">
                  <span class="action-btn-name">${lang === 'ar' ? item.nameAr : item.nameEn}</span>
                  <span class="action-btn-badge">${lang === 'ar' ? item.badgeAr : item.badgeEn}</span>
                </div>
              </div>
            `
            : `
              <span class="action-btn-name">${lang === 'ar' ? item.nameAr : item.nameEn}</span>
              <span class="action-btn-badge">${lang === 'ar' ? item.badgeAr : item.badgeEn}</span>
            `;
          return `
            <button class="${classes}"
                    type="button"
                    data-action-id="${item.id}"
                    data-needs-target="${item.needsTarget}"
                    ${item.disabled ? 'disabled' : ''}>
              ${badge}
              ${innerHtml}
            </button>
          `;
        })
        .join('');

    grid.querySelectorAll('.action-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const actionId = btn.getAttribute('data-action-id');
        const needsTarget = btn.getAttribute('data-needs-target') === 'true';
        triggerHaptic(10);

        if (!needsTarget) {
          pendingTargetAction = null;
          hintBadge.style.display = 'none';
          sendGameCommand('declare_action', { actionId });
          return;
        }

        const validTargets = state.players.filter(
          (p) => p.alive && p.id !== myPlayerId && (actionId !== 'steal' || p.coins > 0)
        );
        if (validTargets.length === 1) {
          pendingTargetAction = null;
          hintBadge.style.display = 'none';
          sendGameCommand('declare_action', { actionId, targetId: validTargets[0].id });
          return;
        }

        pendingTargetAction = actionId;
        renderGameBoard(state);
      });
    });
  }

  function showReactionToast({ playerName, playerColor, emoji, text }) {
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
    if (typeof sfx.emoji === 'function') sfx.emoji();
    else sfx.card();
    setTimeout(() => item.remove(), 3500);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ================= INIT & LISTENERS =================
  window.addEventListener('DOMContentLoaded', () => {
    initTransport();

    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room');
    const cleanUrlRoom = sanitizeRoomCode(urlRoom);
    if (cleanUrlRoom) {
      activeTab = 'join';
      el('input-room-code').value = cleanUrlRoom;
    } else if (window.location.pathname.includes('/join')) {
      activeTab = 'join';
    }

    if (myPlayerName) el('input-player-name').value = myPlayerName;
    applyLanguage();

    if (cleanUrlRoom) {
      el('home-sub-title').textContent =
        lang === 'ar'
          ? `تمت دعوتك للغرفة ${cleanUrlRoom} — اكتب اسمك واضغط انضمام!`
          : `You were invited to room ${cleanUrlRoom} — enter your name to join!`;
      setTimeout(() => el('input-player-name').focus(), 100);
    }

    // Strip spaces, dashes, or WhatsApp RTL invisible characters automatically
    el('input-room-code').addEventListener('input', (e) => {
      const cleaned = sanitizeRoomCode(e.target.value);
      if (e.target.value !== cleaned) e.target.value = cleaned;
    });

    // Settings Dropdown Toggle
    el('btn-toggle-settings').addEventListener('click', (e) => {
      e.stopPropagation();
      el('settings-menu').classList.toggle('open');
    });

    // Emoji Popover Toggle
    el('btn-toggle-emojis').addEventListener('click', (e) => {
      e.stopPropagation();
      el('emoji-popover').classList.toggle('open');
    });

    // Card Tracker Popover Toggle
    const trackerBtn = el('btn-card-tracker');
    if (trackerBtn) {
      trackerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pop = el('card-tracker-popover');
        if (pop) pop.classList.toggle('open');
      });
    }

    document.addEventListener('click', () => {
      el('settings-menu').classList.remove('open');
      const ep = el('emoji-popover');
      if (ep) ep.classList.remove('open');
      const tp = el('card-tracker-popover');
      if (tp) tp.classList.remove('open');
    });

    const trackerPop = el('card-tracker-popover');
    if (trackerPop) trackerPop.addEventListener('click', (e) => e.stopPropagation());

    // Keyboard shortcuts: Esc closes overlays/target mode, Space passes reaction
    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
        el('settings-menu').classList.remove('open');
        const ep = el('emoji-popover');
        if (ep) ep.classList.remove('open');
        const tp = el('card-tracker-popover');
        if (tp) tp.classList.remove('open');
        if (pendingTargetAction) {
          pendingTargetAction = null;
          if (roomState) renderGameBoard(roomState);
        }
      } else if (e.key === ' ' && roomState) {
        const passBtn = el('btn-pass-reaction') || el('btn-accept-block');
        if (passBtn && !passBtn.disabled) {
          e.preventDefault();
          passBtn.click();
        }
      }
    });

    el('settings-menu').addEventListener('click', (e) => e.stopPropagation());

    // Language Switch
    el('btn-toggle-lang').addEventListener('click', () => {
      lang = lang === 'ar' ? 'en' : 'ar';
      localStorage.setItem('coup_lang', lang);
      applyLanguage();
    });

    // Card Style Switch
    el('btn-toggle-card-style').addEventListener('click', () => {
      cardStyle = cardStyle === 'original' ? 'hd' : 'original';
      localStorage.setItem('coup_card_style', cardStyle);
      updateCardStyleLabel();
      if (roomState) renderRoomState(roomState);
    });

    // Card Privacy Peek Toggle
    const peekBtn = el('btn-toggle-peek');
    if (peekBtn) {
      peekBtn.addEventListener('click', () => {
        hideMyCards = !hideMyCards;
        triggerHaptic(8);
        updatePeekButtonUI();
        if (roomState && roomState.state !== 'LOBBY') renderGameBoard(roomState);
      });
    }

    // Clickable Latest Log Ticker opens full Event Log
    const logTicker = el('latest-log-ticker');
    if (logTicker) {
      logTicker.addEventListener('click', () => el('modal-log').classList.add('open'));
      logTicker.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          el('modal-log').classList.add('open');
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
            el('btn-submit-room').click();
          }
        });
      }
    });

    // Sound Toggle (persisted)
    el('btn-toggle-sound').addEventListener('click', () => {
      const next = !sfx.enabled;
      if (typeof sfx.setEnabled === 'function') sfx.setEnabled(next);
      else sfx.enabled = next;
      localStorage.setItem('coup_sound', next ? '1' : '0');
      updateSoundLabel();
      if (next) sfx.coin();
    });

    // Cinematic Duel FX Toggle (persisted)
    const fxBtn = el('btn-toggle-fx');
    if (fxBtn) {
      fxBtn.addEventListener('click', () => {
        if (!fx) return;
        const next = !fx.cinemaEnabled;
        fx.setCinemaEnabled(next);
        updateFxModeLabel();
        if (next) {
          fx.enqueueDuel({
            variant: 'summon',
            accent: '#d946ef',
            role: 'duke',
            cardStyle,
            eyebrow: lang === 'ar' ? '🎬 العرض السينمائي مفعّل!' : '🎬 Cinematic FX ON!',
            actorName: myPlayerName || (lang === 'ar' ? 'أنت' : 'You'),
            actorColor: '#d946ef',
            impact: lang === 'ar' ? 'ستظهر البطاقات والتأثيرات هنا!' : 'Cards & impacts appear here!',
            sparks: 10,
            duration: 1150,
            lang,
            tone: 'violet',
          });
        }
      });
    }

    // Modals
    el('btn-open-rules').addEventListener('click', () => el('modal-rules').classList.add('open'));
    el('btn-open-cheatsheet').addEventListener('click', () =>
      el('modal-cheatsheet').classList.add('open')
    );
    el('btn-open-log').addEventListener('click', () => el('modal-log').classList.add('open'));
    el('btn-open-credits').addEventListener('click', () => {
      el('settings-menu').classList.remove('open');
      el('modal-credits').classList.add('open');
    });

    function shareGameUrl(customRoomCode) {
      const baseUrl = window.location.href.split('?')[0].split('#')[0];
      const shareUrl = customRoomCode ? `${baseUrl}?room=${customRoomCode}` : baseUrl;
      const shareText = customRoomCode
        ? lang === 'ar'
          ? `تعال العب معي لعبة COUP أونلاين! كود الغرفة: ${customRoomCode}\n${shareUrl}`
          : `Join my COUP Online room! Code: ${customRoomCode}\n${shareUrl}`
        : lang === 'ar'
        ? `العب لعبة COUP الخداع الجماعية أونلاين مجاناً مع أصدقائك:\n${shareUrl}`
        : `Play COUP Online with friends for free:\n${shareUrl}`;

      if (navigator.share) {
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
          text: lang === 'ar' ? 'تم نسخ رابط اللعبة! أرسله لأصدقائك' : 'Game link copied!',
        });
      }
    }

    el('btn-share-game').addEventListener('click', () => {
      el('settings-menu').classList.remove('open');
      shareGameUrl(roomState ? roomState.roomCode : null);
    });
    el('btn-home-share').addEventListener('click', () => shareGameUrl(null));

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        el(btn.getAttribute('data-close-modal')).classList.remove('open');
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.remove('open');
      });
    });

    // Clicking fan cards opens Card Inspector for that specific card!
    document.querySelectorAll('#hero-card-fan .fan-card').forEach((fc) => {
      fc.addEventListener('click', () => openCardInspector(fc.getAttribute('data-role')));
    });

    // Home Tabs
    el('tab-create').addEventListener('click', () => {
      activeTab = 'create';
      updateHomeTabUI();
    });
    el('tab-join').addEventListener('click', () => {
      activeTab = 'join';
      updateHomeTabUI();
    });

    // Create / Join Submit
    el('btn-submit-room').addEventListener('click', () => {
      sfx.init();
      const nameVal =
        el('input-player-name').value.trim() || (lang === 'ar' ? 'أبي (Obai)' : 'Obai');
      myPlayerName = nameVal;
      localStorage.setItem('coup_player_name', nameVal);

      if (activeTab === 'create') {
        if (transportMode === 'socketio' && socket && socket.connected) {
          socket.emit('create_room', { playerName: nameVal, playerId: myPlayerId }, (res) => {
            if (res && res.error) showHomeError(res.error);
          });
        } else {
          createP2PRoom(nameVal, false);
        }
      } else {
        const codeVal = sanitizeRoomCode(el('input-room-code').value);
        el('input-room-code').value = codeVal;
        if (codeVal.length < 4) {
          showHomeError(lang === 'ar' ? 'أدخل كود الغرفة المكون من 6 أحرف' : 'Enter 6-char room code');
          return;
        }
        if (transportMode === 'socketio' && socket && socket.connected) {
          socket.emit(
            'join_room',
            { roomCode: codeVal, playerName: nameVal, playerId: myPlayerId },
            (res) => {
              if (res && res.error) {
                showHomeError(
                  lang === 'ar' ? 'الغرفة غير موجودة أو بدأت اللعبة' : `Error: ${res.error}`
                );
              }
            }
          );
        } else {
          joinP2PRoom(codeVal, nameVal);
        }
      }
    });

    // Quick Practice vs Bots
    el('btn-quick-bot-match').addEventListener('click', () => {
      sfx.init();
      const nameVal =
        el('input-player-name').value.trim() || (lang === 'ar' ? 'أبي (Obai)' : 'Obai');
      myPlayerName = nameVal;
      localStorage.setItem('coup_player_name', nameVal);
      createP2PRoom(nameVal, true);
    });

    // Lobby Controls
    el('btn-copy-code').addEventListener('click', () => {
      if (!roomState) return;
      copyTextToClipboard(roomState.roomCode);
      triggerHaptic(10);
      showReactionToast({
        playerName: 'System',
        playerColor: '#10b981',
        emoji: '📋',
        text: lang === 'ar' ? `تم نسخ الكود: ${roomState.roomCode}` : `Copied: ${roomState.roomCode}`,
      });
    });

    el('btn-copy-link').addEventListener('click', () => {
      if (!roomState) return;
      const baseUrl = window.location.href.split('?')[0].split('#')[0];
      const url = `${baseUrl}?room=${roomState.roomCode}`;
      copyTextToClipboard(url);
      triggerHaptic(10);
      showReactionToast({
        playerName: 'System',
        playerColor: '#38bdf8',
        emoji: '🔗',
        text: lang === 'ar' ? 'تم نسخ رابط الدعوة!' : 'Invite link copied!',
      });
    });

    el('btn-whatsapp-invite').addEventListener('click', () => {
      if (!roomState) return;
      const baseUrl = window.location.href.split('?')[0].split('#')[0];
      const url = `${baseUrl}?room=${roomState.roomCode}`;
      const msg =
        lang === 'ar'
          ? `تعال العب معي لعبة COUP أونلاين! 🔥\nكود الغرفة: ${roomState.roomCode}\nاضغط للانضمام فوراً: ${url}`
          : `Join my COUP Online game! 🔥\nRoom Code: ${roomState.roomCode}\nJoin here: ${url}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    });

    el('btn-add-bot').addEventListener('click', () => sendGameCommand('add_bot'));

    // Lobby Timer Selector
    document.querySelectorAll('#lobby-timer-selector .timer-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (chip.disabled) return;
        const sec = Number(chip.getAttribute('data-timer-sec'));
        sendGameCommand('set_settings', { turnTimerSec: sec });
      });
    });

    el('btn-shuffle-order').addEventListener('click', () => {
      if (!roomState) return;
      const ids = roomState.players.map((p) => p.id);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      sendGameCommand('reorder_players', { orderIds: ids });
    });

    el('btn-start-game').addEventListener('click', () => sendGameCommand('start_game'));

    el('btn-leave-lobby').addEventListener('click', () => {
      destroyServerlessTransports({ sendLeave: true });
      localRoom = null;
      roomState = null;
      showScreen('screen-home');
    });

    el('btn-home-logo').addEventListener('click', () => {
      if (!roomState || confirm(lang === 'ar' ? 'العودة للصفحة الرئيسية؟' : 'Leave game?')) {
        destroyServerlessTransports({ sendLeave: true });
        localRoom = null;
        roomState = null;
        showScreen('screen-home');
      }
    });

    // Emoji Reactions
    document.querySelectorAll('#emoji-popover .emoji-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        el('emoji-popover').classList.remove('open');
        sendGameCommand('send_reaction', {
          emoji: btn.getAttribute('data-emoji'),
          text: btn.getAttribute('data-text'),
        });
      });
    });
  });
})();

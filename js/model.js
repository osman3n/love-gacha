/*!
 * Love Gacha — pure model: tiers, prize odds, share links, sanitising.
 * Runs in the browser (window.LoveGacha) and in Node (module.exports) so the
 * odds maths can be tested without a DOM.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LoveGacha = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STORAGE_KEY = 'loveGacha.state.v1';

  /* Cabinet skins. Order is the order they are offered in Settings. */
  var SKINS = ['sweet', 'boyfriend', 'christmas', 'halloween', 'bloody', 'programmer', 'cat', 'hk', 'noodle'];
  /* Collectible hidden eggs. Order is the order shown in the egg journal. */
  var EGGS = ['hello', 'boop', 'ribbon', 'night', 'unicorn', 'share', 'orbit', 'bilingual', 'cod', 'neon', 'noodle', 'paw'];
  // Bumped whenever the built-in prize sets change, so a machine saved by an
  // older build can be brought up to date. See upgradePreset().
  var PRESET_REV = 3;
  var MAX_PRIZES = 40;
  var MAX_HISTORY = 60;
  var MAX_WEIGHT = 10000;

  // Visual identity only. Every human-readable string lives in js/i18n.js so the
  // machine can speak Traditional Chinese or English without duplicating colours.
  var TIERS = [
    { id: 'mythic',    accent: '#ff5ec4', accent2: '#ffd166', ink: '#2a0518' },
    { id: 'legendary', accent: '#ffc93c', accent2: '#ff7a1a', ink: '#2b1400' },
    { id: 'epic',      accent: '#b784ff', accent2: '#5ed4ff', ink: '#1b0b33' },
    { id: 'rare',      accent: '#5ed4ff', accent2: '#7dffcb', ink: '#04212b' },
    { id: 'common',    accent: '#b9a9cf', accent2: '#fdf3ff', ink: '#1c1029' }
  ];

  var TIER_BY_ID = {};
  TIERS.forEach(function (t) { TIER_BY_ID[t.id] = t; });

  /* ------------------------------------------------------------------
   * Default prize sets. Every built-in prize carries a `key`; the words the
   * player actually sees come from js/i18n.js in their language, so the
   * starter machine speaks both locales. The stored `name` is the Hong Kong
   * Chinese original and stays as the fallback. The instant someone edits a
   * prize name the key is dropped and their own words are kept verbatim.
   * ------------------------------------------------------------------ */
  var PRESET_DAILY = [
    { key: 'hug',       emoji: '🫂', name: '超長待機抱抱',           tier: 'common',    weight: 18 },
    { key: 'boba',      emoji: '🧋', name: '一杯珍珠奶茶自由',       tier: 'common',    weight: 16 },
    { key: 'nonsense',  emoji: '😹', name: '陪你發癲十分鐘',         tier: 'common',    weight: 12 },
    { key: 'photo',     emoji: '📸', name: '一張認真合照（我肯影）', tier: 'common',    weight: 8 },
    { key: 'playlist',  emoji: '🎧', name: '你揀歌我聽足全程',       tier: 'common',    weight: 7 },
    { key: 'snack',     emoji: '🍫', name: '偷偷買返你鍾意嘅零食',   tier: 'common',    weight: 7 },
    { key: 'coffee',    emoji: '☕', name: '朝早一杯你鍾意嘅咖啡',   tier: 'common',    weight: 6 },
    { key: 'movie',     emoji: '🎬', name: '陪你睇一部爛片',         tier: 'rare',      weight: 8 },
    { key: 'cook',      emoji: '🍳', name: '我煮一餐飯（連洗碗）',   tier: 'rare',      weight: 7 },
    { key: 'plush',     emoji: '🧸', name: '商場公仔隨便揀一隻',     tier: 'epic',      weight: 4 },
    { key: 'mystery',   emoji: '🎁', name: '神秘盲盒禮物',           tier: 'epic',      weight: 3 },
    { key: 'allday',    emoji: '🫶', name: '全日陪住你（手機熄機）', tier: 'legendary', weight: 3 },
    { key: 'promise',   emoji: '🫡', name: '「你講咩我都應承」券',   tier: 'mythic',    weight: 1 }
  ];

  var PRESET_CHAOS = [
    { key: 'dishes',      emoji: '🧽', name: '今日啲碗你洗',           tier: 'common',    weight: 24 },
    { key: 'nophone',     emoji: '📵', name: '手機沒收一個鐘',         tier: 'common',    weight: 18 },
    { key: 'sing',        emoji: '🎤', name: '唱首情歌俾我聽',         tier: 'rare',      weight: 16 },
    { key: 'cringe',      emoji: '🤡', name: '發一條土味情話上 IG',    tier: 'rare',      weight: 14 },
    { key: 'quiz',        emoji: '🧠', name: '答我三條送命題',         tier: 'epic',      weight: 12 },
    { key: 'piggyback',   emoji: '🏃', name: '揹我行一百米',           tier: 'epic',      weight: 9 },
    { key: 'king',        emoji: '👑', name: '做一日皇帝（我服侍你）', tier: 'legendary', weight: 5 },
    { key: 'anniversary', emoji: '💒', name: '下次紀念日我全包',       tier: 'mythic',    weight: 2 }
  ];

  var PRESET_SPOILED = [
    { key: 'dessert',  emoji: '🍰', name: '甜品店隨便點',       tier: 'common',    weight: 22 },
    { key: 'tickets',  emoji: '🎟️', name: '戲飛兩張',           tier: 'common',    weight: 20 },
    { key: 'flowers',  emoji: '💐', name: '一束唔講道理嘅花',   tier: 'rare',      weight: 18 },
    { key: 'cart',     emoji: '🛍️', name: '清空購物車一件',     tier: 'rare',      weight: 15 },
    { key: 'wishlist', emoji: '⌚', name: '心心念念嘅小物',     tier: 'epic',      weight: 12 },
    { key: 'birthday', emoji: '🎂', name: '生日被認真對待',     tier: 'epic',      weight: 8 },
    { key: 'letter',   emoji: '💌', name: '一封手寫情書',       tier: 'legendary', weight: 4 },
    { key: 'gem',      emoji: '💎', name: '一件你唔捨得買嘅嘢', tier: 'mythic',    weight: 1 }
  ];

  var PRESETS = {
    daily: PRESET_DAILY,
    chaos: PRESET_CHAOS,
    spoiled: PRESET_SPOILED
  };

  // Every default list that has ever shipped, exactly as shipped. A saved
  // machine is only refreshed when it still equals one of these row for row, so
  // a player's own edits are never overwritten.
  var OLD_PRESETS = [
    {
      rev: 1, // 9e571dc — first release, Simplified names
    daily: [
      ["🫂", "超长待机抱抱", "common", 26],
      ["🧋", "一杯奶茶自由", "common", 22],
      ["😹", "陪你发疯十分钟", "common", 14],
      ["🎬", "陪你看一部烂片", "rare", 12],
      ["🍳", "我做一顿饭（含洗碗）", "rare", 9],
      ["🧸", "商场玩偶随便挑一只", "epic", 7],
      ["🎁", "神秘盲盒礼物", "epic", 5],
      ["💍", "“你说啥我都答应”券", "legendary", 3],
      ["✈️", "周末小旅行（我出钱）", "mythic", 1],
      ["🙇", "一个诚恳的“我错了”", "common", 1]
    ],
    chaos: [
      ["🧽", "今天的碗你洗", "common", 24],
      ["📵", "手机没收一小时", "common", 18],
      ["🎤", "给我唱一首情歌", "rare", 16],
      ["🤡", "发一条土味情话朋友圈", "rare", 14],
      ["🧠", "回答我的三道送命题", "epic", 12],
      ["🏃", "背我走一百米", "epic", 9],
      ["👑", "当一天皇帝（我伺候）", "legendary", 5],
      ["💒", "下次纪念日我全包", "mythic", 2]
    ],
    spoiled: [
      ["🍰", "甜品店随便点", "common", 22],
      ["🎟️", "电影票两张", "common", 20],
      ["💐", "一束不讲道理的花", "rare", 18],
      ["🛍️", "购物车清空一件", "rare", 15],
      ["⌚", "心心念念的小东西", "epic", 12],
      ["🎂", "生日被认真对待", "epic", 8],
      ["💌", "一封手写情书", "legendary", 4],
      ["🌏", "说走就走的旅行", "mythic", 1]
    ]
    },
    {
      rev: 2, // b73a50b — Traditional names, pre-key
    daily: [
      ["🫂", "超長待機抱抱", "common", 26],
      ["🧋", "一杯珍珠奶茶自由", "common", 22],
      ["😹", "陪你發癲十分鐘", "common", 14],
      ["🎬", "陪你睇一部爛片", "rare", 12],
      ["🍳", "我煮一餐飯（連洗碗）", "rare", 9],
      ["🧸", "商場公仔隨便揀一隻", "epic", 7],
      ["🎁", "神秘盲盒禮物", "epic", 5],
      ["💍", "「你講咩我都應承」券", "legendary", 3],
      ["✈️", "週末小旅行（我出錢）", "mythic", 1],
      ["🙇", "一個誠懇嘅「我錯了」", "common", 1]
    ],
    chaos: [
      ["🧽", "今日啲碗你洗", "common", 24],
      ["📵", "手機沒收一個鐘", "common", 18],
      ["🎤", "唱首情歌俾我聽", "rare", 16],
      ["🤡", "發一條土味情話上 IG", "rare", 14],
      ["🧠", "答我三條送命題", "epic", 12],
      ["🏃", "揹我行一百米", "epic", 9],
      ["👑", "做一日皇帝（我服侍你）", "legendary", 5],
      ["💒", "下次紀念日我全包", "mythic", 2]
    ],
    spoiled: [
      ["🍰", "甜品店隨便點", "common", 22],
      ["🎟️", "戲飛兩張", "common", 20],
      ["💐", "一束唔講道理嘅花", "rare", 18],
      ["🛍️", "清空購物車一件", "rare", 15],
      ["⌚", "心心念念嘅小物", "epic", 12],
      ["🎂", "生日被認真對待", "epic", 8],
      ["💌", "一封手寫情書", "legendary", 4],
      ["🌏", "話走就走嘅旅行", "mythic", 1]
    ]
    },
    {
      rev: 3, // 7162dfc — keyed list, voucher still legendary
    daily: [
      ["🫂", "超長待機抱抱", "common", 18],
      ["🧋", "一杯珍珠奶茶自由", "common", 16],
      ["😹", "陪你發癲十分鐘", "common", 12],
      ["📸", "一張認真合照（我肯影）", "common", 8],
      ["🎧", "你揀歌我聽足全程", "common", 7],
      ["🍫", "偷偷買返你鍾意嘅零食", "common", 7],
      ["☕", "朝早一杯你鍾意嘅咖啡", "common", 6],
      ["🎬", "陪你睇一部爛片", "rare", 8],
      ["🍳", "我煮一餐飯（連洗碗）", "rare", 7],
      ["🧸", "商場公仔隨便揀一隻", "epic", 4],
      ["🎁", "神秘盲盒禮物", "epic", 3],
      ["🫡", "「你講咩我都應承」券", "legendary", 3],
      ["🫶", "全日陪住你（手機熄機）", "mythic", 1]
    ],
    chaos: [
      ["🧽", "今日啲碗你洗", "common", 24],
      ["📵", "手機沒收一個鐘", "common", 18],
      ["🎤", "唱首情歌俾我聽", "rare", 16],
      ["🤡", "發一條土味情話上 IG", "rare", 14],
      ["🧠", "答我三條送命題", "epic", 12],
      ["🏃", "揹我行一百米", "epic", 9],
      ["👑", "做一日皇帝（我服侍你）", "legendary", 5],
      ["💒", "下次紀念日我全包", "mythic", 2]
    ],
    spoiled: [
      ["🍰", "甜品店隨便點", "common", 22],
      ["🎟️", "戲飛兩張", "common", 20],
      ["💐", "一束唔講道理嘅花", "rare", 18],
      ["🛍️", "清空購物車一件", "rare", 15],
      ["⌚", "心心念念嘅小物", "epic", 12],
      ["🎂", "生日被認真對待", "epic", 8],
      ["💌", "一封手寫情書", "legendary", 4],
      ["💎", "一件你唔捨得買嘅嘢", "mythic", 1]
    ]
    }
  ];

  function uid() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function clonePrize(p) {
    var out = { id: p.id, emoji: p.emoji, name: p.name, tier: p.tier, weight: p.weight };
    if (p.key) out.key = p.key;
    return out;
  }

  // Built-in prizes carry a translation key; anything the player typed does not.
  function cleanKey(value) {
    if (typeof value !== 'string') return '';
    var key = value.trim();
    return /^[a-z][a-z0-9]{0,23}$/.test(key) ? key : '';
  }

  function preset(name) {
    var src = PRESETS[name] || PRESET_DAILY;
    return src.map(function (p) {
      return { id: uid(), key: p.key, emoji: p.emoji, name: p.name, tier: p.tier, weight: p.weight };
    });
  }

  // Does this saved list still equal one particular shipped default, row for
  // row? '' means the player has made it their own and defaults must not touch it.
  function sameRows(prizes, rows) {
    if (prizes.length !== rows.length) return false;
    for (var i = 0; i < rows.length; i++) {
      var p = prizes[i] || {};
      var r = rows[i];
      if (p.emoji !== r[0] || p.name !== r[1] || p.tier !== r[2]) return false;
      if (Math.round(Number(p.weight)) !== r[3]) return false;
    }
    return true;
  }

  // Which shipped default (if any) is this list still an exact copy of?
  function stockPresetName(prizes) {
    if (!Array.isArray(prizes) || !prizes.length) return '';
    var names = Object.keys(PRESETS);
    for (var n = 0; n < names.length; n++) {
      var name = names[n];
      if (sameRows(prizes, PRESETS[name].map(function (p) {
        return [p.emoji, p.name, p.tier, p.weight];
      }))) return name;
    }
    for (var h = 0; h < OLD_PRESETS.length; h++) {
      var snap = OLD_PRESETS[h];
      for (var k = 0; k < names.length; k++) {
        if (snap[names[k]] && sameRows(prizes, snap[names[k]])) return names[k];
      }
    }
    return '';
  }

  // A comparable fingerprint of a prize list, ignoring ids.
  function listSignature(prizes) {
    if (!Array.isArray(prizes)) return '';
    return prizes.map(function (p) {
      return [p.emoji, p.name, p.tier, p.weight].join('\u0001');
    }).join('\u0002');
  }

  // One-way upgrade of a machine still holding a shipped default list.
  // Always adopts the current set so the prizes gain their translation keys;
  // 'changed' says whether the player will actually see different prizes.
  function upgradePreset(state) {
    var result = { set: '', changed: false };
    if (!state || state.presetRev === PRESET_REV) return result;
    var name = stockPresetName(state.prizes);
    if (name) {
      var before = listSignature(state.prizes);
      var next = preset(name);
      result.set = name;
      result.changed = listSignature(next) !== before;
      state.prizes = next;
    }
    state.presetRev = PRESET_REV;
    return result;
  }

  function codePoints(str) {
    return Array.from(String(str));
  }

  function cleanText(value, max) {
    if (typeof value !== 'string') return '';
    var out = '';
    var chars = codePoints(value);
    for (var i = 0; i < chars.length; i++) {
      var code = chars[i].codePointAt(0);
      if (code < 32 || code === 127) continue;      // control chars
      out += chars[i];
    }
    out = out.replace(/\s+/g, ' ').trim();
    return codePoints(out).slice(0, max).join('');
  }

  function cleanEmoji(value) {
    if (typeof value !== 'string') return '';
    var txt = value.replace(/[\s\u200d]+$/g, '').trim();
    return codePoints(txt).slice(0, 8).join('');
  }

  function cleanWeight(value) {
    var n = typeof value === 'number' ? value : parseFloat(value);
    if (!isFinite(n) || n < 0) n = 0;
    if (n > MAX_WEIGHT) n = MAX_WEIGHT;
    return Math.round(n * 100) / 100;
  }

  function sanitizePrizes(raw) {
    var list = [];
    var seen = {};
    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length && list.length < MAX_PRIZES; i++) {
        var p = raw[i];
        if (!p || typeof p !== 'object') continue;
        var name = cleanText(p.name, 40);
        if (!name) continue;
        var id = cleanText(p.id, 32) || uid();
        if (seen[id]) id = uid();
        seen[id] = true;
        var tier = TIER_BY_ID[p.tier] ? p.tier : 'common';
        var row = {
          id: id,
          emoji: cleanEmoji(p.emoji) || '🎁',
          name: name,
          tier: tier,
          weight: cleanWeight(p.weight)
        };
        var key = cleanKey(p.key);
        if (key) row.key = key;
        list.push(row);
      }
    }
    if (!list.length) list = preset('daily');
    return list;
  }

  function totalWeight(prizes) {
    var total = 0;
    for (var i = 0; i < prizes.length; i++) total += prizes[i].weight || 0;
    return total;
  }

  function withChances(prizes) {
    var total = totalWeight(prizes);
    return prizes.map(function (p) {
      var chance = total > 0 ? (p.weight / total) * 100 : 0;
      return { prize: p, chance: chance };
    });
  }

  function formatPct(value) {
    if (!isFinite(value) || value <= 0) return '0%';
    if (value < 0.1) return '<0.1%';
    // Rounding must never turn a real chance into a lie: 0.96% would
    // otherwise print "1.0%" and 26.4% would print "26%", implying odds the
    // prize does not have. Keep one decimal whenever the value is not a clean
    // whole number to a tenth.
    var rounded = Math.round(value * 10) / 10;
    return (rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)) + '%';
  }

  // Weighted pick. Returns { prize, chance } or null for an empty list.
  function pickPrize(prizes, rng) {
    if (!Array.isArray(prizes) || !prizes.length) return null;
    var rand = typeof rng === 'function' ? rng : Math.random;
    var total = totalWeight(prizes);
    var index = 0;
    if (total > 0) {
      var roll = rand() * total;
      var acc = 0;
      index = prizes.length - 1;
      for (var i = 0; i < prizes.length; i++) {
        acc += prizes[i].weight || 0;
        if (roll < acc) { index = i; break; }
      }
    } else {
      index = Math.min(prizes.length - 1, Math.floor(rand() * prizes.length));
    }
    var pick = prizes[index];
    return { prize: pick, chance: total > 0 ? (pick.weight / total) * 100 : 0 };
  }

  function defaultState() {
    return {
      v: 1,
      forWhom: '',
      toName: '',
      lang: 'auto',
      skin: 'sweet',
      eggs: [],
      sound: true,
      music: true,
      reduceMotion: false,
      prizes: preset('daily'),
      presetRev: PRESET_REV,
      history: [],
      createdAt: new Date().toISOString()
    };
  }

  function sanitizeHistory(raw) {
    var out = [];
    if (!Array.isArray(raw)) return out;
    for (var i = 0; i < raw.length && out.length < MAX_HISTORY; i++) {
      var h = raw[i];
      if (!h || typeof h !== 'object') continue;
      var name = cleanText(h.name, 40);
      if (!name) continue;
      var entry = {
        emoji: cleanEmoji(h.emoji) || '🎁',
        name: name,
        tier: TIER_BY_ID[h.tier] ? h.tier : 'common',
        at: typeof h.at === 'string' ? h.at.slice(0, 40) : new Date().toISOString()
      };
      var hKey = cleanKey(h.key);
      if (hKey) entry.key = hKey;
      out.push(entry);
    }
    return out;
  }

  function sanitizeState(raw) {
    var state = defaultState();
    if (!raw || typeof raw !== 'object') return state;
    if (raw.forWhom === 'bf' || raw.forWhom === 'gf' || raw.forWhom === 'both') {
      state.forWhom = raw.forWhom;
    }
    state.toName = cleanText(raw.toName, 18);
    if (raw.lang === 'zh' || raw.lang === 'en' || raw.lang === 'auto') state.lang = raw.lang;
    if (SKINS.indexOf(raw.skin) >= 0) state.skin = raw.skin;
    if (Array.isArray(raw.eggs)) {
      var seenEggs = {};
      for (var e = 0; e < raw.eggs.length; e++) {
        var egg = raw.eggs[e];
        if (EGGS.indexOf(egg) >= 0 && !seenEggs[egg]) { seenEggs[egg] = true; state.eggs.push(egg); }
      }
    }
    if (raw.prizes) state.prizes = sanitizePrizes(raw.prizes);
    if (raw.history) state.history = sanitizeHistory(raw.history);
    state.sound = raw.sound !== false;
    state.music = raw.music !== false;
    state.reduceMotion = raw.reduceMotion === true;
    if (typeof raw.createdAt === 'string') state.createdAt = raw.createdAt.slice(0, 40);
    // 0 marks a machine saved before revisions existed, so it gets one upgrade.
    state.presetRev = (typeof raw.presetRev === 'number' && isFinite(raw.presetRev))
      ? raw.presetRev
      : 0;
    return state;
  }

  function b64urlEncode(str) {
    var bytes = unescape(encodeURIComponent(str));
    return btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64urlDecode(str) {
    var s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    var pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
    return decodeURIComponent(escape(atob(s + pad)));
  }

  // The key is last so a link sent to someone on the other language still
  // arrives in their own words; an edited prize simply has no key.
  function compactPrizes(prizes) {
    return prizes.map(function (p) { return [p.emoji, p.name, p.tier, p.weight, p.key || '']; });
  }

  // Share payload is intentionally compact so URLs stay QR-friendly.
  function encodeShare(state) {
    var payload = {
      v: 1,
      w: state.forWhom === 'bf' || state.forWhom === 'gf' || state.forWhom === 'both' ? state.forWhom : 'both',
      n: cleanText(state.toName, 18),
      p: compactPrizes(state.prizes)
    };
    return b64urlEncode(JSON.stringify(payload));
  }

  function decodeShare(token) {
    if (!token || typeof token !== 'string' || token.length > 12000) return null;
    try {
      var raw = b64urlDecode(token.replace(/^#?p=/, '').trim());
      var payload = JSON.parse(raw);
      if (!payload || payload.v !== 1 || !Array.isArray(payload.p)) return null;
      var prizes = [];
      for (var i = 0; i < payload.p.length && prizes.length < MAX_PRIZES; i++) {
        var row = payload.p[i];
        if (!Array.isArray(row)) continue;
        prizes.push({ id: uid(), emoji: row[0], name: row[1], tier: row[2], weight: row[3], key: row[4] });
      }
      if (!prizes.length) return null;
      return {
        forWhom: payload.w === 'bf' || payload.w === 'gf' || payload.w === 'both' ? payload.w : 'both',
        toName: cleanText(payload.n, 18),
        prizes: sanitizePrizes(prizes)
      };
    } catch (err) {
      return null;
    }
  }

  function shareTokenFromHash(hash) {
    if (!hash) return '';
    var m = /[#&]p=([^&]+)/.exec(hash);
    return m ? m[1] : '';
  }

  function historyEntry(prize) {
    var entry = {
      emoji: prize.emoji,
      name: prize.name,
      tier: prize.tier,
      at: new Date().toISOString()
    };
    if (prize.key) entry.key = prize.key;
    return entry;
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    PRESET_REV: PRESET_REV,
    SKINS: SKINS,
    EGGS: EGGS,
    TIERS: TIERS,
    TIER_BY_ID: TIER_BY_ID,
    PRESETS: PRESETS,
    defaultState: defaultState,
    sanitizeState: sanitizeState,
    sanitizePrizes: sanitizePrizes,
    preset: preset,
    stockPresetName: stockPresetName,
    listSignature: listSignature,
    upgradePreset: upgradePreset,
    uid: uid,
    totalWeight: totalWeight,
    withChances: withChances,
    formatPct: formatPct,
    pickPrize: pickPrize,
    encodeShare: encodeShare,
    decodeShare: decodeShare,
    shareTokenFromHash: shareTokenFromHash,
    historyEntry: historyEntry,
    clonePrize: clonePrize,
    cleanText: cleanText,
    cleanEmoji: cleanEmoji
  };
});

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
  var MAX_PRIZES = 40;
  var MAX_HISTORY = 60;
  var MAX_WEIGHT = 10000;

  var TIERS = [
    {
      id: 'mythic',
      en: 'MYTHIC',
      zh: '神话',
      short: '神',
      accent: '#ff5ec4',
      accent2: '#ffd166',
      ink: '#2a0518',
      quip: '这台机器是不是坏了？还是你太幸运了。',
      quips: [
        '这台机器是不是坏了？还是你太幸运了。',
        '概率学不存在了。请立刻截图。',
        '恭喜。今晚你说什么都是对的。'
      ]
    },
    {
      id: 'legendary',
      en: 'LEGENDARY',
      zh: '传说',
      short: '传',
      accent: '#ffc93c',
      accent2: '#ff7a1a',
      ink: '#2b1400',
      quips: [
        '欧皇本皇，请收下我的膝盖。',
        '这一抽，够吹一年。',
        '爱意已溢出，请擦一下屏幕。'
      ]
    },
    {
      id: 'epic',
      en: 'EPIC',
      zh: '史诗',
      short: '史',
      accent: '#b784ff',
      accent2: '#5ed4ff',
      ink: '#1b0b33',
      quips: [
        '血赚！建议立刻截图发朋友圈。',
        '运气不错，今晚加个鸡腿。',
        '这就是恋爱的力量吗。'
      ]
    },
    {
      id: 'rare',
      en: 'RARE',
      zh: '稀有',
      short: '稀',
      accent: '#5ed4ff',
      accent2: '#7dffcb',
      ink: '#04212b',
      quips: [
        '还行，比“多喝热水”强一点。',
        '小赚。可以小声炫耀一下。',
        '不错哦，继续保持。'
      ]
    },
    {
      id: 'common',
      en: 'NORMAL',
      zh: '普通',
      short: '普',
      accent: '#b9a9cf',
      accent2: '#fdf3ff',
      ink: '#1c1029',
      quips: [
        '重在参与，爱是真的。',
        '礼轻情意重，懂？',
        '普通也是一种稳定输出。'
      ]
    }
  ];

  var TIER_BY_ID = {};
  TIERS.forEach(function (t) { TIER_BY_ID[t.id] = t; });

  var PRESET_DAILY = [
    { emoji: '🫂', name: '超长待机抱抱', tier: 'common', weight: 26 },
    { emoji: '🧋', name: '一杯奶茶自由', tier: 'common', weight: 22 },
    { emoji: '😹', name: '陪你发疯十分钟', tier: 'common', weight: 14 },
    { emoji: '🎬', name: '陪你看一部烂片', tier: 'rare', weight: 12 },
    { emoji: '🍳', name: '我做一顿饭（含洗碗）', tier: 'rare', weight: 9 },
    { emoji: '🧸', name: '商场玩偶随便挑一只', tier: 'epic', weight: 7 },
    { emoji: '🎁', name: '神秘盲盒礼物', tier: 'epic', weight: 5 },
    { emoji: '💍', name: '“你说啥我都答应”券', tier: 'legendary', weight: 3 },
    { emoji: '✈️', name: '周末小旅行（我出钱）', tier: 'mythic', weight: 1 },
    { emoji: '🙇', name: '一个诚恳的“我错了”', tier: 'common', weight: 1 }
  ];

  var PRESET_CHAOS = [
    { emoji: '🧽', name: '今天的碗你洗', tier: 'common', weight: 24 },
    { emoji: '📵', name: '手机没收一小时', tier: 'common', weight: 18 },
    { emoji: '🎤', name: '给我唱一首情歌', tier: 'rare', weight: 16 },
    { emoji: '🤡', name: '发一条土味情话朋友圈', tier: 'rare', weight: 14 },
    { emoji: '🧠', name: '回答我的三道送命题', tier: 'epic', weight: 12 },
    { emoji: '🏃', name: '背我走一百米', tier: 'epic', weight: 9 },
    { emoji: '👑', name: '当一天皇帝（我伺候）', tier: 'legendary', weight: 5 },
    { emoji: '💒', name: '下次纪念日我全包', tier: 'mythic', weight: 2 }
  ];

  var PRESET_SPOILED = [
    { emoji: '🍰', name: '甜品店随便点', tier: 'common', weight: 22 },
    { emoji: '🎟️', name: '电影票两张', tier: 'common', weight: 20 },
    { emoji: '💐', name: '一束不讲道理的花', tier: 'rare', weight: 18 },
    { emoji: '🛍️', name: '购物车清空一件', tier: 'rare', weight: 15 },
    { emoji: '⌚', name: '心心念念的小东西', tier: 'epic', weight: 12 },
    { emoji: '🎂', name: '生日被认真对待', tier: 'epic', weight: 8 },
    { emoji: '💌', name: '一封手写情书', tier: 'legendary', weight: 4 },
    { emoji: '🌏', name: '说走就走的旅行', tier: 'mythic', weight: 1 }
  ];

  var PRESETS = {
    daily: PRESET_DAILY,
    chaos: PRESET_CHAOS,
    spoiled: PRESET_SPOILED
  };

  function uid() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function clonePrize(p) {
    return { id: p.id, emoji: p.emoji, name: p.name, tier: p.tier, weight: p.weight };
  }

  function preset(name) {
    var src = PRESETS[name] || PRESET_DAILY;
    return src.map(function (p) {
      return { id: uid(), emoji: p.emoji, name: p.name, tier: p.tier, weight: p.weight };
    });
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
        list.push({
          id: id,
          emoji: cleanEmoji(p.emoji) || '🎁',
          name: name,
          tier: tier,
          weight: cleanWeight(p.weight)
        });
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
      sound: true,
      music: true,
      reduceMotion: false,
      prizes: preset('daily'),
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
      out.push({
        emoji: cleanEmoji(h.emoji) || '🎁',
        name: name,
        tier: TIER_BY_ID[h.tier] ? h.tier : 'common',
        at: typeof h.at === 'string' ? h.at.slice(0, 40) : new Date().toISOString()
      });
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
    if (raw.prizes) state.prizes = sanitizePrizes(raw.prizes);
    if (raw.history) state.history = sanitizeHistory(raw.history);
    state.sound = raw.sound !== false;
    state.music = raw.music !== false;
    state.reduceMotion = raw.reduceMotion === true;
    if (typeof raw.createdAt === 'string') state.createdAt = raw.createdAt.slice(0, 40);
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

  function compactPrizes(prizes) {
    return prizes.map(function (p) { return [p.emoji, p.name, p.tier, p.weight]; });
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
        prizes.push({ id: uid(), emoji: row[0], name: row[1], tier: row[2], weight: row[3] });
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
    return {
      emoji: prize.emoji,
      name: prize.name,
      tier: prize.tier,
      at: new Date().toISOString()
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    TIERS: TIERS,
    TIER_BY_ID: TIER_BY_ID,
    PRESETS: PRESETS,
    defaultState: defaultState,
    sanitizeState: sanitizeState,
    sanitizePrizes: sanitizePrizes,
    preset: preset,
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

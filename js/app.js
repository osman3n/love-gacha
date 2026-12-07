/*!
 * Love Gacha — app controller.
 * iPhone-first gacha machine for couples: pick a prize with real odds,
 * edit the prize list, share the machine with your partner.
 */
(function () {
  'use strict';

  var M = window.LoveGacha;
  var Sound = window.LoveGachaSound;
  var FxLib = window.LoveGachaFx;

  var state = null;
  var fx = null;
  var busy = false;
  var musicStarted = false;
  var $ = function (id) { return document.getElementById(id); };
  var reduceMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  /* --------------------------------------------------------------- helpers */

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function save() {
    try { localStorage.setItem(M.STORAGE_KEY, JSON.stringify(state)); } catch (err) { /* private mode */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(M.STORAGE_KEY);
      if (!raw) return null;
      return M.sanitizeState(JSON.parse(raw));
    } catch (err) {
      return null;
    }
  }

  function haptic(ms) {
    if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (err) { /* noop */ } }
  }

  function isReduced() {
    return state.reduceMotion || (reduceMotionQuery && reduceMotionQuery.matches);
  }

  function fitUnit() {
    var w = Math.min(window.innerWidth || 390, 520);
    var u = clamp(w / 390, 0.72, 1.34);
    document.documentElement.style.setProperty('--u', u.toFixed(4) + 'px');
    return u;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function tierOf(id) { return M.TIER_BY_ID[id] || M.TIER_BY_ID.common; }

  /* ------------------------------------------------------------- rendering */

  function renderForWhom() {
    var map = {
      bf: { line: 'FOR MY BF 💙', title: '今晚抽到<br>什么好东西？', sub: '点击下面的按钮，命运开始转动（大概）' },
      gf: { line: 'FOR MY GF 💗', title: '今晚抽到<br>什么好东西？', sub: '点击下面的按钮，命运开始转动（大概）' },
      both: { line: 'FOR US 💞', title: '今晚抽到<br>什么好东西？', sub: '两个人一起抽，输的人请喝奶茶' },
      '': { line: 'LOVE GACHA', title: '今晚抽到<br>什么好东西？', sub: '点击下面的按钮，命运开始转动（大概）' }
    };
    var conf = map[state.forWhom] || map[''];
    if (state.toName) conf = Object.assign({}, conf, { line: 'FOR ' + state.toName.toUpperCase() });
    $('forLine').textContent = conf.line;
    $('heroTitle').innerHTML = conf.title;
    $('heroSub').textContent = conf.sub;
  }

  function renderDomeCaps() {
    var host = $('domeCaps');
    host.innerHTML = '';
    var emojis = state.prizes.length
      ? state.prizes.map(function (p) { return p.emoji; })
      : ['🎁'];
    var list = emojis.slice(0, 14);
    while (list.length < 8) list.push(list[list.length % emojis.length] || '🎁');
    list.forEach(function (e) {
      var span = document.createElement('span');
      span.textContent = e;
      host.appendChild(span);
    });
  }

  function renderTags() {
    var host = $('tagRow');
    host.innerHTML = '';
    var chances = M.withChances(state.prizes);
    var best = chances.reduce(function (a, c) { return (!a || c.chance < a.chance) ? c : a; }, null);
    var tags = [
      '🎁 ' + state.prizes.length + ' 个奖品',
      best ? '🏆 最欧 ' + M.formatPct(best.chance) : '🏆 待设置',
      '🔊 音效已开',
      '📱 iPhone 优化'
    ];
    tags.forEach(function (t) {
      var el = document.createElement('span');
      el.className = 'tag';
      el.textContent = t;
      host.appendChild(el);
    });
  }

  function renderRibbon() {
    var el = $('ribbon');
    var who = state.forWhom === 'bf' ? '男朋友' : state.forWhom === 'gf' ? '女朋友' : '宝贝';
    var lines = [
      '🎁 今日份随机宠爱 · ' + who + ' 🎁',
      '✨ 抽到什么都要笑 · 不许退货 ✨',
      '💌 这台机器只会中奖 💌',
      '🌈 概率是假的，爱是真的 🌈'
    ];
    el.textContent = lines[Math.floor(Math.random() * lines.length)];
  }

  function renderSoundButtons() {
    var s = $('btnSound');
    var m = $('btnMusic');
    s.textContent = state.sound ? '🔊' : '🔇';
    s.classList.toggle('is-muted', !state.sound);
    m.classList.toggle('is-muted', !state.music);
    m.style.opacity = state.music ? '' : '0.45';
  }

  /* --------------------------------------------------------------- reveal */

  function applyTierVars(el, tierId) {
    el.setAttribute('data-tier', tierId);
  }

  function showReveal(result) {
    var prize = result.prize;
    var tier = tierOf(prize.tier);

    var reveal = $('reveal');
    var card = $('card');
    applyTierVars(reveal, tier.id);
    applyTierVars(card, tier.id);

    $('revealTop').textContent = tier.en + ' · ' + tier.zh;
    $('cardTierEn').textContent = tier.en;
    $('cardTierZh').textContent = tier.zh;
    $('cardEmoji').textContent = prize.emoji;
    $('cardName').textContent = prize.name;
    $('cardChance').textContent = '概率 ' + M.formatPct(result.chance);
    var quips = tier.quips && tier.quips.length ? tier.quips : ['好运来了。'];
    $('cardQuip').textContent = quips[Math.floor(Math.random() * quips.length)];

    reveal.classList.add('is-open');
    card.classList.remove('reveal__card-anim');
    void card.offsetWidth;
    card.classList.add('reveal__card-anim');

    var stamp = $('stamp');
    stamp.textContent = tier.id === 'mythic' ? 'MYTHIC!' : tier.id === 'legendary' ? 'LEGENDARY!' :
      tier.id === 'epic' ? 'EPIC!' : tier.id === 'rare' ? 'NICE!' : 'OK!';
    stamp.style.background = 'linear-gradient(135deg,' + tier.accent + ',' + tier.accent2 + ')';
    stamp.style.color = tier.ink;
    stamp.classList.remove('is-in');
    stamp.style.visibility = 'visible';
    if (!isReduced()) {
      void stamp.offsetWidth;
      stamp.classList.add('is-in');
    } else {
      stamp.classList.remove('is-in');
      stamp.style.transform = 'translate(-50%, -50%) rotate(-12deg) scale(1)';
      stamp.style.opacity = '0';
    }

    // tier-specific show
    setTimeout(function () {
      Sound.revealFor(tier.id);
      var big = tier.id === 'mythic' ? 3 : tier.id === 'legendary' ? 2 : 1;
      fx.burst({ count: 40 * big, power: 1 + big * 0.25, colors: [tier.accent, tier.accent2, '#fff', '#ffd166'] });
      fx.confetti(tier.id === 'mythic' ? 46 : tier.id === 'legendary' ? 34 : tier.id === 'epic' ? 24 : 14, tier.id);
      fx.tierMeme(tier.id, { size: 40, style: 'pop', dur: 2.1 });
      if (tier.id === 'mythic' || tier.id === 'legendary') {
        fx.memeBurst(2, { dur: 1.8 });
        fx.rain(10, '💖');
      }
      if (tier.id === 'mythic') fx.emojiRing('🌟', 10);
    }, isReduced() ? 30 : 260);

    // annoying-but-fun fake notifications for high tiers
    if ((tier.id === 'mythic' || tier.id === 'legendary') && !isReduced()) {
      setTimeout(function () {
        fx.toast({ icon: '💌', title: 'TA 发来一条消息', text: '听说你抽到了「' + prize.name + '」？', duration: 3200 });
        Sound.notification();
      }, 1500);
    }
  }

  function hideReveal(cb) {
    var reveal = $('reveal');
    reveal.classList.remove('is-open');
    var stamp = $('stamp');
    stamp.classList.remove('is-in');
    stamp.style.opacity = '0';
    setTimeout(cb || function () {}, 260);
  }

  /* ----------------------------------------------------------------- spin */

  function spin() {
    if (busy) return;
    if (!state.prizes.length) { Sound.error(); toastInline('先去设置奖品吧～'); return; }
    if (!state.prizes.some(function (p) { return p.weight > 0; })) {
      toastInline('所有奖品权重都是 0，至少给一个 > 0 吧');
      Sound.error();
      return;
    }
    busy = true;
    $('btnSpin').disabled = true;
    $('btnSpinLabel').textContent = '转动中…';
    haptic(12);

    if (Sound.resume()) { /* context ready */ }
    if (state.music && !musicStarted) { Sound.startMusic(); musicStarted = true; }

    var machine = $('machine');
    var slot = $('slotText');
    var reduced = isReduced();

    var interval = null;
    var tickIndex = 0;

    function startChaos() {
      machine.classList.add('is-spinning');
      machine.classList.remove('is-charged');
      $('chuteBall').classList.remove('is-in');
      slot.textContent = '?????';
      Sound.crunch();
      haptic([8, 40, 8]);
      fx.shake($('screenPlay'));
      fx.burst({ count: 26, y: window.innerHeight * 0.55, power: 0.8 });
      var names = state.prizes.map(function (p) { return p.emoji + ' ' + p.name; });
      interval = setInterval(function () {
        tickIndex++;
        slot.textContent = names[tickIndex % names.length];
      }, 130);
    }

    function finish() {
      if (interval) { clearInterval(interval); interval = null; }
      machine.classList.remove('is-spinning');
      machine.classList.remove('is-charged');
      var pick = M.pickPrize(state.prizes);
      if (!pick) {
        busy = false;
        $('btnSpin').disabled = false;
        $('btnSpinLabel').textContent = '开始抽奖';
        return;
      }
      state.history = [M.historyEntry(pick.prize)].concat(state.history || []);
      state.history = M.sanitizeState({ history: state.history, prizes: state.prizes }).history;
      save();

      $('chuteBall').textContent = pick.prize.emoji;
      $('chuteBall').classList.add('is-in');
      slot.textContent = pick.prize.emoji;
      showReveal(pick);
      busy = false;
      $('btnSpin').disabled = false;
      $('btnSpinLabel').textContent = '再来一次';
    }

    if (reduced) {
      setTimeout(finish, 420);
      return;
    }

    // 1) charge up
    machine.classList.add('is-charged');
    slot.textContent = '3…';
    Sound.tone({ type: 'square', freq: 440, dur: 0.1, peak: 0.07 });
    fx.meme('READY?', { y: 40, size: 30, color: '#7dffcb', dur: 0.9 });
    setTimeout(function () { slot.textContent = '2…'; Sound.tone({ type: 'square', freq: 554, dur: 0.1, peak: 0.08 }); }, 320);
    setTimeout(function () { slot.textContent = '1…'; Sound.tone({ type: 'square', freq: 659, dur: 0.12, peak: 0.09 }); }, 620);
    setTimeout(function () { fx.randomMeme({ y: 36, size: 26 }); }, 420);

    // 2) spin
    setTimeout(startChaos, 900);
    setTimeout(function () { Sound.drumroll(1300); Sound.riser(1.3); }, 900);
    setTimeout(function () {
      fx.meme('来啦来啦', { y: 30, size: 26, color: '#ffd166', dur: 1.1 });
      fx.burst({ count: 18, power: 0.7 });
    }, 1500);

    // 3) stop
    setTimeout(function () {
      Sound.drumroll(320);
      finish();
    }, 2450);
  }

  function toastInline(text) {
    fx.toast({ icon: '⚠️', title: 'Love Gacha', text: text, duration: 2400 });
  }

  /* ---------------------------------------------------------------- sheets */

  var openSheets = [];

  function openSheet(id, opts) {
    var el = $(id);
    if (!el) return;
    el.classList.add('is-open');
    if (openSheets.indexOf(id) < 0) openSheets.push(id);
    Sound.play('whoosh');
    // Resolve the renderer from the sheet id so a sheet can never open blank,
    // even if a caller forgets to pass one.
    var render = (opts && opts.render) || SHEET_RENDERERS[id];
    if (render) render();
  }

  var SHEET_RENDERERS = {
    sheetEdit: function () { renderEditor(); },
    sheetOdds: function () { renderOdds(); },
    sheetHistory: function () { renderHistory(); },
    sheetShare: function () { renderShare(); },
    sheetSettings: function () { renderSettings(); },
    sheetBalanced: function () { renderBalanced(); },
    sheetWelcome: function () { renderWelcome(); }
  };

  function closeSheet(id) {
    var el = $(id);
    if (!el) return;
    el.classList.remove('is-open');
    openSheets = openSheets.filter(function (s) { return s !== id; });
    Sound.play('pop');
  }

  function closeTopSheet() {
    if (!openSheets.length) return false;
    closeSheet(openSheets[openSheets.length - 1]);
    return true;
  }

  /* ---------------------------------------------------------------- editor */

  var editorDirty = false;

  function renderEditor() {
    var host = $('editList');
    host.innerHTML = '';
    if (!state.prizes.length) {
      host.innerHTML = '<div class="empty-note">还没有奖品。<br>点下面的「加一个奖品」，把你们想要的东西写上去吧～</div>';
      return;
    }
    var chances = M.withChances(state.prizes);
    var maxWeight = Math.max(1, state.prizes.reduce(function (m, p) { return Math.max(m, p.weight); }, 1));

    state.prizes.forEach(function (p, i) {
      var tier = tierOf(p.tier);
      var row = document.createElement('div');
      row.className = 'row-card';
      row.setAttribute('data-row', p.id);
      row.setAttribute('data-tier', tier.id);
      row.style.setProperty('--chip-color', tier.accent);
      row.style.setProperty('--chip-color2', tier.accent2);

      row.innerHTML =
        '<div class="prize-line">' +
          '<input class="prize-emoji" data-role="emoji" value="' + escapeHtml(p.emoji) + '" maxlength="8" aria-label="表情">' +
          '<input class="prize-name" data-role="name" value="' + escapeHtml(p.name) + '" maxlength="40" placeholder="奖品名称，例如：一杯奶茶" aria-label="奖品名称">' +
          '<button class="row-del" data-role="del" aria-label="删除">🗑</button>' +
        '</div>' +
        '<div class="tier-picker">' +
          M.TIERS.map(function (t) {
            return '<button class="tier-chip' + (t.id === p.tier ? ' is-on' : '') + '" data-role="tier" data-tier="' +
              t.id + '" style="--chip-color:' + t.accent + '">' + t.zh + '</button>';
          }).join('') +
        '</div>' +
        '<div class="weight-line">' +
          '<input class="weight-slider" data-role="weight" type="range" min="0" max="' + Math.ceil(maxWeight) +
            '" step="0.5" value="' + p.weight + '" aria-label="权重">' +
          '<input class="num-input" data-role="weightnum" type="number" min="0" max="10000" step="0.5" value="' + p.weight + '">' +
          '<div class="pct-badge" data-role="pct">' + M.formatPct(chances[i].chance) + '</div>' +
        '</div>';

      host.appendChild(row);
    });
  }

  function refreshEditorPcts() {
    var chances = M.withChances(state.prizes);
    var host = $('editList');
    state.prizes.forEach(function (p, i) {
      var row = host.querySelector('[data-row="' + p.id + '"]');
      if (!row) return;
      var badge = row.querySelector('[data-role="pct"]');
      if (badge) badge.textContent = M.formatPct(chances[i] ? chances[i].chance : 0);
    });
    var max = Math.max(1, state.prizes.reduce(function (m, p) { return Math.max(m, p.weight); }, 1));
    host.querySelectorAll('[data-role="weight"]').forEach(function (slider) {
      if (parseFloat(slider.max) !== Math.ceil(max)) slider.max = String(Math.ceil(max));
    });
  }

  function prizeById(id) {
    for (var i = 0; i < state.prizes.length; i++) if (state.prizes[i].id === id) return state.prizes[i];
    return null;
  }

  function onEditorInput(event) {
    var role = event.target.getAttribute && event.target.getAttribute('data-role');
    if (!role) return;
    var row = event.target.closest('[data-row]');
    if (!row) return;
    var prize = prizeById(row.getAttribute('data-row'));
    if (!prize) return;
    editorDirty = true;

    if (role === 'name') {
      prize.name = event.target.value;
      renderDomeCaps();
    } else if (role === 'emoji') {
      prize.emoji = Array.from(event.target.value).slice(0, 8).join('') || '🎁';
      renderDomeCaps();
    } else if (role === 'weight') {
      var val = clamp(parseFloat(event.target.value) || 0, 0, 10000);
      prize.weight = val;
      var num = row.querySelector('[data-role="weightnum"]');
      if (num && parseFloat(num.value) !== val) num.value = String(val);
      refreshEditorPcts();
    } else if (role === 'weightnum') {
      var v2 = clamp(parseFloat(event.target.value) || 0, 0, 10000);
      prize.weight = v2;
      var slider = row.querySelector('[data-role="weight"]');
      if (slider && parseFloat(slider.value) !== v2) slider.value = String(clamp(v2, 0, 10000));
      refreshEditorPcts();
    }
    scheduleSave();
  }

  function onEditorClick(event) {
    var btn = event.target.closest('[data-role]');
    if (!btn) return;
    var role = btn.getAttribute('data-role');
    var row = btn.closest('[data-row]');
    if (!row) return;
    var id = row.getAttribute('data-row');
    var prize = prizeById(id);
    if (!prize) return;
    Sound.play('tap');

    if (role === 'del') {
      state.prizes = state.prizes.filter(function (p) { return p.id !== id; });
      editorDirty = true;
      renderEditor();
      renderDomeCaps();
      renderTags();
      save();
    } else if (role === 'tier') {
      var tierId = btn.getAttribute('data-tier');
      prize.tier = tierId;
      row.setAttribute('data-tier', tierId);
      row.querySelectorAll('[data-role="tier"]').forEach(function (chip) {
        chip.classList.toggle('is-on', chip.getAttribute('data-tier') === tierId);
      });
      row.style.setProperty('--chip-color', tierOf(tierId).accent);
      row.style.setProperty('--chip-color2', tierOf(tierId).accent2);
      editorDirty = true;
      scheduleSave();
    }
  }

  function onEditorBlur(event) {
    var role = event.target.getAttribute && event.target.getAttribute('data-role');
    if (!role) return;
    var row = event.target.closest('[data-row]');
    if (!row) return;
    var prize = prizeById(row.getAttribute('data-row'));
    if (!prize) return;
    if (role === 'name') {
      prize.name = M.cleanText(event.target.value, 40);
      event.target.value = prize.name;
    } else if (role === 'emoji') {
      prize.emoji = M.cleanEmoji(event.target.value) || '🎁';
      event.target.value = prize.emoji;
    } else if (role === 'weightnum') {
      prize.weight = clamp(parseFloat(prize.weight) || 0, 0, 10000);
      event.target.value = String(prize.weight);
    }
    renderTags();
    renderDomeCaps();
    save();
    if (!state.prizes.length) renderEditor();
  }

  var saveTimer = null;
  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      save();
      renderTags();
    }, 400);
  }

  function addPrize() {
    if (state.prizes.length >= 40) { toastInline('最多 40 个奖品啦'); return; }
    var tierIds = ['rare', 'epic', 'common', 'legendary'];
    var prize = {
      id: M.uid(),
      emoji: FxLib.pick(['🍰', '🎫', '🧸', '💐', '🍬', '🎀', '☕', '🎮', '💆', '🍿']),
      name: '',
      tier: tierIds[state.prizes.length % tierIds.length],
      weight: 10
    };
    state.prizes.push(prize);
    editorDirty = true;
    renderEditor();
    refreshEditorPcts();
    save();
    var row = $('editList').querySelector('[data-row="' + prize.id + '"]');
    if (row) {
      var nameInput = row.querySelector('[data-role="name"]');
      if (nameInput) { nameInput.focus(); nameInput.select(); }
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    Sound.play('boing');
  }

  function setPreset(name) {
    state.prizes = M.preset(name);
    editorDirty = true;
    renderEditor();
    renderDomeCaps();
    renderTags();
    save();
    Sound.play('pop');
  }

  /* -------------------------------------------------------------- balanced */

  function renderBalanced() {
    var host = $('balancedList');
    host.innerHTML = '';
    var total = M.totalWeight(state.prizes);
    state.prizes.forEach(function (p) {
      var tier = tierOf(p.tier);
      var pct = total > 0 ? (p.weight / total) * 100 : 0;
      var row = document.createElement('div');
      row.className = 'odds-row';
      row.setAttribute('data-bal', p.id);
      row.style.setProperty('--chip-color', tier.accent);
      row.innerHTML =
        '<div class="odds-row__emoji">' + escapeHtml(p.emoji) + '</div>' +
        '<div class="odds-row__main">' +
          '<div class="odds-row__name">' + escapeHtml(p.name) + '</div>' +
          '<div class="odds-row__meta">' + tier.zh + ' · 目标概率</div>' +
        '</div>' +
        '<input class="num-input" data-role="pct" type="number" min="0" max="100" step="1" value="' + pct.toFixed(1) + '">' +
        '<span style="font-size:calc(var(--u) * 10.5);opacity:.6">%</span>';
      host.appendChild(row);
    });
    var note = document.createElement('div');
    note.className = 'sheet__hint';
    note.id = 'balNote';
    note.textContent = '合计：' + total.toFixed(1) + '%（会自动归一化）';
    host.appendChild(note);
  }

  function applyBalanced() {
    var host = $('balancedList');
    var inputs = host.querySelectorAll('input[data-role="pct"]');
    var sum = 0;
    var values = [];
    state.prizes.forEach(function (p, i) {
      var input = inputs[i];
      var v = input ? clamp(parseFloat(input.value) || 0, 0, 100) : 0;
      values.push(v);
      sum += v;
    });
    if (sum <= 0) { toastInline('总和得大于 0 哦'); Sound.error(); return; }
    var rounded = values.map(function (v) { return Math.round((v / sum) * 10000) / 100; });
    var diff = Math.round((100 - rounded.reduce(function (a, b) { return a + b; }, 0)) * 100) / 100;
    if (rounded.length && diff !== 0) rounded[0] = Math.round((rounded[0] + diff) * 100) / 100;
    state.prizes.forEach(function (p, i) { p.weight = Math.max(0, rounded[i]); });
    save();
    closeSheet('sheetBalanced');
    renderEditor();
    refreshEditorPcts();
    toastInline('概率已按你的想法安排好了 ✨');
    Sound.play('ding', 'epic');
  }

  /* ------------------------------------------------------------------ odds */

  function renderOdds() {
    var host = $('oddsList');
    host.innerHTML = '';
    var chances = M.withChances(state.prizes).slice().sort(function (a, b) { return b.chance - a.chance; });
    var max = chances.length ? chances[0].chance : 1;
    chances.forEach(function (c) {
      var p = c.prize;
      var tier = tierOf(p.tier);
      var row = document.createElement('div');
      row.className = 'odds-row';
      row.setAttribute('data-tier', tier.id);
      row.style.setProperty('--chip-color', tier.accent);
      row.style.setProperty('--chip-color2', tier.accent2);
      row.innerHTML =
        '<div class="odds-row__emoji">' + escapeHtml(p.emoji) + '</div>' +
        '<div class="odds-row__main">' +
          '<div class="odds-row__name">' + escapeHtml(p.name) + '</div>' +
          '<div class="odds-bar"><i style="width:' + (max > 0 ? (c.chance / max) * 100 : 0).toFixed(1) + '%;' +
            '--chip-color:' + tier.accent + ';--chip-color2:' + tier.accent2 + '"></i></div>' +
        '</div>' +
        '<div class="odds-row__pct">' + M.formatPct(c.chance) + '</div>';
      host.appendChild(row);
    });
    var extra = document.createElement('div');
    extra.className = 'sheet__hint';
    extra.style.textAlign = 'center';
    extra.style.paddingTop = 'calc(var(--u) * 6)';
    var byTier = {};
    state.prizes.forEach(function (p) {
      byTier[p.tier] = (byTier[p.tier] || 0) + p.weight;
    });
    var total = M.totalWeight(state.prizes);
    var bits = M.TIERS.filter(function (t) { return byTier[t.id]; }).map(function (t) {
      return t.zh + ' ' + M.formatPct(total > 0 ? (byTier[t.id] / total) * 100 : 0);
    });
    extra.textContent = bits.join('   ·   ');
    host.appendChild(extra);
  }

  /* --------------------------------------------------------------- history */

  function renderHistory() {
    var host = $('historyList');
    host.innerHTML = '';
    if (!state.history.length) {
      host.innerHTML = '<div class="empty-note">还没有抽过。<br>快去按下那个粉色按钮吧～</div>';
      return;
    }
    var counts = { mythic: 0, legendary: 0, epic: 0, rare: 0, common: 0 };
    state.history.forEach(function (h) { counts[h.tier] = (counts[h.tier] || 0) + 1; });
    var head = document.createElement('div');
    head.className = 'sheet__hint';
    head.textContent = '共 ' + state.history.length + ' 次 · 神话 ' + counts.mythic + ' · 传说 ' + counts.legendary +
      ' · 史诗 ' + counts.epic + ' · 稀有 ' + counts.rare + ' · 普通 ' + counts.common;
    host.appendChild(head);

    state.history.forEach(function (h) {
      var tier = tierOf(h.tier);
      var row = document.createElement('div');
      row.className = 'history-row';
      row.setAttribute('data-tier', tier.id);
      row.style.setProperty('--chip-color', tier.accent);
      var time = new Date(h.at);
      var label = isNaN(time.getTime()) ? '' :
        (time.getMonth() + 1) + '/' + time.getDate() + ' ' +
        String(time.getHours()).padStart(2, '0') + ':' + String(time.getMinutes()).padStart(2, '0');
      row.innerHTML =
        '<div class="history-row__emoji">' + escapeHtml(h.emoji) + '</div>' +
        '<div class="history-row__main">' +
          '<div class="history-row__name">' + escapeHtml(h.name) + '</div>' +
          '<div class="history-row__time">' + label + '</div>' +
        '</div>' +
        '<div class="tier-dot">' + tier.short + '</div>';
      host.appendChild(row);
    });
  }

  /* ----------------------------------------------------------------- share */

  function shareLink() {
    var token = M.encodeShare(state);
    var base = location.href.split('#')[0];
    return base + '#p=' + token;
  }

  function renderShare() {
    var host = $('shareBody');
    host.innerHTML = '';
    var link = shareLink();

    var intro = document.createElement('div');
    intro.className = 'odds-row';
    intro.style.background = 'rgba(255,255,255,.06)';
    intro.innerHTML =
      '<div class="odds-row__emoji">💌</div>' +
      '<div class="odds-row__main">' +
        '<div class="odds-row__name">' + state.prizes.length + ' 个奖品已打包</div>' +
        '<div class="odds-row__meta">对方打开链接即可抽同一台机器</div>' +
      '</div>';
    host.appendChild(intro);

    var list = document.createElement('div');
    list.style.display = 'flex';
    list.style.flexDirection = 'column';
    list.style.gap = 'calc(var(--u) * 6)';
    M.withChances(state.prizes).forEach(function (c) {
      var tier = tierOf(c.prize.tier);
      var mini = document.createElement('div');
      mini.className = 'mini-card';
      mini.setAttribute('data-tier', tier.id);
      mini.style.setProperty('--chip-color', tier.accent);
      mini.style.setProperty('--chip-color2', tier.accent2);
      mini.innerHTML =
        '<div class="mini-card__emoji">' + escapeHtml(c.prize.emoji) + '</div>' +
        '<div class="mini-card__name">' + escapeHtml(c.prize.name) + '</div>' +
        '<div class="mini-card__pct">' + M.formatPct(c.chance) + '</div>';
      list.appendChild(mini);
    });
    host.appendChild(list);

    var field = document.createElement('div');
    field.className = 'copy-field';
    var input = document.createElement('input');
    input.readOnly = true;
    input.value = link;
    input.setAttribute('aria-label', '分享链接');
    var copy = document.createElement('button');
    copy.textContent = '复制';
    copy.addEventListener('click', function () {
      copyText(link, copy);
    });
    field.appendChild(input);
    field.appendChild(copy);
    host.appendChild(field);

    var hint = document.createElement('p');
    hint.className = 'sheet__hint';
    hint.textContent = '提示：链接里已经包含全部奖品与概率，不需要服务器。';
    host.appendChild(hint);
  }

  function copyText(text, btn) {
    var done = function () {
      Sound.play('ding', 'rare');
      if (btn) { btn.textContent = '已复制'; setTimeout(function () { btn.textContent = '复制'; }, 1500); }
      toastInline('链接已复制，发给 TA 吧 💌');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { legacyCopy(text); done(); });
    } else {
      legacyCopy(text);
      done();
    }
  }

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (err) { /* noop */ }
    ta.remove();
  }

  function nativeShare() {
    var link = shareLink();
    if (navigator.share) {
      navigator.share({ title: 'Love Gacha · 情侣扭蛋机', text: '来抽一个今天的小惊喜～', url: link })
        .then(function () { Sound.play('pop'); })
        .catch(function () { /* dismissed */ });
    } else {
      copyText(link, null);
    }
  }

  /* -------------------------------------------------------------- settings */

  function renderSettings() {
    var host = $('settingsBody');
    host.innerHTML = '';

    var rows = [];

    rows.push({
      title: '给谁抽',
      hint: '影响文案和分享的标题',
      type: 'segmented',
      options: [
        { value: 'bf', label: '男朋友 💙' },
        { value: 'gf', label: '女朋友 💗' },
        { value: 'both', label: '一起抽 💞' }
      ],
      value: state.forWhom,
      onPick: function (v) { state.forWhom = v; save(); renderForWhom(); renderSettings(); Sound.play('tap'); }
    });

    rows.push({
      title: '音效',
      hint: '抽奖音效、彩带音、BOOM',
      type: 'switch',
      value: state.sound,
      onChange: function (v) { state.sound = v; Sound.setSfx(v); save(); renderSoundButtons(); }
    });

    rows.push({
      title: '背景音乐',
      hint: '一段很吵但很开心的循环',
      type: 'switch',
      value: state.music,
      onChange: function (v) {
        state.music = v;
        Sound.setMusic(v);
        if (v) { Sound.resume(); Sound.startMusic(); musicStarted = true; } else { musicStarted = false; }
        save();
        renderSoundButtons();
      }
    });

    rows.push({
      title: '减少动画',
      hint: '晕眩或低电量时打开，节奏会安静一些',
      type: 'switch',
      value: state.reduceMotion,
      onChange: function (v) {
        state.reduceMotion = v;
        fx.setReduceMotion(v);
        save();
      }
    });

    rows.forEach(function (r) {
      if (r.type === 'switch') {
        var row = document.createElement('div');
        row.className = 'switch-row';
        row.innerHTML =
          '<div class="switch-row__main">' +
            '<div class="switch-row__title">' + r.title + '</div>' +
            '<div class="switch-row__hint">' + r.hint + '</div>' +
          '</div>' +
          '<button class="switch" role="switch" aria-checked="' + (r.value ? 'true' : 'false') + '" aria-label="' + r.title + '"></button>';
        var sw = row.querySelector('.switch');
        sw.addEventListener('click', function () {
          var next = sw.getAttribute('aria-checked') !== 'true';
          sw.setAttribute('aria-checked', next ? 'true' : 'false');
          Sound.play('tap');
          r.onChange(next);
        });
        host.appendChild(row);
      } else if (r.type === 'segmented') {
        var wrap = document.createElement('div');
        wrap.className = 'row-card';
        wrap.innerHTML = '<div class="switch-row__title">' + r.title + '</div>' +
          '<div class="switch-row__hint">' + r.hint + '</div>' +
          '<div class="tier-picker" style="margin-top:calc(var(--u) * 2)"></div>';
        var picker = wrap.querySelector('.tier-picker');
        r.options.forEach(function (o) {
          var chip = document.createElement('button');
          chip.className = 'tier-chip' + (o.value === r.value ? ' is-on' : '');
          chip.textContent = o.label;
          chip.style.setProperty('--chip-color', '#ff8ac4');
          chip.addEventListener('click', function () { r.onPick(o.value); });
          picker.appendChild(chip);
        });
        host.appendChild(wrap);
      }
    });

    var nameRow = document.createElement('div');
    nameRow.className = 'row-card';
    nameRow.innerHTML =
      '<div class="switch-row__title">TA 的名字</div>' +
      '<div class="switch-row__hint">显示在顶部，最多 18 个字</div>' +
      '<input class="prize-name" data-role="toName" maxlength="18" placeholder="例如：小笨蛋" value="' + escapeHtml(state.toName) + '">';
    var nameInput = nameRow.querySelector('input');
    nameInput.addEventListener('input', function () {
      state.toName = M.cleanText(nameInput.value, 18);
      save();
      renderForWhom();
    });
    host.appendChild(nameRow);

    var about = document.createElement('p');
    about.className = 'sheet__hint';
    about.style.paddingTop = 'calc(var(--u) * 4)';
    about.innerHTML = 'Love Gacha · 纯静态网页，数据只存在这台手机的浏览器里。<br>把所有奖品和概率分享给对方：' +
      '<b>' + state.prizes.length + '</b> 个奖品 / 共 <b>' + M.totalWeight(state.prizes).toFixed(1) + '</b> 权重。';
    host.appendChild(about);
  }

  /* --------------------------------------------------------------- welcome */

  function renderWelcome() {
    var host = $('welcomeBody');
    host.innerHTML = '';
    var opts = [
      { value: 'bf', emoji: '💙', title: '给男朋友抽', sub: '他会假装不在意，然后偷偷截图' },
      { value: 'gf', emoji: '💗', title: '给女朋友抽', sub: '她大概率会抽到「清空购物车」' },
      { value: 'both', emoji: '💞', title: '两个人一起抽', sub: '输的人请喝奶茶' }
    ];
    opts.forEach(function (o) {
      var card = document.createElement('button');
      card.className = 'mini-card';
      card.style.setProperty('--chip-color', 'rgba(255,255,255,.14)');
      card.style.setProperty('--chip-color2', 'rgba(255,255,255,.06)');
      card.style.padding = 'calc(var(--u) * 14)';
      card.style.gap = 'calc(var(--u) * 12)';
      card.style.background = 'linear-gradient(135deg, rgba(255,138,196,.28), rgba(255,79,163,.12))';
      card.style.border = '1px solid rgba(255,255,255,.16)';
      card.innerHTML =
        '<div class="mini-card__emoji" style="font-size:calc(var(--u) * 26)">' + o.emoji + '</div>' +
        '<div style="flex:1 1 auto;min-width:0;text-align:left">' +
          '<div style="font-size:calc(var(--u) * 15);font-weight:600">' + o.title + '</div>' +
          '<div style="font-size:calc(var(--u) * 11.5);opacity:.7;margin-top:calc(var(--u) * 2)">' + o.sub + '</div>' +
        '</div>' +
        '<div style="font-size:calc(var(--u) * 16);opacity:.6">›</div>';
      card.addEventListener('click', function () {
        state.forWhom = o.value;
        save();
        renderForWhom();
        closeSheet('sheetWelcome');
        Sound.play('revealRare');
        fx.meme('GO!', { size: 34, color: '#ffd166', dur: 1.2 });
      });
      host.appendChild(card);
    });
  }

  /* ------------------------------------------------------------------ boot */

  function bindEvents() {
    $('btnSpin').addEventListener('click', spin);
    $('btnAgain').addEventListener('click', function () {
      hideReveal(function () { spin(); });
    });
    $('btnAccept').addEventListener('click', function () {
      Sound.play('pop');
      hideReveal(function () {
        renderRibbon();
        renderTags();
        fx.meme('+1 好心情', { size: 24, color: '#7dffcb', dur: 1.3 });
      });
    });
    $('btnClaim').addEventListener('click', function () {
      var card = $('card');
      card.style.transition = 'transform .45s var(--ease-pop), opacity .45s';
      card.style.transform = 'rotateY(180deg) scale(.85)';
      card.style.opacity = '0.25';
      fx.meme('已帮你说谎一次', { size: 26, color: '#ff5b6e', dur: 1.6, y: 46 });
      Sound.play('honk');
      setTimeout(function () {
        card.style.transition = '';
        card.style.transform = '';
        card.style.opacity = '';
        hideReveal(function () { toastInline('这次就当你没抽中 😼'); });
      }, 900);
    });

    $('btnEdit').addEventListener('click', function () {
      editorDirty = false;
      openSheet('sheetEdit', { render: renderEditor });
    });
    $('btnOdds').addEventListener('click', function () { openSheet('sheetOdds', { render: renderOdds }); });
    $('btnHistory').addEventListener('click', function () { openSheet('sheetHistory', { render: renderHistory }); });
    $('btnShare').addEventListener('click', function () { openSheet('sheetShare', { render: renderShare }); });
    $('btnSettings').addEventListener('click', function () { openSheet('sheetSettings', { render: renderSettings }); });
    $('btnShareNative').addEventListener('click', nativeShare);

    $('btnPreset').addEventListener('click', function () {
      var order = ['daily', 'chaos', 'spoiled'];
      var labels = { daily: '日常宠爱', chaos: '惩罚挑战', spoiled: '被宠上天' };
      var idx = (order.indexOf(currentPreset) + 1) % order.length;
      currentPreset = order[idx];
      setPreset(currentPreset);
      toastInline('已换成「' + labels[currentPreset] + '」奖品套组 🎲');
    });

    $('btnBalanced').addEventListener('click', function () {
      openSheet('sheetBalanced', { render: renderBalanced });
    });
    $('btnApplyBalanced').addEventListener('click', applyBalanced);
    $('btnAddPrize').addEventListener('click', addPrize);
    $('btnEditDone').addEventListener('click', function () {
      var cleaned = M.sanitizePrizes(state.prizes.map(function (p) {
        return { id: p.id, emoji: p.emoji, name: p.name, tier: p.tier, weight: p.weight };
      }));
      state.prizes = cleaned;
      save();
      renderDomeCaps();
      renderTags();
      closeSheet('sheetEdit');
      if (editorDirty) toastInline('奖品已保存 ' + cleaned.length + ' 个 ✨');
    });

    $('btnOddsEdit').addEventListener('click', function () {
      closeSheet('sheetOdds');
      openSheet('sheetEdit', { render: renderEditor });
    });

    $('btnClearHistory').addEventListener('click', function () {
      state.history = [];
      save();
      renderHistory();
      Sound.play('error');
      toastInline('记录已清空（爱还在）');
    });

    $('btnResetAll').addEventListener('click', function () {
      state = M.defaultState();
      save();
      applyState();
      closeSheet('sheetSettings');
      toastInline('已恢复默认设置');
    });

    $('btnMusic').addEventListener('click', function () {
      state.music = !state.music;
      Sound.setMusic(state.music);
      if (state.music) { Sound.resume(); Sound.startMusic(); musicStarted = true; } else { musicStarted = false; }
      save();
      renderSoundButtons();
      Sound.play('tap');
    });
    $('btnSound').addEventListener('click', function () {
      state.sound = !state.sound;
      Sound.setSfx(state.sound);
      save();
      renderSoundButtons();
      if (state.sound) Sound.play('ding', 'rare');
    });

    document.querySelectorAll('[data-close]').forEach(function (el) {
      el.addEventListener('click', function () { closeSheet(el.getAttribute('data-close')); });
    });

    var editHost = $('editList');
    editHost.addEventListener('input', onEditorInput);
    editHost.addEventListener('click', onEditorClick);
    editHost.addEventListener('blur', onEditorBlur, true);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeTopSheet();
      if (e.key === ' ' || e.key === 'Enter') {
        if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
        if (!openSheets.length && !$('reveal').classList.contains('is-open')) { e.preventDefault(); spin(); }
      }
    });

    window.addEventListener('resize', function () { fitUnit(); if (fx) fx.resize(); });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { fitUnit(); if (fx) fx.resize(); }, 120);
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { Sound.stopMusic(); musicStarted = false; }
      else if (state.music && musicStarted === false && Sound.ctx) { /* keeps quiet until next tap */ }
    });

    // iOS: audio can only start from a gesture
    var firstGesture = function () {
      Sound.resume();
      if (state.music && !musicStarted) { Sound.startMusic(); musicStarted = true; }
      document.removeEventListener('pointerdown', firstGesture);
    };
    document.addEventListener('pointerdown', firstGesture);

    // block double-tap zoom on the machine
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  }

  var currentPreset = 'daily';

  function applyState() {
    renderForWhom();
    renderDomeCaps();
    renderTags();
    renderRibbon();
    renderSoundButtons();
    Sound.setSfx(state.sound);
    Sound.setMusic(state.music);
    fx.setReduceMotion(isReduced());
    document.body.classList.toggle('reduce-motion', isReduced());
  }

  function boot() {
    fitUnit();
    var stored = load();
    var token = M.shareTokenFromHash(location.hash);
    var shared = token ? M.decodeShare(token) : null;

    state = stored || M.sanitizeState(null);

    if (shared) {
      state.prizes = shared.prizes;
      if (shared.forWhom && shared.forWhom !== '') state.forWhom = shared.forWhom;
      if (shared.toName) state.toName = shared.toName;
      save();
      try { history.replaceState(null, '', location.pathname + location.search); } catch (err) { /* noop */ }
    }

    fx = FxLib.create({
      layer: $('memeLayer'),
      machine: $('machine'),
      screen: $('screenPlay'),
      canvas: $('fxCanvas')
    });
    fx.resize();
    fx.setReduceMotion(isReduced());

    applyState();
    bindEvents();

    // gentle idle life
    setTimeout(function () {
      fx.floatEmoji('💗');
      fx.floatEmoji('✨');
    }, 700);
    setInterval(function () {
      if (isReduced()) return;
      if (openSheets.length) return;
      fx.floatEmoji(FxLib.pick(['💗', '✨', '🎀', '🍬', '🫧', '💫']));
    }, 2600);

    if (shared) {
      setTimeout(function () {
        Sound.play('revealRare');
        fx.burst({ count: 34 });
        fx.toast({ icon: '💌', title: '收到一台扭蛋机', text: 'TA 的奖品清单已载入，开抽吧！', duration: 3600 });
        renderRibbon();
      }, 520);
    } else if (!stored) {
      setTimeout(function () { openSheet('sheetWelcome', { render: renderWelcome }); }, 520);
    }

    if (reduceMotionQuery && reduceMotionQuery.addEventListener) {
      reduceMotionQuery.addEventListener('change', function () {
        fx.setReduceMotion(isReduced());
        document.body.classList.toggle('reduce-motion', isReduced());
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // expose for debugging / tests without polluting the global namespace too much
  window.__loveGacha = {
    getState: function () { return state; },
    spin: spin,
    openSheet: openSheet,
    closeSheet: closeSheet,
    shareLink: shareLink,
    showReveal: showReveal,
    hideReveal: hideReveal
  };
})();

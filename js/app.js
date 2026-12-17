/*!
 * Love Gacha — app controller.
 * iPhone-first gacha machine for couples: pick a prize with real odds,
 * edit the prize list, share the machine with your partner.
 *
 * Every human-readable string comes from js/i18n.js, so switching the language
 * in Settings re-renders the whole machine without a reload.
 */
(function () {
  'use strict';

  var M = window.LoveGacha;
  var I = window.LoveGachaI18n;
  var Sound = window.LoveGachaSound;
  var FxLib = window.LoveGachaFx;

  var state = null;
  var fx = null;
  var busy = false;
  var musicStarted = false;
  var $ = function (id) { return document.getElementById(id); };
  var reduceMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  /* --------------------------------------------------------------- i18n */

  // Short alias so the render code below stays readable.
  function t(key, vars) { return I.t(key, vars); }

  function currentLocale() {
    // state.lang === 'auto' resolves against the browser each time, so a user
    // who switches their phone language gets the matching interface on reload.
    return I.resolve(state && state.lang, navigator.languages || navigator.language);
  }

  function currentSkin() {
    return state && M.SKINS.indexOf(state.skin) >= 0 ? state.skin : 'sweet';
  }

  /* The 3D cabinet reads <html data-skin> on boot and is re-skinned live too.
     Before the module has loaded setTheme is simply skipped. */
  function applySkin() {
    var skin = currentSkin();
    document.documentElement.setAttribute('data-skin', skin);
    var S = window.LoveGachaScene;
    if (S && typeof S.setTheme === 'function') S.setTheme(skin);
    // A skin is a whole little world, not a paint job: the title, subtitle and
    // marquee all speak in its voice.
    renderForWhom();
    renderRibbon();
  }

  function applyLang() {
    var locale = currentLocale();
    I.setLocale(locale);
    var lang = locale === 'en' ? 'en' : 'zh-Hant-HK';
    document.documentElement.setAttribute('lang', lang);
    document.title = t('meta.title');
    var desc = $('metaDesc');
    if (desc) desc.setAttribute('content', t('meta.desc'));
    var ogT = $('ogTitle');
    if (ogT) ogT.setAttribute('content', t('meta.ogTitle'));
    var ogD = $('ogDesc');
    if (ogD) ogD.setAttribute('content', t('meta.ogDesc'));
    var gate = $('gateTitle');
    if (gate) gate.textContent = t('gate.title');
    var gateSub = $('gateSub');
    if (gateSub) gateSub.textContent = t('gate.sub');
    $('btnMusic').setAttribute('aria-label', t('a11y.music'));
    $('btnSound').setAttribute('aria-label', t('a11y.sound'));
    $('btnSettings').setAttribute('aria-label', t('a11y.settings'));
    $('screenPlay').setAttribute('aria-label', t('a11y.machine'));
    document.querySelectorAll('[data-close]').forEach(function (el) {
      if (el.classList.contains('icon-btn')) el.setAttribute('aria-label', t('a11y.close'));
    });
    applySkin();
  }

  /* --------------------------------------------------------------- helpers */

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function save() {
    try { localStorage.setItem(M.STORAGE_KEY, JSON.stringify(state)); } catch (err) { /* private mode */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(M.STORAGE_KEY);
      if (!raw) return null;
      var next = M.sanitizeState(JSON.parse(raw));
      // A machine still holding a shipped default list follows preset updates.
      var upgraded = M.upgradePreset(next);
      return { state: next, upgraded: upgraded };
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
    var h = window.innerHeight || 844;
    // Width sets the type scale, but a short screen must not receive it whole:
    // 390x844 is the reference, and a 375x667 phone has far less vertical room
    // for the same furniture.
    var byWidth = w / 390;
    var byHeight = h / 844;
    var u = clamp(Math.min(byWidth, Math.max(byHeight, byWidth * 0.82)), 0.66, 1.34);
    setUnit(u);

    // A notch, a taller translation or a smaller phone can leave the stage with
    // less room than the furniture needs. Rather than let pieces squash into
    // each other, shrink the whole scale until the content genuinely fits.
    for (var pass = 0; pass < 4; pass++) {
      var over = stageOverflow();
      if (over <= 1) break;
      var stage = document.querySelector('.stage');
      if (!stage || !stage.clientHeight) break;
      var fit = (stage.clientHeight - 2) / (stage.scrollHeight || 1);
      u = clamp(u * Math.max(0.86, fit), 0.52, 1.34);
      setUnit(u);
    }
    return u;
  }

  function setUnit(u) {
    document.documentElement.style.setProperty('--u', u.toFixed(4) + 'px');
  }

  function stageOverflow() {
    var stage = document.querySelector('.stage');
    if (!stage) return 0;
    return stage.scrollHeight - stage.clientHeight;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function tierOf(id) { return M.TIER_BY_ID[id] || M.TIER_BY_ID.common; }

  // Tier copy is language-dependent, so read it through the dictionary.
  function tierTier(id) { return I.tier(id); }

  /* ------------------------------------------------------------- rendering */

  function renderStatic() {
    // Everything that lives in index.html and is not rebuilt by another render.
    // Hold the key, not the translated words, so a language switch repaints it.
    $('btnSpinLabel').textContent = busy ? t('spin.spinning') : t(currentSpinLabel || 'spin.start');
    $('btnView3dLabel').textContent = t('view.open');
    $('btnExitViewLabel').textContent = t('view.exit');
    $('viewHint').textContent = t('view.hint360');
    $('btnEdit').textContent = t('dock.edit');
    $('btnOdds').textContent = t('dock.odds');
    $('btnShare').textContent = t('dock.share');
    $('btnHistory').textContent = t('dock.history');
    $('btnPreset').textContent = t('dock.preset');
    $('btnSharePrizeLabel').textContent = t('reveal.share');
    $('btnAgain').innerHTML = '<span class="btn__shine" aria-hidden="true"></span>' + t('reveal.again');
    $('btnClaim').textContent = t('reveal.claim');
    $('btnAccept').textContent = t('reveal.accept');
    $('editTitle').textContent = t('editor.title');
    $('editHint').innerHTML = t('editor.hint');
    $('btnAddPrize').textContent = t('editor.add');
    $('btnBalanced').textContent = t('editor.balanced');
    $('btnEditDone').textContent = t('editor.done');
    $('oddsTitle').textContent = t('odds.title');
    $('oddsHint').textContent = t('odds.hint');
    $('btnOddsEdit').textContent = t('odds.edit');
    $('historyTitle').textContent = t('history.title');
    $('historyHint').textContent = t('history.hint');
    $('btnClearHistory').textContent = t('history.clear');
    $('shareTitle').textContent = t('share.title');
    $('shareHint').textContent = t('share.hint');
    $('btnShareNative').textContent = t('share.native');
    $('settingsTitle').textContent = t('settings.title');
    $('btnResetAll').textContent = t('settings.reset');
    $('balancedTitle').textContent = t('balanced.title');
    $('balancedHint').textContent = t('balanced.hint');
    $('btnApplyBalanced').textContent = t('balanced.apply');
    $('welcomeTitle').textContent = t('welcome.title');
    $('welcomeHint').textContent = t('welcome.hint');
    $('eggsTitle').textContent = t('eggs.sheetTitle');
    $('eggsHint').textContent = t('eggs.sheetHint');
    /* Only buttons carry a label — the scrim also has data-close and would
       otherwise get its own caption painted into the top-left corner. */
    document.querySelectorAll('button[data-close]:not(.icon-btn)').forEach(function (el) {
      var id = el.getAttribute('data-close');
      var key = id === 'sheetOdds' ? 'odds.ok' : id === 'sheetHistory' ? 'history.close' :
        id === 'sheetShare' ? 'share.close' : id === 'sheetBalanced' ? 'balanced.cancel' :
          id === 'sheetEdit' ? 'editor.done' : id === 'sheetSettings' ? 'settings.done' :
            id === 'sheetEggs' ? 'eggs.close' : null;
      if (key) el.textContent = t(key);
    });
  }

  var currentSpinLabel = null;

  function renderForWhom() {
    var key = state.forWhom === 'bf' ? 'bf' : state.forWhom === 'gf' ? 'gf' : state.forWhom === 'both' ? 'both' : 'none';
    var hero = I.get('hero.' + key) || I.get('hero.none');
    var world = I.get('worlds.' + currentSkin() + '.' + key);
    var conf = world || hero;
    var line = (hero && hero.line) || '';
    if (state.toName) line = 'FOR ' + state.toName.toUpperCase();
    var lineEl = $('forLine');
    var changed = lineEl.textContent !== line;
    lineEl.textContent = line;
    if (changed) replay(lineEl, 'is-updated');
    $('heroTitle').innerHTML = conf.title;
    $('heroSub').textContent = conf.sub;
  }

  function renderDomeCaps() {
    var host = $('domeCaps');
    if (!host) return; // the WebGL cabinet draws its own capsules
    host.innerHTML = '';
    var emojis = state.prizes.length
      ? state.prizes.map(function (p) { return p.emoji; })
      : ['🎁'];
    var list = emojis.slice(0, 14);
    while (list.length < 8) list.push(list[list.length % emojis.length] || '🎁');
    list.forEach(function (e, i) {
      var span = document.createElement('span');
      span.textContent = e;
      // Stagger the float so the balls look loose rather than choreographed.
      span.style.animationDelay = (-i * 0.37).toFixed(2) + 's';
      host.appendChild(span);
    });
  }

  function renderTags() {
    var host = $('tagRow');
    host.innerHTML = '';
    var chances = M.withChances(state.prizes);
    var best = chances.reduce(function (a, c) { return (!a || c.chance < a.chance) ? c : a; }, null);
    var tags = [
      t('tags.prizes', { n: state.prizes.length }),
      best ? t('tags.rarest', { pct: M.formatPct(best.chance) }) : t('tags.none'),
      state.sound ? t('tags.soundOn') : t('tags.soundOff'),
      t('tags.iphone')
    ];
    tags.forEach(function (text) {
      var el = document.createElement('span');
      el.className = 'tag';
      el.textContent = text;
      host.appendChild(el);
    });
  }

  function renderRibbon(opts) {
    var el = $('ribbon');
    var whoKey = state.forWhom === 'bf' ? 'bf' : state.forWhom === 'gf' ? 'gf' : state.forWhom === 'both' ? 'both' : 'none';
    var who = t('who.' + whoKey) || t('who.none');
    var skin = currentSkin();
    var themed = I.get('skinRibbons.' + skin);
    var lines = (themed && themed.length ? themed : I.get('ribbon')) || [];
    if (!lines.length) { el.textContent = ''; return; }
    var idx = Math.floor(Math.random() * lines.length);
    if (lines.length > 1 && idx === lastRibbonIndex) idx = (idx + 1 + Math.floor(Math.random() * (lines.length - 1))) % lines.length;
    lastRibbonIndex = idx;
    el.dataset.skin = skin;
    el.textContent = I.fmt(lines[idx], { who: who });
    if (opts && opts.swap && !isReduced()) {
      el.classList.remove('is-swapping');
      void el.offsetWidth;
      el.classList.add('is-swapping');
    }
  }

  var lastRibbonIndex = -1;

  /* One-shot CSS animations need their class cleared to replay. */
  function replay(el, cls) {
    if (!el || isReduced()) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function renderSoundButtons() {
    var s = $('btnSound');
    var m = $('btnMusic');
    s.textContent = state.sound ? '🔊' : '🔇';
    s.classList.toggle('is-muted', !state.sound);
    m.classList.toggle('is-muted', !state.music);
    m.style.opacity = state.music ? '' : '0.45';
  }

  /* ----------------------------------------------------------- easter eggs */
  /* Twelve little secrets live around the machine. Unlocks are remembered in
     state.eggs and the journal in Settings is the only place they are listed. */

  var eggTaps = { machine: 0, ribbon: 0 };
  var eggTapTimers = { machine: null, ribbon: null };

  function hasEgg(id) {
    return !!(state && Array.isArray(state.eggs) && state.eggs.indexOf(id) >= 0);
  }

  function foundEggs() {
    return (state && Array.isArray(state.eggs)) ? state.eggs.filter(function (id) { return M.EGGS.indexOf(id) >= 0; }) : [];
  }

  function hasAllEggs() {
    return foundEggs().length >= M.EGGS.length;
  }

  function unlockEgg(id, opts) {
    if (!state || M.EGGS.indexOf(id) < 0) return false;
    if (hasEgg(id)) return false;
    if (!Array.isArray(state.eggs)) state.eggs = [];
    state.eggs.push(id);
    save();
    if (!(opts && opts.silent)) {
      var all = hasAllEggs();
      var name = t('eggs.items.' + id + '.title');
      if (fx) {
        fx.toast({
          icon: '🥚',
          title: t('eggs.foundTitle'),
          text: all ? t('eggs.allFound') : t('eggs.foundText', { name: name }),
          duration: 2600
        });
        if (all) setTimeout(function () { fx.confetti(110, 'mythic'); }, 380);
      }
      Sound.play('ding', 'rare');
    }
    refreshEggBadge();
    return true;
  }

  function eggTap(kind, id, needed) {
    if (!state || hasEgg(id)) return;
    if (++eggTaps[kind] < needed) {
      clearTimeout(eggTapTimers[kind]);
      eggTapTimers[kind] = setTimeout(function () { eggTaps[kind] = 0; }, 2600);
      return;
    }
    eggTaps[kind] = 0;
    clearTimeout(eggTapTimers[kind]);
    unlockEgg(id);
  }

  function refreshEggBadge() {
    var count = $('eggCount');
    if (!count) return;
    var n = foundEggs().length;
    count.textContent = t('eggs.progress', { n: n, total: M.EGGS.length });
    var btn = $('btnEggs');
    if (btn) btn.classList.toggle('is-complete', n >= M.EGGS.length);
  }

  function renderEggs() {
    var host = $('eggsBody');
    if (!host) return;
    var found = foundEggs();
    var n = found.length;
    var pct = Math.round(100 * n / M.EGGS.length);
    var cards = M.EGGS.map(function (id) {
      var isFound = found.indexOf(id) >= 0;
      var it = I.get('eggs.items.' + id) || { icon: '🥚', title: id, hint: '' };
      return '<div class="egg-card' + (isFound ? ' is-found' : '') + '" data-egg="' + id + '">' +
        '<div class="egg-card__icon">' + (isFound ? escapeHtml(it.icon) : '🥚') + '</div>' +
        '<div class="egg-card__body">' +
          '<div class="egg-card__title">' + escapeHtml(isFound ? it.title : t('eggs.locked')) + '</div>' +
          '<div class="egg-card__hint">' + escapeHtml(it.hint) + '</div>' +
        '</div>' +
        '<div class="egg-card__mark" aria-hidden="true">' + (isFound ? '✓' : '🔒') + '</div>' +
      '</div>';
    }).join('');
    host.innerHTML =
      '<div class="egg-progress">' +
        '<div class="egg-progress__label">' + escapeHtml(t('eggs.progress', { n: n, total: M.EGGS.length })) + '</div>' +
        '<div class="egg-progress__bar"><i style="width:' + pct + '%"></i></div>' +
      '</div>' + cards;
  }

  /* --------------------------------------------------------------- reveal */

  function applyTierVars(el, tierId) {
    el.setAttribute('data-tier', tierId);
  }

  var currentPrize = null;

  // The slam sticker floats over the card's top edge. Its distance to the tier
  // chip depends on how many lines the prize name takes (more in English), so
  // measure the real layout instead of trusting a fixed percentage.
  function placeStamp() {
    var stamp = $('stamp');
    var chip = document.querySelector('#card .card__tier');
    if (!stamp || !chip) return;
    var chipTop = chip.getBoundingClientRect().top;
    var w = stamp.offsetWidth || 0;
    var h = stamp.offsetHeight || 0;
    var rad = 12 * Math.PI / 180;
    // bounding box height of the rotated sticker
    var bboxH = w * Math.sin(rad) + h * Math.cos(rad);
    var gap = Math.max(10, Math.round((window.innerHeight || 840) * 0.016));
    var center = chipTop - bboxH / 2 - gap;
    center = Math.max(center, bboxH / 2 + 8); // never slide off the top edge
    stamp.style.top = Math.round(center) + 'px';
  }

  function showReveal(result) {
    var prize = result.prize;
    currentPrize = { prize: prize, chance: result.chance };
    var tier = tierOf(prize.tier);
    var copy = tierTier(tier.id);

    var reveal = $('reveal');
    var card = $('card');
    applyTierVars(reveal, tier.id);
    applyTierVars(card, tier.id);

    $('revealTop').textContent = copy.en + ' · ' + copy.zh;
    $('cardTierEn').textContent = copy.en;
    $('cardTierZh').textContent = copy.zh;
    // English already says it; only a Chinese build earns the second line.
    $('cardTierZh').hidden = I.getLocale() === 'en';
    $('cardEmoji').textContent = prize.emoji;
    $('cardName').textContent = displayName(prize);
    $('cardChance').textContent = t('reveal.chance', { pct: M.formatPct(result.chance) });
    $('cardQuip').textContent = I.quip(tier.id);

    reveal.classList.add('is-open');

    var stamp = $('stamp');
    stamp.textContent = I.sticker(tier.id);
    stamp.style.background = 'linear-gradient(135deg,' + tier.accent + ',' + tier.accent2 + ')';
    stamp.style.color = tier.ink;

    card.classList.remove('reveal__card-anim');
    placeStamp(); // measured without the entrance transform on the card
    void card.offsetWidth;
    card.classList.add('reveal__card-anim');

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
        fx.toast({
          icon: '💌',
          title: t('toast.msgTitle'),
          text: t('toast.msgText', { name: displayName(prize) }),
          duration: 3200
        });
        Sound.notification();
      }, 1500);
    }
  }

  function hideReveal(cb) {
    var reveal = $('reveal');
    reveal.classList.remove('is-open');
    var S = window.LoveGachaScene;
    if (S && S.resetDraw) S.resetDraw();
    var stamp = $('stamp');
    stamp.classList.remove('is-in');
    stamp.style.opacity = '0';
    setTimeout(cb || function () {}, 260);
  }

  /* ----------------------------------------------------------------- spin */

  function spin() {
    if (busy) return;
    if (!state.prizes.length) { Sound.error(); toastInline(t('toast.needPrizes')); return; }
    if (!state.prizes.some(function (p) { return p.weight > 0; })) {
      toastInline(t('toast.allZero'));
      Sound.error();
      return;
    }
    busy = true;
    $('btnSpin').disabled = true;
    $('btnSpinLabel').textContent = t('spin.spinning');
    haptic(12);

    if (Sound.resume()) { /* context ready */ }
    if (state.music && !musicStarted) { Sound.startMusic(); musicStarted = true; }

    var machine = $('machine');
    // The WebGL cabinet has no text reel / chute ball; these guards let the
    // same game logic drive either cabinet (and the no-WebGL fallback).
    var slot = $('slotText') || { textContent: '' };
    var dial = $('dial');
    var chuteBall = $('chuteBall');
    var reduced = isReduced();
    var interval = null;
    var tickIndex = 0;
    var pick = M.pickPrize(state.prizes);

    /* The draw is decided up front, then the cabinet performs it. The same
       commit runs after the 3D film, the legacy DOM spin or reduced motion. */
    function commit(prize) {
      if (interval) { clearInterval(interval); interval = null; }
      machine.classList.remove('is-spinning');
      machine.classList.remove('is-charged');
      if (dial) dial.classList.remove('is-live');
      machine.dataset.phase = 'idle';
      if (!prize) {
        busy = false;
        $('btnSpin').disabled = false;
        $('btnSpinLabel').textContent = t('spin.start');
        return;
      }
      state.history = [M.historyEntry(prize.prize)].concat(state.history || []);
      state.history = M.sanitizeState({ history: state.history, prizes: state.prizes }).history;
      save();
      // Easter eggs that only a real draw can prove.
      unlockEgg('hello');
      if (prize.prize.tier === 'mythic') unlockEgg('unicorn');
      var drawHour = new Date().getHours();
      if (drawHour >= 0 && drawHour < 5) unlockEgg('night');
      var skinEgg = { programmer: 'cod', hk: 'neon', noodle: 'noodle', cat: 'paw' }[currentSkin()];
      if (skinEgg) unlockEgg(skinEgg);

      if (chuteBall) {
        chuteBall.textContent = prize.prize.emoji;
        chuteBall.classList.add('is-in');
      }
      slot.textContent = prize.prize.emoji;
      showReveal(prize);
      busy = false;
      currentSpinLabel = 'spin.again';
      $('btnSpin').disabled = false;
      $('btnSpinLabel').textContent = t(currentSpinLabel);
    }

    if (reduced) {
      machine.dataset.phase = 'spin';
      setTimeout(function () { commit(pick); }, 420);
      return;
    }

    var S = window.LoveGachaScene;
    if (S && S.active && S.timing && S.coin) {
      filmDraw(pick, S);
      return;
    }

    function startChaos() {
      machine.classList.add('is-spinning');
      machine.classList.remove('is-charged');
      machine.dataset.phase = 'spin';
      if (chuteBall) chuteBall.classList.remove('is-in');
      slot.textContent = '?????';
      Sound.crunch();
      haptic([8, 40, 8]);
      fx.shake($('screenPlay'));
      fx.burst({ count: 26, y: window.innerHeight * 0.55, power: 0.8 });
      var names = state.prizes.map(function (p) { return p.emoji + ' ' + displayName(p); });
      interval = setInterval(function () {
        tickIndex++;
        slot.textContent = names[tickIndex % names.length];
      }, 130);
      // hold the "1" in the dial while the reels run
      if (dial) dial.classList.add('is-live');
    }

    // 1) charge up
    machine.classList.add('is-charged');
    machine.dataset.phase = 'charge';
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
      fx.meme(t('meme.go') || 'GO!', { y: 30, size: 26, color: '#ffd166', dur: 1.1 });
      fx.burst({ count: 18, power: 0.7 });
    }, 1500);

    // 3) stop
    setTimeout(function () {
      Sound.drumroll(320);
      commit(pick);
    }, 2450);

    /* The 3D draw film: coin → wind-up → spin → capsule drops → crack open.
       Each beat is driven from DRAW_TIMING in js/scene3d.js. */
    function filmDraw(prizeNow, scene) {
      var T = scene.timing;
      var tierId = prizeNow.prize.tier in T.open ? prizeNow.prize.tier : 'common';
      var openMs = T.open[tierId] || T.open.common;
      var tCharge = T.coin;
      var tSpin = tCharge + T.windup;
      var tEject = tSpin + T.spin;
      var tOpen = tEject + T.eject;
      var tDone = tOpen + openMs;

      function later(ms, fn) { setTimeout(fn, ms); }
      function caption(key) { $('heroSub').textContent = t(key); }

      scene.resetDraw();
      machine.dataset.phase = 'coin';
      caption('draw.coin');
      scene.coin();
      Sound.coin();
      haptic(10);

      later(tCharge, function () {
        machine.classList.add('is-charged');
        machine.dataset.phase = 'charge';
        caption('draw.turn');
        Sound.play('tap');
      });

      later(tSpin, function () {
        machine.classList.remove('is-charged');
        machine.classList.add('is-spinning');
        machine.dataset.phase = 'spin';
        caption('draw.turn');
        Sound.crunch();
        haptic([8, 40, 8]);
        Sound.riser(T.spin / 1000);
        Sound.drumroll(T.spin);
        interval = setInterval(function () {
          tickIndex++;
          if (tickIndex % 3 === 0) Sound.play('spinTick', 0.55 + Math.random() * 0.4);
        }, 130);
      });

      later(tEject, function () {
        if (interval) { clearInterval(interval); interval = null; }
        machine.classList.remove('is-spinning');
        machine.dataset.phase = 'eject';
        caption('draw.eject');
        scene.eject(tierId);
        Sound.whoosh();
        haptic(16);
      });

      later(tEject + T.eject - 120, function () {
        Sound.play('pop');
        haptic(20);
        fx.burst({ count: 8, power: 0.45, y: window.innerHeight * 0.6 });
      });

      later(tOpen, function () {
        machine.dataset.phase = 'open';
        caption('draw.open');
        scene.open(tierId);
        Sound.crunch();
        Sound.play('subBoom', tierId === 'mythic' ? 1 : tierId === 'legendary' ? 0.7 : 0.35);
        if (tierId === 'legendary' || tierId === 'mythic') fx.shake($('screenPlay'));
      });

      later(tDone, function () {
        commit(prizeNow);
        renderForWhom();
        renderRibbon({ swap: true });
      });
    }
  }

  function toastInline(text) {
    fx.toast({ icon: '⚠️', title: 'Love Gacha', text: text, duration: 2400 });
  }

  /* ---------------------------------------------------------------- sheets */

  var openSheets = [];

  /* A language switch has to repaint every sheet body, not just Settings:
     the others keep their generated markup until something re-renders them. */
  function repaintOpenSheets() {
    openSheets.forEach(function (id) {
      var render = SHEET_RENDERERS[id];
      if (render) render();
    });
  }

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
    sheetWelcome: function () { renderWelcome(); },
    sheetEggs: function () { renderEggs(); }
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
      host.innerHTML = '<div class="empty-note">' + t('editor.empty') + '</div>';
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
          '<input class="prize-emoji" data-role="emoji" value="' + escapeHtml(p.emoji) + '" maxlength="8" aria-label="' + escapeHtml(t('editor.emojiLabel')) + '">' +
          '<input class="prize-name" data-role="name" value="' + escapeHtml(displayName(p)) + '" maxlength="40" placeholder="' + escapeHtml(t('editor.placeholder')) + '" aria-label="' + escapeHtml(t('editor.nameLabel')) + '">' +
          '<button class="row-del" data-role="del" aria-label="' + escapeHtml(t('editor.delLabel')) + '">🗑</button>' +
        '</div>' +
        '<div class="tier-picker">' +
          M.TIERS.map(function (tc) {
            return '<button class="tier-chip' + (tc.id === p.tier ? ' is-on' : '') + '" data-role="tier" data-tier="' +
              tc.id + '" style="--chip-color:' + tc.accent + '">' + escapeHtml(I.tierLabel(tc.id)) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="weight-line">' +
          '<input class="weight-slider" data-role="weight" type="range" min="0" max="' + Math.ceil(maxWeight) +
            '" step="0.5" value="' + p.weight + '" style="--fill:' + Math.round((p.weight / Math.ceil(maxWeight)) * 100) + '%" aria-label="' + escapeHtml(t('editor.weightLabel')) + '">' +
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
      if (badge) {
        var next = M.formatPct(chances[i] ? chances[i].chance : 0);
        if (badge.textContent !== next) {
          badge.textContent = next;
          replay(badge, 'is-bumped');
        }
      }
    });
    var max = Math.max(1, state.prizes.reduce(function (m, p) { return Math.max(m, p.weight); }, 1));
    host.querySelectorAll('[data-role="weight"]').forEach(function (slider) {
      if (parseFloat(slider.max) !== Math.ceil(max)) slider.max = String(Math.ceil(max));
      var top = Math.max(1, parseFloat(slider.max) || 1);
      var pct = Math.round(((parseFloat(slider.value) || 0) / top) * 100);
      slider.style.setProperty('--fill', Math.max(0, Math.min(100, pct)) + '%');
    });
  }

  /* Built-in prizes show the locale's own words; anything the player typed
     is shown exactly as written. */
  function displayName(item) {
    if (!item) return '';
    if (item.key) {
      var localised = I.prizeName(item.key);
      if (localised) return localised;
    }
    return item.name || '';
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
      // Typing replaces the built-in wording, so the prize stops following
      // the language switch from here on.
      if (prize.key) delete prize.key;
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
      if (prize.key) delete prize.key;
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
    if (state.prizes.length >= 40) { toastInline(t('editor.full')); return; }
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
    state.presetRev = M.PRESET_REV;
    editorDirty = true;
    renderEditor();
    renderDomeCaps();
    renderTags();
    renderRibbon({ swap: true });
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
          '<div class="odds-row__name">' + escapeHtml(displayName(p)) + '</div>' +
          '<div class="odds-row__meta">' + escapeHtml(I.tierLabel(tier.id)) + ' · ' + escapeHtml(t('balanced.target')) + '</div>' +
        '</div>' +
        '<input class="num-input" data-role="pct" type="number" min="0" max="100" step="1" value="' + pct.toFixed(1) + '">' +
        '<span class="pct-suffix">%</span>';
      host.appendChild(row);
    });
    var note = document.createElement('div');
    note.className = 'sheet__hint';
    note.id = 'balNote';
    note.textContent = t('balanced.total', { pct: total.toFixed(1) });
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
    if (sum <= 0) { toastInline(t('balanced.emptyTotal')); Sound.error(); return; }
    var rounded = values.map(function (v) { return Math.round((v / sum) * 10000) / 100; });
    var diff = Math.round((100 - rounded.reduce(function (a, b) { return a + b; }, 0)) * 100) / 100;
    if (rounded.length && diff !== 0) rounded[0] = Math.round((rounded[0] + diff) * 100) / 100;
    state.prizes.forEach(function (p, i) { p.weight = Math.max(0, rounded[i]); });
    save();
    closeSheet('sheetBalanced');
    renderEditor();
    refreshEditorPcts();
    toastInline(t('balanced.applied'));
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
          '<div class="odds-row__name">' + escapeHtml(displayName(p)) + '</div>' +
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
    var bits = M.TIERS.filter(function (tc) { return byTier[tc.id]; }).map(function (tc) {
      return I.tierLabel(tc.id) + ' ' + M.formatPct(total > 0 ? (byTier[tc.id] / total) * 100 : 0);
    });
    extra.textContent = bits.join('   ·   ');
    host.appendChild(extra);
  }

  /* --------------------------------------------------------------- history */

  function renderHistory() {
    var host = $('historyList');
    var seen = new Set();
    Array.prototype.forEach.call(host.querySelectorAll('.history-row'), function (row) {
      seen.add(row.getAttribute('data-at'));
    });
    host.innerHTML = '';
    if (!state.history.length) {
      host.innerHTML = '<div class="empty-note">' + t('history.empty') + '</div>';
      return;
    }
    var counts = { mythic: 0, legendary: 0, epic: 0, rare: 0, common: 0 };
    state.history.forEach(function (h) { counts[h.tier] = (counts[h.tier] || 0) + 1; });
    var head = document.createElement('div');
    head.className = 'sheet__hint';
    head.textContent = t('history.summary', {
      n: state.history.length,
      mythic: counts.mythic,
      legendary: counts.legendary,
      epic: counts.epic,
      rare: counts.rare,
      common: counts.common
    });
    host.appendChild(head);

    state.history.forEach(function (h) {
      var tier = tierOf(h.tier);
      var row = document.createElement('div');
      row.className = 'history-row' + (seen.size && !seen.has(String(h.at)) ? ' is-new' : '');
      row.setAttribute('data-tier', tier.id);
      row.setAttribute('data-at', String(h.at));
      row.style.setProperty('--chip-color', tier.accent);
      var time = new Date(h.at);
      var label = isNaN(time.getTime()) ? '' :
        (time.getMonth() + 1) + '/' + time.getDate() + ' ' +
        String(time.getHours()).padStart(2, '0') + ':' + String(time.getMinutes()).padStart(2, '0');
      row.innerHTML =
        '<div class="history-row__emoji">' + escapeHtml(h.emoji) + '</div>' +
        '<div class="history-row__main">' +
          '<div class="history-row__name">' + escapeHtml(displayName(h)) + '</div>' +
          '<div class="history-row__time">' + label + '</div>' +
        '</div>' +
        '<div class="tier-dot">' + escapeHtml(I.tierShort(tier.id)) + '</div>';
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
    intro.className = 'odds-row share-intro';
    intro.innerHTML =
      '<div class="odds-row__emoji">💌</div>' +
      '<div class="odds-row__main">' +
        '<div class="odds-row__name">' + escapeHtml(t('share.packed', { n: state.prizes.length })) + '</div>' +
        '<div class="odds-row__meta">' + escapeHtml(t('share.packedHint')) + '</div>' +
      '</div>';
    host.appendChild(intro);

    var list = document.createElement('div');
    list.className = 'share-list';
    M.withChances(state.prizes).forEach(function (c) {
      var tier = tierOf(c.prize.tier);
      var mini = document.createElement('div');
      mini.className = 'mini-card';
      mini.setAttribute('data-tier', tier.id);
      mini.style.setProperty('--chip-color', tier.accent);
      mini.style.setProperty('--chip-color2', tier.accent2);
      mini.innerHTML =
        '<div class="mini-card__emoji">' + escapeHtml(c.prize.emoji) + '</div>' +
        '<div class="mini-card__name">' + escapeHtml(displayName(c.prize)) + '</div>' +
        '<div class="mini-card__pct">' + M.formatPct(c.chance) + '</div>';
      list.appendChild(mini);
    });
    host.appendChild(list);

    var field = document.createElement('div');
    field.className = 'copy-field';
    var input = document.createElement('input');
    input.readOnly = true;
    input.value = link;
    input.setAttribute('aria-label', t('share.linkLabel'));
    var copy = document.createElement('button');
    copy.textContent = t('share.copy');
    copy.addEventListener('click', function () {
      copyText(link, copy);
    });
    field.appendChild(input);
    field.appendChild(copy);
    host.appendChild(field);

    var hint = document.createElement('p');
    hint.className = 'sheet__hint';
    hint.textContent = t('share.tip');
    host.appendChild(hint);
  }

  function copyText(text, btn, message) {
    var done = function () {
      Sound.play('ding', 'rare');
      if (btn) {
        btn.textContent = t('share.copied');
        setTimeout(function () { btn.textContent = t('share.copy'); }, 1500);
      }
      toastInline(message || t('share.copyToast'));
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

  function prizeShareText() {
    if (!currentPrize) return '';
    return t('reveal.shareText', {
      name: displayName(currentPrize.prize),
      pct: M.formatPct(currentPrize.chance)
    });
  }

  function sharePrize() {
    var text = prizeShareText();
    if (!text) return;
    var link = shareLink();
    // Silent on purpose: the share sheet or copy toast is already the
    // announcement, and two notifications would stack on the reveal card.
    unlockEgg('share', { silent: true });
    Sound.play('tap');
    if (navigator.share) {
      navigator.share({ title: t('share.shareTitle'), text: text, url: link })
        .then(function () { Sound.play('pop'); })
        .catch(function () { /* dismissed */ });
      return;
    }
    copyText(text + '\n' + link, null, t('reveal.shareToast'));
  }

  function nativeShare() {
    var link = shareLink();
    if (navigator.share) {
      navigator.share({ title: t('share.shareTitle'), text: t('share.shareText'), url: link })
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
      title: t('settings.forWhom.title'),
      hint: t('settings.forWhom.hint'),
      type: 'segmented',
      options: [
        { value: 'bf', label: t('settings.forWhomOpts.bf') },
        { value: 'gf', label: t('settings.forWhomOpts.gf') },
        { value: 'both', label: t('settings.forWhomOpts.both') }
      ],
      value: state.forWhom,
      onPick: function (v) { state.forWhom = v; save(); renderForWhom(); renderSettings(); Sound.play('tap'); }
    });

    rows.push({
      title: t('settings.lang.title'),
      hint: t('settings.lang.hint'),
      type: 'segmented',
      options: [
        { value: 'auto', label: t('settings.langOpts.auto') },
        { value: 'zh', label: t('settings.langOpts.zh') },
        { value: 'en', label: t('settings.langOpts.en') }
      ],
      value: state.lang || 'auto',
      onPick: function (v) {
        var before = currentLocale();
        state.lang = v;
        save();
        applyLang();
        renderAll();
        renderSettings();
        Sound.play('tap');
        if (currentLocale() !== before) unlockEgg('bilingual');
      }
    });

    rows.push({
      title: t('settings.skin.title'),
      hint: t('settings.skin.hint'),
      type: 'segmented',
      options: M.SKINS.map(function (id) {
        return { value: id, label: t('settings.skinOpts.' + id) };
      }),
      value: state.skin || 'sweet',
      onPick: function (v) {
        state.skin = v;
        save();
        applySkin();
        renderSettings();
        Sound.play('tap');
        if (fx) fx.burst({ count: 16 });
      }
    });

    rows.push({
      title: t('settings.sound.title'),
      hint: t('settings.sound.hint'),
      type: 'switch',
      value: state.sound,
      onChange: function (v) { state.sound = v; Sound.setSfx(v); save(); renderSoundButtons(); renderTags(); }
    });

    rows.push({
      title: t('settings.music.title'),
      hint: t('settings.music.hint'),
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
      title: t('settings.motion.title'),
      hint: t('settings.motion.hint'),
      type: 'switch',
      value: state.reduceMotion,
      onChange: function (v) {
        state.reduceMotion = v;
        fx.setReduceMotion(v);
        document.body.classList.toggle('reduce-motion', isReduced());
        save();
      }
    });

    rows.forEach(function (r) {
      if (r.type === 'switch') {
        var row = document.createElement('div');
        row.className = 'switch-row';
        row.innerHTML =
          '<div class="switch-row__main">' +
            '<div class="switch-row__title">' + escapeHtml(r.title) + '</div>' +
            '<div class="switch-row__hint">' + escapeHtml(r.hint) + '</div>' +
          '</div>' +
          '<button class="switch" role="switch" aria-checked="' + (r.value ? 'true' : 'false') + '" aria-label="' + escapeHtml(r.title) + '"></button>';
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
        wrap.innerHTML = '<div class="switch-row__title">' + escapeHtml(r.title) + '</div>' +
          '<div class="switch-row__hint">' + escapeHtml(r.hint) + '</div>' +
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
      '<div class="switch-row__title">' + escapeHtml(t('settings.name.title')) + '</div>' +
      '<div class="switch-row__hint">' + escapeHtml(t('settings.name.hint')) + '</div>' +
      '<input class="prize-name" data-role="toName" maxlength="18" placeholder="' + escapeHtml(t('settings.name.placeholder')) + '" value="' + escapeHtml(state.toName) + '">';
    var nameInput = nameRow.querySelector('input');
    nameInput.addEventListener('input', function () {
      state.toName = M.cleanText(nameInput.value, 18);
      save();
      renderForWhom();
    });
    host.appendChild(nameRow);

    var eggBtn = document.createElement('button');
    eggBtn.className = 'btn btn--ghost btn--sm egg-open';
    eggBtn.id = 'btnEggs';
    eggBtn.innerHTML = '<span aria-hidden="true">🥚</span>' +
      '<span>' + escapeHtml(t('eggs.open')) + '</span>' +
      '<span class="egg-count" id="eggCount"></span>';
    eggBtn.addEventListener('click', function () {
      Sound.play('tap');
      openSheet('sheetEggs', { render: renderEggs });
    });
    host.appendChild(eggBtn);
    refreshEggBadge();

    var about = document.createElement('p');
    about.className = 'sheet__hint';
    about.style.paddingTop = 'calc(var(--u) * 4)';
    about.innerHTML = t('settings.about', {
      n: state.prizes.length,
      w: M.totalWeight(state.prizes).toFixed(1)
    });
    host.appendChild(about);
  }

  /* --------------------------------------------------------------- welcome */

  function renderWelcome() {
    var host = $('welcomeBody');
    host.innerHTML = '';
    var opts = [
      { value: 'bf', emoji: '💙', key: 'bf' },
      { value: 'gf', emoji: '💗', key: 'gf' },
      { value: 'both', emoji: '💞', key: 'both' }
    ];
    opts.forEach(function (o) {
      var card = document.createElement('button');
      card.className = 'mini-card welcome-card';
      card.innerHTML =
        '<div class="mini-card__emoji">' + o.emoji + '</div>' +
        '<div class="mini-card__body">' +
          '<div class="mini-card__title">' + escapeHtml(t('welcome.' + o.key + '.title')) + '</div>' +
          '<div class="mini-card__sub">' + escapeHtml(t('welcome.' + o.key + '.sub')) + '</div>' +
        '</div>' +
        '<div class="mini-card__arrow">›</div>';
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
    $('btnView3d').addEventListener('click', function () { setViewing3d(true); });
    $('btnExitView').addEventListener('click', function () { setViewing3d(false); });
    $('btnAgain').addEventListener('click', function () {
      hideReveal(function () { spin(); });
    });
    $('btnSharePrize').addEventListener('click', sharePrize);
    $('btnAccept').addEventListener('click', function () {
      Sound.play('pop');
      hideReveal(function () {
        renderRibbon();
        renderTags();
        fx.meme(t('toast.accepted'), { size: 24, color: '#7dffcb', dur: 1.3 });
      });
    });
    $('btnClaim').addEventListener('click', function () {
      var card = $('card');
      card.style.transition = 'transform .45s var(--ease-pop), opacity .45s';
      card.style.transform = 'rotateY(180deg) scale(.85)';
      card.style.opacity = '0.25';
      fx.meme(t('toast.lied'), { size: 26, color: '#ff5b6e', dur: 1.6, y: 46 });
      Sound.play('honk');
      setTimeout(function () {
        card.style.transition = '';
        card.style.transform = '';
        card.style.opacity = '';
        hideReveal(function () { toastInline(t('toast.claimed')); });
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

    /* Little pokes: the cabinet itself, and the marquee above it. */
    $('machine').addEventListener('click', function (e) {
      if (viewing3d || openSheets.length || $('reveal').classList.contains('is-open')) return;
      if (e.target && e.target.closest && e.target.closest('button')) return;
      eggTap('machine', 'boop', 7);
    });
    $('ribbon').addEventListener('click', function () {
      if (openSheets.length || $('reveal').classList.contains('is-open')) return;
      eggTap('ribbon', 'ribbon', 5);
    });

    /* A full dragged turn in 360° mode. Only movement while the finger is
       holding the cabinet counts, so the idle auto-spin cannot unlock it. */
    /* Two or more drags in the same direction add up to a full turn; the
       travel counter is reset when 3D view is entered (see setViewing3d). */
    window.addEventListener('pointerdown', function (e) {
      if (!viewing3d || hasEgg('orbit')) return;
      var S = window.LoveGachaScene;
      if (!S || typeof S.orbit !== 'function') return;
      if (!(e.target && e.target.id === 'scene3d')) return;
      var o = S.orbit();
      if (!o || !o.dragging) return;
      orbitDrag.active = true;
      orbitDrag.lastYaw = o.targetYaw;
    });
    window.addEventListener('pointermove', function () {
      if (!orbitDrag.active || !viewing3d || hasEgg('orbit')) return;
      var S = window.LoveGachaScene;
      if (!S || typeof S.orbit !== 'function') return;
      var o = S.orbit();
      if (!o || !o.dragging) return;
      orbitDrag.travel += Math.abs(o.targetYaw - orbitDrag.lastYaw);
      orbitDrag.lastYaw = o.targetYaw;
    });
    function endOrbitDrag() {
      if (!orbitDrag.active) return;
      orbitDrag.active = false;
      if (viewing3d && orbitDrag.travel >= Math.PI * 2 * 0.9) unlockEgg('orbit');
    }
    window.addEventListener('pointerup', endOrbitDrag);
    window.addEventListener('pointercancel', endOrbitDrag);

    $('btnPreset').addEventListener('click', function () {
      var order = ['daily', 'chaos', 'spoiled'];
      var idx = (order.indexOf(currentPreset) + 1) % order.length;
      currentPreset = order[idx];
      setPreset(currentPreset);
      toastInline(t('toast.preset', { name: t('presets.' + currentPreset) }));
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
      if (editorDirty) toastInline(t('editor.saved', { n: cleaned.length }));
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
      toastInline(t('history.cleared'));
    });

    $('btnResetAll').addEventListener('click', function () {
      var lang = state.lang;
      state = M.defaultState();
      state.lang = lang;
      save();
      applyState();
      closeSheet('sheetSettings');
      toastInline(t('settings.resetToast'));
    });

    $('btnMusic').addEventListener('click', function () {
      state.music = !state.music;
      Sound.setMusic(state.music);
      if (state.music) { Sound.resume(); Sound.startMusic(); musicStarted = true; } else { musicStarted = false; }
      save();
      renderSoundButtons();
      renderTags();
      Sound.play('tap');
    });
    $('btnSound').addEventListener('click', function () {
      state.sound = !state.sound;
      Sound.setSfx(state.sound);
      save();
      renderSoundButtons();
      renderTags();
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
      if (e.key === 'Escape') {
        if (viewing3d) { setViewing3d(false); return; }
        closeTopSheet();
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        if (viewing3d) return;
        if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
        if (!openSheets.length && !$('reveal').classList.contains('is-open')) { e.preventDefault(); spin(); }
      }
    });

    window.addEventListener('resize', function () { fitUnit(); if (fx) fx.resize(); });
    // A longer translation makes the cabinet yield a little more room.
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { fitUnit(); if (fx) fx.resize(); }, 120);
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { Sound.stopMusic(); musicStarted = false; }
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

  // Re-run the fitting pass once the real fonts are in place, and again whenever
  // the paint settles. Without this the machine is sized against fallback-font
  // metrics and ends up a few pixels too tall.
  function refitWhenSettled() {
    fitUnit();
    if ($('reveal').classList.contains('is-open')) placeStamp();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        fitUnit();
        if ($('reveal').classList.contains('is-open')) placeStamp();
      });
    }
    requestAnimationFrame(function () {
      fitUnit();
      if ($('reveal').classList.contains('is-open')) placeStamp();
    });
    setTimeout(function () {
      fitUnit();
      if ($('reveal').classList.contains('is-open')) placeStamp();
    }, 260);
  }

  /* ------------------------------------------------------------- 3D view */
  /* A focused "hold the machine and look at it" layer: the page chrome gives
     way so the cabinet can fill the screen. The chip in the corner enters it,
     the button at the bottom leaves it, and Escape works too. */
  var viewing3d = false;
  /* How far the player has twirled the cabinet while holding a drag, summed
     across drags within one visit to 3D view. One swipe is narrower than the
     screen, so a whole turn has to be allowed to add up over several. */
  var orbitDrag = { travel: 0, lastYaw: 0, active: false };

  function setViewing3d(on) {
    on = !!on;
    if (viewing3d === on) return true;
    if (on && (openSheets.length || $('reveal').classList.contains('is-open'))) return false;
    if (on && !(window.LoveGachaScene && window.LoveGachaScene.kind === 'webgl')) return false;
    viewing3d = on;
    if (on) orbitDrag.travel = 0;
    document.body.classList.toggle('is-viewing', on);
    var chip = $('btnView3d');
    if (chip) chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    var S = window.LoveGachaScene;
    if (S && S.setViewing) S.setViewing(on);
    if (on && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    Sound.play('tap');
    haptic(8);
    // The cabinet gains the whole stage, so re-fit once the dock is gone.
    fitUnit();
    if (fx) fx.resize();
    requestAnimationFrame(function () { fitUnit(); if (fx) fx.resize(); });
    setTimeout(function () { fitUnit(); if (fx) fx.resize(); }, 120);
    setTimeout(function () { fitUnit(); if (fx) fx.resize(); }, 320);
    return true;
  }

  function renderAll() {
    renderStatic();
    renderForWhom();
    renderDomeCaps();
    renderTags();
    renderRibbon();
    renderSoundButtons();
  }

  function applyState() {
    applyLang();
    renderAll();
    // Copy length changes between languages, so the stage must be re-measured.
    if (document.documentElement.style.getPropertyValue('--u')) setTimeout(fitUnit, 0);
    if (busy) $('btnSpinLabel').textContent = t('spin.spinning');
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

    state = (stored && stored.state) || M.sanitizeState(null);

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
    refitWhenSettled();

    // The 3D cabinet is a deferred ES module; when it (or its DOM fallback)
    // is ready the emoji list may need to be painted into the fallback dome.
    window.addEventListener('lovegacha:scene-ready', function () {
      applySkin();
      renderDomeCaps();
    });

    if (stored && stored.upgraded && stored.upgraded.changed) {
      save();
      setTimeout(function () { toastInline(t('toast.presetUpdated')); }, 900);
    } else if (stored && stored.upgraded && stored.upgraded.set) {
      // Keys were attached quietly, so the choice survives the next visit.
      save();
    }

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
        fx.toast({ icon: '💌', title: t('toast.received'), text: t('toast.receivedHint'), duration: 3600 });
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
    closeSheet: function (id) {
      // Called with no argument (tests, console, the odd stray handler) it
      // closes whatever is on top instead of silently doing nothing.
      if (id) return closeSheet(id);
      return closeTopSheet();
    },
    shareLink: shareLink,
    showReveal: showReveal,
    sharePrize: sharePrize,
    hideReveal: hideReveal,
    setViewing: setViewing3d,
    isViewing: function () { return viewing3d; },
    skin: currentSkin,
    setSkin: function (v) {
      if (M.SKINS.indexOf(v) < 0) return false;
      state.skin = v;
      save();
      applySkin();
      return true;
    },
    setLang: function (v) {
      state.lang = v;
      save();
      applyLang();
      renderAll();
      repaintOpenSheets();
      // The other language wraps differently, so the stack height changes.
      refitWhenSettled();
    },
    locale: currentLocale
  };
})();

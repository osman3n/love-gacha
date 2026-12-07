/*!
 * Love Gacha — effects layer: meme popups, emoji confetti, canvas particle
 * bursts, screen shake, flashes and fake iOS notifications.
 * Pure DOM + canvas, no dependencies. All funnels through `reduceMotion`.
 */
(function (root) {
  'use strict';

  var MEMES = [
    { text: '好耶！', emoji: '🎉', color: '#ffd166' },
    { text: 'OMG', emoji: '😱', color: '#ff8ac4' },
    { text: '冲冲冲', emoji: '🚀', color: '#7dffcb' },
    { text: '!!', emoji: '💥', color: '#ff5ec4' },
    { text: '可爱捏', emoji: '🥺', color: '#b784ff' },
    { text: '爱了爱了', emoji: '😍', color: '#ff9ad5' },
    { text: '啊啊啊', emoji: '🙀', color: '#ffd166' },
    { text: 'LUCKY!', emoji: '🍀', color: '#7dffcb' },
    { text: '得到！', emoji: '✨', color: '#5ed4ff' },
    { text: '啵啵', emoji: '😘', color: '#ff8ac4' },
    { text: '赢麻了', emoji: '🏆', color: '#ffd166' },
    { text: '嘿嘿', emoji: '😏', color: '#b784ff' },
    { text: '不可以色色', emoji: '🔞', color: '#ff5b6e' },
    { text: '啪！', emoji: '👋', color: '#ffd166' },
    { text: '汪汪', emoji: '🐶', color: '#ff9ad5' },
    { text: '喵', emoji: '🐱', color: '#7dffcb' },
    { text: 'WC', emoji: '🚽', color: '#5ed4ff' },
    { text: '666', emoji: '🤙', color: '#ffd166' }
  ];

  var TIER_MEMES = {
    mythic: [
      { text: '神话降临', emoji: '👑', color: '#ffd166' },
      { text: '天选之人', emoji: '🌟', color: '#ff5ec4' },
      { text: '这不科学', emoji: '🧪', color: '#7dffcb' },
      { text: '欧皇！', emoji: '🍀', color: '#ffd166' }
    ],
    legendary: [
      { text: '传说级！', emoji: '🔥', color: '#ff7a1a' },
      { text: '血赚', emoji: '💰', color: '#ffd166' },
      { text: '起飞', emoji: '🚀', color: '#ff8ac4' }
    ],
    epic: [
      { text: '史诗！', emoji: '💜', color: '#b784ff' },
      { text: '牛啊', emoji: '🐮', color: '#5ed4ff' },
      { text: '好家伙', emoji: '😳', color: '#b784ff' }
    ],
    rare: [
      { text: '稀有～', emoji: '💙', color: '#5ed4ff' },
      { text: '还不错', emoji: '😌', color: '#7dffcb' }
    ],
    common: [
      { text: '普通', emoji: '😐', color: '#b9a9cf' },
      { text: '下次一定', emoji: '🙃', color: '#b9a9cf' },
      { text: '重在参与', emoji: '🤝', color: '#efe4fb' }
    ]
  };

  var CONFETTI_TIER = {
    mythic: ['👑', '💎', '🌟', '✨', '💖', '🎆', '🦄', '🌈', '💫'],
    legendary: ['🔥', '⭐', '✨', '💛', '🏆', '🎇', '💫'],
    epic: ['💜', '🔮', '✨', '💫', '🎊', '🪄'],
    rare: ['💙', '✨', '🤍', '🫧', '❄️'],
    common: ['🤍', '✨', '🌙']
  };

  var CONFETTI_GENERIC = ['💖', '✨', '🎉', '💫', '🩷', '🫶', '😻', '🍬'];

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function rand(min, max) { return min + Math.random() * (max - min); }

  function Fx(opts) {
    this.layer = opts.layer;
    this.machine = opts.machine;
    this.screen = opts.screen;
    this.canvas = opts.canvas;
    this.reduceMotion = false;
    this.unit = 3.4;
    this.particles = [];
    this.raf = null;
    this.lastFrame = 0;
    this._rafLoop = this.tick.bind(this);
    this.resize();
  }

  Fx.prototype.resize = function () {
    if (!this.canvas) return;
    var dpr = Math.min(root.devicePixelRatio || 1, 2.5);
    var w = this.canvas.clientWidth || root.innerWidth;
    var h = this.canvas.clientHeight || root.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx2d = this.canvas.getContext('2d');
    if (this.ctx2d) this.ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w;
    this.h = h;
  };

  Fx.prototype.setReduceMotion = function (on) {
    this.reduceMotion = !!on;
  };

  /* ------------------------------------------------------------ dom memes */

  Fx.prototype.meme = function (text, opts) {
    opts = opts || {};
    if (this.reduceMotion && !opts.force) return;
    var el = document.createElement('div');
    el.className = 'meme meme--' + (opts.style || 'pop');
    el.style.left = (opts.x == null ? rand(18, 82) : opts.x) + '%';
    el.style.top = (opts.y == null ? rand(20, 70) : opts.y) + '%';
    el.style.color = opts.color || '#fff';
    el.style.fontSize = 'calc(var(--u) * ' + (opts.size || rand(22, 34)).toFixed(1) + ')';
    if (opts.rotate) el.style.rotate = opts.rotate + 'deg';
    if (opts.dur) el.style.setProperty('--dur', opts.dur + 's');
    if (opts.emoji) {
      var span = document.createElement('span');
      span.className = 'meme__emoji';
      span.textContent = opts.emoji + (text ? ' ' + text : '');
      el.appendChild(span);
    } else {
      el.textContent = text;
    }
    this.layer.appendChild(el);
    var life = (opts.dur || 1.5) * 1000 + 140;
    setTimeout(function () { el.remove(); }, life);
    return el;
  };

  Fx.prototype.randomMeme = function (opts) {
    var m = pick(MEMES);
    return this.meme(m.text, Object.assign({ emoji: m.emoji, color: m.color }, opts));
  };

  Fx.prototype.tierMeme = function (tier, opts) {
    var m = pick(TIER_MEMES[tier] || TIER_MEMES.common);
    return this.meme(m.text, Object.assign({ emoji: m.emoji, color: m.color, size: rand(30, 38) }, opts));
  };

  Fx.prototype.memeBurst = function (count, opts) {
    var self = this;
    count = count || 4;
    for (var i = 0; i < count; i++) {
      setTimeout(function () { self.randomMeme(opts); }, i * rand(90, 190));
    }
  };

  /* ------------------------------------------------------------- confetti */

  Fx.prototype.confetti = function (count, tier, opts) {
    opts = opts || {};
    if (this.reduceMotion && !opts.force) return;
    var set = CONFETTI_TIER[tier] || CONFETTI_GENERIC;
    count = Math.round(count || 26);
    for (var i = 0; i < count; i++) {
      var el = document.createElement('div');
      el.className = 'confetti';
      el.textContent = Math.random() < 0.55 ? pick(set) : pick(CONFETTI_GENERIC);
      el.style.left = rand(0, 100) + '%';
      el.style.setProperty('--size', rand(14, 30).toFixed(1));
      el.style.setProperty('--dur', rand(1.9, 3.6).toFixed(2) + 's');
      el.style.setProperty('--delay', rand(0, 0.8).toFixed(2) + 's');
      el.style.setProperty('--spin', Math.round(rand(-720, 720)) + 'deg');
      this.layer.appendChild(el);
      var life = 4600;
      setTimeout(function () { el.remove(); }, life);
    }
  };

  Fx.prototype.rain = function (count, emoji) {
    if (this.reduceMotion) return;
    for (var i = 0; i < (count || 14); i++) {
      var el = document.createElement('div');
      el.className = 'confetti';
      el.textContent = emoji || pick(CONFETTI_GENERIC);
      el.style.left = rand(0, 100) + '%';
      el.style.setProperty('--size', rand(16, 30).toFixed(1));
      el.style.setProperty('--dur', rand(2.4, 4.4).toFixed(2) + 's');
      el.style.setProperty('--delay', rand(0, 1.4).toFixed(2) + 's');
      el.style.setProperty('--spin', Math.round(rand(-180, 180)) + 'deg');
      this.layer.appendChild(el);
      setTimeout(function () { el.remove(); }, 6200);
    }
  };

  Fx.prototype.floatEmoji = function (emoji) {
    if (this.reduceMotion) return;
    this.meme('', {
      emoji: emoji,
      style: 'float',
      x: rand(10, 90),
      y: rand(55, 88),
      size: rand(24, 40),
      dur: rand(3.2, 5),
      color: '#fff'
    });
  };

  Fx.prototype.emojiRing = function (emoji, count) {
    if (this.reduceMotion) return;
    var n = count || 8;
    for (var i = 0; i < n; i++) {
      var angle = (i / n) * Math.PI * 2;
      var el = document.createElement('div');
      el.className = 'meme meme--pop';
      el.textContent = emoji || '✨';
      el.style.color = '#fff';
      el.style.fontSize = 'calc(var(--u) * ' + rand(18, 26).toFixed(1) + ')';
      el.style.setProperty('--dur', '1.1s');
      el.style.left = '50%';
      el.style.top = '42%';
      this.layer.appendChild(el);
      var dx = Math.cos(angle) * rand(90, 140);
      var dy = Math.sin(angle) * rand(90, 140);
      el.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 0 },
          { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.25 },
          { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(1.3)', opacity: 0 }
        ],
        { duration: 1100, easing: 'cubic-bezier(.2,.9,.3,1)' }
      );
      setTimeout(function () { el.remove(); }, 1180);
    }
  };

  /* --------------------------------------------------------- canvas bursts */

  Fx.prototype.burst = function (opts) {
    opts = opts || {};
    if (this.reduceMotion && !opts.force) return;
    if (!this.ctx2d) this.resize();
    if (!this.ctx2d) return;
    var n = opts.count || 40;
    var palette = opts.colors || ['#ff5ec4', '#ffd166', '#7dffcb', '#5ed4ff', '#b784ff', '#fff'];
    var cx = opts.x == null ? this.w / 2 : opts.x;
    var cy = opts.y == null ? this.h * 0.42 : opts.y;
    for (var i = 0; i < n; i++) {
      var angle = rand(0, Math.PI * 2);
      var speed = rand(2.2, 9.5) * (opts.power || 1);
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - rand(0, 2),
        life: 1,
        decay: rand(0.008, 0.02),
        size: rand(2.5, 7.5),
        color: pick(palette),
        shape: Math.random() < 0.32 ? 'heart' : (Math.random() < 0.4 ? 'star' : 'dot'),
        spin: rand(-6, 6),
        rot: rand(0, Math.PI)
      });
    }
    if (this.particles.length > 700) this.particles.splice(0, this.particles.length - 700);
    this.start();
  };

  Fx.prototype.start = function () {
    if (this.raf) return;
    this.lastFrame = 0;
    this.raf = root.requestAnimationFrame(this._rafLoop);
  };

  Fx.prototype.tick = function (ts) {
    var ctx = this.ctx2d;
    if (!ctx) { this.raf = null; return; }
    var dt = this.lastFrame ? Math.min(48, ts - this.lastFrame) : 16;
    this.lastFrame = ts;
    var k = dt / 16.667;
    ctx.clearRect(0, 0, this.w, this.h);
    var alive = 0;
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (p.life <= 0) continue;
      alive++;
      p.vy += 0.14 * k;
      p.vx *= 0.992;
      p.vy *= 0.994;
      p.x += p.vx * k;
      p.y += p.vy * k;
      p.rot += p.spin * 0.02 * k;
      p.life -= p.decay * k;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'heart') {
        var s = p.size;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.3);
        ctx.bezierCurveTo(s, -s * 0.6, s * 1.2, s * 0.9, 0, s * 1.6);
        ctx.bezierCurveTo(-s * 1.2, s * 0.9, -s, -s * 0.6, 0, s * 0.3);
        ctx.fill();
      } else if (p.shape === 'star') {
        ctx.beginPath();
        for (var s2 = 0; s2 < 10; s2++) {
          var r = s2 % 2 === 0 ? p.size : p.size * 0.44;
          var a = (s2 / 10) * Math.PI * 2 - Math.PI / 2;
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    this.particles = this.particles.filter(function (p) { return p.life > 0 && p.y < this.h + 60; }, this);
    if (alive > 0) {
      this.raf = root.requestAnimationFrame(this._rafLoop);
    } else {
      ctx.clearRect(0, 0, this.w, this.h);
      this.raf = null;
    }
  };

  /* -------------------------------------------------------- screen level fx */

  Fx.prototype.shake = function (target) {
    if (this.reduceMotion) return;
    var el = target || this.screen;
    if (!el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    setTimeout(function () { el.classList.remove('shake'); }, 600);
  };

  Fx.prototype.flash = function (target) {
    if (this.reduceMotion) return;
    var el = target || this.screen;
    if (!el) return;
    el.classList.remove('screen--flash');
    void el.offsetWidth;
    el.classList.add('screen--flash');
    setTimeout(function () { el.classList.remove('screen--flash'); }, 600);
  };

  Fx.prototype.toast = function (opts) {
    var host = document.getElementById('toastHost');
    if (!host) return;
    var el = document.createElement('div');
    el.className = 'toast';
    var icon = document.createElement('div');
    icon.className = 'toast__icon';
    icon.textContent = opts.icon || '💌';
    var body = document.createElement('div');
    body.className = 'toast__body';
    var title = document.createElement('p');
    title.className = 'toast__title';
    title.textContent = opts.title || 'TA';
    var text = document.createElement('p');
    text.className = 'toast__text';
    text.textContent = opts.text || '';
    var time = document.createElement('div');
    time.className = 'toast__time';
    time.textContent = 'now';
    body.appendChild(title);
    body.appendChild(text);
    el.appendChild(icon);
    el.appendChild(body);
    el.appendChild(time);
    host.appendChild(el);
    setTimeout(function () { el.classList.add('is-in'); }, 40);
    setTimeout(function () {
      el.classList.remove('is-in');
      el.classList.add('is-out');
    }, opts.duration || 3000);
    setTimeout(function () { el.remove(); }, (opts.duration || 3000) + 700);
  };

  Fx.prototype.reset = function () {
    if (this.raf) {
      root.cancelAnimationFrame(this.raf);
      this.raf = null;
    }
    this.particles = [];
    if (this.ctx2d) this.ctx2d.clearRect(0, 0, this.w, this.h);
    if (this.layer) {
      Array.prototype.slice.call(this.layer.children).forEach(function (el) {
        if (!el.classList.contains('meme-layer')) el.remove();
      });
    }
  };

  root.LoveGachaFx = {
    create: function (opts) { return new Fx(opts); },
    MEMES: MEMES,
    TIER_MEMES: TIER_MEMES,
    pick: pick
  };
})(window);

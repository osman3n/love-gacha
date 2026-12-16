/* Verifies the 3D draw film beat by beat, then the focused 3D view mode. */
process.env.PORT = process.env.PORT || '8941';
const { serve, launchChrome, CDP, openPage, evaluate, closeChrome, sleep } = await import('./harness.mjs');

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9398);
const cdp = await CDP.connect(wsUrl);

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail) : '')); }
}
async function waitFor(page, expr, tries = 80, ms = 150) {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(page, expr)) return true; } catch (e) { /* keep polling */ }
    await sleep(ms);
  }
  return false;
}

try {
  const page = await openPage(cdp, url + '/index.html', { width: 430, height: 932, scale: 2 });
  check('app boots', await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object" && typeof window.LoveGachaScene.coin === "function"'));
  await evaluate(page, `(function(){ return new Promise(function (res) { setTimeout(function () { window.__loveGacha.closeSheet(); window.__loveGacha.setLang('zh'); res(true); }, 900); }); })()`);
  await sleep(1200);

  const base = JSON.parse(await evaluate(page, `JSON.stringify({
    kind: window.LoveGachaScene.kind,
    active: window.LoveGachaScene.active,
    fallbackClass: document.body.classList.contains('no-webgl'),
    cw: document.getElementById('scene3d').width,
    ch: document.getElementById('scene3d').height,
    bw: document.getElementById('scene3d').getBoundingClientRect().width,
    bh: document.getElementById('scene3d').getBoundingClientRect().height
  })`));
  check('a WebGL scene is running', base.kind === 'webgl' && base.active === true && base.fallbackClass === false, base);
  check('the canvas has a real backing store', base.cw >= 400 && base.ch >= 400, base);
  check('the canvas follows the CSS box', Math.abs(base.cw - base.bw * 2) <= 4 && Math.abs(base.ch - base.bh * 2) <= 4, base);

  const f1 = JSON.parse(JSON.stringify(await evaluate(page, 'window.LoveGachaScene.snapshot()')));
  await sleep(1100);
  const f2 = JSON.parse(JSON.stringify(await evaluate(page, 'window.LoveGachaScene.snapshot()')));
  check('the canvas is actually painted', f1.opaque > 200 && f1.sum > 10000 && !f1.err, f1);
  check('the idle scene is alive', f1.hash !== f2.hash, { a: f1.hash, b: f2.hash });

  /* Sample the whole draw inside the page: the charge beat lasts 0.3s and
     CDP round-trips are slower than that, so a timer in the page is the
     only reliable way to watch every beat and its visual state. */
  await evaluate(page, `(function(){
    window.__lgLog = [];
    var m = document.getElementById('machine');
    window.__lgTick = function () {
      var S = window.LoveGachaScene;
      var info = S.phaseInfo();
      var snap = S.snapshot();
      window.__lgLog.push({
        phase: S.phase(), data: m.dataset.phase,
        charged: m.classList.contains('is-charged'),
        spinning: m.classList.contains('is-spinning'),
        caption: document.getElementById('heroSub').textContent,
        tier: info.tier, exposure: info.exposure, sparks: info.liveSparks + info.liveHearts,
        camKick: info.camKick, hash: snap.hash, opaque: snap.opaque, sum: snap.sum
      });
    };
    window.__lgTimer = setInterval(function () { try { window.__lgTick(); } catch (e) {} }, 80);
    return true;
  })()`);

  await evaluate(page, 'window.__loveGacha.spin()');
  check('a real draw reaches the reveal', await waitFor(page, `document.getElementById('reveal').classList.contains('is-open')`, 140, 120));
  await sleep(350);
  const log = JSON.parse(await evaluate(page, `(function(){
    clearInterval(window.__lgTimer);
    return JSON.stringify(window.__lgLog);
  })()`));
  const get = (name) => log.filter((e) => e.data === name);
  const coinS = get('coin'), chargeS = get('charge'), spinS = get('spin'), ejectS = get('eject'), openS = get('open');
  const COIN = /\u6295\u5e63/, TURN = /\u8f49\u7dca/, DROP = /\u8dcc\u51fa/, OPEN = /\u958b\u86cb/;

  check('the draw opens with a coin', coinS.length > 0, coinS.length);
  check('the coin beat has its own caption', coinS.some((e) => COIN.test(e.caption)), coinS.map((e) => e.caption));
  check('the cabinet charges before it spins', chargeS.length > 0, chargeS.length);
  check('charging: is-charged on, is-spinning off', chargeS.length > 0 && chargeS.every((e) => e.charged === true && e.spinning === false), chargeS.map((e) => [e.charged, e.spinning]));
  check('the charge beat narrates the turning', chargeS.some((e) => TURN.test(e.caption)), chargeS.map((e) => e.caption));
  check('the cabinet switches to is-spinning', spinS.length >= 3, spinS.length);
  check('spinning: is-spinning on, is-charged off', spinS.length > 0 && spinS.every((e) => e.spinning === true && e.charged === false), spinS.map((e) => [e.charged, e.spinning]));
  const spinHashes = new Set(spinS.map((e) => e.hash));
  check('the scene keeps moving while spinning', spinHashes.size >= 2 && spinS.every((e) => e.opaque > 200), { hashes: spinHashes.size, frames: spinS.length });
  check('the spin frame differs from idle', spinS.some((e) => e.hash !== f1.hash), { idle: f1.hash, spin: [...spinHashes].slice(0, 2) });
  check('the capsule drops out of the shell', ejectS.length > 0, ejectS.length);
  check('the ejection has its own caption', ejectS.some((e) => DROP.test(e.caption)), ejectS.map((e) => e.caption));
  check('spinning stops when the capsule is out', ejectS.length > 0 && ejectS.every((e) => !e.spinning), ejectS.map((e) => e.spinning));
  check('the capsule opens', openS.length > 0, openS.length);
  const maxExp = Math.max.apply(null, openS.map((e) => e.exposure));
  const maxSparks = Math.max.apply(null, openS.map((e) => e.sparks));
  const maxKick = Math.max.apply(null, openS.map((e) => e.camKick));
  check('the opening flashes brighter than idle', maxExp > 1.06, { maxExp });
  check('the opening emits particles', maxSparks > 0, { maxSparks });
  const openTier = openS.length ? openS[0].tier : '';
  check('the opening nudges the camera on a special tier only', openTier === 'common' || maxKick > 0, { maxKick, tier: openTier });
  check('the opening has its own caption', openS.length > 0 && OPEN.test(openS[0].caption), openS.slice(0, 2).map((e) => e.caption));
  const openHashes = new Set(openS.map((e) => e.hash));
  check('the opening frame differs from idle and spin', [...openHashes].some((h) => h !== f1.hash && !spinHashes.has(h)), { open: [...openHashes].slice(0, 2), idle: f1.hash });
  const order = ['coin', 'charge', 'spin', 'eject', 'open', 'idle'];
  const seq = log.map((e) => e.data).filter((p, i, a) => p && order.indexOf(p) >= 0 && a[i - 1] !== p);
  check('the draw runs coin, charge, spin, eject, open, idle', order.every((p, i) => seq[i] === p), seq);
  check('the draw ends with the cabinet idle', seq[seq.length - 1] === 'idle', seq);
  check('no console errors during play and spin', page.errors.length === 0, page.errors.slice(0, 3));
  await evaluate(page, 'window.__loveGacha.hideReveal()');

  /* ------------------------------------------------------- 3D view mode */
  await sleep(500);
  const beforeView = JSON.parse(await evaluate(page, `JSON.stringify({
    w: document.getElementById('scene3d').getBoundingClientRect().width,
    h: document.getElementById('scene3d').getBoundingClientRect().height
  })`));
  await evaluate(page, `document.getElementById('btnView3d').click()`);
  await sleep(500);
  const view = JSON.parse(await evaluate(page, `JSON.stringify({
    viewing: document.body.classList.contains('is-viewing'),
    pressed: document.getElementById('btnView3d').getAttribute('aria-pressed'),
    dock: getComputedStyle(document.querySelector('.dock')).display,
    topbar: getComputedStyle(document.querySelector('.topbar')).display,
    title: getComputedStyle(document.getElementById('heroTitle')).display,
    exit: getComputedStyle(document.getElementById('btnExitView')).display,
    exitTxt: document.getElementById('btnExitViewLabel').textContent,
    exitBox: (function () { var r = document.getElementById('btnExitView').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; })(),
    chip: getComputedStyle(document.getElementById('btnView3d')).visibility,
    canvas: (function () { var r = document.getElementById('scene3d').getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top, bottom: r.bottom }; })(),
    vw: innerWidth, vh: innerHeight,
    sceneViewing: window.__loveGacha.isViewing()
  })`));
  check('the 3D chip enters the focused view', view.viewing === true && view.sceneViewing === true && view.pressed === 'true', view);
  check('view mode hides the page chrome', view.dock === 'none' && view.topbar === 'none' && view.title === 'none', view);
  check('view mode shows the exit button', view.exit !== 'none' && view.exitBox.w > 80 && view.exitBox.h >= 44, view.exitBox);
  check('the exit button is fully on screen', view.exitBox.x >= 0 && view.exitBox.right <= view.vw && view.exitBox.bottom <= view.vh, view.exitBox);
  check('the cabinet grows to fill the stage', view.canvas.w > beforeView.w && view.canvas.h > beforeView.h, { before: beforeView, after: view.canvas });
  check('the corner chip is hidden while viewing', view.chip === 'hidden', view);

  await evaluate(page, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await sleep(450);
  const afterEsc = JSON.parse(await evaluate(page, `JSON.stringify({ viewing: document.body.classList.contains('is-viewing'), pressed: document.getElementById('btnView3d').getAttribute('aria-pressed'), dock: getComputedStyle(document.querySelector('.dock')).display })`));
  check('Escape leaves the 3D view', afterEsc.viewing === false && afterEsc.pressed === 'false' && afterEsc.dock !== 'none', afterEsc);

  await evaluate(page, `window.__loveGacha.setLang('en')`);
  await sleep(600);
  await evaluate(page, `document.getElementById('btnView3d').click()`);
  await sleep(500);
  const enView = JSON.parse(await evaluate(page, `JSON.stringify({ label: document.getElementById('btnExitViewLabel').textContent, open: document.getElementById('btnView3dLabel').textContent, hasHan: /[\\u4e00-\\u9fff]/.test(document.getElementById('btnExitViewLabel').textContent) })`));
  check('the 3D view speaks English too', enView.label === '✕ Exit 3D' && enView.hasHan === false, enView);
  await evaluate(page, `window.__loveGacha.setViewing(false)`);
  await sleep(300);
  check('no console errors through the view-mode checks', page.errors.length === 0, page.errors.slice(0, 3));

  /* ------------------------------------------------- second phone width */
  const page2 = await openPage(cdp, url + '/index.html', { width: 375, height: 667, scale: 2 });
  await waitFor(page2, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"');
  await evaluate(page2, `(function(){ window.__loveGacha.closeSheet(); window.__loveGacha.setLang('zh'); return true; })()`);
  await sleep(1000);
  const small = JSON.parse(await evaluate(page2, `JSON.stringify({
    cw: document.getElementById('scene3d').width, ch: document.getElementById('scene3d').height,
    kind: window.LoveGachaScene.kind,
    overflow: document.querySelector('.stage').scrollHeight - document.querySelector('.stage').clientHeight,
    caption: (function(){ var r = document.getElementById('heroSub').getBoundingClientRect(); var s = document.querySelector('.stage').getBoundingClientRect(); return r.top >= s.top - 1 && r.bottom <= s.bottom + 1; })()
  })`));
  check('375x667 still renders the 3D cabinet', small.kind === 'webgl' && small.cw >= 300 && small.ch >= 300, small);
  check('375x667 keeps the caption in view', small.caption === true && small.overflow <= 1, small);
  await evaluate(page2, `document.getElementById('btnView3d').click()`);
  await sleep(500);
  const smallView = JSON.parse(await evaluate(page2, `JSON.stringify({
    viewing: document.body.classList.contains('is-viewing'),
    exit: (function () { var r = document.getElementById('btnExitView').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; })(),
    vw: innerWidth, vh: innerHeight
  })`));
  check('the exit control stays on screen at 375x667', smallView.viewing === true && smallView.exit.x >= 0 && smallView.exit.right <= smallView.vw && smallView.exit.bottom <= smallView.vh && smallView.exit.h >= 44, smallView);
  check('no console errors on the second size', page2.errors.length === 0, page2.errors.slice(0, 3));

  /* reduced motion: still a 3D still frame */
  const rm = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });
  await rm.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await rm.send('Page.reload', { ignoreCache: true });
  await sleep(1800);
  await waitFor(rm, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"');
  const rmInfo = JSON.parse(await evaluate(rm, `JSON.stringify({
    reduced: document.body.classList.contains('reduce-motion'),
    kind: window.LoveGachaScene.kind,
    cw: document.getElementById('scene3d').width
  })`));
  check('reduced motion keeps the WebGL cabinet alive', rmInfo.reduced === true && rmInfo.kind === 'webgl' && rmInfo.cw > 0, rmInfo);

  /* DOM fallback: no WebGL at all */
  const fb = await openPage(cdp, 'about:blank', { width: 393, height: 852, scale: 2 });
  await fb.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(function(){
      var orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type) {
        if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
        return orig.apply(this, arguments);
      };
    })();`
  });
  await fb.send('Page.navigate', { url: url + '/index.html' });
  await sleep(1600);
  const fbBoot = await waitFor(fb, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"');
  await evaluate(fb, `(function(){ window.__loveGacha.closeSheet(); window.__loveGacha.setLang('zh'); return true; })()`);
  await sleep(600);
  const fbInfo = JSON.parse(await evaluate(fb, `JSON.stringify({
    kind: window.LoveGachaScene.kind,
    noWebgl: document.body.classList.contains('no-webgl'),
    caps: document.querySelectorAll('#domeCaps span').length,
    slot: !!document.getElementById('slotText'),
    capsuleVisible: (function(){ var r = document.querySelector('#machineFallback').getBoundingClientRect(); return r.width > 50 && r.height > 50; })(),
    canvasHidden: getComputedStyle(document.getElementById('scene3d')).display === 'none',
    viewChipHidden: getComputedStyle(document.getElementById('btnView3d')).display === 'none'
  })`));
  check('without WebGL the app boots into the DOM cabinet', fbBoot === true && fbInfo.kind === 'dom' && fbInfo.noWebgl === true, fbInfo);
  check('the DOM cabinet shows the prizes and slot', fbInfo.caps >= 8 && fbInfo.slot && fbInfo.capsuleVisible, fbInfo);
  check('the dead canvas and the 3D chip are hidden in fallback', fbInfo.canvasHidden === true && fbInfo.viewChipHidden === true, fbInfo);
  await evaluate(fb, `window.__loveGacha.spin()`);
  check('a draw still works in the DOM fallback', await waitFor(fb, `document.getElementById('reveal').classList.contains('is-open')`, 60, 150));
  check('no console errors in the fallback', fb.errors.length === 0, fb.errors.slice(0, 3));

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exitCode = 1;
} catch (err) {
  console.error('ERR', err && err.stack || err);
  process.exitCode = 1;
} finally {
  await closeChrome(proc);
  server.close();
}

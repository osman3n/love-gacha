/* Verifies the real WebGL cabinet: paints, animates, reacts to the spin,
   fits every phone column, respects reduced motion and degrades to DOM. */
process.env.PORT = process.env.PORT || '8932';
const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } = await import('./harness.mjs');

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9393);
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
const THUMB = `window.LoveGachaScene.snapshot()`;
const thumb = (page) => evaluate(page, THUMB);

try {
  /* ---------------------------------------------------------------- main page */
  const page = await openPage(cdp, url + '/index.html', { width: 430, height: 932, scale: 2 });
  check('app boots', await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"'));
  await evaluate(page, `(function(){ window.__loveGacha.closeSheet(); window.__loveGacha.setLang('zh'); return true; })()`);
  await sleep(1200);

  const base = JSON.parse(await evaluate(page, `JSON.stringify({
    kind: window.LoveGachaScene.kind,
    active: window.LoveGachaScene.active,
    fallbackClass: document.body.classList.contains('no-webgl'),
    cw: document.getElementById('scene3d').width,
    ch: document.getElementById('scene3d').height,
    bw: document.getElementById('scene3d').getBoundingClientRect().width,
    bh: document.getElementById('scene3d').getBoundingClientRect().height,
    visible: getComputedStyle(document.getElementById('scene3d')).display
  })`));
  check('a WebGL scene is running', base.kind === 'webgl' && base.active === true && base.fallbackClass === false, base);
  check('the canvas has a real backing store', base.cw >= 400 && base.ch >= 400, base);
  check('the canvas follows the CSS box', Math.abs(base.cw - base.bw * 2) <= 4 && Math.abs(base.ch - base.bh * 2) <= 4, base);

  const f1 = await thumb(page);
  await sleep(600);
  const f2 = await thumb(page);
  check('the canvas is actually painted', f1.opaque > 200 && f1.sum > 10000 && !f1.err, f1);
  check('the idle scene is alive (frames change)', f1.hash !== f2.hash, { a: f1.hash, b: f2.hash });

  /* spin choreography: charged → spinning → reveal */
  await evaluate(page, `window.__loveGacha.spin()`);
  await sleep(420);
  const charged = await evaluate(page, `JSON.stringify({ charged: document.getElementById('machine').classList.contains('is-charged'), spinning: document.getElementById('machine').classList.contains('is-spinning') })`);
  check('charging adds is-charged to the cabinet', JSON.parse(charged).charged === true, charged);
  const f3 = await thumb(page);
  await sleep(1000);
  const spinning = await evaluate(page, `JSON.stringify({ charged: document.getElementById('machine').classList.contains('is-charged'), spinning: document.getElementById('machine').classList.contains('is-spinning') })`);
  check('the cabinet switches to is-spinning', JSON.parse(spinning).spinning === true && JSON.parse(spinning).charged === false, spinning);
  const f4 = await thumb(page);
  const f5 = await thumb(page);
  check('the scene keeps moving while spinning', f4.hash !== f5.hash && f4.opaque > 200, { f4: f4.hash, f5: f5.hash, o: f4.opaque });
  check('the spin frame differs from idle', f4.hash !== f1.hash, { idle: f1.hash, spin: f4.hash });

  check('a real draw reaches the reveal', await waitFor(page, `document.getElementById('reveal').classList.contains('is-open')`, 60, 150));
  check('no console errors during play and spin', page.errors.length === 0, page.errors.slice(0, 3));
  await evaluate(page, `window.__loveGacha.hideReveal()`);

  /* second phone width: scene refits rather than clips */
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
  check('375×667 still renders the 3D cabinet', small.kind === 'webgl' && small.cw >= 300 && small.ch >= 300, small);
  check('375×667 keeps the caption in view', small.caption === true && small.overflow <= 1, small);
  check('no console errors on the second size', page2.errors.length === 0, page2.errors.slice(0, 3));

  /* reduced motion: still a 3D still frame, no infinite CSS animation required */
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
    dial: !!document.getElementById('dial'),
    chute: !!document.getElementById('chuteBall'),
    capsuleVisible: (function(){ var r = document.querySelector('#machineFallback').getBoundingClientRect(); return r.width > 50 && r.height > 50; })(),
    canvasHidden: getComputedStyle(document.getElementById('scene3d')).display === 'none'
  })`));
  check('without WebGL the app boots into the DOM cabinet', fbBoot === true && fbInfo.kind === 'dom' && fbInfo.noWebgl === true, fbInfo);
  check('the DOM cabinet shows the prizes and slot', fbInfo.caps >= 8 && fbInfo.slot && fbInfo.dial && fbInfo.chute && fbInfo.capsuleVisible, fbInfo);
  check('the dead canvas is hidden in fallback', fbInfo.canvasHidden === true, fbInfo);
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

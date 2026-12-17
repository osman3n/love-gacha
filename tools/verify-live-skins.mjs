/* Checks the deployed build: skins in the real settings sheet and the 360 degree view. */
const path = await import('node:path');
const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } = await import('./harness.mjs');

const LIVE = 'https://osman3n.github.io/love-gacha/';
const OUT = path.join(import.meta.dirname, '..', '.tmp', 'shots');
process.env.PORT = process.env.PORT || '8943';

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9402);
const cdp = await CDP.connect(wsUrl);
let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? ' - ' + JSON.stringify(detail) : '')); }
}
const J = (v) => JSON.parse(JSON.stringify(v));
async function waitFor(page, expr, tries = 100, ms = 150) {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(page, expr)) return true; } catch (e) { /* keep polling */ }
    await sleep(ms);
  }
  return false;
}
async function drag(page, from, to, steps = 10) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from[0], y: from[1], buttons: 0 });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from[0], y: from[1], button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= steps; i++) {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', button: 'left', buttons: 1, x: Math.round(from[0] + (to[0] - from[0]) * i / steps), y: Math.round(from[1] + (to[1] - from[1]) * i / steps) });
    await sleep(16);
  }
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to[0], y: to[1], button: 'left', buttons: 0, clickCount: 1 });
}

try {
  const page = await openPage(cdp, LIVE, { width: 430, height: 932, scale: 2 });
  check('live app and 3D scene boot', await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"'));
  await evaluate(page, 'try { localStorage.clear(); } catch (e) {}');
  await page.send('Page.reload', { ignoreCache: true });
  check('reloaded live app and scene boot', await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"'));
  check('live scene is WebGL', await waitFor(page, 'window.LoveGachaScene.kind === "webgl" && window.LoveGachaScene.active === true'));
  await evaluate(page, `new Promise(function (res) { setTimeout(function () { window.__loveGacha.closeSheet(); window.__loveGacha.setLang('zh'); res(true); }, 900); })`);
  await sleep(1200);

  const boot = J(await evaluate(page, '({ attr: document.documentElement.getAttribute("data-skin"), theme: window.LoveGachaScene.theme(), themes: window.LoveGachaScene.themes(), toys: window.LoveGachaScene.backdropCount() })'));
  check('live boots in the sweet skin with nine themes', boot.attr === 'sweet' && boot.theme === 'sweet' && boot.themes.length === 9 && boot.toys >= 12, boot);

  await evaluate(page, 'document.getElementById("btnSettings").click()');
  await sleep(800);
  const chips = J(await evaluate(page, `(function(){
    var S = document.getElementById('sheetSettings');
    var pickers = S.querySelectorAll('.tier-picker');
    var picker = pickers[pickers.length - 1];
    return { head: picker.parentNode.querySelector('.switch-row__title').textContent, chips: Array.prototype.slice.call(picker.querySelectorAll('.tier-chip')).map(function (c) { return c.textContent; }) };
  })()`));
  check('live settings lists nine skin chips in Chinese', chips.chips.length === 9 && chips.chips.indexOf('貓貓 🐱') >= 0 && chips.chips.indexOf('🇭🇰 香港 HK') >= 0 && chips.chips.indexOf('🍜 宵夜') >= 0 && chips.head === '扭蛋機皮膚', chips);

  await evaluate(page, `(function(){ var ps = document.querySelectorAll('#sheetSettings .tier-picker'); var picker = ps[ps.length - 1]; picker.querySelectorAll('.tier-chip')[6].click(); return true; })()`);
  await sleep(700);
  const cat = J(await evaluate(page, '({ skin: window.__loveGacha.getState().skin, attr: document.documentElement.getAttribute("data-skin"), theme: window.LoveGachaScene.theme(), saved: JSON.parse(localStorage.getItem("loveGacha.state.v1") || "{}").skin, snap: window.LoveGachaScene.snapshot() })'));
  check('live chip switches the page and 3D theme to cat', cat.skin === 'cat' && cat.attr === 'cat' && cat.theme === 'cat' && cat.saved === 'cat' && cat.snap.opaque > 200, cat);
  await evaluate(page, 'window.__loveGacha.closeSheet()');
  await sleep(400);
  await screenshot(page, path.join(OUT, 'live-skin-cat.png'));

  await evaluate(page, `document.getElementById('btnSettings').click()`);
  await sleep(700);
  await evaluate(page, `(function(){ var ps = document.querySelectorAll('#sheetSettings .tier-picker'); var picker = ps[ps.length - 1]; picker.querySelectorAll('.tier-chip')[5].click(); return true; })()`);
  await sleep(700);
  await evaluate(page, 'window.__loveGacha.closeSheet()');
  await sleep(350);
  await screenshot(page, path.join(OUT, 'live-skin-programmer.png'));
  const prog = J(await evaluate(page, '({ skin: window.__loveGacha.getState().skin, theme: window.LoveGachaScene.theme() })'));
  check('live switches to the programmer skin', prog.skin === 'programmer' && prog.theme === 'programmer', prog);

  await evaluate(page, 'window.__loveGacha.setSkin("sweet")');
  await sleep(300);
  await evaluate(page, 'document.getElementById("btnView3d").click()');
  await sleep(900);
  const v0 = J(await evaluate(page, `(function(){ var S = window.LoveGachaScene; return { viewing: window.__loveGacha.isViewing(), hint: document.getElementById('viewHint').textContent, hintShown: getComputedStyle(document.getElementById('viewHint')).display !== 'none', orbit: S.orbit() }; })()`));
  check('live 3D view opens with the drag hint', v0.viewing && v0.hintShown && v0.hint.indexOf('360') >= 0, v0);
  const y0 = v0.orbit.targetYaw;
  await drag(page, [215, 470], [350, 470]);
  await sleep(150);
  const o1 = J(await evaluate(page, 'window.LoveGachaScene.orbit()'));
  check('live drag turns the cabinet', Math.abs(o1.targetYaw - y0) > 0.9, { before: y0, after: o1.targetYaw });
  await screenshot(page, path.join(OUT, 'live-view360.png'));
  await evaluate(page, 'document.getElementById("btnExitView").click()');
  await sleep(800);
  const exited = J(await evaluate(page, '({ viewing: window.__loveGacha.isViewing(), hintShown: getComputedStyle(document.getElementById("viewHint")).display !== "none" })'));
  check('live exit returns to the play screen', !exited.viewing && !exited.hintShown, exited);

  const errs = (page.errors || []).slice(0, 3);
  check('no console errors on the live site', errs.length === 0, errs);
} catch (err) {
  fail++;
  console.log('  FAIL harness threw - ' + (err && err.stack || err));
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
try { cdp.close(); } catch (e) { /* noop */ }
server.close();
await closeChrome(proc);
process.exit(fail ? 1 : 0);

/* Verifies the cabinet skins, the settings picker and the 360 degree orbit view. */
process.env.PORT = process.env.PORT || '8942';
const path = await import('node:path');
const root = path.resolve(import.meta.dirname, '..');
const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } = await import('./harness.mjs');

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9399);
const cdp = await CDP.connect(wsUrl);

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? ' - ' + JSON.stringify(detail) : '')); }
}
const J = (v) => JSON.parse(JSON.stringify(v));

async function waitFor(page, expr, tries = 80, ms = 150) {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(page, expr)) return true; } catch (e) { /* keep polling */ }
    await sleep(ms);
  }
  return false;
}

async function drag(page, from, to, steps = 12) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from[0], y: from[1], buttons: 0 });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from[0], y: from[1], button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= steps; i++) {
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved', button: 'left', buttons: 1,
      x: Math.round(from[0] + (to[0] - from[0]) * i / steps),
      y: Math.round(from[1] + (to[1] - from[1]) * i / steps)
    });
    await sleep(16);
  }
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to[0], y: to[1], button: 'left', buttons: 0, clickCount: 1 });
}

const SKINS = ['sweet', 'boyfriend', 'christmas', 'halloween', 'bloody', 'programmer', 'cat', 'hk', 'noodle'];

try {
  const page = await openPage(cdp, url + '/index.html', { width: 430, height: 932, scale: 2 });
  check('app and scene boot', await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"'));
  /* Judge a first-time visitor: a reused Chrome profile keeps the previous
     run's skin in localStorage. */
  await evaluate(page, '(function () { try { localStorage.removeItem("loveGacha.state.v1"); } catch (e) {} return true; })()');
  await page.send('Page.reload', { ignoreCache: true });
  check('app and scene boot again after a clean save', await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"'));
  check('scene is WebGL', await waitFor(page, 'window.LoveGachaScene.kind === "webgl" && window.LoveGachaScene.active === true'));
  await evaluate(page, `new Promise(function (res) { setTimeout(function () { window.__loveGacha.closeSheet(); window.__loveGacha.setLang('zh'); res(true); }, 900); })`);
  await sleep(1200);

  const themes = J(await evaluate(page, 'window.LoveGachaScene.themes()'));
  check('nine themes are exposed', themes.length === 9 && SKINS.every((s) => themes.indexOf(s) >= 0), themes);
  const toys = J(await evaluate(page, 'window.LoveGachaScene.backdropCount()'));
  check('backdrop toys are in the scene', toys >= 12, toys);
  const boot = J(await evaluate(page, '({ skin: window.__loveGacha.skin(), attr: document.documentElement.getAttribute("data-skin"), theme: window.LoveGachaScene.theme() })'));
  check('boot uses the sweet skin', boot.skin === 'sweet' && boot.attr === 'sweet' && boot.theme === 'sweet', boot);

  /* open settings through the real button and inspect the skin row */
  await evaluate(page, 'document.getElementById("btnSettings").click()');
  await sleep(700);
  const rowInfo = J(await evaluate(page, `(function(){
    var sheet = document.getElementById('sheetSettings');
    var rows = Array.prototype.slice.call(sheet.querySelectorAll('.tier-picker'));
    var picker = rows[rows.length - 1];
    var chips = Array.prototype.slice.call(picker.querySelectorAll('.tier-chip')).map(function (c) { return c.textContent; });
    var head = picker.parentNode.querySelector('.switch-row__title');
    return { head: head ? head.textContent : '', chips: chips };
  })()`));
  check('settings shows the skin section in Chinese', rowInfo.head === '扭蛋機皮膚' && rowInfo.chips.length === 9, rowInfo);
  check('skin labels are Traditional Chinese', rowInfo.chips.indexOf('貓貓 🐱') >= 0 && rowInfo.chips.indexOf('IT 狗 🐶') >= 0 && rowInfo.chips.indexOf('🇭🇰 香港 HK') >= 0 && rowInfo.chips.indexOf('🍜 宵夜') >= 0, rowInfo.chips);
  await screenshot(page, path.join(root, '.tmp', 'shots', 'skin-settings-zh.png'));

  /* click each chip, check state + DOM + scene + pixels */
  const seenBodies = new Set();
  const seenHashes = new Set();
  for (const id of SKINS) {
    await evaluate(page, `(function(){
      var S = document.getElementById('sheetSettings');
      var pickers = S.querySelectorAll('.tier-picker');
      var picker = pickers[pickers.length - 1];
      var chips = picker.querySelectorAll('.tier-chip');
      chips[${SKINS.indexOf(id)}].click();
      return true;
    })()`);
    await sleep(520);
    const st = J(await evaluate(page, `(function(){
      var g = window.__loveGacha.getState();
      return {
        skin: g.skin,
        attr: document.documentElement.getAttribute('data-skin'),
        theme: window.LoveGachaScene.theme(),
        saved: JSON.parse(localStorage.getItem('loveGacha.state.v1') || '{}').skin,
        snap: window.LoveGachaScene.snapshot(),
        floaty: getComputedStyle(document.querySelector('.floaty--1'), '::before').content
      };
    })()`));
    check('chip switches to ' + id, st.skin === id && st.attr === id && st.theme === id && st.saved === id, st);
    seenBodies.add(st.theme);
    seenHashes.add(st.snap.hash);
    if (id !== 'sweet') check('floaty swaps for ' + id, st.floaty && st.floaty !== 'none', st.floaty);
  }
  check('every chip really took effect', seenBodies.size === 9, { n: seenBodies.size });
  check('skins differ visually', seenHashes.size >= 8, { n: seenHashes.size });
  await evaluate(page, 'window.__loveGacha.closeSheet()');
  await sleep(400);

  /* per-skin beauty shots */
  await evaluate(page, 'window.__loveGacha.setSkin("cat")');
  await sleep(350);
  const persisted = J(await evaluate(page, `(function(){ return { skin: window.__loveGacha.getState().skin, attr: document.documentElement.getAttribute('data-skin') }; })()`));
  check('setSkin persists cat', persisted.skin === 'cat' && persisted.attr === 'cat', persisted);
  await page.send('Page.reload', { ignoreCache: true });
  await sleep(2200);
  check('reload keeps app alive', await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"'));
  await evaluate(page, `new Promise(function (res) { setTimeout(function () { window.__loveGacha.closeSheet(); res(true); }, 600); })`);
  await sleep(900);
  const after = J(await evaluate(page, '({ skin: window.__loveGacha.getState().skin, attr: document.documentElement.getAttribute("data-skin"), theme: window.LoveGachaScene.theme() })'));
  check('cat skin survives a reload', after.skin === 'cat' && after.attr === 'cat' && after.theme === 'cat', after);

  /* English labels repaint */
  await evaluate(page, 'window.__loveGacha.setLang("en"); document.getElementById("btnSettings").click()');
  await sleep(700);
  const enRow = J(await evaluate(page, `(function(){
    var S = document.getElementById('sheetSettings');
    var pickers = S.querySelectorAll('.tier-picker');
    var picker = pickers[pickers.length - 1];
    return { head: picker.parentNode.querySelector('.switch-row__title').textContent, chips: Array.prototype.slice.call(picker.querySelectorAll('.tier-chip')).map(function (c) { return c.textContent; }) };
  })()`));
  check('skin section follows the language', enRow.head === 'Machine skin' && enRow.chips.length === 9 && enRow.chips.indexOf('Cat 🐱') >= 0 && enRow.chips.indexOf('Sweet pink 🍬') >= 0 && enRow.chips.indexOf('Hong Kong HK 🇭🇰') >= 0 && enRow.chips.indexOf('Midnight noodle 🍜') >= 0, enRow);
  await evaluate(page, 'window.__loveGacha.closeSheet(); window.__loveGacha.setLang("zh")');
  await sleep(500);

  /* 360 orbit view */
  await evaluate(page, 'window.__loveGacha.setSkin("sweet")');
  await sleep(300);
  await evaluate(page, 'document.getElementById("btnView3d").click()');
  await sleep(900);
  const v0 = J(await evaluate(page, `(function(){
    var S = window.LoveGachaScene;
    var hint = document.getElementById('viewHint');
    var exit = document.getElementById('btnExitView');
    var cs = getComputedStyle(hint);
    return {
      viewing: window.__loveGacha.isViewing(), body: document.body.classList.contains('is-viewing'),
      hint: hint.textContent, hintShown: cs.display !== 'none' && hint.getBoundingClientRect().height > 10,
      hintIn: hint.getBoundingClientRect().left >= 0 && hint.getBoundingClientRect().right <= innerWidth,
      exitShown: exit.getBoundingClientRect().height >= 36 && exit.getBoundingClientRect().width > 0,
      orbit: S.orbit()
    };
  })()`));
  check('3D view opens with a hint', v0.viewing && v0.body && v0.hintShown && v0.hintIn, v0);
  check('hint is Traditional Chinese', v0.hint.indexOf('360') >= 0 && v0.hint.indexOf('拖動') >= 0, v0.hint);
  check('exit control is visible', v0.exitShown, v0.exitShown);
  const y0 = v0.orbit.targetYaw;
  await drag(page, [215, 470], [345, 470]);
  await sleep(120);
  const o1 = J(await evaluate(page, 'window.LoveGachaScene.orbit()'));
  check('horizontal drag turns the cabinet', Math.abs(o1.targetYaw - y0) > 0.9 && !o1.dragging, { before: y0, after: o1 });
  const oA = J(await evaluate(page, 'window.LoveGachaScene.orbit()'));
  await sleep(650);
  const oB = J(await evaluate(page, 'window.LoveGachaScene.orbit()'));
  check('view keeps slowly turning on its own', Math.abs(oB.targetYaw - oA.targetYaw) > 0.03, { a: oA.targetYaw, b: oB.targetYaw });
  await drag(page, [215, 500], [215, 620]);
  await sleep(120);
  const o2 = J(await evaluate(page, 'window.LoveGachaScene.orbit()'));
  check('vertical drag tilts the cabinet', o2.pitch > 0.15 && o2.pitch <= 0.72, o2.pitch);
  await screenshot(page, path.join(root, '.tmp', 'shots', 'skin-view-360.png'));
  const vSnap = J(await evaluate(page, 'window.LoveGachaScene.snapshot()'));
  check('view still paints the scene', vSnap.opaque > 200 && !vSnap.err, { opaque: vSnap.opaque });

  await evaluate(page, 'document.getElementById("btnExitView").click()');
  await sleep(900);
  const v1 = J(await evaluate(page, `(function(){
    var hint = document.getElementById('viewHint');
    return { viewing: window.__loveGacha.isViewing(), body: document.body.classList.contains('is-viewing'), hintShown: getComputedStyle(hint).display !== 'none' && hint.getBoundingClientRect().height > 10, orbit: window.LoveGachaScene.orbit() };
  })()`));
  check('exit closes the view and hides the hint', !v1.viewing && !v1.body && !v1.hintShown, v1);
  check('tilt returns to rest after exit', Math.abs(v1.orbit.pitch) < 0.25, v1.orbit.pitch);
  check('yaw returns to the front after exit', Math.abs(Math.sin(v1.orbit.yaw)) < 0.35, v1.orbit.yaw);

  /* beauty shots of each skin on the play screen */
  for (const id of SKINS) {
    await evaluate(page, `window.__loveGacha.setSkin(${JSON.stringify(id)})`);
    await sleep(650);
    await screenshot(page, path.join(root, '.tmp', 'shots', 'skin-' + id + '.png'));
  }

  const errs = J(await evaluate(page, 'window.__errors || []')).concat(page.errors || []);
  check('no console errors', (page.errors || []).length === 0 && errs.length === 0, (page.errors || []).slice(0, 3));
} catch (err) {
  fail++;
  console.log('  FAIL harness threw - ' + (err && err.stack || err));
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
try { cdp.close(); } catch (e) { /* noop */ }
server.close();
await closeChrome(proc);
process.exit(fail ? 1 : 0);

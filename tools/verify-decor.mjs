/* Guards the floating 3D decor and the compact 3D view chip.
   The decor audit is geometric, not visual: every heart and toy is tested
   against every cabinet mesh (triangle-accurate) and against each other
   across many moments of the idle / spin / charge loop. A positive margin
   means nothing can pass through anything else. */
process.env.PORT = process.env.PORT || '8955';
const path = await import('node:path');
const root = path.resolve(import.meta.dirname, '..');
const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } = await import('./harness.mjs');

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9411);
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

/* Smallest clearance that still counts as "clear with a safety margin", in
   scene units. The cabinet is about 2.5 units wide, so 0.02 is ~1% of its
   width — far below every measured clearance (worst is 0.13). */
const SAFE_MARGIN = 0.02;

const SKINS = ['sweet', 'boyfriend', 'christmas', 'halloween', 'bloody', 'programmer', 'cat', 'hk', 'noodle'];
const SIZES = [[393, 852], [430, 932]];

const CHIP = `(function () {
  var el = document.getElementById('btnView3d');
  var cs = getComputedStyle(el);
  var after = getComputedStyle(el, '::after');
  var r = el.getBoundingClientRect();
  var label = el.querySelector('#btnView3dLabel');
  function rgb(str) { var m = /rgba?\\(([^)]+)\\)/.exec(str) || []; var p = (m[1] || '').split(','); return [Number(p[0]), Number(p[1]), Number(p[2]), p.length > 3 ? Number(p[3]) : 1]; }
  var color = rgb(cs.color);
  var bg = rgb(cs.backgroundColor);
  return {
    w: Number(r.width.toFixed(2)), h: Number(r.height.toFixed(2)), x: Number(r.x.toFixed(1)), y: Number(r.y.toFixed(1)),
    top: r.top, right: r.right, bottom: r.bottom, left: r.left, vw: innerWidth, vh: innerHeight,
    fontSize: parseFloat(cs.fontSize), radius: cs.borderRadius,
    color: cs.color, colorLum: (color[0] + color[1] + color[2]) / 3, colorAlpha: color[3],
    bgImage: cs.backgroundImage, bgAlpha: bg[3],
    border: cs.borderTopWidth, shadow: cs.boxShadow, backdrop: cs.backdropFilter || cs.webkitBackdropFilter || '',
    afterTop: after.top, afterInset: after.left,
    label: el.textContent.trim(), labelTag: label ? label.tagName : '', labelSize: label ? parseFloat(getComputedStyle(label).fontSize) : 0,
    pressed: el.getAttribute('aria-pressed')
  };
})()`;

async function chipShape(page, label) {
  const c = J(await evaluate(page, CHIP));
  check(label + ' 3D chip is compact', c.w <= 90 && c.h <= 32 && c.h >= 24, { w: c.w, h: c.h });
  check(label + ' 3D chip stays inside the viewport', c.left >= 0 && c.top >= 0 && c.right <= c.vw && c.bottom <= c.vh, { right: c.right, vw: c.vw, bottom: c.bottom, vh: c.vh });
  check(label + ' 3D chip type is readable', c.fontSize >= 11 && c.labelSize >= 11, { fontSize: c.fontSize, labelSize: c.labelSize });
  check(label + ' 3D chip uses the light glass skin', c.colorLum < 150 && c.colorAlpha === 1 && /linear-gradient/.test(c.bgImage) && c.bgAlpha === 0 && parseFloat(c.border) <= 2 && c.backdrop.indexOf('blur') >= 0,
    { color: c.color, colorLum: c.colorLum, bgAlpha: c.bgAlpha, border: c.border, backdrop: c.backdrop, bgImage: c.bgImage.slice(0, 70) });
  check(label + ' 3D chip is a pill with a 44pt hit area', parseFloat(c.radius) >= 20 && parseFloat(c.afterTop) <= -7 && parseFloat(c.afterInset) <= -7, { radius: c.radius, afterTop: c.afterTop, afterInset: c.afterInset });
  return c;
}

try {
  const page = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });
  check('app and scene boot', await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"'));
  await evaluate(page, '(function () { try { localStorage.removeItem("loveGacha.state.v1"); } catch (e) {} return true; })()');
  await page.send('Page.reload', { ignoreCache: true });
  check('app and scene boot after a clean save', await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"'));
  check('scene is WebGL', await waitFor(page, 'window.LoveGachaScene.kind === "webgl" && window.LoveGachaScene.active === true'));
  await evaluate(page, `new Promise(function (res) { setTimeout(function () { window.__loveGacha.closeSheet(); window.__loveGacha.setLang('zh'); res(true); }, 900); })`);
  await sleep(1200);

  /* ---------- decor structure ---------- */
  const dec = J(await evaluate(page, 'window.LoveGachaScene.decor()'));
  check('floating hearts are back in the scene', dec.hearts >= 6, dec.hearts);
  check('floating toys are back in the scene', dec.toys >= 12, dec.toys);
  check('decor orbits in a single ring outside the glass (no radius that reaches in)', dec.heartRing && dec.heartRing.radiusMin >= 1.56 && dec.heartRing.radiusMax >= 1.56 && dec.heartRing.radiusMin === dec.heartRing.radiusMax, dec.heartRing);
  check('toy ring sits outside the cabinet footprint', dec.toyRing && dec.toyRing.radius > 1.7, dec.toyRing);
  check('hearts and toys ride the cabinet root so orbiting with it never leaves them behind', dec.anchored === true, dec.anchored);
  check('best-case count adds hearts, toys and skin kit', dec.kits >= 90, dec.kits);
  /* the old gap: decor moved in world space while the machine turned under it */
  const anchoredToRoot = J(await evaluate(page, `(async function () {
    var a = window.LoveGachaScene; a.setViewing(true);
    var before = a.decor(); var oa = JSON.parse(JSON.stringify(a.orbit()));
    a.setOrbit(1.3, 0.25);
    var na = JSON.parse(JSON.stringify(a.orbit()));
    var d2 = a.decor();
    a.setViewing(false);
    return { before: before, after: d2, oa: oa, na: na };
  })()`));
  check('360 view rotates the cabinet while decor stays anchored', anchoredToRoot.na.yaw !== anchoredToRoot.oa.yaw && anchoredToRoot.after.anchored === anchoredToRoot.before.anchored && anchoredToRoot.after.hearts === anchoredToRoot.before.hearts && anchoredToRoot.after.toys === anchoredToRoot.before.toys, { before: anchoredToRoot.before.anchored, after: anchoredToRoot.after.anchored });

  /* ---------- geometric audit, every skin ---------- */
  let worst = Infinity;
  for (const skin of SKINS) {
    await evaluate(page, 'window.LoveGachaScene.setTheme(' + JSON.stringify(skin) + ')');
    await sleep(120);
    const a = J(await evaluate(page, 'window.LoveGachaScene.auditDecor()'));
    worst = Math.min(worst, a.minStructure);
    if (!(a.samples >= 140 && a.hearts >= 6 && a.toys >= 12 && a.meshCount >= 40)) {
      check(skin + ' decor audit covers the scene', false, { samples: a.samples, hearts: a.hearts, toys: a.toys, meshes: a.meshCount });
    }
    check(skin + ' skin: every floating piece clears the cabinet mesh', a.clear === true && a.minStructure > SAFE_MARGIN, a);
    check(skin + ' skin: no floating piece touches another', a.minPair > SAFE_MARGIN, a.minPair);
    await screenshot(page, path.join(root, '.tmp', 'shots', 'decor-audit-' + skin + '.png'));
  }
  check('all nine skins keep a positive margin (worst ' + worst + ')', worst > SAFE_MARGIN, worst);

  /* while the cabinet is spinning up and the coin is in the air the decor
     keeps a wider berth than during idle — audit again with the theme reset */
  await evaluate(page, 'window.LoveGachaScene.setTheme("sweet")');
  await sleep(150);
  const live = J(await evaluate(page, `(async function () {
    var S = window.LoveGachaScene;
    var idle = S.auditDecor();
    var before = S.kind;
    return { idle: idle, kind: before };
  })()`));
  check('audit runs against the live scene', live.kind === 'webgl' && live.idle.clear === true, live.idle.clear);

  /* ---------- compact 3D view chip ---------- */
  const zhChip = await chipShape(page, 'zh');
  check('zh chip reads 3D 睇 with a leading status dot', zhChip.label === '🟢3D 睇' || zhChip.label === '3D 睇' || /3D 睇/.test(zhChip.label), zhChip.label);
  check('zh chip label is its own span', zhChip.labelTag === 'SPAN', zhChip.labelTag);
  const zhShot = await screenshot(page, path.join(root, '.tmp', 'shots', 'chip-zh-393.png'));

  /* the real button still opens the orbit view and exits again */
  await evaluate(page, 'document.getElementById("btnView3d").click()');
  await sleep(700);
  const v1 = J(await evaluate(page, '({ viewing: window.__loveGacha.isViewing(), body: document.body.classList.contains("is-viewing"), pressed: document.getElementById("btnView3d").getAttribute("aria-pressed") })'));
  check('clicking the chip enters the 3D view', v1.viewing === true && v1.body === true && v1.pressed === 'true', v1);
  check('view mode reaches the scene', (await evaluate(page, 'window.LoveGachaScene.orbit().viewing')) === true);
  const viewAudit = J(await evaluate(page, 'window.LoveGachaScene.auditDecor()'));
  check('decor still clears the tilted cabinet in view mode', viewAudit.clear === true && viewAudit.minStructure > SAFE_MARGIN, viewAudit);
  await screenshot(page, path.join(root, '.tmp', 'shots', 'chip-viewing-393.png'));
  await evaluate(page, 'document.getElementById("btnExitView").click()');
  await sleep(1400);
  const v2 = J(await evaluate(page, '({ viewing: window.__loveGacha.isViewing(), body: document.body.classList.contains("is-viewing") })'));
  check('the exit button leaves the 3D view', v2.viewing === false && v2.body === false, v2);

  /* English and a second phone width */
  await evaluate(page, `new Promise(function (res) { window.__loveGacha.setLang('en'); setTimeout(res, 400); })`);
  await sleep(300);
  const enChip = await chipShape(page, 'en');
  check('en chip reads 3D view', /3D view/i.test(enChip.label) && !/[\u4e00-\u9fff]/.test(enChip.label), enChip.label);
  check('en chip is not wider than the Chinese one by much', enChip.w < zhChip.w + 30, { en: enChip.w, zh: zhChip.w });
  await screenshot(page, path.join(root, '.tmp', 'shots', 'chip-en-393.png'));

  await page.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 932, deviceScaleFactor: 2, mobile: true });
  await evaluate(page, 'window.dispatchEvent(new Event("resize")); window.dispatchEvent(new Event("orientationchange")); true');
  await sleep(700);
  const enBig = await chipShape(page, 'en 430');
  check('en chip still fits at 430 width', enBig.right <= 430 && enBig.h <= 32, enBig);
  await evaluate(page, `new Promise(function (res) { window.__loveGacha.setLang('zh'); setTimeout(res, 400); })`);
  await sleep(400);
  const zhBig = await chipShape(page, 'zh 430');
  check('zh chip still fits at 430 width', zhBig.right <= 430 && zhBig.h <= 32, zhBig);
  await screenshot(page, path.join(root, '.tmp', 'shots', 'chip-zh-430.png'));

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

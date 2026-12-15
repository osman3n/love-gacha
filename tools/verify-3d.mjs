/* Verifies the 3D skin: depth layers, pointer tilt, 3D card, motion + i18n. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.PORT = process.env.PORT || '8942';
const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } = await import('./harness.mjs');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', '.tmp', 'shots');

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9389);
const cdp = await CDP.connect(wsUrl);

let pass = 0;
let fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

async function waitFor(page, expr, tries) {
  for (let i = 0; i < (tries || 40); i++) {
    if (await evaluate(page, expr)) return true;
    await sleep(250);
  }
  return false;
}

const boot = async (page, lang) => {
  await waitFor(page, 'typeof window.__loveGacha === "object"');
  await evaluate(page, 'localStorage.clear()');
  await page.send('Page.reload', { ignoreCache: true });
  await sleep(1000);
  await waitFor(page, 'typeof window.__loveGacha === "object"');
  await sleep(500);
  await evaluate(page, 'window.__loveGacha.closeSheet()');
  await evaluate(page, 'window.__loveGacha.setLang(' + JSON.stringify(lang) + ')');
  await sleep(500);
  await evaluate(page, 'window.__loveGacha.closeSheet()');
  await sleep(400);
};

for (const [name, width, height] of [['pro', 393, 852], ['promax', 430, 932]]) {
  for (const lang of ['zh', 'en']) {
    console.log('\n' + name + ' ' + width + 'x' + height + ' ' + lang);
    const page = await openPage(cdp, url + '/index.html', { width, height, scale: 2 });
    await boot(page, lang);

    const css = function (sel, prop) {
      return evaluate(page, 'getComputedStyle(document.querySelector(' + JSON.stringify(sel) + ')).' + prop);
    };
    const base = {
      sheets: await evaluate(page, 'Array.prototype.map.call(document.styleSheets, function (s) { return s.href || "inline"; }).join("|")'),
      tilt: await css('.machine__tilt', 'transform'),
      orbit: await css('.m3d-orbit', 'transformStyle'),
      orbitSpans: await evaluate(page, 'document.querySelectorAll(".m3d-orbit span").length'),
      orbitAnim: await css('.m3d-orbit', 'animationName'),
      floorAnim: await css('.scene3d__floor', 'animationName'),
      floorTransform: await css('.scene3d__floor', 'transform'),
      capBg: await css('.dome-caps span', 'backgroundImage'),
      capRadius: await css('.dome-caps span', 'borderRadius'),
      badge: await evaluate(page, '(document.querySelector(".topbar__badge") || {}).textContent || ""'),
      overflowX: await evaluate(page, 'document.documentElement.scrollWidth - window.innerWidth'),
      stageOver: await evaluate(page, 'document.querySelector(".stage").scrollHeight - document.querySelector(".stage").clientHeight'),
      btnShare: await evaluate(page, '!!document.getElementById("btnShareMain")'),
      sceneChildren: await evaluate(page, 'document.querySelector(".scene3d").children.length')
    };
    check('3d.css is loaded', /3d\.css/.test(base.sheets), base.sheets);
    check('machine tilt is a 3D matrix', /matrix3d/.test(base.tilt), base.tilt);
    check('orbit keeps its 3D children', base.orbit === 'preserve-3d' && base.orbitSpans === 6, JSON.stringify(base));
    check('orbit and floor are animated', base.orbitAnim === 'm3d-orbit-spin' && base.floorAnim === 'd3-grid-run', base.orbitAnim + ' / ' + base.floorAnim);
    check('grid floor is perspective-tilted', /matrix3d/.test(base.floorTransform), base.floorTransform);
    check('dome caps are glossy spheres', base.capBg !== 'none' && /50%|50px/.test(base.capRadius), base.capRadius);
    check('3D badge is on the title', base.badge.trim() === '3D');
    check('scene depth layers exist', base.sceneChildren >= 9, String(base.sceneChildren));
    check('no big dock share button remains', base.btnShare === false);
    check('no horizontal overflow', base.overflowX <= 1, String(base.overflowX));
    check('stage fits', base.stageOver <= 1, String(base.stageOver));

    // pointer-driven tilt: the machine must actually rotate
    const t0 = await evaluate(page, 'getComputedStyle(document.getElementById("machine").querySelector(".machine__tilt")).transform');
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: width - 20, y: 140 });
    await sleep(700);
    const t1 = await evaluate(page, 'getComputedStyle(document.querySelector(".machine__tilt")).transform');
    const vars = JSON.parse(await evaluate(page, 'JSON.stringify({ry: document.getElementById("machine").style.getPropertyValue("--m-ry"), rx: document.getElementById("machine").style.getPropertyValue("--m-rx")})'));
    check('pointer movement tilts the machine', t1 !== t0 && ties(vars.ry) > 5 && ties(vars.ry) <= 15, JSON.stringify({ vars, t0: t0.slice(0, 40), t1: t1.slice(0, 40) }));

    // spin runs through the 3D orbit at a faster rate
    await evaluate(page, 'document.getElementById("btnSpin").click()');
    await waitFor(page, 'document.getElementById("machine").classList.contains("is-spinning")', 60);
    const spinDur = await evaluate(page, 'getComputedStyle(document.querySelector(".m3d-orbit")).animationDuration');
    const spinSlot = await evaluate(page, 'document.getElementById("slotText").textContent.length');
    check('orbit speeds up while spinning', spinDur === '1.8s', spinDur);
    check('reel is live while spinning', spinSlot > 0);
    const spun = await waitFor(page, 'document.getElementById("reveal").classList.contains("is-open")', 120);
    check('spin lands on the 3D reveal', spun);
    await sleep(1400);
    const rv = JSON.parse(await evaluate(page, 'JSON.stringify({ card: getComputedStyle(document.getElementById("card")).transform, anim: getComputedStyle(document.getElementById("card")).animationName, open: document.getElementById("reveal").classList.contains("is-open"), name: document.getElementById("cardName").textContent, btnAgain: document.getElementById("btnAgain").textContent.trim() })'));
    check('reveal card is tilted in depth', /matrix/.test(rv.card), rv.card.slice(0, 60));
    check('reveal card uses the 3D entrance animation', /card-in-3d/.test(rv.anim), rv.anim);
    check('a prize name is shown', rv.name.length > 0, rv.name);
    await screenshot(page, path.join(OUT, '3d-verify-' + name + '-' + lang + '.png'));

    // pointer over reveal steers the card
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 12, y: height / 2 });
    await sleep(600);
    const cvars = JSON.parse(await evaluate(page, 'JSON.stringify({ry: document.getElementById("reveal").style.getPropertyValue("--card-ry"), rx: document.getElementById("reveal").style.getPropertyValue("--card-rx")})'));
    check('pointer steers the reveal card', cvars.ry && Math.abs(parseFloat(cvars.ry)) > 1, JSON.stringify(cvars));
    await evaluate(page, 'window.__loveGacha.hideReveal()');
    await sleep(400);

    // after a spin the button remembers the key, so switching language repaints it
    await evaluate(page, 'window.__loveGacha.setLang("' + (lang === 'zh' ? 'en' : 'zh') + '")');
    await sleep(400);
    const other = await evaluate(page, '(function () { var s = document.getElementById("btnSpinLabel").textContent; var el = document.getElementById("btnSpinLabel"); return JSON.stringify({ text: s, han: /[\\u4e00-\\u9fff]/.test(s), lang: document.documentElement.lang }); })()');
    const o = JSON.parse(other);
    check('post-spin button label follows a language switch', lang === 'zh' ? (o.lang === 'en' && !o.han) : (o.lang === 'zh-Hant-HK' && o.han), other);
    const repaint = await evaluate(page, 'document.getElementById("btnSpinLabel").textContent');
    check('post-spin label is not empty', repaint.length > 0, repaint);

    // reduced motion neutralises the 3D animations
    await evaluate(page, 'document.body.classList.add("reduce-motion")');
    await sleep(200);
    const rm = JSON.parse(await evaluate(page, 'JSON.stringify({ floor: getComputedStyle(document.querySelector(".scene3d__floor")).animationName, orbit: getComputedStyle(document.querySelector(".m3d-orbit")).animationName })'));
    check('reduced motion stops the 3D animation', rm.floor === 'none' && rm.orbit === 'none', JSON.stringify(rm));
    await evaluate(page, 'document.body.classList.remove("reduce-motion")');

    check('no console errors', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
    await page.send('Target.closeTarget', { targetId: page.targetId });
  }
}

function ties(v) { return Math.abs(parseFloat(v) || 0); }

console.log('\n' + pass + ' passed, ' + fail + ' failed');
server.close();
await closeChrome(proc);
await cdp.close();
process.exit(fail ? 1 : 0);

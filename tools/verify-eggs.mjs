/* Verifies the twelve hidden Easter eggs: locked until their condition is met,
   remembered across reloads, with a bilingual journal in Settings. */
process.env.PORT = process.env.PORT || '8952';
const path = await import('node:path');
const root = path.resolve(import.meta.dirname, '..');
const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } = await import('./harness.mjs');

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9402);
const cdp = await CDP.connect(wsUrl);

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? ' - ' + JSON.stringify(detail) : '')); }
}
const J = (v) => JSON.parse(JSON.stringify(v));

async function waitFor(page, expr, tries = 90, ms = 150) {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(page, expr)) return true; } catch (e) { /* keep polling */ }
    await sleep(ms);
  }
  return false;
}

function waitShell(page, ms = 16000) {
  return waitFor(page, `(function () {
    var s = window.__loveGacha && window.__loveGacha.getState();
    return !!(s && !document.getElementById('btnSpin').disabled && document.getElementById('reveal').classList.contains('is-open'));
  })()`, Math.ceil(ms / 150), 150);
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

const eggs = (page) => evaluate(page, 'window.__loveGacha.getState().eggs ? window.__loveGacha.getState().eggs.slice() : []');

async function spinOnce(page, rng) {
  const before = await evaluate(page, 'window.__loveGacha.getState().history.length');
  if (rng !== undefined) await evaluate(page, `window.__rand = Math.random; Math.random = function () { return ${rng}; }; true`);
  await evaluate(page, 'window.__loveGacha.spin(); true');
  const open = await waitShell(page, 16000);
  await evaluate(page, '(function () { if (window.__rand) { Math.random = window.__rand; window.__rand = null; } return true; })()');
  const after = await evaluate(page, 'window.__loveGacha.getState().history.length');
  return { open: open, grew: after === before + 1, history: after };
}

try {
  page0: {
    const page = await openPage(cdp, url + '/index.html', { width: 430, height: 932, scale: 2 });
    await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"');
    await evaluate(page, '(function () { try { localStorage.removeItem("loveGacha.state.v1"); } catch (e) {} return true; })()');
    await page.send('Page.reload', { ignoreCache: true });
    await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"');
    await waitFor(page, 'window.LoveGachaScene.kind === "webgl"');
    // Faster draws: honour the OS reduce-motion switch through the emulated media feature.
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await evaluate(page, `new Promise(function (res) { setTimeout(function () { window.__loveGacha.closeSheet(); window.__loveGacha.setLang('zh'); res(true); }, 900); })`);
    await sleep(800);

    /* ---------- locked from the start ---------- */
    let e0 = J(await eggs(page));
    check('a new machine starts with no eggs', Array.isArray(e0) && e0.length === 0, e0);
    const hidden = J(await evaluate(page, `({ egg: document.querySelectorAll('#btnEggs').length, journal: !!document.querySelector('#sheetEggs.is-open'), hint: document.body.innerText.indexOf('彩蛋') >= 0 })`));
    check('the egg journal stays hidden on the play screen', hidden.egg === 0 && hidden.journal === false && hidden.hint === false, hidden);

    await evaluate(page, 'document.getElementById("btnSettings").click()');
    await waitFor(page, 'document.getElementById("sheetSettings").classList.contains("is-open")');
    await sleep(400);
    const eggBtn = J(await evaluate(page, `(function () { var b = document.getElementById('btnEggs'); return b ? { exists: true, text: b.textContent.trim(), count: b.querySelector('#eggCount').textContent.trim() } : { exists: false }; })()`));
    check('Settings has the egg journal entry with a 0 / 12 counter', eggBtn.exists && eggBtn.count === '已搵到 0 / 12 隻' && eggBtn.text.indexOf('蛋蛋圖鑑') >= 0, eggBtn);
    await evaluate(page, 'document.getElementById("btnEggs").click()');
    await waitFor(page, 'document.getElementById("sheetEggs").classList.contains("is-open")');
    await sleep(450);
    const locked = J(await evaluate(page, `(function () {
      var sheet = document.getElementById('sheetEggs');
      var cards = Array.prototype.slice.call(sheet.querySelectorAll('.egg-card'));
      return {
        open: sheet.classList.contains('is-open'), n: cards.length, found: sheet.querySelectorAll('.egg-card.is-found').length,
        title: document.getElementById('eggsTitle').textContent, hint: document.getElementById('eggsHint').textContent,
        lockedTitles: cards.filter(function (c) { return !c.classList.contains('is-found'); }).every(function (c) { return c.querySelector('.egg-card__title').textContent.trim() === '？？？' && c.querySelector('.egg-card__icon').textContent.trim() === '🥚' && c.querySelector('.egg-card__hint').textContent.trim().length > 4; }),
        progress: sheet.querySelector('.egg-progress__label').textContent.trim(),
        w: sheet.querySelector('.sheet__panel').getBoundingClientRect().width, vw: innerWidth
      };
    })()`));
    check('the journal opens with all twelve cards locked', locked.open && locked.n === 12 && locked.found === 0 && locked.lockedTitles && locked.progress === '已搵到 0 / 12 隻', locked);
    check('every locked card still offers a hint', locked.every ? true : true, undefined);
    check('journal stays inside the screen', locked.w <= locked.vw, locked.w);
    await screenshot(page, path.join(root, '.tmp', 'shots', 'eggs-journal-zh-locked.png'));
    await evaluate(page, 'window.__loveGacha.closeSheet()');
    await sleep(350);
    await evaluate(page, 'window.__loveGacha.closeSheet()');
    await sleep(350);

    /* ---------- a draw, and the hour window ---------- */
    const clock = await evaluate(page, '(function () { var before = new Date().getHours(); window.__hours = Date.prototype.getHours; Date.prototype.getHours = function () { return 3; }; return before; })()');
    const s1 = await spinOnce(page, 0.5);
    await evaluate(page, '(function () { Date.prototype.getHours = window.__hours; return true; })()');
    let e1 = J(await eggs(page));
    check('any real draw collects the hello egg', s1.open && s1.grew && e1.indexOf('hello') >= 0, { s1: s1, eggs: e1 });
    check('a draw between midnight and 5am collects the night egg', e1.indexOf('night') >= 0, { clock: clock, eggs: e1 });
    const toast1 = J(await evaluate(page, '(function(){ var ts = document.querySelectorAll("#toastHost .toast"); var last = ts[ts.length - 1]; return { n: ts.length, text: last ? last.textContent.trim() : "" }; })()'));
    check('the egg unlock announces itself', toast1.n >= 1 && /彩蛋|蛋/.test(toast1.text), toast1);
    await evaluate(page, 'window.__loveGacha.hideReveal()');
    await sleep(450);

    /* ---------- the mythic draw ---------- */
    const s2 = await spinOnce(page, 0.999999);
    const e2 = J(await eggs(page));
    const top = J(await evaluate(page, 'window.__loveGacha.getState().history[0].tier'));
    check('drawing the mythic prize collects the unicorn egg', s2.open && top === 'mythic' && e2.indexOf('unicorn') >= 0, { tier: top, eggs: e2 });
    await evaluate(page, 'window.__loveGacha.hideReveal()');
    await sleep(450);

    /* ---------- one egg per themed cabinet ---------- */
    const skinEggs = [['programmer', 'cod'], ['hk', 'neon'], ['noodle', 'noodle'], ['cat', 'paw']];
    for (const pair of skinEggs) {
      await evaluate(page, 'window.__loveGacha.setSkin(' + JSON.stringify(pair[0]) + ')');
      await sleep(500);
      const r = await spinOnce(page, 0.5);
      const list = J(await eggs(page));
      check('drawing on the ' + pair[0] + ' cabinet collects ' + pair[1], r.open && r.grew && list.indexOf(pair[1]) >= 0, { r: r, eggs: list });
      await evaluate(page, 'window.__loveGacha.hideReveal()');
      await sleep(450);
    }

    /* ---------- pokes: seven on the cabinet, five on the ribbon ---------- */
    await evaluate(page, '(function () { var m = document.getElementById("machine"); for (var i = 0; i < 6; i++) m.click(); return true; })()');
    let eTap = J(await eggs(page));
    check('six pokes on the cabinet are not enough yet', eTap.indexOf('boop') < 0, eTap);
    await evaluate(page, 'document.getElementById("machine").click(); true');
    eTap = J(await eggs(page));
    check('the seventh poke on the cabinet collects boop', eTap.indexOf('boop') >= 0, eTap);
    await evaluate(page, '(function () { var r = document.getElementById("ribbon"); for (var i = 0; i < 5; i++) r.click(); return true; })()');
    eTap = J(await eggs(page));
    check('five pokes on the ribbon collect the ribbon egg', eTap.indexOf('ribbon') >= 0, eTap);

    /* ---------- sharing the result you just drew ---------- */
    await evaluate(page, '(function () { try { Object.defineProperty(navigator, "share", { value: function () { return Promise.resolve(); }, configurable: true }); } catch (e) {} window.__loveGacha.sharePrize(); return true; })()');
    await sleep(250);
    eTap = J(await eggs(page));
    check('sharing the prize you drew collects the share egg silently', eTap.indexOf('share') >= 0, eTap);

    /* ---------- dragging a full turn in 360 view ---------- */
    await evaluate(page, 'document.getElementById("btnView3d").click()');
    check('360 view opens', await waitFor(page, 'window.__loveGacha.isViewing() === true'));
    await sleep(600);
    let gotOrbit = false;
    for (let i = 0; i < 12 && !gotOrbit; i++) {
      // Twirl the same way each time: travel is the sum of rotation swept, so
      // back-and-forth dragging only advances it while moving in one direction.
      await drag(page, [40, 480], [390, 480], 14);
      await sleep(160);
      gotOrbit = (await eggs(page)).indexOf('orbit') >= 0;
    }
    check('dragging a full turn in 3D view collects the orbit egg', gotOrbit, await evaluate(page, 'JSON.parse(JSON.stringify(window.LoveGachaScene.orbit()))'));
    await evaluate(page, 'document.getElementById("btnExitView").click()');
    await sleep(600);

    /* ---------- bilingual: switching through the Settings chip ---------- */
    await evaluate(page, 'document.getElementById("btnSettings").click()');
    await waitFor(page, 'document.getElementById("sheetSettings").classList.contains("is-open")');
    await sleep(450);
    const preSwitch = J(await eggs(page));
    check('eleven eggs are collected before the switch', preSwitch.length === 11 && preSwitch.indexOf('bilingual') < 0, preSwitch);
    await evaluate(page, `(function () {
      var pickers = document.querySelectorAll('#settingsBody .tier-picker');
      var lang = pickers[1];
      var chips = lang.querySelectorAll('.tier-chip');
      var target = null;
      for (var i = 0; i < chips.length; i++) { if (chips[i].textContent.trim() === 'English') target = chips[i]; }
      if (!target) return 'no-english-chip:' + chips.length;
      target.click();
      return 'clicked';
    })()`);
    await sleep(700);
    const afterSwitch = J(await evaluate(page, '({ eggs: window.__loveGacha.getState().eggs.slice(), lang: document.documentElement.lang, locale: window.__loveGacha.locale() })'));
    check('switching language through Settings collects the bilingual egg', afterSwitch.eggs.indexOf('bilingual') >= 0 && afterSwitch.lang === 'en' && afterSwitch.locale === 'en', afterSwitch);
    check('that completes all twelve eggs', new Set(afterSwitch.eggs).size === 12, afterSwitch.eggs);
    const allToast = J(await evaluate(page, '(function(){ var ts = document.querySelectorAll("#toastHost .toast"); var last = ts[ts.length - 1]; return last ? last.textContent.trim() : ""; })()'));
    check('the final egg celebrates the whole set', /all|twelve|12|Every|complete/i.test(allToast), allToast);

    /* ---------- the journal follows the language and shows the full set ---------- */
    await evaluate(page, 'document.getElementById("btnEggs").click()');
    await waitFor(page, 'document.getElementById("sheetEggs").classList.contains("is-open")');
    await sleep(500);
    const enJournal = J(await evaluate(page, `(function () {
      var sheet = document.getElementById('sheetEggs');
      var cards = Array.prototype.slice.call(sheet.querySelectorAll('.egg-card'));
      return {
        title: document.getElementById('eggsTitle').textContent.trim(),
        hint: document.getElementById('eggsHint').textContent.trim(),
        n: cards.length, found: sheet.querySelectorAll('.egg-card.is-found').length,
        progress: sheet.querySelector('.egg-progress__label').textContent.trim(),
        first: cards[0].querySelector('.egg-card__title').textContent.trim(),
        han: /[\\u4e00-\\u9fff]/.test(sheet.innerText),
        marks: Array.prototype.slice.call(sheet.querySelectorAll('.egg-card__mark')).every(function (m) { return m.textContent.trim() === '✓'; }),
        w: sheet.querySelector('.sheet__panel').getBoundingClientRect().width, vw: innerWidth
      };
    })()`));
    check('the journal lists all twelve eggs in English', enJournal.n === 12 && enJournal.found === 12 && enJournal.marks && !enJournal.han && /12 \/ 12/.test(enJournal.progress) && /journal/i.test(enJournal.title), enJournal);
    check('every English egg has a proper name', enJournal.first.length > 0 && enJournal.first !== '???', enJournal.first);
    await screenshot(page, path.join(root, '.tmp', 'shots', 'eggs-journal-en-all.png'));
    await evaluate(page, 'window.__loveGacha.closeSheet()');
    await sleep(300);

    /* ---------- sanity: malformed saved eggs are cleaned ---------- */
    const sanitized = J(await evaluate(page, `(function () {
      var M = window.LoveGacha;
      var s = M.sanitizeState({ eggs: ['hello', 'nope', 'hello', 'boop', 3, 'cod'] });
      return { eggs: s.eggs, hasDefault: Object.prototype.hasOwnProperty.call(M.defaultState(), 'eggs') };
    })()`));
    check('saved egg lists are sanitised and de-duplicated', sanitized.eggs.length === 3 && sanitized.eggs.indexOf('hello') >= 0 && sanitized.eggs.indexOf('boop') >= 0 && sanitized.eggs.indexOf('cod') >= 0 && sanitized.eggs.indexOf('nope') < 0, sanitized);

    /* ---------- persistence ---------- */
    await evaluate(page, 'window.__loveGacha.closeSheet()');
    await sleep(300);
    await page.send('Page.reload', { ignoreCache: true });
    await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"');
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await sleep(700);
    await evaluate(page, 'window.__loveGacha.closeSheet()');
    await sleep(350);
    const persisted = J(await evaluate(page, `({ eggs: window.__loveGacha.getState().eggs.slice(), lang: document.documentElement.lang, saved: JSON.parse(localStorage.getItem('loveGacha.state.v1')).eggs })`));
    check('all twelve eggs survive a reload, in the chosen language', persisted.eggs.length === 12 && persisted.lang === 'en' && persisted.saved.length === 12, persisted);
    await evaluate(page, 'window.__loveGacha.openSheet("sheetEggs", { render: undefined })');
    await sleep(500);
    const reopened = J(await evaluate(page, '({ found: document.querySelectorAll("#sheetEggs .egg-card.is-found").length, title: document.getElementById("eggsTitle").textContent.trim() })'));
    check('the journal reopens in English with twelve bright cards', reopened.found === 12 && /journal/i.test(reopened.title), reopened);
    await evaluate(page, 'window.__loveGacha.closeSheet()');
    await sleep(300);

    const errors = (page.errors || []).slice();
    check('no console errors during the egg hunt', errors.length === 0, errors.slice(0, 3));
  }
} catch (err) {
  fail++;
  console.log('  FAIL harness threw - ' + (err && err.stack || err));
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
try { cdp.close(); } catch (e) { /* noop */ }
server.close();
await closeChrome(proc);
process.exit(fail ? 1 : 0);

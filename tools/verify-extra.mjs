import path from 'node:path';
import { serve, launchChrome, openPage, evaluate, screenshot, closeChrome, sleep, ROOT, CDP } from './harness.mjs';

const OUT = path.join(ROOT, '.tmp', 'shots');
const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9333);

let fails = 0;
const ok = (n, c, x = '') => { if (c) console.log('  ok   ' + n); else { fails++; console.error('  FAIL ' + n + ' ' + x); } };

try {
  const cdp = await CDP.connect(wsUrl);

  // --- landscape (iPhone rotated): must stay usable, not clip the dock
  console.log('\n== landscape 852x393');
  const lp = await openPage(cdp, url + '/index.html', { width: 852, height: 393, scale: 2 });
  await evaluate(lp, `(function(){ var w=document.getElementById('sheetWelcome'); if(w&&w.classList.contains('is-open')) document.querySelector('#welcomeBody .mini-card').click(); return true; })()`);
  await sleep(800);
  const land = await evaluate(lp, `(function(){
    var dock = document.querySelector('.dock').getBoundingClientRect();
    var spin = document.getElementById('btnSpin').getBoundingClientRect();
    return {
      dockInView: dock.bottom <= innerHeight + 1 && dock.top >= -1,
      spinVisible: spin.height > 20 && spin.width > 20,
      spinOnScreen: spin.bottom <= innerHeight + 1,
      overflowX: document.documentElement.scrollWidth > innerWidth + 1
    };
  })()`);
  ok('landscape: spin button reachable', land.spinVisible && land.spinOnScreen, JSON.stringify(land));
  ok('landscape: no horizontal overflow', !land.overflowX, JSON.stringify(land));
  const gate = await evaluate(lp, `(function(){
    var g = document.getElementById('rotateGate');
    return { shown: getComputedStyle(g).display !== 'none', text: g.textContent.trim().length > 0 };
  })()`);
  ok('landscape: rotate prompt is shown', gate.shown && gate.text, JSON.stringify(gate));
  await screenshot(lp, path.join(OUT, 'landscape.png'));
  await lp.send('Target.closeTarget', { targetId: lp.targetId });

  // --- persistence across reload
  console.log('\n== persistence + repeat spins');
  const p = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });
  await evaluate(p, `(function(){ localStorage.clear(); location.reload(); return true; })()`);
  await sleep(1600);
  await evaluate(p, `(function(){ var c=document.querySelector('#welcomeBody .mini-card'); if(c) c.click(); return true; })()`);
  await sleep(500);

  // rename a prize, reload, confirm it survived
  await evaluate(p, `(function(){
    var s = window.__loveGacha.getState();
    s.prizes[0].name = '持久化测试';
    s.prizes[0].weight = 42;
    window.__loveGacha.save && window.__loveGacha.save();
    return true;
  })()`);
  // use the real editor path so save() fires as it does for a user
  await evaluate(p, `window.__loveGacha.openSheet('sheetEdit'); true`);
  await sleep(600);
  await evaluate(p, `(function(){
    var row = document.querySelector('#editList [data-row]');
    var name = row.querySelector('[data-role="name"]');
    name.value = '持久化测试';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    var num = row.querySelector('[data-role="weightnum"]');
    num.value = '42';
    num.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(700);
  await evaluate(p, `(function(){ location.reload(); return true; })()`);
  await sleep(1600);
  const persisted = await evaluate(p, `(function(){
    var s = window.__loveGacha.getState();
    return { name: s.prizes[0].name, weight: s.prizes[0].weight };
  })()`);
  ok('prize edits survive reload', persisted.name === '持久化测试' && persisted.weight === 42, JSON.stringify(persisted));

  // ten consecutive spins: every one must land and close cleanly
  let bad = [];
  for (let i = 0; i < 10; i++) {
    await evaluate(p, `window.__loveGacha.spin(); true`);
    for (let k = 0; k < 90; k++) {
      await sleep(100);
      try {
        if (await evaluate(p, `document.getElementById('reveal').classList.contains('is-open')`)) break;
      } catch (err) { /* keep polling */ }
    }
    await sleep(250);
    const r = await evaluate(p, `(function(){
      return {
        open: document.getElementById('reveal').classList.contains('is-open'),
        name: document.getElementById('cardName').textContent,
        hist: window.__loveGacha.getState().history.length
      };
    })()`);
    if (!r.open || !r.name || r.hist !== i + 1) bad.push({ i, ...r });
    await evaluate(p, `window.__loveGacha.hideReveal(); true`);
    await sleep(500);
  }
  ok('ten spins all resolve', bad.length === 0, JSON.stringify(bad.slice(0, 3)));

  const finalHist = await evaluate(p, `window.__loveGacha.getState().history.length`);
  ok('history recorded ten draws', finalHist === 10, 'hist=' + finalHist);

  console.log('console errors: ' + (p.errors.length ? p.errors.join(' | ') : 'none'));
  if (p.errors.length) fails++;
  await p.send('Target.closeTarget', { targetId: p.targetId });

  console.log('\n' + (fails ? fails + ' FAILURES' : 'all checks passed'));
} finally {
  server.close();
  await closeChrome(proc);
  await sleep(300);
}
process.exit(fails ? 1 : 0);

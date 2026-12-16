import path from 'node:path';
import { launchChrome, openPage, evaluate, screenshot, closeChrome, sleep, ROOT, CDP } from './harness.mjs';

// Verify the DEPLOYED site, not the local checkout.
const LIVE = 'https://osman3n.github.io/love-gacha/';
const OUT = path.join(ROOT, '.tmp', 'shots');

const { proc, wsUrl } = await launchChrome(9333);
let fails = 0;
const ok = (n, c, x = '') => { if (c) console.log('  ok   ' + n); else { fails++; console.error('  FAIL ' + n + ' ' + x); } };

try {
  const cdp = await CDP.connect(wsUrl);
  const page = await openPage(cdp, LIVE, { width: 393, height: 852, scale: 2 });
  await sleep(2500);

  // A reused Chrome profile keeps this origin's localStorage, so the visitor
  // would boot the prize list they saved on an older build. Judge the deployed
  // build by a first-time visitor instead.
  await page.send('Runtime.evaluate', { expression: 'try { localStorage.clear(); } catch (e) {}' });
  await page.send('Page.navigate', { url: LIVE });
  await sleep(2500);

  const boot = await evaluate(page, `(function(){
    return {
      title: document.title,
      hasGame: !!window.__loveGacha,
      prizes: window.__loveGacha ? window.__loveGacha.getState().prizes.length : 0,
      expected: window.LoveGacha ? window.LoveGacha.PRESETS.daily.length : 0,
      first: window.__loveGacha ? window.__loveGacha.getState().prizes[0].name : '',
      fontOk: document.fonts.check('16px "Bagel Fat One"'),
      fontBody: document.fonts.check('16px "Fredoka"'),
      cssApplied: getComputedStyle(document.getElementById('btnSpin')).borderRadius !== '0px',
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
      spinLabel: document.getElementById('btnSpinLabel').textContent
    };
  })()`);
  ok('live page boots the game', boot.hasGame && boot.prizes === boot.expected, JSON.stringify(boot));
  ok('live stylesheet applied', boot.cssApplied, JSON.stringify(boot));
  ok('live fonts loaded from GitHub Pages', boot.fontOk && boot.fontBody, JSON.stringify(boot));
  ok('live layout has no horizontal overflow', !boot.overflowX, JSON.stringify(boot));
  await screenshot(page, path.join(OUT, 'live-play.png'));

  // dismiss welcome + do a real spin on the live site
  await evaluate(page, `(function(){ var c=document.querySelector('#welcomeBody .mini-card'); if(c) c.click(); return true; })()`);
  await sleep(600);
  await evaluate(page, `document.getElementById('btnSpin').click(); true`);
  // The 3D draw film (coin, charge, reel, eject, open) takes a few seconds, so
  // wait for the reveal to actually open instead of guessing a delay.
  let opened = false;
  for (let i = 0; i < 80 && !opened; i++) {
    await sleep(200);
    try { opened = await evaluate(page, `document.getElementById('reveal').classList.contains('is-open')`); } catch (e) { /* keep polling */ }
  }
  await sleep(500);
  const spun = await evaluate(page, `(function(){
    var r = document.getElementById('reveal');
    var card = document.getElementById('card').getBoundingClientRect();
    return {
      open: r.classList.contains('is-open'),
      name: document.getElementById('cardName').textContent,
      pct: document.getElementById('cardChance').textContent,
      inView: card.top >= -1 && card.bottom <= innerHeight + 1
    };
  })()`);
  ok('live spin reveals a prize', spun.open && spun.name.length > 0, JSON.stringify(spun));
  ok('live card fits the iPhone viewport', spun.inView, JSON.stringify(spun));
  await screenshot(page, path.join(OUT, 'live-reveal.png'));

  // share link must point at the deployed origin
  const link = await evaluate(page, `window.__loveGacha.shareLink()`);
  ok('share link targets the live origin', link.indexOf('https://osman3n.github.io/love-gacha/') === 0, link.slice(0, 80));
  ok('share link carries the prize set', link.indexOf('#p=') > 0, link.slice(0, 120));

  // open the share link fresh and confirm it reproduces the machine
  const p2 = await openPage(cdp, link, { width: 393, height: 852, scale: 2 });
  await sleep(2200);
  const shared = await evaluate(p2, `(function(){
    return { prizes: window.__loveGacha.getState().prizes.length, hashKept: location.hash.indexOf('#p=') === 0, first: window.__loveGacha.getState().prizes[0].name };
  })()`);
  ok('shared link restores the same machine', shared.prizes === boot.expected && shared.first === boot.first, JSON.stringify(shared));
  await screenshot(p2, path.join(OUT, 'live-shared.png'));
  await p2.send('Target.closeTarget', { targetId: p2.targetId });

  // manifest reachable and valid on the live host.
  // Fetch it instead of navigating: navigating the tab to a non-HTML file
  // makes Chrome request a root-level /favicon.ico that no page owns, which
  // is a test artifact rather than a defect in the site.
  const manRaw = await evaluate(page, `fetch('manifest.webmanifest').then(function(r){ return r.text(); })`);
  let manifestOk = false, manifestName = '';
  try {
    const m = JSON.parse(manRaw);
    manifestOk = m.icons && m.icons.length >= 2 && m.display === 'standalone';
    manifestName = m.name;
  } catch { /* leave false */ }
  ok('live manifest is valid JSON with icons', manifestOk, manifestName);

  // The icon the browser actually requests must exist at the site root.
  const iconStatuses = await evaluate(page, `Promise.all([
    fetch('favicon.ico').then(function(r){ return r.status; }),
    fetch('assets/icon-180.png').then(function(r){ return r.status; }),
    fetch('assets/icon.svg').then(function(r){ return r.status; })
  ])`);
  ok('every declared icon resolves', iconStatuses.every(function (s) { return s === 200; }), JSON.stringify(iconStatuses));

  console.log('console errors: ' + (page.errors.length ? page.errors.join(' | ') : 'none'));
  if (page.errors.length) fails++;
  await page.send('Target.closeTarget', { targetId: page.targetId });

  console.log('\n' + (fails ? fails + ' FAILURES' : 'LIVE SITE VERIFIED'));
} finally {
  await closeChrome(proc);
  await sleep(300);
}
process.exit(fails ? 1 : 0);

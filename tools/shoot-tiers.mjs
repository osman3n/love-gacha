import path from 'node:path';
import { serve, launchChrome, openPage, evaluate, screenshot, closeChrome, sleep, ROOT, CDP } from './harness.mjs';

const OUT = path.join(ROOT, '.tmp', 'shots');
const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9333);
let fails = 0;

try {
  const cdp = await CDP.connect(wsUrl);
  const page = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });
  await evaluate(page, `(function(){var w=document.getElementById('sheetWelcome'); if(w&&w.classList.contains('is-open')) document.querySelector('#welcomeBody .mini-card').click(); return true;})()`);
  await sleep(500);

  // Force each tier in turn through the real reveal path.
  const tiers = ['mythic', 'legendary', 'epic', 'rare', 'common'];
  for (const tier of tiers) {
    const info = await evaluate(page, `(function(){
      var s = window.__loveGacha.getState();
      var t = '${tier}';
      var idx = s.prizes.findIndex(function(p){ return p.tier === t; });
      if (idx < 0) return { skip: true };
      var p = s.prizes[idx];
      window.__loveGacha.showReveal({ prize: p, tier: t, index: idx, at: Date.now() });
      return { skip: false, name: p.name, tier: t };
    })()`);
    await sleep(1300);
    // Let the slam animation finish so the sticker is measured at its real size,
    // not mid-slam (it scales up before it settles).
    for (let g = 0; g < 40; g++) {
      const running = await evaluate(page, `(function(){
        var s = document.getElementById('stamp');
        return s.getAnimations().some(function (a) { return a.playState === 'running'; });
      })()`);
      if (!running) break;
      await sleep(100);
    }
    const layout = await evaluate(page, `(function(){
      var card = document.getElementById('card').getBoundingClientRect();
      var stamp = document.getElementById('stamp');
      var sr = stamp.getBoundingClientRect();
      var chip = document.querySelector('#card .card__tier').getBoundingClientRect();
      var nameEl = document.getElementById('cardName').getBoundingClientRect();
      function overlap(a,b){ return !(a.bottom<=b.top||b.bottom<=a.top||a.right<=b.left||b.right<=a.left); }
      var stampIn = stamp.classList.contains('is-in');
      return {
        cardInView: card.top >= -1 && card.bottom <= innerHeight + 1,
        stampOverlapsChip: stampIn && overlap(sr, chip),
        stampOverlapsName: stampIn && overlap(sr, nameEl),
        stampText: stamp.textContent,
        stampVisible: getComputedStyle(stamp).opacity !== '0'
      };
    })()`);
    console.log(`${tier}: ${JSON.stringify(layout)}`);
    if (!layout.cardInView) { fails++; console.error(`  FAIL ${tier} card off-screen`); }
    if (layout.stampOverlapsName) { fails++; console.error(`  FAIL ${tier} stamp covers the prize name`); }
    if (layout.stampOverlapsChip) { fails++; console.error(`  FAIL ${tier} stamp covers the tier chip`); }
    await screenshot(page, path.join(OUT, `reveal-${tier}.png`));
    await evaluate(page, `window.__loveGacha.hideReveal(); true`);
    await sleep(400);
  }

  if (page.errors.length) console.error('console errors: ' + page.errors.join(' | '));
  await page.send('Target.closeTarget', { targetId: page.targetId });
} finally {
  server.close();
  await closeChrome(proc);
  await sleep(300);
}
console.log(fails ? `\\n${fails} tier check(s) failed` : '\\nall tier cards clear');
if (fails) process.exitCode = 1;

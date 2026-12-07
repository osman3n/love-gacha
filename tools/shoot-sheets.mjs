import path from 'node:path';
import { serve, launchChrome, openPage, evaluate, screenshot, closeChrome, sleep, ROOT, CDP } from './harness.mjs';

const OUT = path.join(ROOT, '.tmp', 'shots');
const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9333);

try {
  const cdp = await CDP.connect(wsUrl);

  // fresh profile -> welcome sheet (clear the persisted profile first)
  const p1 = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });
  await evaluate(p1, `(function(){ localStorage.clear(); return true; })()`);
  await evaluate(p1, `(function(){ location.reload(); return true; })()`);
  await sleep(1600);
  const welcome = await evaluate(p1, `(function(){
    var w = document.getElementById('sheetWelcome');
    return { open: w.classList.contains('is-open'), cards: w.querySelectorAll('.mini-card, [data-welcome]').length, focus: document.activeElement ? document.activeElement.tagName : null };
  })()`);
  console.log('welcome: ' + JSON.stringify(welcome));
  await screenshot(p1, path.join(OUT, 'sheet-welcome.png'));
  await evaluate(p1, `document.querySelector('#welcomeBody .mini-card').click(); true`);
  await sleep(600);

  const sheets = ['sheetHistory', 'sheetShare', 'sheetSettings', 'sheetBalanced'];
  for (const id of sheets) {
    await evaluate(p1, `window.__loveGacha.openSheet('${id}'); true`);
    await sleep(700);
    const info = await evaluate(p1, `(function(){
      var s = document.getElementById('${id}');
      var panel = s.querySelector('.sheet__panel');
      var r = panel.getBoundingClientRect();
      var scroller = s.querySelector('.sheet__body') || panel;
      return {
        open: s.classList.contains('is-open'),
        panelInView: r.top >= -1 && r.bottom <= innerHeight + 1,
        panelH: Math.round(r.height),
        scrolls: scroller.scrollHeight > scroller.clientHeight + 1,
        hasClose: !!s.querySelector('[data-close]')
      };
    })()`);
    console.log(`${id}: ${JSON.stringify(info)}`);
    if (!info.panelInView) console.error(`  FAIL ${id} panel off-screen`);
    await screenshot(p1, path.join(OUT, id + '.png'));
    await evaluate(p1, `window.__loveGacha.closeSheet('${id}'); true`);
    await sleep(400);
  }

  console.log('console errors: ' + (p1.errors.length ? p1.errors.join(' | ') : 'none'));
  await p1.send('Target.closeTarget', { targetId: p1.targetId });
} finally {
  server.close();
  await closeChrome(proc);
  await sleep(300);
}

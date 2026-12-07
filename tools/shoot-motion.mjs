import { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep, ROOT } from './harness.mjs';

process.env.PORT = process.env.PORT || '8911';

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9337);
const cdp = await CDP.connect(wsUrl);

const page = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });
await sleep(900);

/* first run shows the welcome sheet — pick a card so it is out of the way */
await evaluate(page, `(function(){
  var card = document.querySelector('#welcomeBody .mini-card');
  if (card) card.click();
})()`);
await sleep(600);

const out = {};

/* 1. idle screen — confirm nothing drifts over the copy */
await sleep(4500);
await screenshot(page, ROOT + '/.tmp/shots/m-idle.png');

/* 2. mid-charge: the machine should squash */
await evaluate(page, `document.getElementById('btnSpin').click();`);
await sleep(240);
await screenshot(page, ROOT + '/.tmp/shots/m-charge.png');

/* 3. mid-spin: dial live, slot text cycling */
await sleep(1000);
await screenshot(page, ROOT + '/.tmp/shots/m-spin.png');

/* 4. reveal open, mid-choreography then settled */
await sleep(1600);
await screenshot(page, ROOT + '/.tmp/shots/m-reveal-early.png');
await sleep(1400);
await screenshot(page, ROOT + '/.tmp/shots/m-reveal.png');

out.revealParts = await evaluate(page, `(function(){
  var out = {};
  ['cardTierZh','cardEmoji','cardName','cardChance','cardQuip'].forEach(function(id){
    var el = document.getElementById(id);
    if (!el) { out[id] = 'missing'; return; }
    var cs = getComputedStyle(el);
    out[id] = { anim: cs.animationName, delay: cs.animationDelay, opacity: cs.opacity };
  });
  var acts = document.querySelector('.reveal__actions');
  out.actionsAnim = acts ? getComputedStyle(acts).animationName : 'missing';
  out.rays = getComputedStyle(document.querySelector('.reveal__rays')).animationName;
  return out;
})()`);

/* 5. close, open odds sheet, catch the staggered rows */
await evaluate(page, `window.__loveGacha.hideReveal();`);
await sleep(420);
await evaluate(page, `window.__loveGacha.openSheet('sheetOdds');`);
await sleep(260);
await screenshot(page, ROOT + '/.tmp/shots/m-odds-anim.png');
await sleep(800);
await screenshot(page, ROOT + '/.tmp/shots/m-odds.png');

out.sheetRows = await evaluate(page, `(function(){
  var rows = document.querySelectorAll('#oddsList .odds-row');
  var bars = document.querySelectorAll('#oddsList .odds-bar i');
  return {
    rows: rows.length,
    firstRowAnim: rows[0] ? getComputedStyle(rows[0]).animationName : 'none',
    firstBarAnim: bars[0] ? getComputedStyle(bars[0]).animationName : 'none'
  };
})()`);

/* 6. history sheet after a spin */
await evaluate(page, `window.__loveGacha.closeSheet(); window.__loveGacha.openSheet('sheetHistory');`);
await sleep(700);
await screenshot(page, ROOT + '/.tmp/shots/m-history.png');

out.errors = page.errors.slice();
out.logs = page.logs.slice(-6);

console.log(JSON.stringify(out, null, 2));

await closeChrome(proc);
server.close();

import { launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep, ROOT } from './harness.mjs';

const { proc, wsUrl } = await launchChrome(9353);
const cdp = await CDP.connect(wsUrl);
const page = await openPage(cdp, 'https://osman3n.github.io/love-gacha/', { width: 393, height: 852, scale: 2 });
await sleep(2200);
// Judge the deployed build as a first-time visitor, not the list saved by an
// earlier run in this reused Chrome profile.
await page.send('Runtime.evaluate', { expression: 'try { localStorage.clear(); } catch (e) {}' });
await page.send('Page.navigate', { url: 'https://osman3n.github.io/love-gacha/' });
// Wait for the app bundle instead of guessing at a sleep.
for (let i = 0; i < 40; i++) {
  if (await evaluate(page, 'typeof window.__loveGacha === "object"')) break;
  await sleep(250);
}
await sleep(600);
await evaluate(page, `(function(){ var c=document.querySelector('#welcomeBody .mini-card'); if(c) c.click(); })()`);
await sleep(500);

const out = {};
for (const lang of ['zh', 'en']) {
  await evaluate(page, `window.__loveGacha.setLang('${lang}'); true`);
  await sleep(600);
  out[lang] = await evaluate(page, `(function(){
    var tags = [...document.querySelectorAll('#tagRow .tag')];
    var tops = {}; tags.forEach(function(t){ tops[Math.round(t.getBoundingClientRect().top)] = 1; });
    return {
      lines: Object.keys(tops).length,
      text: tags.map(function(t){ return t.textContent.trim(); }).join(' | ')
    };
  })()`);
}

await evaluate(page, `window.__loveGacha.setLang('en'); true`);
await sleep(500);
await screenshot(page, ROOT + '/.tmp/shots/final-en.png');
await evaluate(page, `window.__loveGacha.setLang('zh'); true`);
await sleep(500);
await screenshot(page, ROOT + '/.tmp/shots/final-zh.png');

/* a real spin on the deployed build */
await evaluate(page, `document.getElementById('btnSpin').click();`);
await sleep(4200);
out.reveal = await evaluate(page, `(function(){
  var card = document.getElementById('card');
  var r = card.getBoundingClientRect();
  return {
    open: document.getElementById('reveal').classList.contains('is-open'),
    inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth,
    tier: document.getElementById('cardTierEn').textContent.trim(),
    name: document.getElementById('cardName').textContent.trim(),
    chance: document.getElementById('cardChance').textContent.trim()
  };
})()`);
await screenshot(page, ROOT + '/.tmp/shots/final-reveal.png');
out.errors = page.errors.slice();

console.log(JSON.stringify(out, null, 2));
await closeChrome(proc);

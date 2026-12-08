import { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } from './harness.mjs';

process.env.PORT = process.env.PORT || '8913';
const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9341);
const cdp = await CDP.connect(wsUrl);
const page = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });
await evaluate(page, 'localStorage.clear()');
await page.send('Page.reload', { ignoreCache: true });
await sleep(1200);

// reveal the promise prize in zh
await evaluate(page, "window.__loveGacha.setLang('zh')");
await sleep(700);
const zhCard = await evaluate(page, `(function(){
  var s = window.__loveGacha.getState();
  var p = s.prizes.filter(function (x) { return x.key === 'promise'; })[0];
  window.__loveGacha.showReveal({ prize: { tier: p.tier, emoji: p.emoji, name: p.name, key: p.key, chance: 1, quip: '' }, chance: 1 });
  return document.querySelector('#cardTierEn').textContent + ' | ' + document.querySelector('#cardTierZh').textContent + ' | ' + document.querySelector('#cardName').textContent + ' | ' + document.querySelector('#cardChance').textContent;
})()`);
console.log('zh card:', zhCard);
await sleep(900);
await screenshot(page, '.tmp/shots/promise-zh-reveal.png');

// switch to en and re-show
await evaluate(page, `window.__loveGacha.hideReveal(); window.__loveGacha.setLang('en');`);
await sleep(700);
const enCard = await evaluate(page, `(function(){
  var s = window.__loveGacha.getState();
  var p = s.prizes.filter(function (x) { return x.key === 'promise'; })[0];
  window.__loveGacha.showReveal({ prize: { tier: p.tier, emoji: p.emoji, name: p.name, key: p.key, chance: 1, quip: '' }, chance: 1 });
  return document.querySelector('#cardTierEn').textContent + ' | ' + document.querySelector('#cardName').textContent + ' | ' + document.querySelector('#cardChance').textContent;
})()`);
console.log('en card:', enCard);
await sleep(900);
await screenshot(page, '.tmp/shots/promise-en-reveal.png');

// odds sheet
await evaluate(page, `window.__loveGacha.hideReveal(); window.__loveGacha.setLang('zh');`);
await sleep(600);
await evaluate(page, `window.__loveGacha.openSheet('sheetOdds')`);
await sleep(900);
await screenshot(page, '.tmp/shots/promise-zh-odds.png');
const odds = await evaluate(page, `(function(){
  var rows = [].slice.call(document.querySelectorAll('#oddsList .odds-row')).map(function (r) {
    return r.querySelector('.odds-row__name').textContent.trim() + ' :: ' + r.querySelector('.odds-row__pct').textContent.trim();
  });
  return rows;
})()`);
console.log('odds rows:', JSON.stringify(odds, null, 1));
console.log('console errors:', page.errors.length ? page.errors : 'none');
server.close();
await closeChrome(proc);

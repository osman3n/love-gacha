import { serve, launchChrome, CDP, openPage, evaluate, closeChrome, sleep } from './harness.mjs';

process.env.PORT = process.env.PORT || '8911';
const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9339);
const cdp = await CDP.connect(wsUrl);
const page = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });
await evaluate(page, 'localStorage.clear()');
await page.send('Page.reload', { ignoreCache: true });
await sleep(1200);

const out = await evaluate(page, `(function(){
  var s = window.__loveGacha.getState();
  var p = s.prizes.filter(function (x) { return x.key === 'promise'; })[0];
  var a = s.prizes.filter(function (x) { return x.key === 'allday'; })[0];
  var total = s.prizes.reduce(function (n, x) { return n + x.weight; }, 0);
  var rows = {};
  s.prizes.forEach(function (x) { if (x.key) rows[x.key] = { tier: x.tier, weight: x.weight, chance: Math.round(x.weight / total * 1000) / 10 }; });
  return { promise: rows.promise, allday: rows.allday, total: total, count: s.prizes.length, last: s.prizes[s.prizes.length - 1].key };
})()`);
console.log(JSON.stringify(out, null, 2));
console.log('console errors:', page.errors.length ? page.errors : 'none');
server.close();
await closeChrome(proc);

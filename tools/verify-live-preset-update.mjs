import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
process.env.PORT = process.env.PORT || '8913';

const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } =
  await import('./harness.mjs');

const LIVE = 'https://osman3n.github.io/love-gacha/';
const out = [];
const ok = (l, x) => out.push('ok   ' + l + (x ? ' — ' + x : ''));
const bad = (l, x) => out.push('FAIL ' + l + (x ? ' — ' + x : ''));
const expect = (l, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) ok(l, JSON.stringify(got));
  else bad(l, 'got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want));
};

/* The stale list a returning visitor really has: the rev-3 shipped daily set. */
const tmp = path.join(HERE, '..', '.tmp', '_live-stale.js');
fs.writeFileSync(tmp, execSync('git show 7162dfc:js/model.js', { encoding: 'utf8' }));
const OLD = require(tmp).PRESETS.daily.map((p, i) => ({
  id: 's' + i, emoji: p.emoji, name: p.name, tier: p.tier, weight: p.weight
}));

const { server } = await serve();
const { proc, wsUrl } = await launchChrome(9341);
const cdp = await CDP.connect(wsUrl);
const page = await openPage(cdp, LIVE, { width: 393, height: 852, scale: 2 });

// Wait for the app bundle to expose its handle before touching storage.
for (let i = 0; i < 40; i++) {
  const ready = await evaluate(page, 'typeof window.__loveGacha === "object"');
  if (ready) break;
  await sleep(250);
}

await evaluate(page, `(function(){
  localStorage.setItem('loveGacha.state.v1', ${JSON.stringify(JSON.stringify({ v: 1, prizes: OLD, history: [] }))});
  return true;
})()`);
await page.send('Page.reload', { ignoreCache: true });
for (let i = 0; i < 40; i++) {
  const ready = await evaluate(page, 'typeof window.__loveGacha === "object"');
  if (ready) break;
  await sleep(250);
}
await sleep(900);

const after = await evaluate(page, `(function(){
  var s = window.__loveGacha.getState();
  var mythic = s.prizes.filter(function(p){return p.tier==='mythic';})[0] || {};
  var legend = s.prizes.filter(function(p){return p.tier==='legendary';})[0] || {};
  return {
    n: s.prizes.length, rev: s.presetRev,
    mythic: mythic.key || mythic.name, legendary: legend.key || legend.name,
    stored: JSON.parse(localStorage.getItem('loveGacha.state.v1')).presetRev,
    shown: (document.getElementById('cardTierEn')||{}).textContent || ''
  };
})()`);

expect('live: stale list gains the swapped grand prize', { mythic: after.mythic, legendary: after.legendary },
  { mythic: 'promise', legendary: 'allday' });
expect('live: thirteen prizes after migration', after.n, 13);
expect('live: revision stamped', after.rev, 3);

/* Prove it through the real UI: the odds sheet must show the voucher on top. */
await evaluate(page, `window.__loveGacha.setLang('zh')`);
await sleep(200);
await evaluate(page, `window.__loveGacha.openSheet('sheetOdds')`);
await sleep(600);
const odds = await evaluate(page, `(function(){
  var rows = [].slice.call(document.querySelectorAll('#oddsList .odds-row__name'));
  return rows.map(function(r){ return r.textContent.trim(); });
})()`);
if (odds.length && /應承/.test(odds[odds.length - 1])) ok('live: voucher listed as the top rarity', odds[odds.length - 1]);
else bad('live: voucher listed as the top rarity', JSON.stringify(odds.slice(-2)));

await screenshot(page, '.tmp/shots/live-mig-odds.png');
await evaluate(page, `window.__loveGacha.closeSheet()`);
await sleep(300);
await screenshot(page, '.tmp/shots/live-mig-play.png');

const errs = page.errors.slice();
if (!errs.length) ok('live: no console errors'); else bad('live: console errors', JSON.stringify(errs));

console.log(out.join('\n'));
const f = out.filter((l) => l.startsWith('FAIL'));
console.log('\n' + (f.length ? f.length + ' CHECK(S) FAILED' : 'ALL ' + out.length + ' CHECKS PASS'));

await closeChrome(proc);
server.close();
process.exit(f.length ? 1 : 0);

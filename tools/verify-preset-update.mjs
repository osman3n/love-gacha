import { execSync } from 'node:child_process';
import fs from 'node:fs';
process.env.PORT = process.env.PORT || '8911';

const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } =
  await import('./harness.mjs');

const results = [];
const ok = (label, extra) => { results.push('ok   ' + label + (extra ? ' — ' + extra : '')); };
const bad = (label, detail) => { results.push('FAIL ' + label + (detail ? ' — ' + detail : '')); };
const expect = (label, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) ok(label, JSON.stringify(got));
  else bad(label, 'got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want));
};

/* The pre-swap list a returning visitor actually has stored: rev-2 daily. */
const STALE = [
  ['🫂', '超長待機抱抱', 'common', 18],
  ['🧋', '一杯珍珠奶茶自由', 'common', 16],
  ['😹', '陪你發癲十分鐘', 'common', 12],
  ['📸', '一張認真合照（我肯影）', 'common', 8],
  ['🎧', '你揀歌我聽足全程', 'common', 7],
  ['🍫', '偷偷買返你鍾意嘅零食', 'common', 7],
  ['☕', '朝早一杯你鍾意嘅咖啡', 'common', 6],
  ['🎬', '陪你睇一部爛片', 'rare', 8],
  ['🍳', '我煮一餐飯（連洗碗）', 'rare', 7],
  ['🧸', '商場公仔隨便揀一隻', 'epic', 4],
  ['🎁', '神秘盲盒禮物', 'epic', 3],
  ['🫡', '「你講咩我都應承」券', 'legendary', 3],
  ['🫶', '全日陪住你（手機熄機）', 'mythic', 1]
];

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9339);
const cdp = await CDP.connect(wsUrl);
const page = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });

async function seedAndReload(stored) {
  await evaluate(page, `(function(){
    localStorage.clear();
    localStorage.setItem('loveGacha.state.v1', ${JSON.stringify(JSON.stringify(stored))});
    return true;
  })()`);
  await page.send('Page.reload', { ignoreCache: true });
  await sleep(1200);
  return evaluate(page, `(function(){
    var s = window.__loveGacha.getState();
    return {
      n: s.prizes.length,
      rev: s.presetRev,
      mythic: (s.prizes.filter(function(p){return p.tier==='mythic';})[0]||{}).key || 'none',
      legendary: (s.prizes.filter(function(p){return p.tier==='legendary';})[0]||{}).key || 'none',
      firstWeight: s.prizes[0].weight,
      storedRev: JSON.parse(localStorage.getItem('loveGacha.state.v1')).presetRev
    };
  })()`);
}

/* 1. a machine still holding the shipped rev-2 list is brought up to date */
const stale = await seedAndReload({ v: 1, prizes: STALE.map(([emoji, name, tier, weight], i) => ({ id: 'x' + i, emoji, name, tier, weight })), history: [] });
expect('stale list picks up the swap', { mythic: stale.mythic, legendary: stale.legendary }, { mythic: 'promise', legendary: 'allday' });
expect('stale list gains the new commons', stale.n, 13);
expect('revision is stamped on the saved machine', stale.storedRev, 3);
await screenshot(page, '.tmp/shots/mig-fresh.png');

/* 2. the update is announced once, then never again */
let toastShown = '';
for (let i = 0; i < 40; i++) {
  await sleep(100);
  toastShown = await evaluate(page, `(function(){
    var host = document.getElementById('toastHost');
    return host ? host.textContent.trim() : '';
  })()`);
  if (/獎品清單已更新|Prize list updated/.test(toastShown)) break;
}
if (/獎品清單已更新|Prize list updated/.test(toastShown)) ok('player is told the list changed', toastShown.replace(/\s+/g, ' '));
else bad('player is told the list changed', 'toastHost = ' + JSON.stringify(toastShown));

await page.send('Page.reload', { ignoreCache: true });
await sleep(2500);
const toastAgain = await evaluate(page, `(function(){
  var host = document.getElementById('toastHost');
  return host ? host.textContent.trim() : '';
})()`);
if (!/獎品清單已更新|Prize list updated/.test(toastAgain)) ok('no repeat notice on the next visit');
else bad('no repeat notice on the next visit', toastAgain);

/* 3. a personalised list is never overwritten */
const mine = STALE.map(([emoji, name, tier, weight], i) => ({ id: 'y' + i, emoji, name, tier, weight }));
mine[0].weight = 30;
mine.push({ id: 'z1', emoji: '🍬', name: '我加嘅獎品', tier: 'common', weight: 5 });
const kept = await seedAndReload({ v: 1, prizes: mine, history: [] });
expect('edited list keeps its own prizes', kept.n, 14);
expect('edited list keeps its own weight', kept.firstWeight, 30);
expect('edited list keeps its own mythic', kept.mythic, 'none');

/* 4. the language switch still works after migration */
await evaluate(page, `window.__loveGacha.setLang('en')`);
await sleep(300);
const en = await evaluate(page, `(function(){
  var t = document.querySelector('#editList [data-role="name"]');
  return { lang: document.documentElement.lang, first: t ? t.value : '' };
})()`);
expect('english still resolves after migration', en.lang, 'en');
await screenshot(page, '.tmp/shots/mig-en.png');

const errs = page.errors.slice();
if (!errs.length) ok('no console errors'); else bad('console errors', JSON.stringify(errs));

console.log(results.join('\n'));
const failures = results.filter((r) => r.startsWith('FAIL'));
console.log('\n' + (failures.length ? failures.length + ' CHECK(S) FAILED' : 'ALL ' + results.length + ' CHECKS PASS'));

await closeChrome(proc);
server.close();
process.exit(failures.length ? 1 : 0);

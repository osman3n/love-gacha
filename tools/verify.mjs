import path from 'node:path';
import { serve, launchChrome, openPage, evaluate, screenshot, closeChrome, sleep, ROOT, CDP } from './harness.mjs';

const OUT = path.join(ROOT, '.tmp', 'shots');
const SIZES = [
  { name: 'pro', width: 393, height: 852 },
  { name: 'promax', width: 430, height: 932 },
  { name: 'pro-zoom', width: 320, height: 693 },
  { name: 'mini', width: 375, height: 667 }
];

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9333);

let failures = 0;
const ok = (name, cond, extra = '') => {
  if (cond) console.log(`  ok   ${name}`);
  else { failures++; console.error(`  FAIL ${name} ${extra}`); }
};

try {
  const cdp = await CDP.connect(wsUrl);

  for (const size of SIZES) {
    console.log(`\n== ${size.name} ${size.width}x${size.height}`);
    const page = await openPage(cdp, url + '/index.html', { width: size.width, height: size.height, scale: 2 });

    // dismiss welcome sheet if present
    await evaluate(page, `
      (function(){
        var w = document.getElementById('sheetWelcome');
        if (w && w.classList.contains('is-open')) {
          document.querySelector('#welcomeBody .mini-card').click();
        }
        return true;
      })()
    `);
    await sleep(700);

    const metrics = await evaluate(page, `(function(){
      var u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u'));
      var app = document.getElementById('app').getBoundingClientRect();
      var dock = document.querySelector('.dock').getBoundingClientRect();
      var spin = document.getElementById('btnSpin').getBoundingClientRect();
      return {
        u: u,
        innerW: innerWidth, innerH: innerHeight,
        appW: Math.round(app.width), appH: Math.round(app.height),
        dockBottom: Math.round(dock.bottom),
        spinH: Math.round(spin.height),
        overflowX: document.documentElement.scrollWidth > innerWidth + 1,
        overflowY: document.documentElement.scrollHeight > innerHeight + 1,
        fontLoaded: document.fonts.check('16px "Bagel Fat One"')
      };
    })()`);

    ok('no horizontal overflow', !metrics.overflowX, JSON.stringify(metrics));
    ok('no vertical overflow', !metrics.overflowY, JSON.stringify(metrics));
    ok('dock fits viewport', metrics.dockBottom <= size.height + 1, `bottom=${metrics.dockBottom} h=${size.height}`);
    ok('spin button tappable (>=44pt)', metrics.spinH >= 44, `h=${metrics.spinH}`);
    ok('display font loaded', metrics.fontLoaded);

    await screenshot(page, path.join(OUT, `${size.name}-play.png`));

    // spin and capture reveal
    await evaluate(page, `document.getElementById('btnSpin').click(); true`);
    let opened = false;
    for (let i = 0; i < 90; i++) {
      await sleep(100);
      try {
        if (await evaluate(page, `document.getElementById('reveal').classList.contains('is-open')`)) { opened = true; break; }
      } catch (err) { /* keep polling */ }
    }
    await sleep(450);
    await screenshot(page, path.join(OUT, `${size.name}-reveal.png`));

    const reveal = await evaluate(page, `(function(){
      var r = document.getElementById('reveal');
      var card = document.getElementById('card');
      var b = card.getBoundingClientRect();
      return {
        open: r.classList.contains('is-open'),
        tier: card.getAttribute('data-tier'),
        name: document.getElementById('cardName').textContent,
        pct: document.getElementById('cardChance').textContent,
        inViewport: b.top >= 0 && b.bottom <= innerHeight + 1 && b.left >= 0 && b.right <= innerWidth + 1,
        cardW: Math.round(b.width), cardH: Math.round(b.height)
      };
    })()`);
    ok('reveal opened', reveal.open);
    ok('card fits viewport', reveal.inViewport, JSON.stringify(reveal));
    ok('card shows a percentage', /%/.test(reveal.pct), reveal.pct);

    if (page.errors.length) {
      failures++;
      console.error('  FAIL console errors: ' + page.errors.join(' | '));
    }

    await page.send('Target.closeTarget', { targetId: page.targetId });
  }

  // functional pass on one viewport
  console.log('\n== functional');
  const page = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });
  await evaluate(page, `(function(){var w=document.getElementById('sheetWelcome'); if(w&&w.classList.contains('is-open')) document.querySelector('#welcomeBody .mini-card').click(); return true;})()`);
  await sleep(400);

  const forgot = await evaluate(page, `(function(){
    var s = window.__loveGacha.getState();
    // fresh profile should have no stored forWhom on the very first run only
    return { forWhom: s.forWhom, prizes: s.prizes.length, history: s.history.length };
  })()`);
  ok('three default fields present', typeof forgot.forWhom === 'string');

  // odds sheet
  await evaluate(page, `document.getElementById('btnOdds').click(); true`);
  await sleep(600);
  const odds = await evaluate(page, `(function(){
    var rows = [...document.querySelectorAll('#oddsList .odds-row')];
    var pcts = rows.map(r => r.querySelector('.odds-row__pct').textContent);
    var sum = pcts.reduce((a,p)=> a + (p.includes('<') ? 0.05 : parseFloat(p)), 0);
    return { count: rows.length, sum: Math.round(sum*10)/10, sheetOpen: document.getElementById('sheetOdds').classList.contains('is-open') };
  })()`);
  ok('odds sheet lists every prize', odds.count === forgot.prizes, JSON.stringify(odds));
  ok('odds sheet percentages sum to ~100', Math.abs(odds.sum - 100) < 1.2, JSON.stringify(odds));
  await screenshot(page, path.join(OUT, 'sheet-odds.png'));

  // editor
  await evaluate(page, `document.querySelector('#sheetOdds [data-close]').click(); true`);
  await sleep(400);
  await evaluate(page, `document.getElementById('btnEdit').click(); true`);
  await sleep(600);
  const editor = await evaluate(page, `(function(){
    var rows = document.querySelectorAll('#editList [data-row]');
    return { rows: rows.length, open: document.getElementById('sheetEdit').classList.contains('is-open') };
  })()`);
  ok('editor lists every prize', editor.rows === forgot.prizes, JSON.stringify(editor));
  await screenshot(page, path.join(OUT, 'sheet-edit.png'));

  // edit a prize name and weight through real input events
  await evaluate(page, `(function(){
    var row = document.querySelector('#editList [data-row]');
    var name = row.querySelector('[data-role="name"]');
    name.value = '测试奖品ABC';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    var num = row.querySelector('[data-role="weightnum"]');
    num.value = '50';
    num.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(700);
  const edited = await evaluate(page, `(function(){
    var s = window.__loveGacha.getState();
    var row = document.querySelector('#editList [data-row]');
    return { name: s.prizes[0].name, weight: s.prizes[0].weight, pct: row.querySelector('[data-role="pct"]').textContent };
  })()`);
  ok('editor updates the model', edited.name === '测试奖品ABC' && edited.weight === 50, JSON.stringify(edited));

  // balanced sheet applies percentages
  await evaluate(page, `document.getElementById('btnBalanced').click(); true`);
  await sleep(500);
  await evaluate(page, `(function(){
    var inputs = [...document.querySelectorAll('#balancedList input[data-role="pct"]')];
    inputs.forEach(function(inp, i){ inp.value = String(i === 0 ? 90 : 10 / Math.max(1, inputs.length - 1)); inp.dispatchEvent(new Event('input',{bubbles:true})); });
    return inputs.length;
  })()`);
  await evaluate(page, `document.getElementById('btnApplyBalanced').click(); true`);
  await sleep(600);
  const balanced = await evaluate(page, `(function(){
    var s = window.__loveGacha.getState();
    var total = s.prizes.reduce((a,p)=>a+p.weight,0);
    var first = s.prizes[0].weight / total * 100;
    return { firstPct: Math.round(first*10)/10, total: Math.round(total*10)/10 };
  })()`);
  ok('balanced probabilities applied', balanced.firstPct > 80 && balanced.firstPct < 100, JSON.stringify(balanced));
  await screenshot(page, path.join(OUT, 'sheet-balanced.png'));

  // share round trip
  const share = await evaluate(page, `(function(){
    document.getElementById('btnEditDone').click();
    window.__loveGacha.closeSheet('sheetBalanced');
    var link = window.__loveGacha.shareLink();
    return { link: link, len: link.length };
  })()`);
  ok('share link is short enough to send', share.len < 3000, `len=${share.len}`);

  const page2 = await openPage(cdp, share.link, { width: 393, height: 852, scale: 2 });
  await sleep(900);
  const shared = await evaluate(page2, `(function(){
    var s = window.__loveGacha.getState();
    return { name: s.prizes[0].name, count: s.prizes.length, token: location.hash };
  })()`);
  ok('shared link reproduces the prize set', shared.count === forgot.prizes && shared.name === '测试奖品ABC' && shared.token === '', JSON.stringify(shared));
  await screenshot(page2, path.join(OUT, 'shared-open.png'));
  await page2.send('Target.closeTarget', { targetId: page2.targetId });

  if (page.errors.length) { failures++; console.error('  FAIL console errors: ' + page.errors.join(' | ')); }
  console.log('\n' + (failures ? `${failures} FAILURES` : 'all checks passed'));
  await page.send('Target.closeTarget', { targetId: page.targetId });
} finally {
  server.close();
  await closeChrome(proc);
  await sleep(300);
}

process.exit(failures ? 1 : 0);

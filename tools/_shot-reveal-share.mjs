process.env.PORT = process.env.PORT || '8917';
const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } = await import('./harness.mjs');

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9347);
const cdp = await CDP.connect(wsUrl);

for (const [lang, w] of [['zh', 393], ['en', 393], ['zh', 320]]) {
  const page = await openPage(cdp, url + '/index.html', { width: w, height: Math.round(w * 2.17), scale: 2 });
  for (let i = 0; i < 40; i++) {
    if (await evaluate(page, 'typeof window.__loveGacha === "object"')) break;
    await sleep(250);
  }
  await evaluate(page, `localStorage.clear()`);
  await page.send('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 40; i++) {
    if (await evaluate(page, 'typeof window.__loveGacha === "object"')) break;
    await sleep(250);
  }
  await sleep(700);
  await evaluate(page, `(function(){ var c=document.querySelector('#welcomeBody .mini-card'); if(c) c.click(); return true; })()`);
  await sleep(400);
  await evaluate(page, `window.__loveGacha.setLang('${lang}')`);
  await sleep(300);

  await evaluate(page, `window.__loveGacha.showReveal({ prize: { tier: 'legendary', emoji: '🫡', name: '「你講咩我都應承」券', key: 'promise', quip: '中大獎啦' }, chance: 1 })`);
  await sleep(1400);

  const geo = await evaluate(page, `(function(){
    var b = document.getElementById('btnSharePrize');
    var r = b.getBoundingClientRect();
    var rows = [...document.querySelectorAll('#reveal .reveal__row')].map(function(row){
      var rr = row.getBoundingClientRect();
      return { top: Math.round(rr.top), bottom: Math.round(rr.bottom), ok: rr.top >= 0 && rr.bottom <= window.innerHeight + 1 };
    });
    return {
      label: document.getElementById('btnSharePrizeLabel').textContent.trim(),
      w: Math.round(r.width), h: Math.round(r.height),
      inView: r.top >= 0 && r.bottom <= window.innerHeight + 1,
      rows: rows,
      text: (function(){
        try { return window.__loveGacha.sharePrize ? 'bound' : 'missing'; } catch (e) { return 'err'; }
      })()
    };
  })()`);
  console.log(lang, w, JSON.stringify(geo));
  await screenshot(page, `.tmp/shots/rshare-${lang}-${w}.png`);
  await cdp.send('Target.closeTarget', { targetId: page.targetId });
}

await closeChrome(proc);
server.close();

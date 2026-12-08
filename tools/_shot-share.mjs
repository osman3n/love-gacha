process.env.PORT = process.env.PORT || '8915';
const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } = await import('./harness.mjs');

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9345);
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

  // pick a recipient, then make sure nothing is covering the dock
  await evaluate(page, `(function(){
    var c = document.querySelector('#welcomeBody .mini-card');
    if (c) c.click();
    return true;
  })()`);
  await sleep(500);
  for (let i = 0; i < 6; i++) {
    const open = await evaluate(page, `(function(){
      var s = document.getElementById('sheetWelcome');
      return !!(s && s.classList.contains('is-open'));
    })()`);
    if (!open) break;
    await evaluate(page, `window.__loveGacha.closeSheet()`);
    await sleep(300);
  }

  await evaluate(page, `window.__loveGacha.setLang('${lang}')`);
  await sleep(500);

  const geo = await evaluate(page, `(function(){
    var b = document.getElementById('btnShareMain');
    var r = b.getBoundingClientRect();
    return {
      label: document.getElementById('btnShareMainLabel').textContent.trim(),
      w: Math.round(r.width), h: Math.round(r.height),
      inView: r.top >= 0 && r.bottom <= window.innerHeight + 1,
      hitsTarget: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b
        || b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
    };
  })()`);
  console.log(lang, w, JSON.stringify(geo));
  await screenshot(page, `.tmp/shots/share-${lang}-${w}.png`);
  await cdp.send('Target.closeTarget', { targetId: page.targetId });
}

await closeChrome(proc);
server.close();

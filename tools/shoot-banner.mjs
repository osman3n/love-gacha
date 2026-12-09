/* Baseline + after shots of the banner only, in both locales and at the narrow
   width, so a redesign can be judged on pixels rather than adjectives. */
import { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } from './harness.mjs';

process.env.PORT = process.env.PORT || '8929';

const TAG = process.argv[2] || 'before';
const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9359);
const cdp = await CDP.connect(wsUrl);

for (const size of [{ n: '393', w: 393, h: 852 }, { n: '320', w: 320, h: 693 }, { n: '430', w: 430, h: 932 }]) {
  const page = await openPage(cdp, url + '/index.html', { width: size.w, height: size.h, scale: 2 });
  for (let i = 0; i < 40; i++) {
    if (await evaluate(page, 'typeof window.__loveGacha === "object"')) break;
    await sleep(250);
  }
  await evaluate(page, 'localStorage.clear()');
  await page.send('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 40; i++) {
    if (await evaluate(page, 'typeof window.__loveGacha === "object"')) break;
    await sleep(250);
  }
  await sleep(800);
  await evaluate(page, '(function(){ var c = document.querySelector("#welcomeBody .mini-card"); if (c) c.click(); return true; })()');
  await sleep(700);

  for (const lang of ['zh', 'en']) {
    await evaluate(page, 'window.__loveGacha.setLang(' + JSON.stringify(lang) + '); true;');
    await sleep(600);
    /* One shot of the ribbon on its own, plus one of the whole top of the page
       so the relationship to the title is visible. */
    await screenshot(page, '.tmp/shots/banner-' + TAG + '-' + lang + '-' + size.n + '.png', { clip: { x: 0, y: 0, width: size.w, height: Math.round(size.h * 0.42) } });
    const metrics = await evaluate(page, [
      '(function(){',
      '  var r = document.getElementById("ribbon");',
      '  var b = r.getBoundingClientRect();',
      '  var cs = getComputedStyle(r);',
      '  var text = r.textContent.trim();',
      '  return {',
      '    text: text,',
      '    w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top),',
      '    lines: Math.round(b.height / parseFloat(cs.lineHeight) / 10) / 10,',
      '    font: cs.fontFamily.split(",")[0].replace(/"/g, ""),',
      '    size: Math.round(parseFloat(cs.fontSize) * 10) / 10,',
      '    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1',
      '  };',
      '})()'
    ].join('\n'));
    console.log(TAG + ' ' + lang + ' ' + size.n + ' — ' + JSON.stringify(metrics));
  }
  await cdp.send('Target.closeTarget', { targetId: page.targetId });
}

await closeChrome(proc);
server.close();

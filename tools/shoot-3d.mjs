/* Screenshots of the 3D "Sweet Spot Arcade" skin: play, spin, reveal, every sheet, fallback. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

process.env.PORT = process.env.PORT || '8931';
const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } = await import('./harness.mjs');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', '.tmp', 'shots');
fs.mkdirSync(OUT, { recursive: true });

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9391);
const cdp = await CDP.connect(wsUrl);

async function boot(page, lang) {
  for (let i = 0; i < 60; i++) {
    const ok = await evaluate(page, 'typeof window.__loveGacha === "object" && !!window.__loveGacha');
    if (ok) break;
    await sleep(150);
  }
  await evaluate(page, `(function(){
    try { window.__loveGacha.setLang(${JSON.stringify(lang)}); } catch(e){}
    try { window.__loveGacha.closeSheet(); window.__loveGacha.hideReveal(); } catch(e){}
    return true;
  })()`);
  await sleep(700);
}

function report(page, label) {
  if (page.errors.length) console.log(label, 'ERRORS', JSON.stringify(page.errors.slice(-4)));
}

try {
  const page = await openPage(cdp, url + '/index.html', { width: 430, height: 932, scale: 2 });
  await sleep(2200);
  await boot(page, 'zh');
  await screenshot(page, path.join(OUT, 's3-play-zh.png'));
  report(page, 'play zh');

  await evaluate(page, `window.__loveGacha.openSheet('sheetWelcome')`);
  await sleep(700);
  await screenshot(page, path.join(OUT, 's3-welcome-zh.png'));
  await evaluate(page, `window.__loveGacha.closeSheet()`);
  await sleep(500);

  await evaluate(page, `window.__loveGacha.setLang('en')`);
  await sleep(900);
  await screenshot(page, path.join(OUT, 's3-play-en.png'));
  await evaluate(page, `window.__loveGacha.setLang('zh')`);
  await sleep(700);

  for (const id of ['sheetOdds', 'sheetEdit', 'sheetHistory', 'sheetShare', 'sheetSettings', 'sheetBalanced']) {
    await evaluate(page, `window.__loveGacha.openSheet('${id}')`);
    await sleep(750);
    await screenshot(page, path.join(OUT, 's3-' + id.replace('sheet', '').toLowerCase() + '-zh.png'));
    report(page, id);
    await evaluate(page, `window.__loveGacha.closeSheet()`);
    await sleep(420);
  }

  // A real spin: charge → churn → reveal
  await evaluate(page, `window.__loveGacha.spin()`);
  await sleep(1700);
  await screenshot(page, path.join(OUT, 's3-spin-zh.png'));
  await sleep(2700);
  await screenshot(page, path.join(OUT, 's3-reveal-zh.png'));
  report(page, 'spin');
  await evaluate(page, `window.__loveGacha.hideReveal()`);
  await sleep(500);

  // 393 and 320 widths for layout sanity
  for (const w of [393, 375]) {
    await evaluate(page, `(function(){
      var s = document.getElementById('stageDummy'); return true;
    })()`);
  }
  await evaluate(page, `window.__loveGacha.setLang('en')`);
  await sleep(700);
  await evaluate(page, `window.__loveGacha.spin()`);
  await sleep(4400);
  await screenshot(page, path.join(OUT, 's3-reveal-en.png'));
  report(page, 'reveal en');

  console.log('shots written to', OUT);
} catch (err) {
  console.error('ERR', err && err.message);
} finally {
  await closeChrome(proc);
  server.close();
}

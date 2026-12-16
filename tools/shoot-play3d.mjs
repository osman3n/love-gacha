/* Screenshots of the 3D draw film, the focused view and the English skin. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
process.env.PORT = process.env.PORT || '8942';
const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } = await import('./harness.mjs');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', '.tmp', 'shots');
fs.mkdirSync(OUT, { recursive: true });

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9399);
const cdp = await CDP.connect(wsUrl);

async function waitFor(page, expr, tries = 80, ms = 150) {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(page, expr)) return true; } catch (e) {}
    await sleep(ms);
  }
  return false;
}

try {
  const page = await openPage(cdp, url + '/index.html', { width: 430, height: 932, scale: 2 });
  await waitFor(page, 'typeof window.__loveGacha === "object" && typeof window.LoveGachaScene === "object"');
  await sleep(1000);
  await evaluate(page, `(function(){ window.__loveGacha.closeSheet(); window.__loveGacha.setLang('zh'); return true; })()`);
  await sleep(900);
  await screenshot(page, path.join(OUT, 'p3-play-zh.png'));

  await evaluate(page, 'window.__loveGacha.spin(); true');
  await sleep(300);
  await screenshot(page, path.join(OUT, 'p3-coin.png'));
  await sleep(430);
  await screenshot(page, path.join(OUT, 'p3-charge.png'));
  await sleep(600);
  await screenshot(page, path.join(OUT, 'p3-spin.png'));
  await sleep(800);
  await screenshot(page, path.join(OUT, 'p3-eject.png'));
  await sleep(650);
  await screenshot(page, path.join(OUT, 'p3-open.png'));
  await waitFor(page, `document.getElementById('reveal').classList.contains('is-open')`, 60, 100);
  await sleep(600);
  await screenshot(page, path.join(OUT, 'p3-reveal-zh.png'));
  await evaluate(page, 'window.__loveGacha.hideReveal(); true');
  await sleep(600);

  await evaluate(page, `document.getElementById('btnView3d').click(); true`);
  await sleep(700);
  await screenshot(page, path.join(OUT, 'p3-view-zh.png'));
  await evaluate(page, 'window.__loveGacha.setViewing(false); true');
  await sleep(500);

  await evaluate(page, `window.__loveGacha.setLang('en'); true`);
  await sleep(800);
  await screenshot(page, path.join(OUT, 'p3-play-en.png'));
  await evaluate(page, `document.getElementById('btnView3d').click(); true`);
  await sleep(700);
  await screenshot(page, path.join(OUT, 'p3-view-en.png'));

  console.log('errors:', page.errors.length ? page.errors.slice(0, 3) : 'none');
  console.log('shots in', OUT);
} catch (err) {
  console.error('ERR', err && err.stack || err);
} finally {
  await closeChrome(proc);
  server.close();
}

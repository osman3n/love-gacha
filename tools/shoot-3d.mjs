/* Screenshots of the 3D skin: idle, pointer-tilted, spinning, reveal, sheet. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

process.env.PORT = process.env.PORT || '8941';
const { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } = await import('./harness.mjs');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', '.tmp', 'shots');
fs.mkdirSync(OUT, { recursive: true });

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9388);
const cdp = await CDP.connect(wsUrl);

async function boot(page, lang) {
  for (let i = 0; i < 40; i++) {
    const ok = await evaluate(page, 'typeof window.__loveGacha === "object"');
    if (ok) break;
    await sleep(250);
  }
  await evaluate(page, 'localStorage.clear()');
  await page.send('Page.reload', { ignoreCache: true });
  await sleep(900);
  for (let i = 0; i < 40; i++) {
    const ok = await evaluate(page, 'typeof window.__loveGacha === "object"');
    if (ok) break;
    await sleep(250);
  }
  await sleep(500);
  await evaluate(page, 'window.__loveGacha.closeSheet()');
  await evaluate(page, 'window.__loveGacha.setLang(' + JSON.stringify(lang) + ')');
  await sleep(500);
  await evaluate(page, 'window.__loveGacha.closeSheet()');
  await sleep(400);
  await evaluate(page, 'document.getElementById("btnMusic").click()');
}

const SIZES = [
  ['pro', 393, 852],
  ['promax', 430, 932],
  ['small', 320, 693]
];

for (const [name, width, height] of SIZES) {
  const page = await openPage(cdp, url + '/index.html', { width, height, scale: 2 });
  await boot(page, 'zh');
  await evaluate(page, 'window.__loveGacha.setLang("zh"); document.body.offsetHeight;');
  await sleep(400);
  await screenshot(page, path.join(OUT, '3d-idle-' + name + '.png'));

  // pointer tilt
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: width - 30, y: 150 });
  await sleep(700);
  const tilt = await evaluate(page, 'JSON.stringify({ry: document.getElementById("machine").style.getPropertyValue("--m-ry"), rx: document.getElementById("machine").style.getPropertyValue("--m-rx")})');
  console.log(name, 'tilt vars', tilt);
  await screenshot(page, path.join(OUT, '3d-tilt-' + name + '.png'));

  // spinning
  await evaluate(page, 'document.getElementById("btnSpin").click()');
  await sleep(1250);
  await screenshot(page, path.join(OUT, '3d-spin-' + name + '.png'));

  // reveal open
  for (let i = 0; i < 80; i++) {
    const open = await evaluate(page, 'document.getElementById("reveal").classList.contains("is-open")');
    if (open) break;
    await sleep(250);
  }
  await sleep(1300);
  await screenshot(page, path.join(OUT, '3d-reveal-' + name + '.png'));
  await evaluate(page, 'window.__loveGacha.hideReveal()');
  await sleep(500);

  if (name === 'pro') {
    await evaluate(page, 'window.__loveGacha.openSheet("sheetOdds")');
    await sleep(800);
    await screenshot(page, path.join(OUT, '3d-odds.png'));
    await evaluate(page, 'window.__loveGacha.closeSheet("sheetOdds")');
    await sleep(400);
    await evaluate(page, 'window.__loveGacha.setLang("en")');
    await sleep(600);
    await screenshot(page, path.join(OUT, '3d-idle-en.png'));
  }

  if (page.errors.length) console.log(name, 'errors:', page.errors.slice(0, 5));
  await page.send('Target.closeTarget', { targetId: page.targetId });
}

server.close();
await closeChrome(proc);
await cdp.close();
console.log('shots in', OUT);

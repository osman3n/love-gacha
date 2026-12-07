import fs from 'node:fs';
import path from 'node:path';
import { serve, launchChrome, openPage, evaluate, closeChrome, sleep, ROOT, CDP } from './harness.mjs';

// Render the SVG icon to the two PNG sizes the web manifest declares,
// so an iOS "add to home screen" gets a real icon instead of a screenshot.
const svg = fs.readFileSync(path.join(ROOT, 'assets/icon.svg'), 'utf8');
const b64 = Buffer.from(svg).toString('base64');

const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
html,body{margin:0;padding:0;background:#2a0b24;overflow:hidden}
img{display:block;width:100vw;height:100vh;object-fit:cover}
</style></head><body><img src="/assets/icon.svg"></body></html>`;
fs.writeFileSync(path.join(ROOT, '.tmp', 'icon-render.html'), html);

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9333);

try {
  const cdp = await CDP.connect(wsUrl);
  for (const size of [512, 180]) {
    const page = await openPage(cdp, url + '/.tmp/icon-render.html', { width: size, height: size, scale: 1 });
    await sleep(600);
    const shot = await page.send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: 0, y: 0, width: size, height: size, scale: 1 },
      captureBeyondViewport: false
    });
    const out = path.join(ROOT, 'assets', `icon-${size}.png`);
    fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
    console.log(`${out} ${fs.statSync(out).size} bytes`);
    await page.send('Target.closeTarget', { targetId: page.targetId });
  }
} finally {
  server.close();
  await closeChrome(proc);
  await sleep(300);
}

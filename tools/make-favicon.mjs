import fs from 'node:fs';
import path from 'node:path';
import { launchChrome, openPage, closeChrome, sleep, ROOT, CDP } from './harness.mjs';
import { serve } from './harness.mjs';

// Chrome still asks for /favicon.ico even when a <link rel="icon"> exists.
// Ship a real root-level ICO so that request is a 200, not a console error.
const sizes = [32, 48];
const pngs = [];

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9333);

try {
  const cdp = await CDP.connect(wsUrl);
  for (const size of sizes) {
    fs.writeFileSync(
      path.join(ROOT, '.tmp', 'icon-render.html'),
      `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
html,body{margin:0;padding:0;background:#2a0b24;overflow:hidden}
img{display:block;width:100vw;height:100vh}
</style></head><body><img src="/assets/icon.svg"></body></html>`
    );
    const page = await openPage(cdp, url + '/.tmp/icon-render.html', { width: size, height: size, scale: 1 });
    await sleep(500);
    const shot = await page.send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: 0, y: 0, width: size, height: size, scale: 1 }
    });
    pngs.push({ size, data: Buffer.from(shot.data, 'base64') });
    await page.send('Target.closeTarget', { targetId: page.targetId });
  }
} finally {
  server.close();
  await closeChrome(proc);
  await sleep(300);
}

// ICO container with embedded PNG payloads (valid since Vista, universally used).
const count = pngs.length;
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);      // reserved
header.writeUInt16LE(1, 2);      // type: icon
header.writeUInt16LE(count, 4);  // image count

const entries = [];
let offset = 6 + count * 16;
for (const p of pngs) {
  const e = Buffer.alloc(16);
  e.writeUInt8(p.size >= 256 ? 0 : p.size, 0); // width
  e.writeUInt8(p.size >= 256 ? 0 : p.size, 1); // height
  e.writeUInt8(0, 2);                          // palette
  e.writeUInt8(0, 3);                          // reserved
  e.writeUInt16LE(1, 4);                       // colour planes
  e.writeUInt16LE(32, 6);                      // bits per pixel
  e.writeUInt32LE(p.data.length, 8);           // size of payload
  e.writeUInt32LE(offset, 12);                 // offset of payload
  offset += p.data.length;
  entries.push(e);
}

const ico = Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
const out = path.join(ROOT, 'favicon.ico');
fs.writeFileSync(out, ico);
console.log(out, ico.length, 'bytes,', count, 'images');

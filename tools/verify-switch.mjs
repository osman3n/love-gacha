// Regression guard for the Settings toggle switches.
// The knob is a ::after pseudo-element: the global `*` border-box reset does
// not reach pseudo-elements, so without an explicit `box-sizing: border-box`
// its 2px borders inflate it to 26px and the knob protrudes outside the track.
process.env.PORT = process.env.PORT || '8931';
import { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } from './harness.mjs';

const results = [];
function check(name, pass, detail) {
  results.push({ name: name, pass: !!pass });
  console.log((pass ? 'PASS  ' : 'FAIL  ') + name + (detail !== undefined ? ' — ' + detail : ''));
}

const probe = `(function(){
  var sws = [].slice.call(document.querySelectorAll('#sheetSettings .switch'));
  return sws.map(function(sw){
    var a = getComputedStyle(sw, '::after');
    var m = new DOMMatrix(a.transform === 'none' ? 'matrix(1,0,0,1,0,0)' : a.transform);
    var boxW = parseFloat(a.width), boxH = parseFloat(a.height);
    var left = parseFloat(a.left) + m.e, top = parseFloat(a.top) + m.f;
    var r = sw.getBoundingClientRect();
    return {
      checked: sw.getAttribute('aria-checked'),
      innerW: sw.clientWidth, innerH: sw.clientHeight,
      boxSizing: a.boxSizing, width: boxW, height: boxH,
      left: left, top: top, right: left + boxW, bottom: top + boxH,
      fits: left >= -0.01 && top >= -0.01 && left + boxW <= sw.clientWidth + 0.01 && top + boxH <= sw.clientHeight + 0.01,
      rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }
    };
  });
})()`;

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9361);
const cdp = await CDP.connect(wsUrl);
try {
  const page = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });
  for (let i = 0; i < 40; i++) {
    if (await evaluate(page, 'typeof window.__loveGacha === "object" && !!window.__loveGacha.openSheet')) break;
    await sleep(250);
  }
  await evaluate(page, '(function(){ var g=window.__loveGacha; g.closeSheet(); g.setLang("zh"); g.openSheet("sheetSettings"); })()');
  await sleep(900);

  const sws = await evaluate(page, probe);
  check('settings sheet lists its toggles', sws.length >= 3, sws.length + ' switches');

  const boxed = sws.every(s => s.boxSizing === 'border-box' && s.width === 22 && s.height === 22);
  check('every knob is a 22px border-box circle', boxed, sws.map(s => s.boxSizing + '/' + s.width + 'x' + s.height).join(', '));

  const inside = sws.every(s => s.fits && s.right <= s.innerW + 0.01 && s.bottom <= s.innerH + 0.01);
  check('every knob stays inside the 52x30 track', inside, sws.map(s => 'x ' + s.left + '–' + s.right + '/' + s.innerW + ', y ' + s.top + '–' + s.bottom + '/' + s.innerH).join(' | '));

  const on = sws.filter(s => s.checked === 'true');
  const off = sws.filter(s => s.checked === 'false');
  check('checked knob sits at the right end, 2px clear', on.length > 0 && on.every(s => Math.abs(s.left - 24) < 0.01 && Math.abs(s.right - 46) < 0.01));
  check('unchecked knob sits at the left end, 2px clear', off.length > 0 && off.every(s => Math.abs(s.left - 2) < 0.01 && Math.abs(s.right - 24) < 0.01));

  const first = await evaluate(page, '(function(){ var sw=document.querySelector("#sheetSettings .switch"); var was=sw.getAttribute("aria-checked"); sw.click(); return was + ">" + sw.getAttribute("aria-checked"); })()');
  await sleep(400);
  const flipped = await evaluate(page, probe);
  check('clicking a toggle flips it and moves its knob', /^(true>false|false>true)$/.test(first) && flipped[0].checked !== sws[0].checked && flipped[0].fits, first + ' · now ' + flipped[0].left + '–' + flipped[0].right);
  await evaluate(page, '(function(){ var sw=document.querySelector("#sheetSettings .switch"); sw.click(); })()');
  await sleep(400);

  const boxes = sws.map(s => s.rect);
  const top = boxes[0].y, bottom = boxes[boxes.length - 1].y + boxes[boxes.length - 1].h;
  const clip = { x: Math.max(0, boxes[0].x - 90), y: Math.max(0, top - 22), width: 200, height: bottom - top + 44 };
  await screenshot(page, '.tmp/shots/switch-fix.png', { clip: clip });
  console.log('shot .tmp/shots/switch-fix.png');
} finally {
  try { await cdp.close(); } catch (e) {}
  await closeChrome(proc).catch(() => {});
  server.close();
}
const failed = results.filter(r => !r.pass).length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' checks passed');
process.exit(failed ? 1 : 0);

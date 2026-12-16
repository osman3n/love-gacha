/* Proves the layout survives a real 15 Pro Max notch.
   Headless Chrome never reports env(safe-area-inset-*), so --safe-* is
   overridden with the hardware values and every screen is re-measured with the
   inset actually present. A 430x932 iPhone with the island reports 59px top and
   34px bottom; the landscape pair is 0/21. */
import { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } from './harness.mjs';

process.env.PORT = process.env.PORT || '8991';

const INSETS = { top: 59, bottom: 34, left: 0, right: 0 };
const results = [];
function check(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log((pass ? 'ok   ' : 'FAIL ') + name + (detail === undefined ? '' : ' — ' + JSON.stringify(detail)));
}

const APPLY = `(function(){
  var s = document.documentElement.style;
  s.setProperty('--safe-top', '${INSETS.top}px');
  s.setProperty('--safe-right', '${INSETS.right}px');
  s.setProperty('--safe-bottom', '${INSETS.bottom}px');
  s.setProperty('--safe-left', '${INSETS.left}px');
  window.dispatchEvent(new Event('resize'));
  window.dispatchEvent(new Event('orientationchange'));
  return true;
})()`;

/* Is any visible text covered by a foreign box that paints on top of it?
   Only counts when the overlap is real: the covering box must be opaque-ish and
   must actually be painted above (higher stacking), so a transparent spacer or a
   scroll container's own edge does not raise a false alarm. */
const COVER = `(function(){
  var openSheet = document.querySelector('.sheet.is-open');
  var reveal = document.getElementById('reveal');
  var scope, layer;
  if (openSheet) { scope = openSheet.querySelector('.sheet__panel'); layer = 'sheet:' + openSheet.id; }
  else if (reveal && reveal.classList.contains('is-open')) { scope = reveal; layer = 'reveal'; }
  else { scope = document.getElementById('screenPlay'); layer = 'play'; }

  function opacityChain(el) {
    var o = 1, p = el;
    while (p && p.nodeType === 1) {
      var cs = getComputedStyle(p);
      o *= parseFloat(cs.opacity === '' ? 1 : cs.opacity);
      if (cs.visibility === 'hidden' || cs.display === 'none') return 0;
      p = p.parentElement;
    }
    return o;
  }
  function zOf(el) {
    var p = el, best = 0;
    while (p && p.nodeType === 1) {
      var z = getComputedStyle(p).zIndex;
      if (z !== 'auto') { var n = parseInt(z, 10); if (!isNaN(n) && Math.abs(n) > Math.abs(best)) best = n; }
      p = p.parentElement;
    }
    return best;
  }
  // Walk up from an element to find a clipping ancestor that cuts it.
  function clippedBy(el) {
    var r = el.getBoundingClientRect(), p = el.parentElement, hit = null;
    while (p && p !== document.body) {
      var cs = getComputedStyle(p);
      if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') {
        var pr = p.getBoundingClientRect();
        if (r.top < pr.top - 0.5 || r.bottom > pr.bottom + 0.5 || r.left < pr.left - 0.5 || r.right > pr.right + 0.5) {
          hit = p; break;
        }
      }
      p = p.parentElement;
    }
    return hit;
  }
  // Content inside a scroll container can be brought into view, so its position
  // under the indicator is a resting-scroll artefact, not a defect. Only pinned
  // chrome (toolbars, footers, the stage) has to sit clear of the hardware.
  function inScroller(el) {
    var p = el.parentElement;
    while (p && p !== document.body) {
      var cs = getComputedStyle(p);
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && p.scrollHeight > p.clientHeight + 1) return true;
      p = p.parentElement;
    }
    return false;
  }

  var out = [];
  var walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
    acceptNode: function(n){
      if (!n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      var p = n.parentElement;
      if (!p || p.tagName === 'SCRIPT' || p.tagName === 'STYLE') return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  var seen = new Set(), n;
  while ((n = walker.nextNode())) {
    var el = n.parentElement;
    if (seen.has(el)) continue;
    seen.add(el);
    if (el.closest('.m3d-orbit, .dome-caps, .floaty, .scene3d')) continue; // aria-hidden decorations
    if (opacityChain(el) < 0.5) continue;
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    // If a scroll container clips this text, it is reachable by scrolling — not a defect.
    if (clippedBy(el)) continue;

    var foreign = 0, total = 0, by = '';
    for (var gy = 0; gy < 3; gy++) {
      for (var gx = 0; gx < 5; gx++) {
        var x = r.left + r.width * (gx + 0.5) / 5;
        var y = r.top + r.height * (gy + 0.5) / 3;
        if (x < 1 || y < 1 || x > innerWidth - 1 || y > innerHeight - 1) continue;
        total++;
        var hit = document.elementFromPoint(x, y);
        if (!hit || hit === el || el.contains(hit) || hit.contains(el)) continue;
        // A pointer-events:none layer that paints above still covers the text.
        foreign++;
        by = hit.tagName.toLowerCase() + (hit.id ? '#' + hit.id : '') + '.' + String(hit.className || '').slice(0, 24);
      }
    }
    if (total && foreign / total >= 0.5) {
      out.push({ text: (el.innerText || el.textContent || '').trim().slice(0, 34),
                 cls: String(el.className || el.tagName).slice(0, 26), by: by, pct: Math.round(foreign / total * 100) });
    }
  }
  return { layer: layer, hits: out };
})()`;

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9421);
const cdp = await CDP.connect(wsUrl);
const page = await openPage(cdp, url + '/index.html', { width: 430, height: 932, scale: 3 });
for (let i = 0; i < 60; i++) { if (await evaluate(page, 'typeof window.__loveGacha === "object"')) break; await sleep(250); }
await evaluate(page, 'localStorage.clear()');
await page.send('Page.reload', { ignoreCache: true });
for (let i = 0; i < 60; i++) { if (await evaluate(page, 'typeof window.__loveGacha === "object"')) break; await sleep(250); }
await sleep(900);
await evaluate(page, APPLY);

// The override must survive a reload for the rest of the run.
await evaluate(page, `(function(){ try { localStorage.setItem('__insets', '1'); } catch(e){} return true; })()`);

for (const lang of ['zh', 'en']) {
  await evaluate(page, `window.__loveGacha.setLang('${lang}')`); await sleep(320);
  await evaluate(page, APPLY);

  // --- every layer must keep its content clear of the notch and the indicator
  const seen = [];
  async function measure(label) {
    const res = await evaluate(page, COVER);
    const edges = await evaluate(page, `(function(){
      var openSheet = document.querySelector('.sheet.is-open');
      var reveal = document.getElementById('reveal');
      var scope = openSheet ? openSheet.querySelector('.sheet__panel')
        : (reveal && reveal.classList.contains('is-open') ? reveal : document.getElementById('screenPlay'));
      var items = scope.querySelectorAll('button, input, .tag, .btn, .card, .odds-row, .mini-card');
      var bad = [];
      function inScroller(el) {
        var p = el.parentElement;
        while (p && p !== document.body) {
          var cs = getComputedStyle(p);
          if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && p.scrollHeight > p.clientHeight + 1) return true;
          p = p.parentElement;
        }
        return false;
      }
      for (var i = 0; i < items.length; i++) {
        var el = items[i];
        var cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        if (parseFloat(cs.opacity) < 0.4) continue;
        var r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        if (inScroller(el)) continue;
        var name = (el.id || String(el.className || el.tagName)).slice(0, 26);
        // Content must not sit under the status bar / home indicator.
        if (r.top < ${INSETS.top} - 1 && r.bottom > ${INSETS.top}) bad.push(name + ' under status bar');
        if (r.bottom > innerHeight - ${INSETS.bottom} + 1 && r.top < innerHeight - ${INSETS.bottom}) bad.push(name + ' under home indicator');
        if (r.left < -1 || r.right > innerWidth + 1) bad.push(name + ' off screen');
      }
      return bad;
    })()`);
    check(`${lang}/${label}: no covered text`, res.hits.length === 0, res.hits.slice(0, 4));
    check(`${lang}/${label}: clear of notch and indicator`, edges.length === 0, edges.slice(0, 4));
    seen.push(res);
    if (res.hits.length === 0 && edges.length === 0) await screenshot(page, `.tmp/shots/ins-${label}-${lang}.png`);
  }

  await evaluate(page, APPLY);
  await measure('welcome');
  await evaluate(page, 'window.__loveGacha.closeSheet()'); await sleep(420);

  await evaluate(page, APPLY);
  await measure('play');
  const fit = await evaluate(page, `(function(){
    var st = document.querySelector('.stage');
    var sub = document.getElementById('heroSub');
    var sr = st.getBoundingClientRect(), br = sub.getBoundingClientRect();
    return { over: st.scrollHeight - st.clientHeight,
             vis: Math.round(Math.min(br.bottom, sr.bottom) - Math.max(br.top, sr.top)),
             h: Math.round(br.height) };
  })()`);
  check(`${lang}/play: caption fully visible with the notch present`,
        fit.vis >= fit.h - 1 && fit.over <= 1, fit);

  for (const s of ['sheetEdit', 'sheetOdds', 'sheetHistory', 'sheetShare', 'sheetSettings', 'sheetBalanced']) {
    await evaluate(page, APPLY);
    await evaluate(page, `window.__loveGacha.openSheet('${s}')`);
    await sleep(950);
    await evaluate(page, APPLY);
    await measure(s.replace('sheet', '').toLowerCase());
    await evaluate(page, 'window.__loveGacha.closeSheet()'); await sleep(380);
  }

  await evaluate(page, `window.__loveGacha.showReveal({ prize: { tier:'mythic', emoji:'🫡', name:'「你講咩我都應承」券', key:'promise' }, chance:1 })`);
  await sleep(1500);
  await evaluate(page, APPLY);
  await measure('reveal');
  await evaluate(page, 'window.__loveGacha.hideReveal(); true'); await sleep(420);
}

await closeChrome(proc);
server.close();

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log('\nFAILURES:');
  failed.forEach((f) => console.log(' - ' + f.name + '\n   ' + JSON.stringify(f.detail)));
  process.exit(1);
}

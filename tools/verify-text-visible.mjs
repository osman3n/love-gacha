/* Walks every screen and every sheet in both languages and proves the copy is
   actually readable to a person: no clipped text, no ellipsis truncation, no
   raw i18n key leaks, nothing pushed outside the viewport, no copy buried
   under another layer, and no text smaller than a readable floor.

   Scope is the topmost visible layer only — an open sheet, else the result
   card, else the play screen — because that is what the user is looking at.
   Decoration (confetti, memes, floating emoji, canvas) is excluded: it is
   deliberately allowed to fly off-screen. */
import { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } from './harness.mjs';

process.env.PORT = process.env.PORT || '8931';

const MIN_FONT = 9; // px, the floor for the smallest chrome label

const results = [];
function check(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log((pass ? 'ok   ' : 'FAIL ') + name + (detail === undefined ? '' : ' — ' + JSON.stringify(detail)));
}

const SCAN = `(function () {
  var MIN_FONT = ${MIN_FONT};
  var DECOR = '.confetti,.meme,.fu,.floaty,.aurora,.grain,.reveal__rays,.stamp,#fxCanvas,#memeLayer,#toastHost,.chute__ball,.dial,.dome-caps,.m3d-orbit,.scene3d,.toy,.machine__base,.legs,.btn__shine,.screen--flash';
  var openSheet = document.querySelector('.sheet.is-open');
  var reveal = document.getElementById('reveal');
  var scope;
  var layer;
  if (openSheet) { scope = openSheet.querySelector('.sheet__panel'); layer = 'sheet'; }
  else if (reveal && reveal.classList.contains('is-open')) { scope = reveal; layer = 'reveal'; }
  else { scope = document.getElementById('screenPlay'); layer = 'play'; }
  if (!scope) return { layer: 'none', items: [] };

  var out = [];
  var seen = new Set();
  function isDecor(el) { try { return el.matches(DECOR) || !!el.closest(DECOR); } catch (e) { return false; } }
  function visible(el) {
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (parseFloat(cs.opacity) < 0.5) return false;
    var r = el.getBoundingClientRect();
    return r.width >= 1 && r.height >= 1;
  }
  // Text that sits in a scroll container is simply further down the list: it is
  // reachable and must not be reported as clipped. Text cut by a NON-scrollable
  // overflow:hidden ancestor is a genuine defect because nothing can reveal it.
  function clipState(el) {
    var r = el.getBoundingClientRect();
    var scrollable = false;
    var clippedBy = '';
    var p = el.parentElement;
    while (p && p !== document.body && p !== document.documentElement) {
      var cs = getComputedStyle(p);
      var oy = cs.overflowY;
      var ox = cs.overflowX;
      if (oy !== 'visible' || ox !== 'visible') {
        var pr = p.getBoundingClientRect();
        var inside = r.top >= pr.top - 0.5 && r.bottom <= pr.bottom + 0.5 &&
                     r.left >= pr.left - 0.5 && r.right <= pr.right + 0.5;
        if (!inside) {
          var canScrollY = (oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 1;
          var canScrollX = (ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth + 1;
          if (canScrollY || canScrollX) scrollable = true;
          else if (!clippedBy) clippedBy = p.tagName.toLowerCase() + '.' + String(p.className || '').slice(0, 20);
        }
      }
      p = p.parentElement;
    }
    // Reachable by scrolling wins: a scroll container further up means the text
    // can still be brought on screen, so only a dead clip is a defect.
    return { scrollable: scrollable, hard: scrollable ? '' : clippedBy };
  }

  var walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
    acceptNode: function (n) {
      if (!n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      var p = n.parentElement;
      if (!p) return NodeFilter.FILTER_REJECT;
      if (p.tagName === 'SCRIPT' || p.tagName === 'STYLE') return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  var n;
  while ((n = walker.nextNode())) {
    var el = n.parentElement;
    if (seen.has(el)) continue;
    seen.add(el);
    if (isDecor(el) || !visible(el)) continue;
    var cs = getComputedStyle(el);
    var r = el.getBoundingClientRect();
    var text = (el.innerText || el.textContent || '').trim();
    if (!text) continue;
    var fs = parseFloat(cs.fontSize);
    // A decorative shimmer child inflates scrollWidth without clipping the text.
    var hasShine = !!el.querySelector('.btn__shine');
    var clip = clipState(el);
    var entry = {
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      cls: String(el.className || '').slice(0, 40),
      text: text.slice(0, 48),
      fs: Math.round(fs * 10) / 10,
      clipX: hasShine ? 0 : el.scrollWidth - el.clientWidth,
      clipY: el.scrollHeight - el.clientHeight,
      ellipsis: cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1,
      nowrapTrunc: cs.whiteSpace === 'nowrap' && el.scrollWidth > el.clientWidth + 1,
      outX: !clip.scrollable && (Math.round(r.right) > window.innerWidth + 1 || Math.round(r.left) < -1),
      outY: !clip.scrollable && (Math.round(r.bottom) > window.innerHeight + 1 || Math.round(r.top) < -1),
      hard: clip.hard,
      tooSmall: fs < MIN_FONT,
      covered: false,
      cover: ''
    };
    if (!entry.outX && !entry.outY && !clip.scrollable) {
      try {
        var cx = Math.min(Math.max(r.left + r.width / 2, 1), window.innerWidth - 2);
        var cy = Math.min(Math.max(r.top + r.height / 2, 1), window.innerHeight - 2);
        var hit = document.elementFromPoint(cx, cy);
        if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) {
          entry.covered = true;
          entry.cover = hit.tagName.toLowerCase() + '#' + (hit.id || '') + '.' + String(hit.className || '').slice(0, 24);
        }
      } catch (e) { /* point off-screen */ }
    }
    out.push(entry);
  }
  return { layer: layer, items: out };
})()`;

const KEY_LEAK = `(function(){
  var bad = [];
  var re = /^(dock|spin|reveal|editor|odds|history|share|settings|welcome|toast|hero|gate|meta|tier)\\.[A-Za-z0-9_.]+$/;
  var openSheet = document.querySelector('.sheet.is-open');
  var scope = openSheet ? openSheet.querySelector('.sheet__panel')
    : (document.getElementById('reveal').classList.contains('is-open') ? document.getElementById('reveal')
    : document.getElementById('screenPlay'));
  scope.querySelectorAll('*').forEach(function (el) {
    if (el.children.length) return;
    var t = (el.textContent || '').trim();
    if (re.test(t)) bad.push(t);
  });
  return bad;
})()`;

function bad(items) {
  return items.filter((e) => e.clipX > 1 || e.clipY > 3 || e.ellipsis || e.nowrapTrunc || e.outX || e.outY || e.covered || e.tooSmall || e.hard);
}

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9361);
const cdp = await CDP.connect(wsUrl);

const SIZES = [
  { name: 'pro', w: 393, h: 852 },
  { name: 'promax', w: 430, h: 932 },
  { name: 'pro-zoom', w: 320, h: 693 },
  { name: 'mini', w: 375, h: 667 }
];

for (const size of SIZES) {
  const page = await openPage(cdp, `${url}/index.html`, { width: size.w, height: size.h, scale: 2 });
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
  await sleep(700);

  for (const lang of ['zh', 'en']) {
    await evaluate(page, `window.__loveGacha.setLang('${lang}')`);
    await sleep(220);

    // 1) first-run welcome
    let scan = await evaluate(page, SCAN);
    check(`${size.name}/${lang}: welcome copy readable (${scan.items.length} strings)`, bad(scan.items).length === 0, bad(scan.items).slice(0, 3));
    check(`${size.name}/${lang}: welcome has no raw language keys`, (await evaluate(page, KEY_LEAK)).length === 0, await evaluate(page, KEY_LEAK));
    await screenshot(page, `.tmp/shots/qa-welcome-${lang}-${size.w}.png`);
    await evaluate(page, 'window.__loveGacha.closeSheet()');
    await sleep(380);

    // 2) play screen
    scan = await evaluate(page, SCAN);
    check(`${size.name}/${lang}: play copy readable (${scan.items.length} strings)`, bad(scan.items).length === 0, bad(scan.items).slice(0, 4));
    check(`${size.name}/${lang}: play has no raw language keys`, (await evaluate(page, KEY_LEAK)).length === 0, await evaluate(page, KEY_LEAK));
    // A scrolling stage must still show its whole stack at rest. This is the
    // check that catches a caption pushed below the fold, which a scroll-aware
    // visibility walk deliberately tolerates.
    const fit = await evaluate(page, `(function(){
      var st = document.querySelector('.stage');
      var id = ['heroTitle', 'heroSub'];
      var over = st.scrollHeight - st.clientHeight;
      var cut = id.filter(function (k) {
        var el = document.getElementById(k);
        if (!el) return true;
        var sr = st.getBoundingClientRect(), br = el.getBoundingClientRect();
        return br.bottom > sr.bottom + 1 || br.top < sr.top - 1;
      });
      return { over: over, cut: cut };
    })()`);
    check(`${size.name}/${lang}: the play stack fits without scrolling`, fit.cut.length === 0 && fit.over <= 1, fit);
    await screenshot(page, `.tmp/shots/qa-play-${lang}-${size.w}.png`);

    // 3) every sheet
    for (const sheet of ['sheetEdit', 'sheetOdds', 'sheetHistory', 'sheetShare', 'sheetSettings', 'sheetBalanced', 'sheetEggs']) {
      await evaluate(page, `window.__loveGacha.openSheet('${sheet}')`);
      await sleep(430);
      // let the slide-in finish so nothing is measured mid-transition
      for (let g = 0; g < 30; g++) {
        const settled = await evaluate(page, `(function(){
          var p = document.querySelector('.sheet.is-open .sheet__panel');
          if (!p) return false;
          var t = getComputedStyle(p).transform;
          var still = !t || t === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(t);
          return still && p.getBoundingClientRect().top < window.innerHeight;
        })()`);
        if (settled) break;
        await sleep(150);
      }
      scan = await evaluate(page, SCAN);
      check(`${size.name}/${lang}: ${sheet.replace('sheet', '').toLowerCase()} copy readable (${scan.items.length})`, bad(scan.items).length === 0, bad(scan.items).slice(0, 3));
      check(`${size.name}/${lang}: ${sheet.replace('sheet', '').toLowerCase()} has no raw language keys`, (await evaluate(page, KEY_LEAK)).length === 0, await evaluate(page, KEY_LEAK));
      await screenshot(page, `.tmp/shots/qa-${sheet.replace('sheet', '').toLowerCase()}-${lang}-${size.w}.png`);
      await evaluate(page, 'window.__loveGacha.closeSheet()');
      await sleep(320);
    }

    // 4) result card, one per tier
    for (const tier of ['mythic', 'legendary', 'epic', 'rare', 'common']) {
      await evaluate(page, `window.__loveGacha.showReveal({ prize: { tier: '${tier}', emoji: '🫡', name: '「你講咩我都應承」券', key: 'promise' }, chance: 1 })`);
      await sleep(1150);
      scan = await evaluate(page, SCAN);
      check(`${size.name}/${lang}: ${tier} card readable (${scan.items.length})`, bad(scan.items).length === 0, bad(scan.items).slice(0, 3));
      check(`${size.name}/${lang}: ${tier} card has no raw language keys`, (await evaluate(page, KEY_LEAK)).length === 0, await evaluate(page, KEY_LEAK));
      if (tier === 'mythic') await screenshot(page, `.tmp/shots/qa-reveal-${lang}-${size.w}.png`);
      await evaluate(page, 'window.__loveGacha.hideReveal(); true');
      await sleep(330);
    }
  }

  await cdp.send('Target.closeTarget', { targetId: page.targetId });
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

/* QA the reveal share button as a REPEATED action, not a single tap.
   Every other share suite proves one tap works; this one proves the tenth tap
   in a row still shares what is on screen, that a stale reveal cannot leak the
   previous prize, that rapid taps cannot pile notifications on each other, that
   the button recovers its label, and that BOTH share paths behave in both
   locales (native share stays silent, the clipboard fallback reports). */
import { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } from './harness.mjs';

process.env.PORT = process.env.PORT || '8923';

const checks = [];
function ok(name, pass, detail) {
  checks.push({ name, pass, detail });
  console.log((pass ? 'ok   ' : 'FAIL ') + name + (detail === undefined ? '' : ' — ' + JSON.stringify(detail)));
}

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9353);
const cdp = await CDP.connect(wsUrl);

/* In-page stub: records every share attempt and installs window.__shareRestore
   as its own teardown, so a check can stub, click, then restore. */
const STUB = [
  'window.__hs = function () {',
  '  var calls = (window.__shareCalls = []);',
  '  var realShare = navigator.share;',
  '  var realClipboard = navigator.clipboard;',
  '  navigator.share = function (p) { calls.push({ kind: "native", payload: p }); return Promise.resolve(); };',
  '  try {',
  '    Object.defineProperty(navigator, "clipboard", {',
  '      configurable: true,',
  '      value: { writeText: function (t) { calls.push({ kind: "clip", text: t }); return Promise.resolve(); } }',
  '    });',
  '  } catch (e) { /* clipboard not configurable here */ }',
  '  window.__shareRestore = function () {',
  '    navigator.share = realShare;',
  '    try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: realClipboard }); } catch (e) {}',
  '  };',
  '  /* navigator.share lives on the prototype, so delete cannot remove it. */',
  '  window.__dropNativeShare = function () { navigator.share = null; };',
  '  window.__toastCount = function () { return document.querySelectorAll("#toastHost .toast").length; };',
  '};'
].join('\n');

const SHOW = function (prizeExpr, chance) {
  return '(function(){ window.__loveGacha.showReveal({ prize: ' + prizeExpr + ', chance: ' + chance + ' }); return true; })()';
};

const PRIZE = {
  mythic: '{ tier: "mythic", emoji: "\\u{1FAB1}", name: "\\u300c\\u4f60\\u8b1b\\u5481\\u6211\\u90fd\\u61c9\\u627f\\u300d\\u5238", key: "promise" }',
  boba: '{ tier: "common", emoji: "\\u{1F9CB}", name: "\\u4e00\\u676f\\u73cd\\u73e0\\u5976\\u8336\\u81ea\\u7531", key: "boba" }',
  movie: '{ tier: "rare", emoji: "\\u{1F3AC}", name: "\\u966a\\u4f60\\u7747\\u4e00\\u90e8\\u721b\\u7247", key: "movie" }'
};

const HAN = /[\u4e00-\u9fff]/;
const SIZES = [
  { name: 'pro', w: 393, h: 852 },
  { name: 'promax', w: 430, h: 932 }
];

async function bootFresh(page) {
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
  await evaluate(page, '(function(){ var c = document.querySelector("#welcomeBody .mini-card"); if (c) c.click(); return true; })()');
  await sleep(400);
}

for (const size of SIZES) {
  const page = await openPage(cdp, url + '/index.html', { width: size.w, height: size.h, scale: 2 });
  await bootFresh(page);

  /* 1) Ten taps in a row alternating between two prizes: every tap must fire
        exactly one share carrying the prize that is on screen at that moment. */
  await evaluate(page, STUB + '; window.__hs(); true;');
  const rows = [];
  for (let i = 0; i < 10; i++) {
    const prize = i % 2 === 0 ? PRIZE.mythic : PRIZE.boba;
    await evaluate(page, SHOW(prize, 12));
    await sleep(60);
    const before = await evaluate(page, 'window.__shareCalls.length');
    await evaluate(page, 'document.getElementById("btnSharePrize").click(); true');
    await sleep(50);
    const after = await evaluate(page, 'window.__shareCalls.length');
    const text = await evaluate(page, '(function(){ var c = window.__shareCalls[window.__shareCalls.length - 1]; return c && c.payload ? String(c.payload.text || "") : ""; })()');
    rows.push({ i, fired: after === before + 1, text });
  }
  await evaluate(page, 'window.__shareRestore(); true;');
  ok(size.name + ': ten taps each fire exactly one share', rows.every(function (r) { return r.fired; }),
    rows.filter(function (r) { return !r.fired; }).length + ' missed');
  ok(size.name + ': every tap shares the prize that is on screen now',
    rows.filter(function (r) { return r.i % 2 === 0; }).every(function (r) { return /whatever you say|你講咩/.test(r.text); }) &&
    rows.filter(function (r) { return r.i % 2 === 1; }).every(function (r) { return /bubble tea|珍珠奶茶/.test(r.text); }),
    rows.slice(0, 3).map(function (r) { return r.text.slice(0, 40); }));

  /* 2) A reveal drawn, closed, then redrawn: the old prize must not leak. */
  await evaluate(page, STUB + '; window.__hs(); true;');
  await evaluate(page, SHOW(PRIZE.mythic, 1));
  await evaluate(page, 'window.__loveGacha.hideReveal(); true;');
  await sleep(260);
  await evaluate(page, SHOW(PRIZE.boba, 30));
  await sleep(80);
  await evaluate(page, 'document.getElementById("btnSharePrize").click(); true');
  await sleep(80);
  const staleText = await evaluate(page, '(function(){ var c = window.__shareCalls[window.__shareCalls.length - 1]; return c && c.payload ? String(c.payload.text || "") : ""; })()');
  await evaluate(page, 'window.__shareRestore(); true;');
  ok(size.name + ': a stale reveal cannot share the previous prize', /bubble tea|珍珠奶茶/.test(staleText), staleText);

  /* 3) Triple tap: notifications must stack, never land on each other. */
  await evaluate(page, STUB + '; window.__hs(); true;');
  await evaluate(page, SHOW(PRIZE.movie, 8));
  await sleep(80);
  await evaluate(page, '(function(){ var b = document.getElementById("btnSharePrize"); b.click(); b.click(); b.click(); return true; })()');
  await sleep(800);
  const stack = await evaluate(page, [
    '(function(){',
    '  var cards = document.querySelectorAll("#toastHost .toast");',
    '  var boxes = []; var overlap = 0;',
    '  for (var i = 0; i < cards.length; i++) {',
    '    var r = cards[i].getBoundingClientRect();',
    '    if (!r.height) continue;',
    '    for (var j = 0; j < boxes.length; j++) {',
    '      var o = boxes[j];',
    '      if (!(r.bottom <= o.top + 2 || r.top >= o.bottom - 2 || r.right <= o.left + 2 || r.left >= o.right - 2)) overlap++;',
    '    }',
    '    boxes.push(r);',
    '  }',
    '  return { total: cards.length, visible: boxes.length, overlap: overlap };',
    '})()'
  ].join('\n'));
  await evaluate(page, 'window.__shareRestore(); true;');
  ok(size.name + ': triple tap does not pile notifications on each other', stack.overlap === 0, stack);

  /* 4) Both locales, BOTH share paths. Native share reports nothing on screen
        (the OS sheet is the feedback). The clipboard fallback must say so in
        whichever language is on screen right now. */
  for (const lang of ['zh', 'en']) {
    await evaluate(page, 'window.__loveGacha.setLang(' + JSON.stringify(lang) + '); true;');
    await sleep(240);
    await evaluate(page, SHOW(PRIZE.mythic, 1));
    await sleep(120);
    const label = await evaluate(page, 'document.getElementById("btnSharePrizeLabel").textContent.trim()');

    await evaluate(page, STUB + '; window.__hs(); true;');
    /* Clear leftovers from the earlier stack check so the count is about THIS tap. */
    const toastsBefore = await evaluate(page, '(function(){ document.getElementById("toastHost").innerHTML = ""; return document.querySelectorAll("#toastHost .toast").length; })()');
    await evaluate(page, 'document.getElementById("btnSharePrize").click(); true;');
    await sleep(320);
    const native = await evaluate(page, [
      '(function(){',
      '  var c = window.__shareCalls[window.__shareCalls.length - 1] || null;',
      '  return { calls: window.__shareCalls.length,',
      '           text: c && c.payload ? String(c.payload.text || "") : "",',
      '           toasts: document.querySelectorAll("#toastHost .toast").length };',
      '})()'
    ].join('\n'));

    /* Stub first (it re-installs navigator.share), then drop the native path. */
    await evaluate(page, '(function(){ window.__hs(); window.__dropNativeShare(); return true; })()');
    await evaluate(page, 'document.getElementById("btnSharePrize").click(); true;');
    await sleep(620);
    const clip = await evaluate(page, [
      '(function(){',
      '  var c = window.__shareCalls[window.__shareCalls.length - 1] || null;',
      '  var t = document.querySelectorAll("#toastHost .toast .toast__text");',
      '  return { calls: window.__shareCalls.length,',
      '           text: c && c.text ? String(c.text) : "",',
      '           toast: t.length ? t[t.length - 1].textContent.trim() : "" };',
      '})()'
    ].join('\n'));
    await evaluate(page, 'window.__shareRestore(); true;');

    const detail = { label: label, native: native, clip: clip };
    if (lang === 'zh') {
      ok('zh: reveal share is fully Chinese',
        /分享/.test(label) && /我啱啱抽到/.test(native.text), detail);
    } else {
      ok('en: reveal share has no Chinese left', !HAN.test(label + native.text + clip.text), detail);
    }
    ok(lang + ': native share announces nothing on screen', native.toasts === toastsBefore, detail);
    ok(lang + ': the clipboard fallback reports in the same language',
      Boolean(clip.toast) && (lang === 'zh' ? HAN.test(clip.toast) : !HAN.test(clip.toast)), detail);
    ok(lang + ': the clipboard fallback carries both the prize and the link',
      /#p=/.test(clip.text) && /Odds|機會率/.test(clip.text), detail);

    await screenshot(page, '.tmp/shots/rshare-rep-' + lang + '-' + size.w + '.png');
    await evaluate(page, 'window.__loveGacha.hideReveal(); true;');
    await sleep(260);
  }

  /* 5) The button must be usable again after a copy, not stuck showing "Copied". */
  await evaluate(page, 'window.__loveGacha.setLang("en"); true;');
  await sleep(200);
  await evaluate(page, SHOW(PRIZE.movie, 8));
  await sleep(120);
  await evaluate(page, '(function(){ window.__hs(); window.__dropNativeShare(); return true; })()');
  await evaluate(page, 'document.getElementById("btnSharePrize").click(); true;');
  const immediate = await evaluate(page, 'document.getElementById("btnSharePrizeLabel").textContent.trim()');
  await sleep(1900);
  const later = await evaluate(page, [
    '(function(){',
    '  var b = document.getElementById("btnSharePrize");',
    '  return { label: document.getElementById("btnSharePrizeLabel").textContent.trim(),',
    '           enabled: !b.disabled, inView: (function(){',
    '             var r = b.getBoundingClientRect();',
    '             return r.top >= 0 && r.bottom <= window.innerHeight && r.width > 0; })() };',
    '})()'
  ].join('\n'));
  await evaluate(page, 'window.__shareRestore(); true;');
  ok(size.name + ': the share button comes back after a copy',
    /Share/.test(later.label) && later.enabled === true && later.inView === true,
    { immediate: immediate, later: later });

  await cdp.send('Target.closeTarget', { targetId: page.targetId });
}

await closeChrome(proc);
server.close();

const failed = checks.filter(function (c) { return !c.pass; }).length;
console.log('\n' + (checks.length - failed) + '/' + checks.length + ' checks passed');
if (failed) process.exit(1);

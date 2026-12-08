/**
 * Language coverage check.
 *
 * Boots the real page, then for each locale asserts that:
 *   - no Simplified-Chinese-only glyph survives anywhere in visible chrome
 *   - the English build really is English (no Han characters outside prizes)
 *   - every visible string changed when the language changed
 * The first switch is driven through the Settings UI, so the control the user
 * will actually press is the one under test; later switches use setLang().
 */
import path from 'node:path';
import {
  serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep, ROOT
} from './harness.mjs';

process.env.PORT = process.env.PORT || '8907';

const OUT = path.join(ROOT, '.tmp', 'shots');

// Characters that only exist in Simplified Chinese; any of them means a leak.
// (概 and 率 are shared by both scripts, so they cannot be used as evidence.)
const SIMPLIFIED = /[奖设置记录发对关门个这来时东动关闭书气样员单标态梦境历戏剧术]/;

// Strings that are deliberately identical in both locales (the Latin brand line).
/* "FOR MY BF/GF/US" is deliberate Latin branding, identical in both locales.
   Only the unset-recipient tagline is localised. */
const LOCALE_AGNOSTIC = ['forLine'];

let failures = 0;
function ok(name, cond, detail) {
  if (cond) console.log('  ok   ' + name);
  else {
    failures++;
    console.error('  FAIL ' + name + (detail ? '\n         ' + detail : ''));
  }
}

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9335);
const cdp = await CDP.connect(wsUrl);
const page = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });

const collect = () => evaluate(page, `(function(){
  var ids = ['heroTitle','heroSub','forLine','btnSpinLabel','btnEdit','btnOdds','btnShare','btnHistory','btnPreset'];
  var out = {};
  ids.forEach(function(id){ var el = document.getElementById(id); if (el) out[id] = el.textContent.replace(/\\s+/g,' ').trim(); });
  return {
    strings: out,
    tags: [...document.querySelectorAll('#tagRow .tag')].map(function(e){ return e.textContent.trim(); }),
    lang: document.documentElement.lang,
    title: document.title,
    locale: window.__loveGacha.locale()
  };
})()`);

try {
  // First run opens the welcome sheet; choose an option so the machine is live.
  await evaluate(page, `(function(){
    var w = document.getElementById('sheetWelcome');
    if (w && w.classList.contains('is-open')) {
      var card = document.querySelector('#welcomeBody .mini-card');
      if (card) card.click();
    }
    return true;
  })()`);
  await sleep(700);

  // ---------- Traditional Chinese, forced so the browser cannot decide
  await evaluate(page, `window.__loveGacha.setLang('zh'); true`);
  await sleep(500);
  const zh = await collect();
  await screenshot(page, path.join(OUT, 'lang-zh.png'));

  ok('zh locale active', zh.locale === 'zh', JSON.stringify(zh.locale));
  ok('zh html lang is zh-Hant-HK', zh.lang === 'zh-Hant-HK', zh.lang);
  ok('zh title is Traditional', /情侶扭蛋機/.test(zh.title), zh.title);

  const zhText = Object.keys(zh.strings).map((k) => zh.strings[k]).join(' ') + ' ' + zh.tags.join(' ');
  ok('zh has no Simplified-only glyphs', !SIMPLIFIED.test(zhText), zhText);
  ok('zh uses Hong Kong wording', /機會率|獎品|抽獎紀錄|分享俾/.test(zhText), zhText);
  ok('zh spin label is localised', /開始抽獎|再來一次/.test(zh.strings.btnSpinLabel), zh.strings.btnSpinLabel);

  // ---------- English, through the real Settings control
  await evaluate(page, `document.getElementById('btnSettings').click(); true`);
  await sleep(600);
  const chips = await evaluate(page, `(function(){
    return [...document.querySelectorAll('#settingsBody .tier-chip')].map(function(c){ return c.textContent.trim(); });
  })()`);
  ok('language chips rendered', chips.indexOf('English') >= 0, JSON.stringify(chips));

  await evaluate(page, `(function(){
    var chips = [...document.querySelectorAll('#settingsBody .tier-chip')];
    var en = chips.filter(function(c){ return c.textContent.trim() === 'English'; })[0];
    if (en) en.click();
    return !!en;
  })()`);
  await sleep(700);
  await evaluate(page, `window.__loveGacha.closeSheet('sheetSettings'); true`);
  await sleep(600);
  await screenshot(page, path.join(OUT, 'lang-en.png'));

  const en = await collect();
  ok('en locale active', en.locale === 'en', JSON.stringify(en.locale));
  ok('en html lang is en', en.lang === 'en', en.lang);
  ok('en title is English', /Capsule Machine/.test(en.title), en.title);

  const enText = Object.keys(en.strings).map((k) => en.strings[k]).join(' ') + ' ' + en.tags.join(' ');
  ok('en chrome has no Han characters', !/[\u4e00-\u9fff]/.test(enText), enText);
  const unchanged = Object.keys(zh.strings).filter((k) => zh.strings[k] === en.strings[k]
    && LOCALE_AGNOSTIC.indexOf(k) === -1);
  ok('every visible string changed', unchanged.length === 0, 'unchanged: ' + unchanged.join(', '));
  const tagsChanged = zh.tags.join('|') !== en.tags.join('|');
  ok('stat tags changed', tagsChanged, zh.tags.join('|') + '  ->  ' + en.tags.join('|'));

  // The four status chips must each render their whole label. They may wrap to
  // a second line on a narrow phone; truncation is what we will not accept.
  for (const loc of ['zh', 'en']) {
    const lines = await evaluate(page, `(function(){
      var row = document.getElementById('tagRow');
      var tags = [...document.querySelectorAll('#tagRow .tag')];
      var rowRect = row.getBoundingClientRect();
      var clipped = tags.filter(function(t){ return t.scrollWidth > t.clientWidth + 1; })
                        .map(function(t){ return t.textContent.trim(); });
      var spilled = tags.filter(function(t){
        var r = t.getBoundingClientRect();
        return r.right > rowRect.right + 1 || r.left < rowRect.left - 1;
      }).map(function(t){ return t.textContent.trim(); });
      return { count: tags.length, clipped: clipped, spilled: spilled };
    })()`);
    ok('every stat tag shows its whole text (' + loc + ')',
       lines.count === 4 && lines.clipped.length === 0 && lines.spilled.length === 0,
       JSON.stringify(lines));
  }

  // ---------- the user's prize data must never be translated
  const data = await evaluate(page, `(function(){
    var s = window.__loveGacha.getState();
    return { first: s.prizes[0].name, count: s.prizes.length };
  })()`);
  ok('prize data stays as written', /超長待機抱抱|一杯|陪你/.test(data.first), JSON.stringify(data));

  // ---------- sheets repaint too
  await evaluate(page, `window.__loveGacha.openSheet('sheetEdit'); true`);
  await sleep(700);
  const editor = await evaluate(page, `(function(){
    var title = document.getElementById('editTitle').textContent.trim();
    var chip = document.querySelector('#editList .tier-chip');
    var add = document.getElementById('btnAddPrize').textContent.trim();
    var done = document.getElementById('btnEditDone').textContent.trim();
    var all = title + ' ' + (chip ? chip.textContent : '') + ' ' + add + ' ' + done;
    return { title: title, chip: chip ? chip.textContent.trim() : '', add: add, done: done,
             hasHan: /[\\u4e00-\\u9fff]/.test(all), raw: all };
  })()`);
  ok('editor sheet repainted in English', !editor.hasHan, JSON.stringify(editor));
  await screenshot(page, path.join(OUT, 'lang-en-editor.png'));

  // ---------- the reveal speaks English too
  const reveal = await evaluate(page, `(function(){
    window.__loveGacha.closeSheet('sheetEdit');
    var s = window.__loveGacha.getState();
    window.__loveGacha.showReveal({ prize: s.prizes[0], chance: 12.5, tier: 'rare' });
    return {
      chance: document.getElementById('cardChance').textContent.trim(),
      again: document.getElementById('btnAgain').textContent.trim(),
      claim: document.getElementById('btnClaim').textContent.trim(),
      accept: document.getElementById('btnAccept').textContent.trim()
    };
  })()`);
  await sleep(500);
  const revealText = reveal.chance + ' ' + reveal.again + ' ' + reveal.claim + ' ' + reveal.accept;
  ok('reveal card is English', !/[\u4e00-\u9fff]/.test(revealText), JSON.stringify(reveal));
  ok('chance reads as a percentage', /12\.5/.test(revealText), reveal.chance);
  await screenshot(page, path.join(OUT, 'lang-en-reveal.png'));
  await evaluate(page, `window.__loveGacha.hideReveal(); true`);
  await sleep(500);

  // ---------- auto follows the browser
  const auto = await evaluate(page, `(function(){
    window.__loveGacha.setLang('auto');
    return { locale: window.__loveGacha.locale(), nav: navigator.language };
  })()`);
  ok('auto resolves to a supported locale', ['zh', 'en'].indexOf(auto.locale) >= 0, JSON.stringify(auto));

  // ---------- the choice survives a reload
  await evaluate(page, `window.__loveGacha.setLang('en'); true`);
  await sleep(300);
  await page.send('Page.reload', { ignoreCache: true });
  await sleep(1800);
  const after = await evaluate(page, `(function(){
    return { lang: document.documentElement.lang, locale: window.__loveGacha.locale(),
             title: document.title, spin: document.getElementById('btnSpinLabel').textContent.trim() };
  })()`);
  ok('English persists across reload', after.locale === 'en' && after.lang === 'en', JSON.stringify(after));
  ok('reloaded chrome is English', !/[\u4e00-\u9fff]/.test(after.spin), after.spin);

  if (page.errors.length) {
    failures++;
    console.error('  FAIL console errors: ' + page.errors.slice(0, 5).join(' | '));
  } else {
    console.log('  ok   no console errors');
  }
} finally {
  server.close();
  await closeChrome(proc);
}

console.log('\n' + (failures ? failures + ' FAILURE(S)' : 'language check passed'));
process.exit(failures ? 1 : 0);

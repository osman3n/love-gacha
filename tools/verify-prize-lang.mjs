/**
 * Built-in prize names follow the language switch; anything the player typed
 * stays exactly as written. Runs against the local server in a real Chrome.
 */
import path from 'node:path';
import { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep, ROOT } from './harness.mjs';

const OUT = path.join(ROOT, '.tmp', 'shots');
const results = [];
const ok = (name, pass, detail) => {
  results.push({ name, pass });
  console.log(`${pass ? '  ok  ' : '  FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
};

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9337);
const cdp = await CDP.connect(wsUrl);

try {
  const page = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });
  await sleep(1800);

  // Start clean so the default daily preset is what we test.
  await page.send('Runtime.evaluate', { expression: 'localStorage.clear()' });
  await page.send('Page.navigate', { url: url + '/index.html' });
  await sleep(1800);

  // Close the first-run welcome sheet.
  await evaluate(page, `(function(){ if (window.__loveGacha) window.__loveGacha.closeSheet(); return true; })()`);
  await sleep(400);

  // --- Chinese default -----------------------------------------------------
  let zh = await evaluate(page, `(function(){
    var g = window.__loveGacha;
    g.setLang('zh');
    return {
      locale: g.locale(),
      tag: document.documentElement.lang,
      firstEditorName: document.querySelector('#editList [data-role="name"]') ? null : null
    };
  })()`);

  await evaluate(page, `(function(){ window.__loveGacha.openSheet('sheetEdit'); return true; })()`);
  await sleep(500);

  const zhNames = await evaluate(page, `(function(){
    return Array.prototype.map.call(
      document.querySelectorAll('#editList [data-role="name"]'),
      function (i) { return i.value; }
    );
  })()`);

  await evaluate(page, `(function(){ window.__loveGacha.closeSheet(); return true; })()`);
  await sleep(300);

  // --- English -------------------------------------------------------------
  await evaluate(page, `(function(){ window.__loveGacha.setLang('en'); return true; })()`);
  await sleep(500);
  const enLocale = await evaluate(page, `(function(){ return { locale: window.__loveGacha.locale(), tag: document.documentElement.lang }; })()`);

  await evaluate(page, `(function(){ window.__loveGacha.openSheet('sheetEdit'); return true; })()`);
  await sleep(500);
  const enNames = await evaluate(page, `(function(){
    return Array.prototype.map.call(
      document.querySelectorAll('#editList [data-role="name"]'),
      function (i) { return i.value; }
    );
  })()`);
  await screenshot(page, path.join(OUT, 'prizes-en-editor.png'));

  ok('zh editor lists the default prizes', zhNames.length >= 10, zhNames.length + ' rows');
  ok('zh names are Traditional Chinese', /[\u4e00-\u9fff]/.test(zhNames[0]), zhNames[0]);
  ok('en switch applies', enLocale.locale === 'en' && enLocale.tag === 'en', JSON.stringify(enLocale));
  ok('en editor has the same prize count', enNames.length === zhNames.length, enNames.length + ' rows');
  ok('en prize names are English', !/[\u4e00-\u9fff]/.test(enNames[0]), enNames[0]);
  ok('every prize name actually changed', zhNames.every((n, i) => n !== enNames[i]));

  // --- the stored data must NOT have been rewritten ------------------------
  const stored = await evaluate(page, `(function(){
    var g = window.__loveGacha.getState();
    return { name: g.prizes[0].name, key: g.prizes[0].key };
  })()`);
  ok('switching language never rewrites stored names', /[\u4e00-\u9fff]/.test(stored.name) && stored.key === 'hug', JSON.stringify(stored));

  // --- a player-typed prize stays in its own words in both locales ---------
  await evaluate(page, `(function(){
    var input = document.querySelector('#editList [data-role="name"]');
    input.value = '我寫嘅獎品';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.blur();
    return true;
  })()`);
  await sleep(500);

  const typedEn = await evaluate(page, `(function(){
    var i = document.querySelector('#editList [data-role="name"]');
    return { value: i.value, key: window.__loveGacha.getState().prizes[0].key };
  })()`);
  ok('typed prize keeps its own words in English', typedEn.value === '我寫嘅獎品', JSON.stringify(typedEn));
  ok('typing detaches the translation key', !typedEn.key, JSON.stringify(typedEn));

  await evaluate(page, `(function(){ window.__loveGacha.setLang('zh'); return true; })()`);
  await sleep(300);
  const typedZh = await evaluate(page, `(function(){ return document.querySelector('#editList [data-role="name"]').value; })()`);
  ok('typed prize is unchanged back in Chinese', typedZh === '我寫嘅獎品', typedZh);

  // --- the reveal card localises too --------------------------------------
  await evaluate(page, `(function(){ window.__loveGacha.closeSheet(); window.__loveGacha.setLang('en'); return true; })()`);
  await sleep(300);
  const revealName = await evaluate(page, `(function(){
    var g = window.__loveGacha;
    var p = g.getState().prizes.filter(function (x) { return x.key === 'boba'; })[0];
    g.setLang('en');
    g.showReveal({ prize: { tier: p.tier, emoji: p.emoji, name: p.name, key: p.key, chance: 16, quip: '', chinese: true } });
    return document.getElementById('cardName').textContent;
  })()`);
  ok('reveal card shows the English name', /bubble tea/i.test(revealName), revealName);
  await sleep(400);
  await screenshot(page, path.join(OUT, 'prizes-en-reveal.png'));

  const errors = page.errors.filter((e) => !/favicon/i.test(e));
  ok('no console errors', errors.length === 0, errors.join(' | ') || 'none');

  await page.send('Target.closeTarget', { targetId: page.targetId });
} finally {
  cdp.close();
  await closeChrome(proc);
  server.close();
}

const failed = results.filter((r) => !r.pass);
console.log(`\n${failed.length ? failed.length + ' FAILED' : 'ALL PASSED'} (${results.length} checks)`);
process.exit(failed.length ? 1 : 0);

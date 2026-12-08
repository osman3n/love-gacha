import { serve, launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep } from './harness.mjs';

process.env.PORT = process.env.PORT || '8921';

const checks = [];
function ok(name, pass, detail) {
  checks.push({ name, pass, detail });
  console.log((pass ? 'ok   ' : 'FAIL ') + name + (detail === undefined ? '' : ' — ' + JSON.stringify(detail)));
}

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9351);
const cdp = await CDP.connect(wsUrl);

const SIZES = [
  { name: 'pro', w: 393, h: 852 },
  { name: 'promax', w: 430, h: 932 },
  { name: 'pro-zoom', w: 320, h: 693 }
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
  await sleep(600);
  await evaluate(page, `(function(){ var c = document.querySelector('#welcomeBody .mini-card'); if (c) c.click(); return true; })()`);
  await sleep(400);

  for (const lang of ['zh', 'en']) {
    await evaluate(page, `window.__loveGacha.setLang('${lang}')`);
    await sleep(250);
    await evaluate(page, `window.__loveGacha.showReveal({ prize: { tier: 'legendary', emoji: '🫡', name: '「你講咩我都應承」券', key: 'promise' }, chance: 1 })`);
    await sleep(1300);

    const geo = await evaluate(page, `(function(){
      var b = document.getElementById('btnSharePrize');
      if (!b) return { missing: true };
      var r = b.getBoundingClientRect();
      var label = document.getElementById('btnSharePrizeLabel').textContent.trim();
      var rows = [...document.querySelectorAll('#reveal .reveal__actions > .reveal__row')];
      var last = rows[rows.length - 1].getBoundingClientRect();
      return {
        label: label,
        hanOnly: /^[^\\u4e00-\\u9fff]*$/.test(label),
        h: Math.round(r.height),
        inView: r.top >= -1 && r.bottom <= window.innerHeight + 1,
        insideActions: last.bottom <= window.innerHeight + 1,
        shareBeforeAgain: rows[0].contains(b) === false,
        order: rows.map(function (row) { return row.querySelector('button').id; })
      };
    })()`);

    ok(`${size.name}/${lang}: share button on the result card`, !geo.missing && geo.h >= 28, geo.h);
    ok(`${size.name}/${lang}: share button fully in view`, geo.inView === true, geo);
    ok(`${size.name}/${lang}: actions end above the fold`, geo.insideActions === true, geo.order);
    ok(`${size.name}/${lang}: draw-again stays the primary action`, geo.order[0] === 'btnAgain', geo.order);
    ok(`${size.name}/${lang}: label follows the language`,
      lang === 'zh' ? /分享呢個獎品/.test(geo.label) : /Share this prize/.test(geo.label), geo.label);
    if (lang === 'en') ok(`${size.name}/en: no Chinese left in the label`, geo.hanOnly === true, geo.label);

    await screenshot(page, `.tmp/shots/rshare-${lang}-${size.w}.png`);
    await evaluate(page, 'window.__loveGacha.hideReveal(); true');
    await sleep(300);
  }

  // functional: the share action carries the prize and the machine link
  const share = await evaluate(page, `(function(){
    var calls = [];
    var realShare = navigator.share;
    var realClipboard = navigator.clipboard;
    navigator.share = function (payload) { calls.push(payload); return Promise.resolve(); };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: function (t) { calls.push({ text: t }); return Promise.resolve(); } }
    });
    window.__loveGacha.showReveal({ prize: { tier: 'legendary', emoji: '🫡', name: '「你講咩我都應承」券', key: 'promise' }, chance: 1 });
    window.__loveGacha.sharePrize();
    var out = { share: calls[0] || null };
    navigator.share = realShare;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: realClipboard });
    return out;
  })()`);
  ok(`${size.name}: share payload carries the prize name`,
    !!(share.share && /whatever you say/.test(share.share.text || '')), share.share && share.share.text);
  ok(`${size.name}: share payload carries the same machine link`,
    !!(share.share && /#p=[\w-]+/.test(share.share.url || '')), share.share && (share.share.url || '').slice(0, 60));
  ok(`${size.name}: share payload states the odds`,
    !!(share.share && /1%/.test(share.share.text || '')), share.share && share.share.text);

  const clip = await evaluate(page, `(function(){
    var got = null;
    var realShare = navigator.share;
    navigator.share = undefined;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: function (t) { got = t; return Promise.resolve(); } }
    });
    window.__loveGacha.sharePrize();
    navigator.share = realShare;
    return got;
  })()`);
  ok(`${size.name}: without system share it copies text plus link`,
    typeof clip === 'string' && /#p=/.test(clip) && /whatever you say/.test(clip),
    typeof clip === 'string' ? clip.slice(0, 50) : clip);

  await cdp.send('Target.closeTarget', { targetId: page.targetId });
}

await closeChrome(proc);
server.close();

const failed = checks.filter((c) => !c.pass).length;
console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
if (failed) process.exit(1);

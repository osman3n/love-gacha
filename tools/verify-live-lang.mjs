import { launchChrome, CDP, openPage, evaluate, screenshot, closeChrome, sleep, ROOT } from './harness.mjs';

const URL_LIVE = 'https://osman3n.github.io/love-gacha/';
const { proc, wsUrl } = await launchChrome(9343);
const cdp = await CDP.connect(wsUrl);

const out = {};

/* --- Traditional Chinese: the profile language is English, so pin it via the
       model layer the same way a zh-Hant browser would resolve. --- */
const zh = await openPage(cdp, URL_LIVE, { width: 393, height: 852, scale: 2 });
await sleep(2200);
await evaluate(zh, `window.__loveGacha.setLang('zh'); true`);
await sleep(700);
await screenshot(zh, ROOT + '/.tmp/shots/live-new-zh.png');
out.zh = await evaluate(zh, `(function(){
  return {
    lang: document.documentElement.lang,
    title: document.title,
    forLine: document.getElementById('forLine').textContent.trim(),
    spin: document.getElementById('btnSpinLabel').textContent.trim(),
    ribbon: document.getElementById('ribbon').textContent.trim(),
    hasSimp: /[奖设置记录发对这来时东动关闭书气样员单标态梦历戏剧术]/.test(document.body.innerText)
  };
})()`);
out.zhErrors = zh.errors.slice();
out.zhHasSimp = out.zh.hasSimp;
const zhOk = out.zh.lang === 'zh-Hant-HK' && out.zh.hasSimp === false;
out.zhOk = zhOk;

/* --- switch to English through Settings, live on the deployed page --- */
await evaluate(zh, `window.__loveGacha.openSheet('sheetSettings');`);
await sleep(600);
const clicked = await evaluate(zh, `(function(){
  var chips = [...document.querySelectorAll('#settingsBody .tier-chip')];
  var en = chips.filter(function(c){ return c.textContent.trim() === 'English'; })[0];
  if (en) en.click();
  return !!en;
})()`);
out.switchFound = clicked;
await sleep(700);
await evaluate(zh, `window.__loveGacha.closeSheet('sheetSettings'); true`);
await sleep(700);
await screenshot(zh, ROOT + '/.tmp/shots/live-new-en.png');
out.en = await evaluate(zh, `(function(){
  return {
    lang: document.documentElement.lang,
    spin: document.getElementById('btnSpinLabel').textContent.trim(),
    ribbon: document.getElementById('ribbon').textContent.trim(),
    han: /[\u4e00-\u9fff]/.test(document.getElementById('screenPlay').innerText)
  };
})()`);

/* --- the reveal on the deployed build --- */
await evaluate(zh, `window.__loveGacha.showReveal({ prize: { tier:'legendary', emoji:'✈️', name:'Trip together', chance:3, quip:'Book it. Now.' } });`);
await sleep(1200);
await screenshot(zh, ROOT + '/.tmp/shots/live-new-reveal.png');

console.log(JSON.stringify(out, null, 2));
await closeChrome(proc);

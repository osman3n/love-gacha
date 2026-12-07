import { serve, launchChrome, CDP, openPage, evaluate, closeChrome, sleep } from './harness.mjs';

process.env.PORT = process.env.PORT || '8917';

const { server, url } = await serve();
const { proc, wsUrl } = await launchChrome(9345);
const cdp = await CDP.connect(wsUrl);
const page = await openPage(cdp, url + '/index.html', { width: 393, height: 852, scale: 2 });
await sleep(900);

const out = {};

/* Welcome sheet is open on first run: switch language with it still open. */
out.welcomeOpen = await evaluate(page, `document.getElementById('sheetWelcome').classList.contains('is-open')`);

/* Start from Traditional Chinese so the switch is a real change. */
await evaluate(page, `window.__loveGacha.setLang('zh'); true`);
await sleep(700);
out.before = await evaluate(page, `document.querySelector('#welcomeBody .mini-card').innerText.replace(/\\s+/g,' ').trim()`);
out.beforeTitle = await evaluate(page, `document.getElementById('welcomeTitle').textContent.trim()`);

await evaluate(page, `window.__loveGacha.setLang('en'); true`);
await sleep(700);
out.after = await evaluate(page, `document.querySelector('#welcomeBody .mini-card').innerText.replace(/\\s+/g,' ').trim()`);
out.afterTitle = await evaluate(page, `document.getElementById('welcomeTitle').textContent.trim()`);
out.cardsChanged = out.before !== out.after;
out.welcomeStillOpen = await evaluate(page, `document.getElementById('sheetWelcome').classList.contains('is-open')`);
out.cardsRemain = await evaluate(page, `document.querySelectorAll('#welcomeBody .mini-card').length`);

/* The card must still work after the repaint. */
await evaluate(page, `document.querySelector('#welcomeBody .mini-card').click();`);
await sleep(600);
out.sheetClosedAfterClick = await evaluate(page, `!document.getElementById('sheetWelcome').classList.contains('is-open')`);
out.forWhom = await evaluate(page, `window.__loveGacha.getState().forWhom`);

/* Odds sheet also repaints live. */
await evaluate(page, `window.__loveGacha.openSheet('sheetOdds');`);
await sleep(500);
const oddsEn = await evaluate(page, `document.querySelector('#oddsTitle').textContent.trim()`);
await evaluate(page, `window.__loveGacha.closeSheet(); window.__loveGacha.setLang('zh'); true`);
await sleep(400);
await evaluate(page, `window.__loveGacha.openSheet('sheetOdds');`);
await sleep(500);
const oddsZh = await evaluate(page, `document.querySelector('#oddsTitle').textContent.trim()`);

out.oddsTitle = { en: oddsEn, zh: oddsZh };
out.errors = page.errors.slice();

console.log(JSON.stringify(out, null, 2));
await closeChrome(proc);
server.close();

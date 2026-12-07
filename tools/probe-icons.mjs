import { launchChrome, openPage, evaluate, closeChrome, sleep, CDP } from './harness.mjs';

const { proc, wsUrl } = await launchChrome(9333);
try {
  const cdp = await CDP.connect(wsUrl);
  const p = await openPage(cdp, 'https://osman3n.github.io/love-gacha/', { width: 393, height: 852, scale: 2 });
  await sleep(2500);
  const links = await evaluate(p, `(function(){
    var out = [];
    var ls = document.querySelectorAll('link');
    for (var i = 0; i < ls.length; i++) {
      var l = ls[i];
      if (l.rel && l.rel.toLowerCase().indexOf('icon') >= 0) out.push(l.rel + ' -> ' + l.getAttribute('href'));
    }
    return out;
  })()`);
  console.log('icon links:');
  console.log(links.length ? links.join('\n') : '(none)');
  console.log('errors:', p.errors.length ? p.errors.join(' | ') : 'none');
  await p.send('Target.closeTarget', { targetId: p.targetId });
} finally {
  await closeChrome(proc);
  await sleep(300);
}

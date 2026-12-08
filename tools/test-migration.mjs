import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const M = require('../js/model.js');

const SHIPPED = ['9e571dc', 'b73a50b', '7162dfc'];
function loadAt(commit) {
  const tmp = path.join(HERE, '..', '.tmp', '_mt' + commit + '.js');
  if (!fs.existsSync(tmp)) {
    fs.writeFileSync(tmp, execSync('git show ' + commit + ':js/model.js', { encoding: 'utf8' }));
  }
  delete require.cache[require.resolve(tmp)];
  return require(tmp);
}

const out = [];
const check = (label, got, want) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  out.push((pass ? 'PASS  ' : 'FAIL  ') + label + '  (got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want) + ')');
};

for (const commit of SHIPPED) {
  const old = loadAt(commit);
  for (const name of ['daily', 'chaos', 'spoiled']) {
    const stale = M.sanitizePrizes(old.PRESETS[name]);
    check(commit + ' ' + name + ' recognised', M.stockPresetName(stale), name);

    const st = M.sanitizeState({ prizes: stale, presetRev: 0 });
    var up = M.upgradePreset(st);
    check(commit + ' ' + name + ' upgraded', up.set, name);
    check(commit + ' ' + name + ' matches current', st.prizes.length, M.PRESETS[name].length);
    check(commit + ' ' + name + ' carries keys', st.prizes.every((p) => !!p.key), true);
  }
}

for (const name of ['daily', 'chaos', 'spoiled']) {
  check('current ' + name + ' recognised', M.stockPresetName(M.preset(name)), name);
}

/* Any deviation means the player owns the list. */
const edited = M.preset('daily');
edited[0].weight = 20;
check('weight tweak is respected', M.stockPresetName(M.sanitizePrizes(edited)), '');
const sv = M.sanitizeState({ prizes: edited, presetRev: 0 });
const before = sv.prizes.map((p) => p.weight).join(',');
M.upgradePreset(sv);
check('weight tweak survives upgrade', sv.prizes.map((p) => p.weight).join(','), before);
check('rev3 saved list is not re-upgraded', M.upgradePreset(M.sanitizeState({ prizes: M.preset('daily'), presetRev: M.PRESET_REV })).set, '');

const renamed = M.preset('daily');
renamed[2].name = '我自己改嘅';
check('renamed prize is respected', M.stockPresetName(M.sanitizePrizes(renamed)), '');

const added = M.preset('daily');
added.push({ emoji: '🍬', name: '加多一粒糖', tier: 'common', weight: 5 });
check('extra prize is respected', M.stockPresetName(M.sanitizePrizes(added)), '');

const reordered = M.preset('daily').reverse();
check('reordered list is respected', M.stockPresetName(M.sanitizePrizes(reordered)), '');

/* A list whose prizes read the same must refresh silently (translation keys only). */
const keyless = M.sanitizeState({ prizes: M.sanitizePrizes(M.PRESETS.chaos.map(function (p) {
  return { emoji: p.emoji, name: p.name, tier: p.tier, weight: p.weight };
})), presetRev: 0 });
const silent = M.upgradePreset(keyless);
check('same-looking list still refreshes', silent.set, 'chaos');
check('but the player is not told', silent.changed, false);
check('and it now carries translations', keyless.prizes.every(function (row) { return !!row['key']; }), true);
/* The actual user complaint: rev3 -> current swaps the grand prize. */
const r3 = M.sanitizeState({ prizes: M.sanitizePrizes(loadAt('7162dfc').PRESETS.daily), presetRev: 0 });
check('rev3 applied', M.upgradePreset(r3).set, 'daily');
const mythic = r3.prizes.filter((p) => p.tier === 'mythic');
check('mythic is the voucher', mythic.length === 1 ? mythic[0].key : 'none', 'promise');
check('legendary is the all-day one', r3.prizes.filter((p) => p.tier === 'legendary').map((p) => p.key), ['allday']);
check('second run is a no-op', M.upgradePreset(r3).set, '');
check('total weight still 100', r3.prizes.reduce((n, p) => n + p.weight, 0), 100);

console.log(out.join('\n'));
const bad = out.filter((l) => l.startsWith('FAIL'));
console.log('\n' + (bad.length ? bad.length + ' FAILED' : 'ALL ' + out.length + ' MIGRATION CHECKS PASS'));
process.exit(bad.length ? 1 : 0);

import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const M = require('../js/model.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok   ' + name);
  } catch (err) {
    console.error('  FAIL ' + name);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('love-gacha model');

test('defaults are a complete, 100-weight set', () => {
  const state = M.defaultState();
  assert.equal(state.prizes.length, M.PRESETS.daily.length);
  assert.equal(M.totalWeight(state.prizes), 100);
  const chances = M.withChances(state.prizes);
  const sum = chances.reduce((a, c) => a + c.chance, 0);
  assert.ok(Math.abs(sum - 100) < 1e-9, 'chances sum to 100, got ' + sum);
});

test('chances normalise when weights do not sum to 100', () => {
  const prizes = M.sanitizePrizes([
    { name: 'a', tier: 'rare', weight: 1 },
    { name: 'b', tier: 'epic', weight: 3 }
  ]);
  const chances = M.withChances(prizes);
  assert.equal(M.totalWeight(prizes), 4);
  assert.equal(chances[0].chance, 25);
  assert.equal(chances[1].chance, 75);
});

test('weighted pick follows the declared odds', () => {
  const prizes = M.sanitizePrizes([
    { name: 'common', tier: 'common', weight: 80 },
    { name: 'rare', tier: 'rare', weight: 18 },
    { name: 'mythic', tier: 'mythic', weight: 2 }
  ]);
  // deterministic LCG so the test never flakes
  let seed = 42;
  const rng = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const counts = { common: 0, rare: 0, mythic: 0 };
  const N = 120000;
  for (let i = 0; i < N; i++) counts[M.pickPrize(prizes, rng).prize.name]++;
  for (const [name, expected] of [['common', 0.8], ['rare', 0.18], ['mythic', 0.02]]) {
    const actual = counts[name] / N;
    const delta = Math.abs(actual - expected);
    assert.ok(delta < 0.01, `${name}: expected ~${expected}, got ${actual}`);
  }
});

test('pick is safe for empty and zero-weight sets', () => {
  assert.equal(M.pickPrize([]), null);
  const zeros = M.sanitizePrizes([{ name: 'zero', tier: 'common', weight: 0 }]);
  const picked = M.pickPrize(zeros);
  assert.equal(picked.prize.name, 'zero');
  assert.equal(picked.chance, 0);
});

test('share link round-trips Chinese names, emoji and weights', () => {
  const state = M.defaultState();
  state.forWhom = 'gf';
  state.prizes[1].name = '一杯奶茶 🧋 自由';
  state.prizes[1].weight = 12.5;
  const token = M.encodeShare(state);
  assert.ok(token.length > 20);
  assert.ok(!/[+/=]/.test(token), 'url-safe base64 only');
  const decoded = M.decodeShare(token);
  assert.ok(decoded, 'token decodes');
  assert.equal(decoded.forWhom, 'gf');
  assert.equal(decoded.prizes.length, state.prizes.length);
  assert.equal(decoded.prizes[1].name, '一杯奶茶 🧋 自由');
  assert.equal(decoded.prizes[1].weight, 12.5);
  assert.equal(decoded.prizes[0].tier, state.prizes[0].tier);
});

test('built-in prizes carry a translation key through share links', () => {
  const state = M.defaultState();
  assert.ok(state.prizes.every((p) => p.key), 'every preset prize has a key');
  const decoded = M.decodeShare(M.encodeShare(state));
  assert.equal(decoded.prizes[0].key, state.prizes[0].key);

  // A player-typed prize has no key and must survive exactly as typed.
  state.prizes[0].name = '我寫嘅獎品';
  delete state.prizes[0].key;
  const own = M.decodeShare(M.encodeShare(state));
  assert.equal(own.prizes[0].name, '我寫嘅獎品');
  assert.ok(!own.prizes[0].key, 'typed prizes stay unlocalised');

  // Hostile keys are dropped rather than trusted.
  const dirty = M.sanitizePrizes([{ name: 'x', weight: 1, key: 'Bad Key!' }]);
  assert.ok(!dirty[0].key, 'malformed key removed');
  const clean = M.sanitizePrizes([{ name: 'x', weight: 1, key: 'boba' }]);
  assert.equal(clean[0].key, 'boba');
});

test('share parser rejects garbage without throwing', () => {
  for (const bad of ['', 'nope', '%%%%', 'a'.repeat(20000), null, 42]) {
    assert.equal(M.decodeShare(bad), null);
  }
  assert.equal(M.shareTokenFromHash('#p=abc&x=1'), 'abc');
  assert.equal(M.shareTokenFromHash('#other'), '');
});

test('sanitising hostile state keeps the game playable', () => {
  const dirty = {
    forWhom: 'hacker',
    sound: 'yes',
    history: [{ name: 42 }, { name: 'ok', tier: 'nope', emoji: 'x'.repeat(50) }],
    prizes: [
      { id: 'same', name: '\u0000\u0007  抱 抱  ', tier: 'MEGA', weight: 'abc', emoji: '🧸🧸🧸🧸🧸🧸🧸🧸🧸' },
      { id: 'same', name: 'x'.repeat(500), tier: 'mythic', weight: 99999999, emoji: '' },
      { name: '', tier: 'rare', weight: 5 },
      'not an object',
      null
    ]
  };
  const state = M.sanitizeState(dirty);
  assert.equal(state.forWhom, '');
  assert.equal(state.sound, true);
  assert.equal(state.prizes.length, 2, 'invalid rows dropped');
  assert.equal(state.prizes[0].name, '抱 抱');
  assert.equal(state.prizes[0].tier, 'common');
  assert.equal(state.prizes[0].weight, 0);
  assert.equal(Array.from(state.prizes[0].emoji).length, 8, 'emoji clamped to 8 code points');
  assert.equal(state.prizes[1].name.length, 40);
  assert.equal(state.prizes[1].weight, 10000);
  assert.notEqual(state.prizes[0].id, state.prizes[1].id, 'duplicate ids reassigned');
  assert.equal(state.history.length, 1);
});

test('empty prize lists fall back to the default set', () => {
  assert.equal(M.sanitizeState({ prizes: [] }).prizes.length, M.PRESETS.daily.length);
  assert.equal(M.sanitizeState({ prizes: [{ name: '', weight: 3 }] }).prizes.length, M.PRESETS.daily.length);
});

test('percent formatting is readable', () => {
  assert.equal(M.formatPct(0), '0%');
  assert.equal(M.formatPct(0.04), '<0.1%');
  assert.equal(M.formatPct(1), '1%');
  assert.equal(M.formatPct(12.34), '12.3%');
  assert.equal(M.formatPct(50), '50%');
  // A sub-1% chance must never round up into a bigger claim.
  assert.equal(M.formatPct(0.96), '1%');
  assert.equal(M.formatPct(26.4), '26.4%');
});

test('presets are complete and sanitise cleanly', () => {
  for (const name of Object.keys(M.PRESETS)) {
    const set = M.preset(name);
    assert.ok(set.length >= 6, name + ' has a full set');
    assert.deepEqual(M.sanitizePrizes(set).length, set.length);
  }
});

test('the whatever-you-say voucher is the mythic grand prize', () => {
  const daily = M.preset('daily');
  const top = daily.filter((p) => p.tier === 'mythic');
  assert.equal(top.length, 1, 'exactly one mythic prize');
  assert.equal(top[0].key, 'promise');
  assert.equal(top[0].weight, 1, 'the grand prize stays a 1% pull');
  const rest = daily.filter((p) => p.tier === 'legendary');
  assert.equal(rest.length, 1, 'exactly one legendary prize');
  assert.equal(rest[0].key, 'allday', 'the all-day prize sits one rung down');
  assert.equal(M.totalWeight(daily), 100);
});

test('the machine ships nine skins, including Hong Kong and midnight noodle', () => {
  assert.equal(M.SKINS.length, 9);
  assert.ok(M.SKINS.indexOf('hk') >= 0 && M.SKINS.indexOf('noodle') >= 0);
  assert.equal(new Set(M.SKINS).size, M.SKINS.length, 'skin ids are unique');
});

test('hidden eggs are a fixed, clean set', () => {
  assert.equal(M.EGGS.length, 12);
  assert.equal(new Set(M.EGGS).size, 12, 'egg ids are unique');
  assert.deepEqual(M.defaultState().eggs, [], 'a new machine has nothing unlocked');
  // Junk, wrong types and duplicates are dropped; the good ids survive in order.
  const clean = M.sanitizeState({ eggs: ['hello', 'nope', 'hello', 3, null, 'orbit', 'noodle'] }).eggs;
  assert.deepEqual(clean, ['hello', 'orbit', 'noodle']);
  assert.deepEqual(M.sanitizeState({ eggs: 'hello' }).eggs, []);
});

console.log('\n' + passed + ' checks passed');

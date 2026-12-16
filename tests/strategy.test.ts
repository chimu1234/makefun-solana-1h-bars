// Run: node --test tests/strategy.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CORE_EXPOSURE,
  MAX_WEIGHT,
  OPENING_EXPOSURE,
  SATELLITE_EACH,
  mostOversold,
  realizedVolatility,
  targetWeights,
  type History,
} from '../strategy.ts';

function series(start: number, hourlyReturn: number, bars: number): number[] {
  return Array.from({ length: bars }, (_, i) => start * (1 + hourlyReturn) ** i);
}

function flatHistory(bars: number): History {
  return new Map([
    ['WETH', series(2000, 0, bars)],
    ['SOL', series(100, 0, bars)],
    ['JITOSOL', series(130, 0, bars)],
    ['RAY', series(2, -0.01, bars)],
    ['WIF', series(0.2, -0.005, bars)],
    ['POPCAT', series(0.05, 0.002, bars)],
    ['FARTCOIN', series(0.13, 0.001, bars)],
  ]);
}

test('no decision between decision bars', () => {
  const history = flatHistory(40);
  for (const t of [1, 5, 11, 13, 23, 25, 35]) {
    assert.equal(targetWeights(history, t), null, `t=${t}`);
  }
});

test('blind opening is an equal majors stake and nothing else', () => {
  const weights = targetWeights(flatHistory(1), 0)!;
  assert.deepEqual([...weights.keys()].sort(), ['JITOSOL', 'SOL', 'WETH']);
  const total = [...weights.values()].reduce((sum, w) => sum + w, 0);
  assert.ok(Math.abs(total - OPENING_EXPOSURE) < 1e-9);
});

test('full-size targets respect the weight cap and keep cash', () => {
  const weights = targetWeights(flatHistory(40), 36)!;
  let total = 0;
  for (const weight of weights.values()) {
    assert.ok(weight <= MAX_WEIGHT + 1e-9, `weight ${weight}`);
    assert.ok(weight > 0);
    total += weight;
  }
  // Core plus two satellites, minus any cap clipping: never fully invested.
  assert.ok(total <= CORE_EXPOSURE + 2 * SATELLITE_EACH + 1e-9);
  assert.ok(total < 0.8, `total ${total} leaves no cash`);
});

test('exposure ramps with history: 12 bars is half of 24 bars', () => {
  const sum = (t: number, bars: number) =>
    [...targetWeights(flatHistory(bars), t)!.values()].reduce((a, b) => a + b, 0);
  const half = sum(12, 13);
  const full = sum(24, 25);
  assert.ok(Math.abs(half * 2 - full) < 0.02, `half ${half}, full ${full}`);
});

test('satellite picks the two worst 24h performers', () => {
  const history = flatHistory(40);
  assert.deepEqual(mostOversold(history, 36, 2), ['RAY', 'WIF']);
  const weights = targetWeights(history, 36)!;
  assert.ok((weights.get('RAY') ?? 0) >= SATELLITE_EACH - 1e-9);
  assert.ok((weights.get('WIF') ?? 0) >= SATELLITE_EACH - 1e-9);
});

test('calmer majors get more core weight than jumpier ones', () => {
  const jumpy = Array.from({ length: 40 }, (_, i) => 100 * (i % 2 === 0 ? 1.02 : 0.99));
  const history: History = new Map([
    ['WETH', series(2000, 0.0001, 40)],
    ['SOL', jumpy],
    ['JITOSOL', series(130, 0.0001, 40)],
  ]);
  const weights = targetWeights(history, 36)!;
  assert.ok(weights.get('WETH')! > weights.get('SOL')!);
  assert.ok(realizedVolatility(jumpy) > realizedVolatility(series(100, 0.0001, 40)));
});

test('deterministic: same history, same weights', () => {
  const history = flatHistory(40);
  assert.deepEqual(targetWeights(history, 36), targetWeights(history, 36));
});

test('missing symbols degrade gracefully', () => {
  const history: History = new Map([['SOL', series(100, 0.001, 40)]]);
  const weights = targetWeights(history, 36)!;
  assert.ok(weights.size >= 1);
  for (const weight of weights.values()) assert.ok(weight <= MAX_WEIGHT + 1e-9);
  assert.equal(targetWeights(new Map(), 0)!.size, 0);
});

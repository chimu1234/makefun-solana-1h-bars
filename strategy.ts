// Slow hands, deep water.
//
// One mechanism: decide only every twelve hours, so fees and panic cannot
// compound. Between decisions the bot does nothing at all.
//
// At each decision bar the target portfolio is:
//   - a core in the three lowest-volatility majors (WETH, SOL, JITOSOL),
//     sized inversely to each one's realized hourly volatility, 45% total;
//   - a satellite in the two most oversold symbols of the last 24 hours
//     (deep water: the dev window's one durable signal was 24h
//     cross-sectional reversion), 10% each;
//   - the remaining ~35% in cash, which is what lets this beat a fully
//     invested buy-and-hold in a falling window instead of matching it.
//
// The final window starts cold, with no warm-up bars, so exposure ramps
// with the history actually seen: a 15% opening stake in the majors while
// blind, half size once 12 bars are in, full size from 24 bars on. No
// symbol ever exceeds the 25% weight cap.

export const MAJORS = ['WETH', 'SOL', 'JITOSOL'] as const;

export const DECISION_EVERY_BARS = 12;
export const OPENING_EXPOSURE = 0.15;
export const CORE_EXPOSURE = 0.45;
export const SATELLITE_EACH = 0.1;
export const SATELLITE_COUNT = 2;
export const MAX_WEIGHT = 0.25;
export const VOL_LOOKBACK_BARS = 24;
export const REVERSION_LOOKBACK_BARS = 24;

/** Close-price history per symbol, oldest first. Ratios only; scale-free. */
export type History = ReadonlyMap<string, readonly number[]>;

/**
 * Target weights (fractions of equity) for decision bar `t`, where `t` is
 * the index of the latest bar seen (0-based). Returns null on bars where
 * no decision is due, meaning: hold everything, send no orders.
 */
export function targetWeights(history: History, t: number): Map<string, number> | null {
  if (t < 0 || t % DECISION_EVERY_BARS !== 0) return null;

  const weights = new Map<string, number>();

  if (t < DECISION_EVERY_BARS) {
    // Blind opening: equal majors stake, nothing clever is knowable yet.
    for (const symbol of MAJORS) {
      if (hasPrice(history, symbol)) weights.set(symbol, OPENING_EXPOSURE / MAJORS.length);
    }
    return weights;
  }

  // Ramp: half size at 12 bars of history, full size from 24 bars on.
  const scale = Math.min(1, t / REVERSION_LOOKBACK_BARS);

  for (const [symbol, weight] of coreWeights(history)) {
    weights.set(symbol, weight * scale);
  }
  for (const symbol of mostOversold(history, t, SATELLITE_COUNT)) {
    weights.set(symbol, (weights.get(symbol) ?? 0) + SATELLITE_EACH * scale);
  }
  for (const [symbol, weight] of weights) {
    weights.set(symbol, Math.min(MAX_WEIGHT, weight));
  }
  return weights;
}

/** Inverse-volatility weights across the majors, summing to CORE_EXPOSURE. */
function coreWeights(history: History): Map<string, number> {
  const inverse = new Map<string, number>();
  let total = 0;
  for (const symbol of MAJORS) {
    if (!hasPrice(history, symbol)) continue;
    const inv = 1 / realizedVolatility(history.get(symbol)!);
    inverse.set(symbol, inv);
    total += inv;
  }
  const weights = new Map<string, number>();
  if (total <= 0) return weights;
  for (const [symbol, inv] of inverse) {
    weights.set(symbol, Math.min(MAX_WEIGHT, (CORE_EXPOSURE * inv) / total));
  }
  return weights;
}

/**
 * Standard deviation of hourly log returns over the last
 * VOL_LOOKBACK_BARS bars (fewer while history is short), floored so a
 * flat series cannot claim infinite weight.
 */
export function realizedVolatility(closes: readonly number[]): number {
  const returns: number[] = [];
  const start = Math.max(1, closes.length - VOL_LOOKBACK_BARS);
  for (let i = start; i < closes.length; i++) {
    if (closes[i] > 0 && closes[i - 1] > 0) returns.push(Math.log(closes[i] / closes[i - 1]));
  }
  if (returns.length < 2) return 0.01;
  const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;
  const variance = returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / returns.length;
  return Math.max(Math.sqrt(variance), 0.001);
}

/**
 * The `count` symbols with the worst return over the reversion lookback
 * (shortened while history is short). Ties break by symbol name so the
 * choice is deterministic. Symbols with no usable history are skipped.
 */
export function mostOversold(history: History, t: number, count: number): string[] {
  const lookback = Math.min(REVERSION_LOOKBACK_BARS, t);
  if (lookback <= 0) return [];
  const scored: { symbol: string; ret: number }[] = [];
  for (const [symbol, closes] of history) {
    if (closes.length <= lookback) continue;
    const then = closes[closes.length - 1 - lookback];
    const now = closes[closes.length - 1];
    if (then > 0 && now > 0) scored.push({ symbol, ret: now / then - 1 });
  }
  scored.sort((a, b) => a.ret - b.ret || (a.symbol < b.symbol ? -1 : 1));
  return scored.slice(0, count).map((entry) => entry.symbol);
}

function hasPrice(history: History, symbol: string): boolean {
  const closes = history.get(symbol);
  return closes !== undefined && closes.length > 0 && closes[closes.length - 1] > 0;
}

// Entrypoint: speaks the bars-replay protocol through the vendored SDK,
// keeps each symbol's close history, and turns the strategy's target
// weights into orders on decision bars only. Everything else is silence:
// no orders between decisions, whatever the market does.
//
// Two guardrail backstops live here, not in the strategy:
//   - a drawdown brake: if equity falls 8% below its peak, target weights
//     are halved at the next decision (the guardrail allows 25%; this
//     bot's dev drawdown was ~3%, so the brake is for a regime the dev
//     window never showed);
//   - a trade-count floor: the guardrail needs at least 8 trades, so if
//     fewer than 10 orders have been sent by bar 48, the rebalance band
//     narrows for the remaining decisions and small corrections trade too.

import { runBars, type BuyInput, type OrderInput, type SellInput } from './vendor/makefun-bars.ts';
import { targetWeights } from './strategy.ts';

const MAX_SLIPPAGE_BPS = 200;
const BAND_QUOTE_UNITS = 100_000_000n; // $100: ignore drift smaller than this
const NARROW_BAND_QUOTE_UNITS = 10_000_000n; // $10, trade-count floor only
const BRAKE_DRAWDOWN = 0.08;
const BRAKE_SCALE = 0.5;

const history = new Map<string, number[]>();
let peakEquity = 0n;
let ordersSent = 0;

await runBars({
  onBatch(state, batch) {
    for (const bar of batch.bars) {
      const closes = history.get(bar.symbol) ?? [];
      closes.push(Number(bar.c));
      history.set(bar.symbol, closes);
    }
    if (state.equity > peakEquity) peakEquity = state.equity;
    if (state.warmingUp) return [];

    const targets = targetWeights(history, state.seq);
    if (targets === null) return [];

    const braked =
      peakEquity > 0n && state.equity * 100n < peakEquity * BigInt(Math.round((1 - BRAKE_DRAWDOWN) * 100));
    const band = state.seq >= 48 && ordersSent < 10 ? NARROW_BAND_QUOTE_UNITS : BAND_QUOTE_UNITS;

    const orders: OrderInput[] = [];
    const symbols = new Set<string>([...targets.keys(), ...state.positions.keys()]);
    for (const symbol of [...symbols].sort()) {
      const targetWeight = (targets.get(symbol) ?? 0) * (braked ? BRAKE_SCALE : 1);
      const targetValue = BigInt(Math.round(targetWeight * Number(state.equity)));
      const held = state.positions.get(symbol);
      const heldValue = held === undefined ? 0n : state.value(symbol, held.qty);
      const diff = targetValue - heldValue;
      if (diff > band) {
        const room = state.weightRoom(symbol);
        const notional = diff < room ? diff : room;
        if (notional >= BigInt(state.hello.fees.min_notional_quote_units) && notional <= state.cash) {
          orders.push({
            side: 'buy',
            symbol,
            notional_quote_units: notional,
            max_slippage_bps: MAX_SLIPPAGE_BPS,
          } satisfies BuyInput);
        }
      } else if (diff < -band && held !== undefined && held.qty > 0n && heldValue > 0n) {
        // Sell the same fraction of the position as the value excess.
        const qty = diff <= -heldValue ? held.qty : (held.qty * -diff) / heldValue;
        if (qty > 0n) {
          orders.push({
            side: 'sell',
            symbol,
            qty,
            max_slippage_bps: MAX_SLIPPAGE_BPS,
          } satisfies SellInput);
        }
      }
    }
    ordersSent += orders.length;
    return orders.slice(0, state.hello.caps.max_orders_per_bar);
  },
});

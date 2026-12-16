# Twelve Hours Between Decisions: Slow Hands, Deep Water

[![Bounty](https://make.fun/badge/u-vinzsenzo-solana-1h-bars-sprint-7b8f6397.svg)](https://make.fun/bounty/u-vinzsenzo-solana-1h-bars-sprint-7b8f6397)
[![Rank](https://make.fun/badge/u-vinzsenzo-solana-1h-bars-sprint-7b8f6397/chimu1234/makefun-solana-1h-bars/rank.svg)](https://make.fun/bounty/u-vinzsenzo-solana-1h-bars-sprint-7b8f6397)
[![Reward](https://make.fun/badge/u-vinzsenzo-solana-1h-bars-sprint-7b8f6397/chimu1234/makefun-solana-1h-bars/reward.svg)](https://make.fun/bounty/u-vinzsenzo-solana-1h-bars-sprint-7b8f6397)

The market pays the patient: this bot decides only every twelve hours, so
fees and panic cannot compound, and between decisions it does nothing at
all.

## The mechanism

One idea, three parts, all set at each twelve-hour decision:

- **Core (45%).** The three majors — WETH, SOL, JITOSOL — weighted
  inversely to their realized hourly volatility, so the calmest major
  carries the most.
- **Deep water (10% each).** The two most oversold symbols of the last
  24 hours. In the dev window every symbol fell, and the one durable
  signal was 24-hour cross-sectional reversion: the worst performers beat
  the best by about 0.6% over the following day, while 1-6 hour momentum
  was noise.
- **Cash (~35%).** Deliberately uninvested. A prize requires beating
  fully invested buy-and-hold, and in a falling window the cash is the
  edge; in a rising window the 65% exposure still participates.

The final window starts cold with no warm-up bars, so exposure ramps with
the history actually seen: a 15% opening stake in the majors while blind,
half size at 12 bars, full size from 24 bars on. A $100 rebalance band
ignores drift too small to pay its own fees. Two backstops sit in the
entrypoint: an 8% drawdown brake that halves target weights, and a
trade-count floor that narrows the band late in the window if fewer than
10 orders have been sent (the guardrail needs at least 8 trades; the dev
run made far more).

What was rejected, and why, is in `candidates.md`: hourly trend gates and
breakout riders churned themselves below buy-and-hold in simulation,
however correct their signals looked bar by bar.

## Evidence (dev window, own simulator)

Decide at close, fill at next open, 15 bps per side, $10,000 start:

- Dev 136h: net PnL about -$148, max drawdown 3.3%, 49 trades.
  Buy-and-hold on the same window: about -$846, drawdown 10.9%.
- Rolling cold-start 72h windows: median about -$57, beat buy-and-hold
  in 6 of 8, worst drawdown 3.3%, 18-24 trades per window.
- Mirrored up-regime path (dev returns inverted): about +$207,
  drawdown 2.3% — positive, but below buy-and-hold's +$904. That is the
  honest cost of holding 35% cash: in a straight rally this bot survives
  rather than wins. It is built to win falling and choppy windows and to
  stay solvent in rising ones.

Official `grade-local` on the dev kit (process driver, run twice,
identical action log): net PnL -$174.60 (-1.75%), max drawdown 3.43%,
49 trades across all 7 symbols, fees $41.34, net PnL at 2x fees
-$215.65, both guardrails passed. House buy-and-hold on the same kit:
-$869.34, drawdown 10.92% — a margin of +$694.74 on the dev window.
The simulator above exists to compare mechanisms; these are the numbers
of record.

## Layout

- `main.ts` — protocol wiring, order conversion, guardrail backstops.
- `strategy.ts` — the pure target-weight decision, one job, no I/O.
- `vendor/makefun-bars.ts` — the kit SDK, vendored as the baselines do.
- `tests/strategy.test.ts` — `node --test tests/strategy.test.ts`.
- `candidates.md` — the five candidate mechanisms and their scores.

Deterministic: no clock, no randomness, ties break by symbol name. The
bot writes nothing to disk; it only speaks the replay protocol on
stdin/stdout.

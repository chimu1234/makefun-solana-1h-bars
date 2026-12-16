# Candidates — Solana 1H Bars Sprint ($2, 5 places)

Kit facts first: $10,000, 7 symbols (FARTCOIN, JITOSOL, POPCAT, RAY, SOL,
WETH, WIF), 1-bar latency, max weight 25%/symbol, 10 fee + 5 slippage bps
per side, guardrails >= 8 trades and max drawdown <= 25%, prize only above
house buy-and-hold, final = 72 cold-start hourly bars (no warmup in the
harness config), dev = 136 cold-start bars.

Dev data (own analysis of the kit bars): a broad selloff, every symbol down
3-14% over 136h, with a crash leg around bars 19-24. Cross-sectional
24h reversion is the strongest signal (bottom-3 beat top-3 by ~0.59% over
the next 24h); 1-6h momentum spreads are noise. Hourly churn is fatal:
state machines deciding every bar paid 200+ trades of fees and finished
worse than buy-and-hold despite "correct" signals. Decision cadence and a
wide rebalance band mattered more than signal choice.

Scoring: mechanism clarity / regime robustness / guardrail safety / title
verdict, each /10. Numbers below are own-simulator results (decide at
close, fill next open, 15 bps/side): dev 136h, a mirrored up-regime path,
and rolling cold-start 72h windows vs buy-and-hold (B&H dev -$846,
mirror +$904).

## 1. Trend-gated equal basket
Exposure 0/50/100% by basket trend vs its 24h EMA, inverse-vol weights.
Sim: dev -$422, mirror -$538, rolling median -$320. The gate whipsaws and
inverse-vol drift forces constant rebalancing.
Scores: clarity 7, robustness 3, guardrails 7, title 5. Total 22.

## 2. Pure 24h reversion rotation (bottom-3, hourly)
Sim (warm start): dev +$58, mirror -$187. Cold start it enters blind
before the crash and loses ~$600. One mechanism, but it is the same family
as the previous entry's dip rotation and it cannot beat B&H in a rally.
Scores: clarity 8, robustness 4, guardrails 6, title 6. Total 24.

## 3. Volatility-targeted majors only (WETH/SOL/JITOSOL)
Exposure scaled to a 0.3-0.4%/h vol target, inverse-vol weights.
Sim: dev -$257, mirror +$223, beat B&H in 6/8 rolling windows, DD 4.7%.
Safe and honest, but capped exposure means it never wins a rally window
and the mechanism sentence is thin.
Scores: clarity 7, robustness 7, guardrails 9, title 5. Total 28.

## 4. Breakout rider (24h-high breaks, trailing exit)
Sim: dev -$84, mirror -$696. In the mirrored rally it buys every local
top and bleeds. Rejected.
Scores: clarity 7, robustness 2, guardrails 7, title 7. Total 23.

## 5. Slow hands, deep water (CHOSEN)
One mechanism: decide only every 12 hours, so fees and panic cannot
compound. A 45% inverse-volatility core in the three majors carries the
position; a 10%-each satellite in the two most oversold symbols of the
last 24h harvests the one reversion signal the dev data actually shows;
35% stays in cash. Exposure ramps with history (15% opening stake in
majors while blind, half size at 12h, full at 24h) because the final
window starts cold. $100 rebalance band.
Sim: dev -$148 (DD 3.3%, 49 trades), mirror +$207 (DD 2.3%), rolling 72h
median -$57, beat B&H 6/8, worst rolling DD 3.3%, 18-24 trades per 72h.
Scores: clarity 9, robustness 8, guardrails 9, title 9. Total 35.

## Revision of the winner (one pass)
First draft used a 6h cadence, a trend boost, and a 3-name satellite.
Sims showed each hurt: 6h cadence dev -$504 vs 12h -$197; the trend boost
dev -$504 vs no-boost -$318 at 6h; 2-name satellite beat B&H 6/8 with the
lowest drawdown vs 5/8 for 3-4 names. Final parameters are the revised
ones above. Raising exposure to 85% improved the mirror (+$297) but cut
rolling B&H wins to 5/8 and raised drawdown, so 65% stands.

Judge rule: Chris unavailable, top pick used.

Title (verdict sentence, numbers as evidence only):
"Twelve Hours Between Decisions: Slow Hands, Deep Water"

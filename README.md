# btc-race-24h-20261201-1800

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/Ajahmantocou/btc-race-24h-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/Ajahmantocou/btc-race-24h-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

Slope Rider — a cbBTC/USDC trend bot for make.fun's [Race a BTC trading bot live for 24 hours](https://make.fun/bounty/btc-race-24h-20261201-1800) bounty ($100 in USDC).

## Strategy

Bitcoin's 1-minute bars are almost all noise: on the dev window the 1-minute returns have a standard deviation of ~7 bps while a full-size round trip costs ~34 bps in fees, slippage and price impact. Any strategy that trades often bleeds to death. Slope Rider is a slow, patient trend reader instead: it fits an ordinary least-squares line to the log of the last 120 closing prices (two hours), holds cbBTC while that line slopes up, and sits in cash while it slopes down. One signal, one position, full size, a handful of trades a day.

- **Entry:** 120-bar log-price slope turns positive → buy with all cash.
- **Exit:** slope turns negative → sell the whole position.
- **No trading** in the first 120 bars (no slope yet), no shorts, no leverage, max 5% slippage guard on fills.
- **Deterministic:** the decision is a pure function of the closes seen so far — no clock, no randomness, no environment reads. Two runs on the same bars produce identical orders.

## Dev-window result (local grade, kit harness)

- Net PnL **+$25.11** on the 1,440-bar dev window (buy-and-hold: +$25.26) — passes the dev gate with margin.
- 8 trades (4 round trips), $3.26 total fees, maximum drawdown **1.02%** (buy-and-hold: 1.94%).
- Robustness on synthetic windows built from the dev bars (same code, no retuning): mirrored downtrend (−2.79%) −$19.26 vs buy-and-hold −$32.30; regime-shuffled window +$26.02; low-volatility grind −$3.01. It loses less than holding when the market falls and keeps nearly all of the upside when it rises.

## Why 120 bars

Fourteen candidate strategies were backtested on the dev window with an exact replica of the harness fill model (fee 4 bps, slippage 2 bps, constant-product impact on open depth). Fast signals — moving-average crosses, Bollinger/Keltner breakouts, RSI dips, MACD, ATR trailing stops — all lost money: they paid the ~34 bps round trip many times over for moves that never came. Only the slowest readers survived. The 120-bar slope was picked because it sits on a plateau: 110- and 130-bar windows and 2-bar confirmation give nearly identical results, so the number is a trend-length judgement, not a fitted constant. Panic exits and trailing stops were tested and rejected — they whipsawed in the dev window's chop and cost more than they saved.

## Run it

```sh
node main.ts
```

The bot speaks `agent-fun/bars-replay/v1` on stdin/stdout (NDJSON) via the vendored `vendor/makefun-bars.ts` shim, copied byte-identical from the kit's SDK. Node 22+ required, standard library only.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>

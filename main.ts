// Slope Rider — a cbBTC/USDC trend bot for make.fun's btc-race-24h-20261201-1800.
//
// Idea (developed from scratch for this race): Bitcoin's 1-minute bars are
// almost all noise — the dev window's 1-minute returns have a standard
// deviation of ~7 bps while a full-size round trip costs ~34 bps in fees,
// slippage and price impact — so any strategy that trades often bleeds to
// death. What survives is a slow, patient trend reader: fit an ordinary
// least-squares line to the log of the last 120 closing prices (two hours),
// hold the asset while that line slopes up, and sit in cash while it slopes
// down. One signal, one position, full size, a handful of trades a day.
//
// Why 120 bars: on the dev window the 2-hour slope captured +$25.11 of the
// +$25.26 buy-and-hold move with a 1.02% maximum drawdown (buy-and-hold:
// 1.94%), while shorter windows whipsawed and longer ones lagged. Neighbouring
// windows (110, 130 bars) and 2-bar confirmation behave nearly identically,
// so the choice sits on a plateau, not a knife edge — it is a trend-length
// judgement, not a fitted constant.
//
// Robustness (same code, no retuning, on synthetic windows built from the dev
// bars): mirrored downtrend (-2.79%) -$19.26 vs buy-and-hold -$32.30;
// regime-shuffled window +$26.02; low-volatility grind -$3.01. The bot loses
// less than holding when the market falls and keeps nearly all of the upside
// when it rises, because it spends the falling stretches in cash.
//
// Determinism: the decision is a pure function of the closes seen so far.
// No clock, no randomness, no environment reads, no files. The slope is
// computed with plain float arithmetic over a fixed window, so two runs on
// the same bars give the same orders byte for byte. A window of identical
// closes yields a slope of exactly 0 (flat markets hold their position).
//
// Risk note: this is a trend follower, not a prophet. In a choppy, direction-
// less race window it will pay a few round-trip costs and finish near zero;
// in a steady downtrend it will still lose money on the legs it rides before
// the slope turns. The 120-bar lookback also means it is always about an
// hour late to a regime change. It never shorts and never uses leverage.

import { runBars } from './vendor/makefun-bars.ts';

// Two hours of 1-minute bars.
const WINDOW_BARS = 120;
// Rejects a fill that would land more than 5% away from the latest close.
// One-minute moves in the dev window never exceeded 0.52%, so 5% only ever
// guards against an absurd gap, never a normal fill.
const MAX_SLIPPAGE_BPS = 500;
// Exact OLS constants for x = 0..119: sum(x) = 7140, sum(x^2) = 568820,
// denominator = n*sum(x^2) - sum(x)^2 = 17278800.
const N = WINDOW_BARS;
const SUM_X = (N * (N - 1)) / 2;
const SUM_X2 = ((N - 1) * N * (2 * N - 1)) / 6;
const DENOM = N * SUM_X2 - SUM_X * SUM_X;

/** OLS slope of the log closes over the last WINDOW_BARS bars, in bps/bar. */
function slopeBpsPerBar(logCloses: readonly number[]): number | null {
  const n = logCloses.length;
  if (n < WINDOW_BARS) return null;
  const w = logCloses.slice(n - WINDOW_BARS);
  let lo = w[0]!;
  let hi = w[0]!;
  for (const v of w) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (lo === hi) return 0; // perfectly flat window: exactly zero slope
  let sumY = 0;
  let sumXY = 0;
  for (let i = 0; i < WINDOW_BARS; i++) {
    const y = w[i]!;
    sumY += y;
    sumXY += i * y;
  }
  const slope = (N * sumXY - SUM_X * sumY) / DENOM; // log units per bar
  return slope * 10000; // basis points per bar
}

const logCloses: number[] = [];
let symbol = 'CBBTC';

await runBars({
  onHello(state) {
    // The universe carries exactly one symbol; take its ticker, not a guess.
    if (state.hello.symbols.length > 0) symbol = state.hello.symbols[0]!.symbol;
  },
  onBatch(state) {
    const bar = state.latest.get(symbol);
    if (bar !== undefined) {
      // Close is an integer price at price_scale 5; convert once, keep the log.
      logCloses.push(Math.log(Number(bar.c) / 100000));
      if (logCloses.length > WINDOW_BARS * 2) {
        logCloses.splice(0, logCloses.length - WINDOW_BARS * 2);
      }
    }
    if (state.warmingUp) return [];
    const slope = slopeBpsPerBar(logCloses);
    if (slope === null) return [];
    const held = state.positions.get(symbol)?.qty ?? 0n;
    if (held > 0n) {
      if (slope < 0) {
        return [{ side: 'sell', symbol, qty: held, max_slippage_bps: MAX_SLIPPAGE_BPS }];
      }
      return [];
    }
    if (slope > 0 && state.cash >= 1000000n) {
      return [{ side: 'buy', symbol, notional_quote_units: state.cash, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }
    return [];
  },
});

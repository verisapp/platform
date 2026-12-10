// Generated from src/prices.ts by scripts/build-web.ts. Do not edit.
// Price lookups over hourly candles.
// A candle stamped T covers [T, T + 1h). Its close is the price at T + 1h.

                                                         

export const HOUR_MS = 3_600_000;

/** Index of the last candle whose start is <= time, or -1. Binary search. */
function lastStartAtOrBefore(series             , time        )         {
  let low = 0;
  let high = series.time.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (series.time[middle] <= time) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
}

/**
 * Price at a moment, for marking holdings to market.
 * Uses the close of the last candle that has fully ended by `time`.
 * Hours with no trades have no candle, so the last known close carries forward.
 * Returns undefined when no candle has ended yet.
 */
export function priceAt(series             , time        )                     {
  const index = lastStartAtOrBefore(series, time - HOUR_MS);
  if (index >= 0) return series.close[index];
  // Inside the very first candle: its open is the only price known so far.
  const first = lastStartAtOrBefore(series, time);
  return first >= 0 ? series.open[first] : undefined;
}

/** The candle that contains `time`, if one exists (no trades in that hour means none). */
export function candleAt(series             , time        ) 
                                                                 
              {
  const index = lastStartAtOrBefore(series, time);
  if (index < 0 || series.time[index] + HOUR_MS <= time) return undefined;
  const high = series.high[index];
  const low = series.low[index];
  const close = series.close[index];
  return { high, low, close, typical: (high + low + close) / 3 };
}

export function coverage(series             )                                  {
  return { first: series.time[0], last: series.time[series.time.length - 1] + HOUR_MS };
}

/**
 * The price rows a test over [start, end] (ms) can read, so the data hash covers exactly them and
 * later prices never change it. Keeps, in time order:
 * - the last candle that started at least an hour before the start (the starting price), or the
 *   first candle if there is none,
 * - every candle after it that starts before the end,
 * - the first candle that starts at or after the end (it keeps the coverage check the same as with
 *   the full file).
 * priceAt, candleAt and coverage give the same answers for any time in the period with these rows
 * as with all rows (see test/engine.test.ts).
 */
export function rowsForPeriod(rows            , start        , end        )             {
  const sorted = [...rows].sort((left, right) => left[0] - right[0]);
  let first = 0;
  for (let index = 0; index < sorted.length && sorted[index][0] * 1000 <= start - HOUR_MS; index++) first = index;
  let last = sorted.length - 1;
  for (let index = first; index < sorted.length; index++) {
    if (sorted[index][0] * 1000 >= end) { last = index; break; }
  }
  return sorted.slice(first, last + 1);
}

/** Build a series from price-file rows: [timestampSeconds, open, high, low, close, volume]. */
export function seriesFromRows(asset        , rows            )              {
  const sorted = [...rows].sort((left, right) => left[0] - right[0]);
  // Remove duplicate timestamps that can appear when pages overlap.
  const unique = sorted.filter((row, index) => index === 0 || row[0] !== sorted[index - 1][0]);
  return {
    asset,
    time: unique.map((row) => row[0] * 1000),
    open: unique.map((row) => row[1]),
    high: unique.map((row) => row[2]),
    low: unique.map((row) => row[3]),
    close: unique.map((row) => row[4]),
  };
}

export function requireSeries(book           , asset        )              {
  const series = book.get(asset);
  if (!series) throw new Error(`No price data for ${asset}`);
  return series;
}

// Generated from src/validate.ts by scripts/build-web.ts. Do not edit.
// Turns uploaded CSV records into trusted trades, and lists every row that was
// rejected (invalid, duplicate, impossible) or looks wrong (suspicious).
// Rejected rows are left out of the evaluation; suspicious rows stay in.

                                          
import { candleAt, coverage } from './prices.js';
                                                                                       

export const REQUIRED_COLUMNS = ['trade_id', 'time', 'asset', 'side', 'quantity', 'price', 'fee', 'fee_currency'];
export const OPTIONAL_COLUMNS = ['reason'];

/** Phase 0 only accepts fees already in the quote currency. */
export const QUOTE_CURRENCIES = new Set(['USD', 'USDG', 'USDC', 'USDT']);

const TIME_WITH_ZONE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i;

/** Tiny tolerance for floating point when comparing holdings and cash. */
const EPSILON = 1e-9;

                                   
                  
                         
                           
 

function parseNumber(raw        )                     {
  if (raw === '' || !/^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(raw)) return undefined;
  return Number(raw);
}

export function validateTrades(
  headers          ,
  records             ,
  config           ,
  prices           ,
  assumptions             ,
)                   {
  const missingColumns = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));
  if (missingColumns.length > 0) return { trades: [], problems: [], missingColumns };

  const problems               = [];
  const periodStart = Date.parse(config.period.start);
  const periodEnd = Date.parse(config.period.end);
  const seenIds = new Set        ();
  const candidates          = [];

  // Pass 1: each row on its own.
  for (const record of records) {
    const values = record.values;
    const tradeId = values.trade_id;
    const reject = (kind                    , message        ) =>
      problems.push({ line: record.line, tradeId: tradeId || '(none)', kind, message });

    if (!tradeId) { reject('invalid', 'trade_id is empty'); continue; }
    if (seenIds.has(tradeId)) { reject('duplicate', `trade_id ${tradeId} appears more than once; only the first is used`); continue; }
    seenIds.add(tradeId);

    if (!TIME_WITH_ZONE.test(values.time)) { reject('invalid', `time "${values.time}" needs a date, a time and a time zone (for example 2026-11-20T14:05:00Z)`); continue; }
    const time = Date.parse(values.time.replace(' ', 'T'));
    if (Number.isNaN(time)) { reject('invalid', `time "${values.time}" is not a real date`); continue; }
    if (time < periodStart || time > periodEnd) { reject('invalid', 'time is outside the test period'); continue; }

    const side = values.side.toLowerCase();
    if (side !== 'buy' && side !== 'sell') { reject('invalid', `side "${values.side}" must be buy or sell`); continue; }

    const asset = values.asset.toUpperCase();
    const series = prices.get(asset);
    if (!series) { reject('invalid', `no price data for asset "${values.asset}"`); continue; }
    const { first, last } = coverage(series);
    if (time < first || time > last) { reject('invalid', `no price data for ${asset} at this time`); continue; }

    const quantity = parseNumber(values.quantity);
    const price = parseNumber(values.price);
    const fee = parseNumber(values.fee);
    if (quantity === undefined || quantity <= 0) { reject('invalid', `quantity "${values.quantity}" must be a number above 0`); continue; }
    if (price === undefined || price <= 0) { reject('invalid', `price "${values.price}" must be a number above 0`); continue; }
    if (fee === undefined || fee < 0) { reject('invalid', `fee "${values.fee}" must be a number of 0 or more`); continue; }

    const feeCurrency = values.fee_currency.toUpperCase();
    if (!QUOTE_CURRENCIES.has(feeCurrency)) {
      reject('invalid', `fee currency "${values.fee_currency}" is not supported yet; convert the fee to USD`);
      continue;
    }

    candidates.push({ tradeId, time, asset, side, quantity, price, fee, reason: values.reason ?? '', line: record.line });
  }

  // Pass 2: replay in time order to catch trades that cannot have happened
  // in a long-only account with no borrowing.
  candidates.sort(compareTrades);
  const holdings = new Map                ();
  let cash = config.startingBalance;
  const trades          = [];

  for (const trade of candidates) {
    const held = holdings.get(trade.asset) ?? 0;
    const reject = (message        ) =>
      problems.push({ line: trade.line, tradeId: trade.tradeId, kind: 'impossible', message });

    if (trade.side === 'sell' && trade.quantity > held + EPSILON) {
      reject(`sells ${trade.quantity} ${trade.asset} but only ${round(held)} is held (short selling is not allowed)`);
      continue;
    }
    const cost = trade.quantity * trade.price + trade.fee;
    if (trade.side === 'buy' && cost > cash + EPSILON) {
      reject(`costs ${round(cost)} but only ${round(cash)} cash is available (borrowing is not allowed)`);
      continue;
    }

    if (trade.side === 'buy') {
      cash -= cost;
      holdings.set(trade.asset, held + trade.quantity);
    } else {
      cash += trade.quantity * trade.price - trade.fee;
      holdings.set(trade.asset, held - trade.quantity);
    }

    // A fill far outside that hour's traded range is kept, but flagged.
    const candle = candleAt(prices.get(trade.asset) , trade.time);
    if (candle) {
      const tolerance = assumptions.priceTolerancePct;
      if (trade.price > candle.high * (1 + tolerance) || trade.price < candle.low * (1 - tolerance)) {
        problems.push({
          line: trade.line,
          tradeId: trade.tradeId,
          kind: 'suspicious',
          message: `price ${trade.price} is outside that hour's range ${round(candle.low)}–${round(candle.high)} by more than ${tolerance * 100}%`,
        });
      }
    }
    trades.push(trade);
  }

  problems.sort((left, right) => left.line - right.line);
  return { trades, problems, missingColumns: [] };
}

/** Time order, then trade id, so the same file always gives the same order. */
export function compareTrades(left       , right       )         {
  if (left.time !== right.time) return left.time - right.time;
  return left.tradeId < right.tradeId ? -1 : left.tradeId > right.tradeId ? 1 : 0;
}

function round(value        )         {
  return Math.round(value * 10_000) / 10_000;
}

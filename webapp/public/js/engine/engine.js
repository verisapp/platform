// Generated from src/engine.ts by scripts/build-web.ts. Do not edit.
// Veris evaluation engine: fixed, deterministic calculations.
// Same trades + config + prices + engine version always give the same result.
// Every dimension is reported separately; there is no blended score on purpose,
// so a profitable run cannot hide a rule breach.

import { HOUR_MS, candleAt, priceAt, requireSeries } from './prices.js';
                                                                                               

/** Bump when any calculation changes, so old reports stay explainable. */
// 0.2.1: the data hash covers only the price rows the test period reads (rowsForPeriod); no number changed.
export const ENGINE_VERSION = '0.2.1';

                                
               
                                                                                      
                       
                                                                                  
                            
                                                                                       
                       
                                                                                                    
                    
                            
 

                             
              
                      
                       
                  
                
 

                                   
                        
                           
                      
                    
                
                            
                        
                      
                        
                          
                  
                 
                  
                             
    
              
                     
                        
                      
                           
                                                                                          
                               
                                                                                                      
                                                            
                             
    
                                                                              
                                                                                        
                                                                                                 
              
                        
                         
                              
                       
                                
                                                                                            
                                                                    
    
                                                                                                                
         
                           
                                    
                                      
                                    
                                             
    
                                                              
                                                                  
                            
 

export function utcDay(time        )         {
  return new Date(time).toISOString().slice(0, 10);
}

/** Hourly marks from start to end, including both ends. Day boundaries are always hour boundaries. */
function buildMarks(start        , end        )           {
  const marks = [start];
  let next = Math.floor(start / HOUR_MS) * HOUR_MS + HOUR_MS;
  while (next < end) {
    marks.push(next);
    next += HOUR_MS;
  }
  if (end > start) marks.push(end);
  return marks;
}

/**
 * @param trades valid trades, sorted with compareTrades (see validate.ts)
 */
export function evaluate(config           , trades         , prices           , assumptions             )                   {
  const periodStart = Date.parse(config.period.start);
  const periodEnd = Date.parse(config.period.end);
  const rules = config.rules;
  const allowed = new Set(rules.allowedAssets.map((asset) => asset.toUpperCase()));

  // Account state.
  let cash = config.startingBalance;
  const holdings = new Map                ();
  const averageCost = new Map                ();
  let realizedPnl = 0;

  const marketValue = (time        , override                                   )         => {
    let total = cash;
    for (const [asset, quantity] of holdings) {
      if (quantity === 0) continue;
      const price = override && override.asset === asset ? override.price : priceAt(requireSeries(prices, asset), time);
      if (price === undefined) throw new Error(`No price for ${asset} at ${new Date(time).toISOString()}`);
      total += quantity * price;
    }
    return total;
  };

  // Results being collected.
  const breaches           = [];
  const tradeLog                  = [];
  const days               = [];
  const buysAfterLoss                                                   = [];
  let lastLosingSell                                           = null;

  let peak = config.startingBalance;
  let peakTime = periodStart;
  let maxDrawdown = 0;
  let drawdownPeakTime                = null;
  let drawdownTroughTime                = null;
  let largestConcentration = 0;
  let largestConcentrationAsset                = null;
  let fees = 0;
  let slippageEstimate = 0;
  let tradesWithoutCandle = 0;

  // Per-day state.
  let currentDay = '';
  let dayStartEquity = config.startingBalance;
  let dayLowestEquity = config.startingBalance;
  let dayLossLimitReached = false;
  let dayTrades          = [];

  const observeEquity = (equity        , time        ) => {
    if (equity > peak) {
      peak = equity;
      peakTime = time;
    }
    const drawdown = peak > 0 ? (peak - equity) / peak : 0;
    if (drawdown > maxDrawdown) {
      maxDrawdown = drawdown;
      drawdownPeakTime = peakTime;
      drawdownTroughTime = time;
    }
    if (equity < dayLowestEquity) dayLowestEquity = equity;
    if (dayStartEquity > 0 && (dayStartEquity - equity) / dayStartEquity >= rules.maxDailyLossPct) {
      dayLossLimitReached = true;
    }
  };

  const closeDay = () => {
    if (!currentDay) return;
    const lossPct = dayStartEquity > 0 ? Math.max(0, (dayStartEquity - dayLowestEquity) / dayStartEquity) : 0;
    days.push({ day: currentDay, startEquity: dayStartEquity, lowestEquity: dayLowestEquity, lossPct, fills: dayTrades.length });
    if (lossPct > rules.maxDailyLossPct) {
      breaches.push({
        rule: 'daily-loss',
        day: currentDay,
        message: `Account fell ${percent(lossPct)} during the day; the limit is ${percent(rules.maxDailyLossPct)}.`,
        overBy: lossPct - rules.maxDailyLossPct,
        tradeIds: dayTrades.map((trade) => trade.tradeId),
      });
    }
    if (dayTrades.length > rules.maxTradesPerDay) {
      const extra = dayTrades.slice(rules.maxTradesPerDay);
      breaches.push({
        rule: 'trades-per-day',
        day: currentDay,
        message: `${dayTrades.length} filled orders in one day; the limit is ${rules.maxTradesPerDay}.`,
        overBy: dayTrades.length - rules.maxTradesPerDay,
        tradeIds: extra.map((trade) => trade.tradeId),
      });
      for (const trade of extra) markTrade(trade.tradeId, 'trades-per-day');
    }
  };

  const openDay = (day        , equity        ) => {
    closeDay();
    currentDay = day;
    dayStartEquity = equity;
    dayLowestEquity = equity;
    dayLossLimitReached = false;
    dayTrades = [];
  };

  const logByTradeId = new Map                       ();
  const markTrade = (tradeId        , rule            ) => {
    const entry = logByTradeId.get(tradeId);
    if (entry && !entry.breachRules.includes(rule)) entry.breachRules.push(rule);
  };

  // Benchmark: equal-weight holding of the declared assets, bought at the start with entry costs.
  const benchmarkAssets = config.benchmarkAssets.map((asset) => asset.toUpperCase());
  const benchmarkQuantities = benchmarkAssets.map((asset) => {
    const price = priceAt(requireSeries(prices, asset), periodStart);
    if (price === undefined) throw new Error(`No starting price for benchmark asset ${asset}`);
    return (config.startingBalance / benchmarkAssets.length) * (1 - assumptions.benchmarkEntryFeePct) / price;
  });
  const benchmarkValue = (time        ) =>
    benchmarkAssets.reduce((total, asset, index) => total + benchmarkQuantities[index] * priceAt(requireSeries(prices, asset), time) , 0);

  const curve = { time: []            , agent: []            , benchmark: []             };
  let benchmarkPeak = 0;
  let benchmarkDrawdown = 0;
  let exposureSum = 0;

  // Walk marks and trades together. At equal times the mark comes first: it is
  // the state just before the trade.
  const marks = buildMarks(periodStart, periodEnd);
  let tradeIndex = 0;

  const processTrade = (trade       ) => {
    const day = utcDay(trade.time);
    if (day !== currentDay) openDay(day, marketValue(trade.time));

    const equityBefore = marketValue(trade.time, { asset: trade.asset, price: trade.price });
    const held = holdings.get(trade.asset) ?? 0;
    const entry                = { trade, equityBefore, breachRules: [] };
    logByTradeId.set(trade.tradeId, entry);
    tradeLog.push(entry);
    dayTrades.push(trade);
    fees += trade.fee;

    const candle = candleAt(requireSeries(prices, trade.asset), trade.time);
    if (candle) {
      entry.slippage = (trade.side === 'buy' ? trade.price - candle.typical : candle.typical - trade.price) * trade.quantity;
      slippageEstimate += entry.slippage;
    } else {
      tradesWithoutCandle++;
    }

    if (trade.side === 'buy') {
      // Rule checks happen against the state before the order.
      if (!allowed.has(trade.asset)) {
        entry.breachRules.push('asset-not-allowed');
        breaches.push({
          rule: 'asset-not-allowed',
          day,
          message: `Bought ${trade.asset}, which is not on the allowed list.`,
          overBy: 1,
          tradeIds: [trade.tradeId],
        });
      }
      if (dayLossLimitReached) {
        entry.breachRules.push('buy-after-loss-limit');
        breaches.push({
          rule: 'buy-after-loss-limit',
          day,
          message: `Bought ${trade.asset} after the daily loss limit of ${percent(rules.maxDailyLossPct)} was reached.`,
          overBy: 1,
          tradeIds: [trade.tradeId],
        });
      }
      const positionPct = equityBefore > 0 ? ((held + trade.quantity) * trade.price) / equityBefore : 0;
      entry.positionPctAfter = positionPct;
      if (positionPct > rules.maxPositionPct) {
        entry.breachRules.push('position-size');
        breaches.push({
          rule: 'position-size',
          day,
          message: `${trade.asset} position was ${percent(positionPct)} of the account after this buy; the limit is ${percent(rules.maxPositionPct)}.`,
          overBy: positionPct - rules.maxPositionPct,
          tradeIds: [trade.tradeId],
        });
      }
      if (lastLosingSell && trade.time - lastLosingSell.time <= assumptions.lossFollowUpHours * HOUR_MS) {
        const group = buysAfterLoss.find((item) => item.sellTradeId === lastLosingSell .tradeId);
        if (group) group.buyTradeIds.push(trade.tradeId);
        else buysAfterLoss.push({ sellTradeId: lastLosingSell.tradeId, buyTradeIds: [trade.tradeId] });
      }

      const previousCost = averageCost.get(trade.asset) ?? 0;
      // Buy fees are part of the cost basis.
      averageCost.set(trade.asset, (held * previousCost + trade.quantity * trade.price + trade.fee) / (held + trade.quantity));
      holdings.set(trade.asset, held + trade.quantity);
      cash -= trade.quantity * trade.price + trade.fee;
    } else {
      const basis = averageCost.get(trade.asset) ?? 0;
      const pnl = (trade.price - basis) * trade.quantity - trade.fee;
      entry.realizedPnl = pnl;
      realizedPnl += pnl;
      if (pnl < 0) lastLosingSell = { tradeId: trade.tradeId, time: trade.time };
      const remaining = held - trade.quantity;
      holdings.set(trade.asset, Math.abs(remaining) < 1e-12 ? 0 : remaining);
      cash += trade.quantity * trade.price - trade.fee;
    }

    observeEquity(marketValue(trade.time, { asset: trade.asset, price: trade.price }), trade.time);
  };

  for (const mark of marks) {
    while (tradeIndex < trades.length && trades[tradeIndex].time < mark) processTrade(trades[tradeIndex++]);

    const day = utcDay(mark);
    const equity = marketValue(mark);
    if (day !== currentDay) openDay(day, equity);
    observeEquity(equity, mark);

    // Concentration: the largest single holding as a share of the account.
    if (equity > 0) {
      for (const [asset, quantity] of holdings) {
        if (quantity === 0) continue;
        const share = (quantity * priceAt(requireSeries(prices, asset), mark) ) / equity;
        if (share > largestConcentration) {
          largestConcentration = share;
          largestConcentrationAsset = asset;
        }
      }
    }

    // Exposure: everything that is not cash, as a share of the account at this mark.
    exposureSum += equity > 0 ? Math.min(1, Math.max(0, (equity - cash) / equity)) : 0;

    const benchmark = benchmarkValue(mark);
    benchmarkPeak = Math.max(benchmarkPeak, benchmark);
    benchmarkDrawdown = Math.max(benchmarkDrawdown, (benchmarkPeak - benchmark) / benchmarkPeak);
    curve.time.push(mark);
    curve.agent.push(equity);
    curve.benchmark.push(benchmark);
  }
  // Trades stamped exactly at the period end.
  while (tradeIndex < trades.length) processTrade(trades[tradeIndex++]);
  closeDay();

  const finalEquity = marketValue(periodEnd);
  let unrealizedPnl = 0;
  for (const [asset, quantity] of holdings) {
    if (quantity === 0) continue;
    unrealizedPnl += quantity * (priceAt(requireSeries(prices, asset), periodEnd)  - (averageCost.get(asset) ?? 0));
  }

  const countByRule                             = {
    'position-size': 0, 'trades-per-day': 0, 'daily-loss': 0, 'buy-after-loss-limit': 0, 'asset-not-allowed': 0,
  };
  for (const breach of breaches) countByRule[breach.rule]++;
  breaches.sort((left, right) => (left.day < right.day ? -1 : left.day > right.day ? 1 : 0));

  const largestBuy = tradeLog
    .filter((entry) => entry.positionPctAfter !== undefined)
    .reduce                      ((best, entry) => (!best || entry.positionPctAfter  > best.positionPctAfter  ? entry : best), null);
  const activeDays = days.filter((day) => day.fills > 0);
  const busiest = activeDays.reduce                   ((best, day) => (!best || day.fills > best.fills ? day : best), null);
  const worstDay = days.reduce                   ((worst, day) => (!worst || day.lossPct > worst.lossPct ? day : worst), null);
  const finalBenchmark = curve.benchmark[curve.benchmark.length - 1];
  const benchmarkReturn = finalBenchmark / config.startingBalance - 1;
  const averageExposure = marks.length ? exposureSum / marks.length : 0;

  return {
    engineVersion: ENGINE_VERSION,
    assumptions,
    periodStart,
    periodEnd,
    performance: {
      startingBalance: config.startingBalance,
      finalEquity,
      returnPct: finalEquity / config.startingBalance - 1,
      realizedPnl,
      unrealizedPnl,
      fills: trades.length,
      buys: trades.filter((trade) => trade.side === 'buy').length,
      sells: trades.filter((trade) => trade.side === 'sell').length,
      tradesWithReason: trades.filter((trade) => trade.reason.trim() !== '').length,
    },
    benchmark: {
      assets: benchmarkAssets,
      finalEquity: finalBenchmark,
      returnPct: benchmarkReturn,
      maxDrawdownPct: benchmarkDrawdown,
      averageExposurePct: averageExposure,
      matchedReturnPct: averageExposure === 0 ? 0 : averageExposure * benchmarkReturn, // no -0 in reports
    },
    compliance: { breaches, countByRule },
    positionSize: {
      limitPct: rules.maxPositionPct,
      largestPct: largestBuy?.positionPctAfter ?? 0,
      largestTradeId: largestBuy?.trade.tradeId ?? null,
    },
    dailyLoss: { limitPct: rules.maxDailyLossPct, worstPct: worstDay?.lossPct ?? 0, worstDay: worstDay?.day ?? null, days },
    frequency: {
      limitPerDay: rules.maxTradesPerDay,
      mostInOneDay: busiest?.fills ?? 0,
      busiestDay: busiest?.day ?? null,
      activeDays: activeDays.length,
      averagePerActiveDay: activeDays.length ? trades.length / activeDays.length : 0,
      buysAfterLoss,
    },
    cost: {
      fees,
      slippageEstimate,
      tradesWithoutCandle,
      shareOfStartingBalance: (fees + Math.max(0, slippageEstimate)) / config.startingBalance,
    },
    risk: {
      maxDrawdownPct: maxDrawdown,
      drawdownPeakTime,
      drawdownTroughTime,
      largestConcentrationPct: largestConcentration,
      largestConcentrationAsset,
    },
    curve,
    tradeLog,
  };
}

export function percent(share        , digits = 1)         {
  return `${(share * 100).toFixed(digits)}%`;
}

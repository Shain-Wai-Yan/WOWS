/**
 * Core Sleeve Macro Regime Filter & Dynamic Drift Band Calculator
 * =================================================================
 * Implements Option C risk controls:
 * 1. Macro Regime Off-Ramp: 200-day Simple Moving Average on BTC.
 *    If BTC < 200D SMA, shifts 50% of risk assets into USD Yield reserve to cap drawdowns.
 * 2. Dynamic Drift Bands (±5%):
 *    Avoids calendar rebalancing churn. Rebalances only when asset weights exceed drift tolerance.
 */

export interface MacroRegimeStatus {
  isDefensive: boolean;
  currentPrice: number;
  sma200: number;
  distancePct: number;
  recommendedAllocation: {
    coreBtcRatio: number;
    coreSolRatio: number;
    coreYieldRatio: number;
  };
}

export interface PortfolioHoldings {
  btcUsd: number;
  solUsd: number;
  yieldUsd: number;
  tacticalUsd: number;
}

export interface DriftBandAnalysis {
  totalEquity: number;
  coreEquity: number;
  tacticalEquity: number;
  actualWeights: {
    coreRatio: number;
    tacticalRatio: number;
    btcSleeveRatio: number;
    solSleeveRatio: number;
    yieldSleeveRatio: number;
  };
  rebalanceRequired: boolean;
  driftTriggers: string[];
  targetHoldings: {
    btcUsd: number;
    solUsd: number;
    yieldUsd: number;
    tacticalUsd: number;
  };
}

/**
 * Calculates 200-day Simple Moving Average from daily closing prices
 * and returns macro defensive regime status.
 */
export function evaluateBtcMacroRegime(dailyCloses: number[]): MacroRegimeStatus {
  if (!dailyCloses || dailyCloses.length === 0) {
    return {
      isDefensive: false,
      currentPrice: 0,
      sma200: 0,
      distancePct: 0,
      recommendedAllocation: { coreBtcRatio: 0.60, coreSolRatio: 0.25, coreYieldRatio: 0.15 },
    };
  }

  const currentPrice = dailyCloses[dailyCloses.length - 1];
  const lookback = Math.min(200, dailyCloses.length);
  const subset = dailyCloses.slice(-lookback);
  const sma200 = subset.reduce((acc, val) => acc + val, 0) / lookback;

  const distancePct = ((currentPrice - sma200) / sma200) * 100;
  const isDefensive = currentPrice < sma200;

  // Normal Regime: 60% BTC, 25% SOL, 15% Yield
  // Defensive Regime: 30% BTC, 12.5% SOL, 57.5% Yield (50% de-risked into USD Yield)
  const recommendedAllocation = isDefensive
    ? { coreBtcRatio: 0.30, coreSolRatio: 0.125, coreYieldRatio: 0.575 }
    : { coreBtcRatio: 0.60, coreSolRatio: 0.25, coreYieldRatio: 0.15 };

  return {
    isDefensive,
    currentPrice,
    sma200,
    distancePct,
    recommendedAllocation,
  };
}

/**
 * Evaluates portfolio drift against target bands (default: ±5% tolerance).
 * Triggers rebalance only when allocation breaches tolerance bounds.
 */
export function calculateDriftBands(
  holdings: PortfolioHoldings,
  isDefensive = false,
  tolerance = 0.05
): DriftBandAnalysis {
  const coreEquity = holdings.btcUsd + holdings.solUsd + holdings.yieldUsd;
  const totalEquity = coreEquity + holdings.tacticalUsd;

  if (totalEquity <= 0) {
    throw new Error('Total equity must be greater than zero for drift band evaluation.');
  }

  const actualCoreRatio = coreEquity / totalEquity;
  const actualTacticalRatio = holdings.tacticalUsd / totalEquity;

  const actualBtcSleeveRatio = coreEquity > 0 ? holdings.btcUsd / coreEquity : 0;
  const actualSolSleeveRatio = coreEquity > 0 ? holdings.solUsd / coreEquity : 0;
  const actualYieldSleeveRatio = coreEquity > 0 ? holdings.yieldUsd / coreEquity : 0;

  // Target ratios (Option C: 70% Core / 30% Tactical)
  const targetCoreRatio = 0.70;
  const targetTacticalRatio = 0.30;

  const targetCoreBtc = isDefensive ? 0.30 : 0.60;
  const targetCoreSol = isDefensive ? 0.125 : 0.25;
  const targetCoreYield = isDefensive ? 0.575 : 0.15;

  const driftTriggers: string[] = [];

  // 1. Overall Sleeve Drift (±5% on 70/30 split)
  if (Math.abs(actualCoreRatio - targetCoreRatio) > tolerance) {
    driftTriggers.push(
      `Core/Tactical sleeve drift: Core is ${(actualCoreRatio * 100).toFixed(1)}% (Target: 70.0% ± ${(tolerance * 100).toFixed(0)}%)`
    );
  }

  // 2. Intra-Core Drift (±5% on asset weights)
  if (Math.abs(actualBtcSleeveRatio - targetCoreBtc) > tolerance) {
    driftTriggers.push(
      `BTC core drift: ${(actualBtcSleeveRatio * 100).toFixed(1)}% (Target: ${(targetCoreBtc * 100).toFixed(1)}%)`
    );
  }
  if (Math.abs(actualSolSleeveRatio - targetCoreSol) > tolerance) {
    driftTriggers.push(
      `SOL core drift: ${(actualSolSleeveRatio * 100).toFixed(1)}% (Target: ${(targetCoreSol * 100).toFixed(1)}%)`
    );
  }

  const targetCoreTotal = totalEquity * targetCoreRatio;
  const targetHoldings = {
    btcUsd: targetCoreTotal * targetCoreBtc,
    solUsd: targetCoreTotal * targetCoreSol,
    yieldUsd: targetCoreTotal * targetCoreYield,
    tacticalUsd: totalEquity * targetTacticalRatio,
  };

  return {
    totalEquity,
    coreEquity,
    tacticalEquity: holdings.tacticalUsd,
    actualWeights: {
      coreRatio: actualCoreRatio,
      tacticalRatio: actualTacticalRatio,
      btcSleeveRatio: actualBtcSleeveRatio,
      solSleeveRatio: actualSolSleeveRatio,
      yieldSleeveRatio: actualYieldSleeveRatio,
    },
    rebalanceRequired: driftTriggers.length > 0,
    driftTriggers,
    targetHoldings,
  };
}

/**
 * Fetches trailing daily closing prices for BTC.
 * Attempts Binance REST endpoint first, falling back to Yahoo Finance.
 */
export async function fetchBtcDailyCloses(limit = 205): Promise<number[]> {
  try {
    const res = await fetch(`https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=${limit}`, {
      signal: AbortSignal.timeout(5000),
      headers: { 'User-Agent': 'WOWS-MacroRegime/1.0' },
    });
    if (res.ok) {
      const klines: [number, string, string, string, string, string, ...unknown[]][] = await res.json();
      if (Array.isArray(klines) && klines.length > 0) {
        return klines.map(k => parseFloat(k[4])).filter(c => !isNaN(c) && c > 0);
      }
    }
  } catch (err) {
    console.warn('[CoreRegime] Binance daily klines fetch failed, trying Yahoo fallback:', err);
  }

  // Fallback: Yahoo Finance
  try {
    const { fetchFromYahoo, mapResolution } = await import('../providers/yahoo-history.ts');
    const now = Math.floor(Date.now() / 1000);
    const from = now - limit * 86400 * 1.5; // Extra padding for weekends/holidays
    const bars = await fetchFromYahoo('BTC-USD', mapResolution('1D'), from, now, { skipCircuitBreaker: true });
    if (bars && bars.length > 0) {
      return bars.map(b => b.close).filter(c => !isNaN(c) && c > 0);
    }
  } catch (err) {
    console.error('[CoreRegime] Yahoo fallback daily klines fetch failed:', err);
  }

  return [];
}

/**
 * Fetches current spot prices for BTC and SOL.
 */
export async function fetchCoreSpotPrices(): Promise<{ btc: number; sol: number }> {
  let btc = 0;
  let sol = 0;

  try {
    const [btcRes, solRes] = await Promise.all([
      fetch('https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT', { signal: AbortSignal.timeout(3000) }),
      fetch('https://api.binance.com/api/v3/ticker/price?symbol=SOLUSDT', { signal: AbortSignal.timeout(3000) }),
    ]);

    if (btcRes.ok) {
      const data = await btcRes.json();
      btc = parseFloat(data.price) || 0;
    }
    if (solRes.ok) {
      const data = await solRes.json();
      sol = parseFloat(data.price) || 0;
    }
  } catch (err) {
    console.warn('[CoreRegime] Spot ticker fetch error:', err);
  }

  // Fallback defaults if offline
  if (btc <= 0) btc = 83000;
  if (sol <= 0) sol = 107;

  return { btc, sol };
}

export interface SyncCoreRegimeResult {
  userId: string;
  regime: MacroRegimeStatus;
  holdings: PortfolioHoldings;
  drift: DriftBandAnalysis;
  updatedAccount: {
    coreBalance: number;
    botEquity: number;
    isMacroDefensive: boolean;
  };
}

/**
 * Executes a full synchronization of the Core Sleeve 200-day SMA regime check
 * and calculates drift bands against the account's actual holdings.
 */
export async function loadCoreRegimeMarketData() {
  const [dailyCloses, spotPrices] = await Promise.all([fetchBtcDailyCloses(205), fetchCoreSpotPrices()]);
  return { regime: evaluateBtcMacroRegime(dailyCloses), spotPrices };
}

export async function syncAccountCoreRegime(
  userId: string,
  applyRebalance = false,
  marketData?: Awaited<ReturnType<typeof loadCoreRegimeMarketData>>,
): Promise<SyncCoreRegimeResult> {
  const { connectToDatabase } = await import('../../database/mongoose.ts');
  const { PaperAccountModel, PaperPositionModel } = await import('../../database/models/paperTrading.model.ts');
  const { withWritePermit } = await import('../../database/backup-gate.ts');

  await connectToDatabase();

  const [account, positions, { regime, spotPrices }] = await Promise.all([
    PaperAccountModel.findOne({ userId }),
    PaperPositionModel.find({ userId, quantity: { $gt: 0 } }).lean(),
    marketData ?? loadCoreRegimeMarketData(),
  ]);

  if (!account) {
    throw new Error(`Account not found for userId: ${userId}`);
  }

  // 2. Compute current asset holdings
  let btcQty = 0;
  let solQty = 0;

  for (const pos of positions) {
    const sym = (pos.symbol || '').toUpperCase();
    if (sym.includes('BTC')) {
      btcQty += Number(pos.quantity) || 0;
    } else if (sym.includes('SOL')) {
      solQty += Number(pos.quantity) || 0;
    }
  }

  const btcUsd = btcQty > 0 ? btcQty * spotPrices.btc : (account.coreBalance ?? 7000) * (regime.isDefensive ? 0.30 : 0.60);
  const solUsd = solQty > 0 ? solQty * spotPrices.sol : (account.coreBalance ?? 7000) * (regime.isDefensive ? 0.125 : 0.25);
  const yieldUsd = (account.coreBalance ?? 7000) * (regime.isDefensive ? 0.575 : 0.15);
  const tacticalUsd = Number(account.botEquity ?? 3000);

  const holdings: PortfolioHoldings = {
    btcUsd,
    solUsd,
    yieldUsd,
    tacticalUsd,
  };

  // 3. Evaluate drift against dynamic bands (default: ±5%)
  const tolerance = account.driftBandTolerance ?? 0.05;
  const drift = calculateDriftBands(holdings, regime.isDefensive, tolerance);

  // 4. Update account regime status
  account.isMacroDefensive = regime.isDefensive;

  if (applyRebalance && drift.rebalanceRequired) {
    account.coreBalance = drift.targetHoldings.btcUsd + drift.targetHoldings.solUsd + drift.targetHoldings.yieldUsd;
    account.botEquity = drift.targetHoldings.tacticalUsd;
  }

  await withWritePermit('bot.core-regime', () => account.save());

  return {
    userId,
    regime,
    holdings,
    drift,
    updatedAccount: {
      coreBalance: Number(account.coreBalance),
      botEquity: Number(account.botEquity),
      isMacroDefensive: Boolean(account.isMacroDefensive),
    },
  };
}


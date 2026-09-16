import type {
  GamifiedStats,
  PortfolioSnapshot,
  RankTierInfo,
  TraderBadge,
} from '../paper-trading/types.ts';

export type GamificationInput = {
  rank: number;
  totalReturnPercent: number;
  snapshot: PortfolioSnapshot;
};

function finiteOr(value: number | null | undefined, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function tierForRank(rank: number): RankTierInfo {
  if (rank === 1) {
    return {
      code: 'apex', name: 'Apex Grandmaster', title: 'Top Ranked Trader', minRank: 1, maxRank: 1,
      color: 'from-amber-400 via-yellow-300 to-amber-500', accentBorder: 'border-yellow-400/60',
      glow: 'shadow-[0_0_25px_rgba(251,191,36,0.35)]',
    };
  }
  if (rank <= 3) {
    return {
      code: 'master', name: 'Master Trader', title: 'Podium Division', minRank: 2, maxRank: 3,
      color: 'from-purple-400 via-pink-400 to-amber-300', accentBorder: 'border-purple-400/50',
      glow: 'shadow-[0_0_20px_rgba(192,132,252,0.3)]',
    };
  }
  if (rank <= 10) {
    return {
      code: 'diamond', name: 'Senior Prop Trader', title: 'Top 10 Division', minRank: 4, maxRank: 10,
      color: 'from-cyan-400 via-blue-400 to-teal-300', accentBorder: 'border-cyan-400/50',
      glow: 'shadow-[0_0_20px_rgba(34,211,238,0.25)]',
    };
  }
  if (rank <= 25) {
    return {
      code: 'platinum', name: 'Associate Trader', title: 'Top 25 Division', minRank: 11, maxRank: 25,
      color: 'from-emerald-400 via-teal-400 to-cyan-300', accentBorder: 'border-emerald-400/40',
      glow: 'shadow-[0_0_15px_rgba(52,211,153,0.2)]',
    };
  }
  if (rank <= 50) {
    return {
      code: 'gold', name: 'Quantitative Strategist', title: 'Top 50 Division', minRank: 26, maxRank: 50,
      color: 'from-yellow-400 to-orange-400', accentBorder: 'border-yellow-500/40',
      glow: 'shadow-[0_0_12px_rgba(234,179,8,0.2)]',
    };
  }
  if (rank <= 100) {
    return {
      code: 'silver', name: 'Market Analyst', title: 'Active Division', minRank: 51, maxRank: 100,
      color: 'from-slate-300 via-zinc-200 to-slate-400', accentBorder: 'border-zinc-400/30',
      glow: 'shadow-[0_0_10px_rgba(161,161,170,0.15)]',
    };
  }
  return {
    code: 'bronze', name: 'Desk Initiate', title: 'Simulator Division', minRank: 101, maxRank: 9999,
    color: 'from-amber-700 via-orange-600 to-yellow-800', accentBorder: 'border-amber-700/30',
    glow: 'shadow-[0_0_8px_rgba(180,83,9,0.15)]',
  };
}

/** Original trader-profile progression rules, isolated as a deterministic pure function. */
export function computeGamifiedStats(input: GamificationInput): GamifiedStats {
  const rank = Math.max(1, Math.floor(finiteOr(input.rank, 1)));
  const totalReturnPercent = finiteOr(input.totalReturnPercent);
  const { snapshot } = input;
  const stats = snapshot.stats;
  const trades = snapshot.recentTrades;
  const positions = snapshot.valuation?.positions ?? [];
  const wins = Math.max(0, Math.floor(finiteOr(stats?.wins)));
  const losses = Math.max(0, Math.floor(finiteOr(stats?.losses)));
  const tradeCount = Math.max(0, Math.floor(finiteOr(stats?.tradeCount, trades.length)));
  const closedCount = wins + losses;
  const winRate = Math.min(100, Math.max(0, finiteOr(stats?.winRate)));
  const profitFactor = finiteOr(stats?.profitFactor, stats && finiteOr(stats.grossProfit) > 0 ? 5 : 1);
  const drawdownPct = Math.max(0, finiteOr(snapshot.drawdown?.maxDrawdownPercent));
  const bestTrade = finiteOr(stats?.bestTrade);

  const baseXP = 500;
  const tradeXP = tradeCount * 120;
  const winXP = wins * 250;
  const returnXP = Math.max(0, Math.round(totalReturnPercent * 60));
  const totalXP = baseXP + tradeXP + winXP + returnXP;

  let level = 1;
  let remainingXP = totalXP;
  let xpForNextLevel = 1000;
  while (remainingXP >= xpForNextLevel && level < 100) {
    remainingXP -= xpForNextLevel;
    level += 1;
    xpForNextLevel = Math.round(1000 * Math.pow(1.15, level - 1));
  }

  let winStreak = 0;
  for (const trade of trades) {
    if (trade.realizedPnl > 0) winStreak += 1;
    else if (trade.realizedPnl < 0) break;
  }

  const conviction = Math.min(100, Math.max(15, Math.round(
    (tradeCount > 10 ? 30 : 15)
      + (positions.some((position) => position.portfolioWeight > 0.3) ? 35 : 15)
      + (Math.abs(totalReturnPercent) > 20 ? 30 : 15),
  )));
  const precision = Math.min(100, Math.max(10, Math.round(
    closedCount === 0 ? 50 : (winRate > 0 ? winRate : 20),
  )));
  const discipline = Math.min(100, Math.max(15, Math.round(
    drawdownPct <= 0 ? 95 : Math.max(15, 100 - drawdownPct * 3.5),
  )));
  const volume = Math.min(100, Math.max(15, Math.round(
    Math.min(100, tradeCount * 4 + 20),
  )));
  const consistency = Math.min(100, Math.max(15, Math.round(
    closedCount === 0 ? 50 : Math.min(100, (profitFactor ?? 1) * 28 + 15),
  )));
  const hasCrypto = positions.some((position) => position.assetType === 'crypto');
  const hasStock = positions.some((position) => position.assetType === 'stock');
  const diversification = Math.min(100, Math.max(15, Math.round(
    positions.length * 15 + (hasCrypto && hasStock ? 35 : 15),
  )));

  let playstyleTitle = 'Multi-Asset Tactical Trader';
  let playstyleDescription = 'Balanced execution across equities and digital assets with steady risk parameters.';
  if (precision >= 70 && consistency >= 70) {
    playstyleTitle = 'Quantitative Precision Trader';
    playstyleDescription = 'High execution precision with disciplined risk/reward asymmetry and systematic entries.';
  } else if (conviction >= 75 && volume >= 60) {
    playstyleTitle = 'High-Velocity Momentum Trader';
    playstyleDescription = 'Active capital deployment capturing momentum breakouts and volatility impulses.';
  } else if (discipline >= 80 && consistency >= 65) {
    playstyleTitle = 'Capital Preservation Strategist';
    playstyleDescription = 'Capital preservation first; strict risk management and low drawdown ceiling.';
  } else if (diversification >= 75) {
    playstyleTitle = 'All-Weather Macro Strategist';
    playstyleDescription = 'Broad multi-asset diversification designed to capture alpha in any macroeconomic regime.';
  } else if (conviction >= 70) {
    playstyleTitle = 'High-Conviction Growth Trader';
    playstyleDescription = 'High-conviction positioning targeting significant long-term alpha.';
  }

  const badges: TraderBadge[] = [
    {
      id: 'apex_podium', name: 'Top 3 Standing', description: 'Ranked in the top 3 global leaderboard positions',
      rarity: 'legendary', icon: 'Crown', unlocked: rank <= 3,
      progress: rank <= 3 ? `Ranked #${rank}` : `Current Rank #${rank}`,
    },
    {
      id: 'sharpshooter', name: 'Execution Precision', description: 'Maintain a 65%+ win rate across closed trades',
      rarity: 'epic', icon: 'Target', unlocked: winRate >= 65 && closedCount >= 3,
      progress: `${winRate.toFixed(1)}% / 65.0%`,
    },
    {
      id: 'aegis_shield', name: 'Capital Preservation', description: 'Keep lifetime maximum drawdown under 5.0%',
      rarity: 'legendary', icon: 'Shield', unlocked: drawdownPct < 5 && tradeCount >= 3,
      progress: `Drawdown: ${drawdownPct.toFixed(1)}% (Limit <5%)`,
    },
    {
      id: 'moonshot', name: 'High-Alpha Trade', description: 'Log a single closed trade gain exceeding $2,500',
      rarity: 'epic', icon: 'Rocket', unlocked: bestTrade >= 2500,
      progress: bestTrade ? `$${Math.round(bestTrade).toLocaleString()}` : '$0 / $2,500',
    },
    {
      id: 'centurion', name: 'Active Execution', description: 'Execute 25 or more orders in the trading simulator',
      rarity: 'rare', icon: 'Swords', unlocked: tradeCount >= 25,
      progress: `${tradeCount} / 25 trades`,
    },
    {
      id: 'on_fire', name: 'Consistency Streak', description: 'Achieve 3 or more consecutive profitable trades',
      rarity: 'rare', icon: 'Flame', unlocked: winStreak >= 3, progress: `${winStreak} / 3 streak`,
    },
    {
      id: 'diamond_hands', name: 'Outperformance', description: 'Achieve an overall account return exceeding +15.0%',
      rarity: 'epic', icon: 'Gem', unlocked: totalReturnPercent >= 15,
      progress: `${totalReturnPercent >= 0 ? '+' : ''}${totalReturnPercent.toFixed(1)}% / +15%`,
    },
    {
      id: 'first_strike', name: 'First Fill Milestone', description: 'Successfully execute and close your first profitable trade',
      rarity: 'common', icon: 'Zap', unlocked: wins >= 1,
      progress: `${wins} wins`,
    },
  ];

  const performanceRating = Math.max(1000, Math.min(9999, Math.round(
    1800
      + totalReturnPercent * 32
      + winRate * 18
      + closedCount * 25
      - drawdownPct * 22
      + Math.max(0, 1500 - rank * 25),
  )));

  return {
    level,
    xp: totalXP,
    xpCurrentLevel: remainingXP,
    xpNextLevel: xpForNextLevel,
    xpProgressPercent: Math.min(100, Math.max(0, Math.round((remainingXP / xpForNextLevel) * 100))),
    tier: tierForRank(rank),
    winStreak,
    performanceRating,
    sampleQualified: closedCount >= 5,
    playstyle: {
      title: playstyleTitle,
      description: playstyleDescription,
      attributes: { conviction, precision, discipline, volume, consistency, diversification },
    },
    badges,
  };
}

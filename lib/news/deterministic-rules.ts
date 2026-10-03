import type { EventCategory, StoryImportance, MarketDirection } from './types';

export interface DeterministicClassification {
  category: EventCategory;
  importance: StoryImportance;
  direction: MarketDirection;
  impactSummary: string;
  macroAssets?: string[];
}

export function classifyHeadline(headline: string, summary: string = ''): DeterministicClassification {
  const text = `${headline} ${summary}`.toLowerCase();

  // 1. Monetary Policy & Central Banks
  if (
    text.includes('rate cut') ||
    text.includes('rate hike') ||
    text.includes('rates unchanged') ||
    text.includes('federal reserve') ||
    text.includes('fomc') ||
    text.includes('ecb') ||
    text.includes('monetary policy') ||
    text.includes('interest rates')
  ) {
    const isCut = text.includes('cut') || text.includes('ease') || text.includes('lowers');
    const isHike = text.includes('hike') || text.includes('raises') || text.includes('tightens');

    return {
      category: 'MONETARY_POLICY',
      importance: text.includes('rate cut') || text.includes('rate hike') || text.includes('fomc') || text.includes('cuts interest rates') || text.includes('interest rates') ? 'CRITICAL' : 'HIGH',
      direction: isCut ? 'BULLISH' : isHike ? 'BEARISH' : 'NEUTRAL',
      impactSummary: isCut ? 'Policy easing supports equity valuations' : isHike ? 'Policy tightening pressures valuation multiples' : 'Policy rate held steady',
      macroAssets: ['SPY', 'QQQ', 'TLT', 'DXY', 'GLD', 'BTC'],
    };
  }

  // 2. Regulatory & Legal
  if (
    text.includes('sec ') ||
    text.includes('securities and exchange') ||
    text.includes('cftc') ||
    text.includes('antitrust') ||
    text.includes('subpoena') ||
    text.includes('lawsuit') ||
    text.includes('enforcement') ||
    text.includes('fined')
  ) {
    const isNegative = text.includes('sues') || text.includes('fine') || text.includes('charges') || text.includes('probe') || text.includes('antitrust');
    return {
      category: 'REGULATORY',
      importance: isNegative ? 'HIGH' : 'MEDIUM',
      direction: isNegative ? 'BEARISH' : 'NEUTRAL',
      impactSummary: isNegative ? 'Regulatory investigation or enforcement risk' : 'Regulatory policy action or compliance update',
    };
  }

  // 3. Earnings & Corporate Guidance
  if (
    text.includes('earnings') ||
    text.includes('revenue') ||
    text.includes('quarterly profit') ||
    text.includes('q1') ||
    text.includes('q2') ||
    text.includes('q3') ||
    text.includes('q4') ||
    text.includes('guidance') ||
    text.includes('forecast')
  ) {
    const beat =
      text.includes('beats') ||
      text.includes('surpasses') ||
      text.includes('raises guidance') ||
      text.includes('raises quarterly guidance') ||
      text.includes('blowout') ||
      text.includes('record profit') ||
      text.includes('record revenue');
    const miss =
      text.includes('misses') ||
      text.includes('cuts guidance') ||
      text.includes('slumps') ||
      text.includes('slumping') ||
      text.includes('profit falls') ||
      text.includes('warning') ||
      text.includes('warns') ||
      text.includes('revenue miss') ||
      text.includes('cuts forward') ||
      text.includes('cuts forecast') ||
      text.includes('loss widens');

    return {
      category: 'EARNINGS',
      importance: beat || miss ? 'HIGH' : 'MEDIUM',
      direction: beat && !miss ? 'BULLISH' : miss ? 'BEARISH' : 'NEUTRAL',
      impactSummary: beat ? 'Corporate results beat consensus expectations' : miss ? 'Earnings or forward guidance lagged expectations' : 'Quarterly financial disclosure',
    };
  }

  // 4. Geopolitics & Trade Restrictions
  if (
    text.includes('tariff') ||
    text.includes('sanction') ||
    text.includes('export restriction') ||
    text.includes('chip curb') ||
    text.includes('trade war') ||
    text.includes('military strike') ||
    text.includes('missile')
  ) {
    return {
      category: 'GEOPOLITICS_TRADE',
      importance: 'HIGH',
      direction: 'BEARISH',
      impactSummary: 'Geopolitical friction or supply chain export constraints',
    };
  }

  // 5. Commodities & Energy
  if (
    text.includes('crude oil') ||
    text.includes('brent') ||
    text.includes('wti') ||
    text.includes('opec') ||
    text.includes('natural gas') ||
    text.includes('gold price')
  ) {
    const up = text.includes('surges') || text.includes('jumps') || text.includes('rallies');
    const down = text.includes('plunges') || text.includes('drops') || text.includes('slides');

    return {
      category: 'ENERGY_COMMODITIES',
      importance: 'MEDIUM',
      direction: up ? 'BULLISH' : down ? 'BEARISH' : 'NEUTRAL',
      impactSummary: 'Supply/demand dynamics in commodity markets',
    };
  }

  // 6. Macro Economy & Inflation
  if (
    text.includes('cpi') ||
    text.includes('inflation') ||
    text.includes('gdp') ||
    text.includes('jobs report') ||
    text.includes('payrolls') ||
    text.includes('recession')
  ) {
    const hotInflation = text.includes('heats up') || text.includes('higher than expected');
    const coolingInflation = text.includes('cools') || text.includes('slows') || text.includes('eases');

    return {
      category: 'MACRO_ECONOMY',
      importance: 'HIGH',
      direction: coolingInflation ? 'BULLISH' : hotInflation ? 'BEARISH' : 'NEUTRAL',
      impactSummary: coolingInflation ? 'Cooling inflation supports dovish monetary posture' : 'Macro indicators impacting interest rate trajectories',
    };
  }

  // 7. Crypto Markets
  if (
    text.includes('bitcoin') ||
    text.includes('btc') ||
    text.includes('ethereum') ||
    text.includes('crypto') ||
    text.includes('etf inflow')
  ) {
    const up = text.includes('all-time high') || text.includes('record high') || text.includes('surges');
    return {
      category: 'CRYPTO_MARKETS',
      importance: up ? 'HIGH' : 'MEDIUM',
      direction: up ? 'BULLISH' : 'NEUTRAL',
      impactSummary: 'Digital asset market dynamics and capital flows',
    };
  }

  // 8. Tech Innovation & AI Hardware
  if (
    text.includes('gpu') ||
    text.includes('chipmaker') ||
    text.includes('semiconductor') ||
    text.includes('ai model') ||
    text.includes('generative ai') ||
    text.includes('supercomputing') ||
    text.includes('accelerator') ||
    text.includes('quantum computing')
  ) {
    const isLaunch = text.includes('launches') || text.includes('unveils') || text.includes('reveals') || text.includes('partnership');
    return {
      category: 'TECH_INNOVATION',
      importance: isLaunch ? 'HIGH' : 'MEDIUM',
      direction: 'BULLISH',
      impactSummary: 'Technological hardware or artificial intelligence development',
    };
  }

  // Default: General Market Action
  const generalUp = text.includes('rallies') || text.includes('surges') || text.includes('gains') || text.includes('soars');
  const generalDown = text.includes('slumps') || text.includes('drops') || text.includes('falls') || text.includes('tumbles');

  return {
    category: 'MARKET_ACTION',
    importance: 'LOW',
    direction: generalUp ? 'BULLISH' : generalDown ? 'BEARISH' : 'NEUTRAL',
    impactSummary: 'Broad market trading movement',
  };
}

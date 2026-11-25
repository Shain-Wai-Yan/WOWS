import type { IndicatorPreset } from './indicator-types';
import { RELATIVE_VOLUME_STUDY } from './relative-volume';

export const CURATED_INDICATOR_PRESETS: IndicatorPreset[] = [
  // ── Multi-Indicator Suites & Setups ───────────────────────────────────────
  {
    id: 'intraday-vwap',
    name: 'Intraday VWAP + EMA',
    category: 'Trend',
    badge: 'MUST',
    type: 'Suite',
    author: 'WOWS',
    description:
      'VWAP with 9 and 21 period exponential moving averages and volume for active intraday trading.',
    tags: ['VWAP', 'EMA', 'Intraday', 'Volume', 'Trend'],
    studies: [
      { name: 'VWAP' },
      {
        name: 'Moving Average Exponential',
        inputs: { length: 9 },
        overrides: { 'plot.color': '#00E676', 'plot.linewidth': 2 },
      },
      {
        name: 'Moving Average Exponential',
        inputs: { length: 21 },
        overrides: { 'plot.color': '#2979FF', 'plot.linewidth': 2 },
      },
      { name: 'Volume' },
    ],
  },
  {
    id: 'golden-cross',
    name: 'Golden Cross (50, 200)',
    category: 'Trend',
    badge: 'MUST',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Classic institutional trend filter pairing the 50-period and 200-period simple moving averages.',
    tags: ['Golden Cross', 'SMA', 'Moving Average', 'Trend', '50', '200'],
    studies: [
      {
        name: 'Moving Average',
        inputs: { length: 50 },
        overrides: { 'plot.color': '#00E676', 'plot.linewidth': 2 },
      },
      {
        name: 'Moving Average',
        inputs: { length: 200 },
        overrides: { 'plot.color': '#FF9800', 'plot.linewidth': 2 },
      },
    ],
  },
  {
    id: 'mean-reversion-bb-rsi',
    name: 'Bollinger + RSI (Mean Reversion)',
    category: 'Volatility',
    badge: 'MUST',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Bollinger Bands (20, 2) paired with 14-period RSI for identifying statistical extreme deviations.',
    tags: ['Bollinger', 'RSI', 'Mean Reversion', 'Volatility', 'Oscillator'],
    studies: [
      {
        name: 'Bollinger Bands',
        rawInputs: { in_0: 20, in_1: 2 },
        overrides: {
          'median.color': '#FF6D00',
          'upper.color': '#2962FF',
          'lower.color': '#2962FF',
        },
      },
      {
        name: 'Relative Strength Index',
        inputs: { length: 14 },
      },
    ],
  },
  {
    id: 'trend-strength-adx',
    name: 'Trend Strength (EMA + ADX)',
    category: 'Trend',
    badge: 'MUST',
    type: 'Suite',
    author: 'WOWS',
    description:
      'EMA 20 and 50 directional filters confirmed by the 14-period Average Directional Index (ADX) strength meter.',
    tags: ['EMA', 'ADX', 'DMI', 'Trend Strength', 'Trend'],
    studies: [
      {
        name: 'Moving Average Exponential',
        inputs: { length: 20 },
        overrides: { 'plot.color': '#00E676', 'plot.linewidth': 2 },
      },
      {
        name: 'Moving Average Exponential',
        inputs: { length: 50 },
        overrides: { 'plot.color': '#FF9800', 'plot.linewidth': 2 },
      },
      {
        name: 'Average Directional Index',
        rawInputs: { in_0: 14, in_1: 14 },
      },
    ],
  },
  {
    id: 'breakout-donchian-atr',
    name: 'Breakout Setup (Donchian + ATR)',
    category: 'Volatility',
    badge: 'MUST',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Donchian 20-period price channels combined with 14 ATR volatility expansion and volume activity.',
    tags: ['Donchian', 'ATR', 'Breakout', 'Volatility', 'Volume'],
    studies: [
      {
        name: 'Donchian Channels',
        rawInputs: { in_0: 20 },
      },
      {
        name: 'Average True Range',
        inputs: { length: 14 },
      },
      {
        name: 'Volume',
      },
    ],
  },
  {
    id: 'volatility-squeeze',
    name: 'Volatility Squeeze (Bollinger + Keltner)',
    category: 'Volatility',
    badge: 'HIGH',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Bollinger Bands plotted with Keltner Channels to identify price compression and impending expansion.',
    tags: ['Squeeze', 'Bollinger', 'Keltner', 'Volatility', 'Breakout'],
    studies: [
      {
        name: 'Bollinger Bands',
        rawInputs: { in_0: 20, in_1: 2 },
        overrides: {
          'median.color': '#FF6D00',
          'upper.color': '#2962FF',
          'lower.color': '#2962FF',
        },
      },
      {
        name: 'Keltner Channels',
        rawInputs: { in_0: true, in_1: 20, in_2: 1.5 },
      },
      {
        name: 'Volume',
      },
    ],
  },
  {
    id: 'ichimoku-trend',
    name: 'Ichimoku Trend Setup',
    category: 'Trend',
    badge: 'HIGH',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Japanese equilibrium chart combining Tenkan, Kijun, Senkou Span cloud, and trade volume.',
    tags: ['Ichimoku', 'Cloud', 'Tenkan', 'Kijun', 'Trend', 'Volume'],
    studies: [
      {
        name: 'Ichimoku Cloud',
      },
      {
        name: 'Volume',
      },
    ],
  },
  {
    id: 'momentum-reversal-stoch-rsi',
    name: 'Momentum Reversal (RSI + Stoch RSI)',
    category: 'Momentum',
    badge: 'HIGH',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Dual oscillator setup combining standard 14-period RSI with fast Stochastic RSI for early inflection detection.',
    tags: ['RSI', 'Stochastic RSI', 'Momentum', 'Oscillator', 'Reversal'],
    studies: [
      {
        name: 'Relative Strength Index',
        inputs: { length: 14 },
      },
      {
        name: 'Stochastic RSI',
        rawInputs: { in_0: 14, in_1: 14, in_2: 3, in_3: 3 },
      },
    ],
  },
  {
    id: 'volume-flow-obv-cmf',
    name: 'Volume Flow (OBV + CMF)',
    category: 'Volume',
    badge: 'HIGH',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Institutional accumulation/distribution tracking combining On Balance Volume (OBV) and Chaikin Money Flow (CMF).',
    tags: ['OBV', 'CMF', 'Chaikin Money Flow', 'Volume', 'Flow'],
    studies: [
      {
        name: 'On Balance Volume',
      },
      {
        name: 'Chaikin Money Flow',
        rawInputs: { in_0: 20 },
      },
    ],
  },
  {
    id: 'parabolic-trend',
    name: 'Parabolic Trend (SAR + EMA 50)',
    category: 'Trend',
    badge: 'SUITE',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Parabolic SAR trailing stop-and-reverse dots filtered by the 50-period exponential moving average.',
    tags: ['Parabolic SAR', 'SAR', 'EMA', 'Trend', 'Trailing Stop'],
    studies: [
      {
        name: 'Parabolic SAR',
      },
      {
        name: 'Moving Average Exponential',
        inputs: { length: 50 },
        overrides: { 'plot.color': '#FF9800', 'plot.linewidth': 2 },
      },
    ],
  },
  {
    id: 'vwma-trend',
    name: 'VWMA Trend (20, 50)',
    category: 'Trend',
    badge: 'SUITE',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Volume-weighted moving averages (20 and 50 periods) measuring price progress weighted by trading activity.',
    tags: ['VWMA', 'Volume Weighted', 'Moving Average', 'Trend'],
    studies: [
      {
        name: 'VWMA',
        rawInputs: { in_0: 20 },
        overrides: { 'plot.color': '#00E676', 'plot.linewidth': 2 },
      },
      {
        name: 'VWMA',
        rawInputs: { in_0: 50 },
        overrides: { 'plot.color': '#2979FF', 'plot.linewidth': 2 },
      },
    ],
  },
  {
    id: 'pivot-trading',
    name: 'Pivot Points Trading',
    category: 'Levels',
    badge: 'SUITE',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Standard floor trader pivot points with daily support and resistance levels alongside trading volume.',
    tags: ['Pivots', 'Pivot Points', 'Levels', 'Support', 'Resistance'],
    studies: [
      {
        name: 'Pivot Points Standard',
      },
      {
        name: 'Volume',
      },
    ],
  },
  {
    id: 'ma-20-50-200',
    name: 'Triple Moving Average (20, 50, 200)',
    category: 'Trend',
    badge: 'SUITE',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Three simple moving averages: 20 (short-term pullbacks), 50 (medium-term trend), and 200 (institutional baseline).',
    tags: ['MA', 'SMA', 'Moving Average', 'Trend', 'Support', 'Resistance'],
    studies: [
      {
        name: 'Moving Average',
        inputs: { length: 20 },
        overrides: { 'plot.color': '#2962FF', 'plot.linewidth': 2 },
      },
      {
        name: 'Moving Average',
        inputs: { length: 50 },
        overrides: { 'plot.color': '#FF9800', 'plot.linewidth': 2 },
      },
      {
        name: 'Moving Average',
        inputs: { length: 200 },
        overrides: { 'plot.color': '#9C27B0', 'plot.linewidth': 2 },
      },
    ],
  },
  {
    id: 'ema-9-21-55',
    name: 'Fast EMA Ribbon (9, 21, 55)',
    category: 'Trend',
    badge: 'SUITE',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Three exponential moving averages for rapid trend tracking and dynamic support/resistance.',
    tags: ['EMA', 'Exponential', 'Ribbon', 'Scalping', 'Trend'],
    studies: [
      {
        name: 'Moving Average Exponential',
        inputs: { length: 9 },
        overrides: { 'plot.color': '#00E676', 'plot.linewidth': 2 },
      },
      {
        name: 'Moving Average Exponential',
        inputs: { length: 21 },
        overrides: { 'plot.color': '#2979FF', 'plot.linewidth': 2 },
      },
      {
        name: 'Moving Average Exponential',
        inputs: { length: 55 },
        overrides: { 'plot.color': '#E040FB', 'plot.linewidth': 2 },
      },
    ],
  },
  {
    id: 'rsi-macd',
    name: 'RSI (14) + MACD + Volume',
    category: 'Momentum',
    badge: 'SUITE',
    type: 'Suite',
    author: 'WOWS',
    description:
      'Standard 14-period RSI combined with classic MACD (12, 26, 9) and volume bars for multi-timeframe confirmation.',
    tags: ['RSI', 'MACD', 'Volume', 'Oscillator', 'Momentum'],
    studies: [
      {
        name: 'Relative Strength Index',
        inputs: { length: 14 },
      },
      {
        name: 'MACD',
        rawInputs: { in_0: 12, in_1: 26, in_2: 9 },
      },
      {
        name: 'Volume',
      },
    ],
  },

  // ── Single Indicators ─────────────────────────────────────────────────────
  {
    id: 'single-relative-volume',
    name: 'Relative Volume',
    category: 'Volume',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Bar volume divided by the average of the preceding 20 bars. A reading of 1.00 matches that average. The current bar updates as volume comes in.',
    tags: ['RVOL', 'Volume', 'Overlay'],
    studies: [{ name: RELATIVE_VOLUME_STUDY }],
  },
  {
    id: 'single-vwap',
    name: 'VWAP',
    category: 'Volume',
    badge: 'POPULAR',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Volume-weighted average price for the current trading session.',
    tags: ['VWAP', 'Volume', 'Intraday', 'Benchmark'],
    studies: [
      {
        name: 'VWAP',
      },
    ],
  },
  {
    id: 'single-supertrend',
    name: 'SuperTrend',
    category: 'Trend',
    badge: 'POPULAR',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'ATR-based trend-following overlay identifying primary direction with dynamic stop loss.',
    tags: ['SuperTrend', 'Trend', 'ATR', 'Stop'],
    studies: [
      {
        name: 'SuperTrend',
      },
    ],
  },
  {
    id: 'single-ichimoku',
    name: 'Ichimoku Cloud',
    category: 'Trend',
    badge: 'POPULAR',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Japanese equilibrium cloud defining support, resistance, momentum, and trend direction.',
    tags: ['Ichimoku', 'Cloud', 'Tenkan', 'Kijun', 'Trend'],
    studies: [
      {
        name: 'Ichimoku Cloud',
      },
    ],
  },
  {
    id: 'single-adx',
    name: 'Average Directional Index (ADX)',
    category: 'Trend',
    badge: 'POPULAR',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Quantifies trend strength regardless of price direction on a 0 to 100 scale.',
    tags: ['ADX', 'DMI', 'Trend Strength', 'Directional Movement'],
    studies: [
      {
        name: 'Average Directional Index',
        rawInputs: { in_0: 14, in_1: 14 },
      },
    ],
  },
  {
    id: 'single-donchian',
    name: 'Donchian Channels',
    category: 'Volatility',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Forms a band around price using highest high and lowest low over 20 periods for breakout trading.',
    tags: ['Donchian', 'Channels', 'Breakout', 'Volatility'],
    studies: [
      {
        name: 'Donchian Channels',
        rawInputs: { in_0: 20 },
      },
    ],
  },
  {
    id: 'single-keltner',
    name: 'Keltner Channels',
    category: 'Volatility',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Volatility envelope based on EMA baseline and Average True Range (ATR) bands.',
    tags: ['Keltner', 'Channels', 'ATR', 'Volatility'],
    studies: [
      {
        name: 'Keltner Channels',
        rawInputs: { in_0: true, in_1: 20, in_2: 1.5 },
      },
    ],
  },
  {
    id: 'single-obv',
    name: 'On Balance Volume (OBV)',
    category: 'Volume',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Cumulative volume metric measuring institutional buying and selling pressure.',
    tags: ['OBV', 'Volume', 'Accumulation', 'Distribution'],
    studies: [
      {
        name: 'On Balance Volume',
      },
    ],
  },
  {
    id: 'single-cmf',
    name: 'Chaikin Money Flow (CMF)',
    category: 'Volume',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Measures Money Flow Volume over 20 periods to quantify institutional capital inflow or outflow.',
    tags: ['CMF', 'Chaikin Money Flow', 'Volume', 'Money Flow'],
    studies: [
      {
        name: 'Chaikin Money Flow',
        rawInputs: { in_0: 20 },
      },
    ],
  },
  {
    id: 'single-stoch-rsi',
    name: 'Stochastic RSI',
    category: 'Oscillator',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Applies the Stochastic oscillator formula to standard RSI data for rapid momentum turning signals.',
    tags: ['Stochastic RSI', 'Stoch RSI', 'Oscillator', 'Momentum'],
    studies: [
      {
        name: 'Stochastic RSI',
        rawInputs: { in_0: 14, in_1: 14, in_2: 3, in_3: 3 },
      },
    ],
  },
  {
    id: 'single-parabolic-sar',
    name: 'Parabolic SAR',
    category: 'Trend',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Stop-and-reverse system plotting trailing price stops above or below market price.',
    tags: ['Parabolic SAR', 'SAR', 'Trailing Stop', 'Trend'],
    studies: [
      {
        name: 'Parabolic SAR',
      },
    ],
  },
  {
    id: 'single-sma-20',
    name: 'Moving Average (SMA 20)',
    category: 'Popular',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Standard 20-period simple moving average for baseline price trend.',
    tags: ['SMA', 'MA', 'Simple Moving Average', '20'],
    studies: [
      {
        name: 'Moving Average',
        inputs: { length: 20 },
        overrides: { 'plot.color': '#2962FF', 'plot.linewidth': 2 },
      },
    ],
  },
  {
    id: 'single-ema-20',
    name: 'Moving Average Exponential (EMA 20)',
    category: 'Popular',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Weighted 20-period exponential moving average prioritizing recent price action.',
    tags: ['EMA', 'Exponential Moving Average', '20'],
    studies: [
      {
        name: 'Moving Average Exponential',
        inputs: { length: 20 },
        overrides: { 'plot.color': '#00E676', 'plot.linewidth': 2 },
      },
    ],
  },
  {
    id: 'single-rsi-14',
    name: 'Relative Strength Index (RSI)',
    category: 'Popular',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Measures the speed and change of price movements between 0 and 100.',
    tags: ['RSI', 'Momentum', 'Oscillator', 'Overbought', 'Oversold'],
    studies: [
      {
        name: 'Relative Strength Index',
        inputs: { length: 14 },
      },
    ],
  },
  {
    id: 'single-macd',
    name: 'Moving Average Convergence Divergence (MACD)',
    category: 'Popular',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Trend-following momentum indicator displaying the relationship between two moving averages.',
    tags: ['MACD', 'Momentum', 'Signal', 'Histogram'],
    studies: [
      {
        name: 'MACD',
        rawInputs: { in_0: 12, in_1: 26, in_2: 9 },
      },
    ],
  },
  {
    id: 'single-bollinger',
    name: 'Bollinger Bands (BB)',
    category: 'Popular',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Upper and lower standard deviation bands measuring statistical volatility.',
    tags: ['Bollinger', 'Volatility', 'Standard Deviation'],
    studies: [
      {
        name: 'Bollinger Bands',
        rawInputs: { in_0: 20, in_1: 2 },
      },
    ],
  },
  {
    id: 'single-volume',
    name: 'Volume',
    category: 'Popular',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Displays traded volume per period with up/down bar coloration.',
    tags: ['Volume', 'Trades', 'Activity'],
    studies: [
      {
        name: 'Volume',
      },
    ],
  },
  {
    id: 'single-atr',
    name: 'Average True Range (ATR)',
    category: 'Volatility',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Measures market volatility by decomposing the entire range of an asset price for that period.',
    tags: ['ATR', 'True Range', 'Volatility', 'Stop Loss'],
    studies: [
      {
        name: 'Average True Range',
        inputs: { length: 14 },
      },
    ],
  },
  {
    id: 'single-stochastic',
    name: 'Stochastic Oscillator',
    category: 'Oscillator',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Compares a particular closing price to a range of prices over a 14-period window.',
    tags: ['Stochastic', 'Oscillator', 'Momentum', '%K', '%D'],
    studies: [
      {
        name: 'Stochastic',
      },
    ],
  },
  {
    id: 'single-pivots',
    name: 'Pivot Points Standard',
    category: 'Levels',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Key floor price levels calculated from high, low, and close of previous periods.',
    tags: ['Pivots', 'Pivot Points', 'Levels', 'Support', 'Resistance'],
    studies: [
      {
        name: 'Pivot Points Standard',
      },
    ],
  },
  {
    id: 'single-vwma',
    name: 'Volume Weighted Moving Average (VWMA)',
    category: 'Trend',
    type: 'Indicator',
    author: 'WOWS',
    description:
      'Weights each closing price by volume, emphasizing periods with heavy trading activity.',
    tags: ['VWMA', 'Volume', 'Moving Average', 'Trend'],
    studies: [
      {
        name: 'VWMA',
        rawInputs: { in_0: 20 },
      },
    ],
  },
];

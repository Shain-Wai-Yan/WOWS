/**
 * Curated premier US stocks shown in the stock screener & market heatmap.
 * Expanded to 214 liquid, institutional-grade equities across all 11 canonical GICS sectors.
 * Zero crypto assets and zero commodity futures.
 */
export const SCREENER_CURATED_SYMBOLS = [
  // 1. Technology (35)
  'AAPL', 'MSFT', 'NVDA', 'AVGO', 'ORCL', 'CRM', 'ADBE', 'AMD',
  'INTC', 'IBM', 'CSCO', 'ACN', 'TXN', 'QCOM', 'MU', 'AMAT',
  'LRCX', 'KLAC', 'NOW', 'INTU', 'ADP', 'PANW', 'SNPS', 'CDNS',
  'ADSK', 'TEAM', 'WDAY', 'HUBS', 'MDB', 'ZS', 'CRWD', 'MRVL',
  'NXPI', 'FTNT', 'ANET',

  // 2. Communication Services (18)
  'GOOGL', 'META', 'NFLX', 'DIS', 'CMCSA', 'T', 'VZ', 'TMUS',
  'SPOT', 'SNAP', 'PINS', 'RBLX', 'EA', 'TTWO', 'WBD', 'ROKU',
  'LYV', 'NTES',

  // 3. Consumer Discretionary (28)
  'AMZN', 'TSLA', 'HD', 'NKE', 'SBUX', 'TGT', 'BKNG', 'MAR',
  'HLT', 'DAL', 'F', 'GM', 'RIVN', 'LCID', 'NIO', 'XPEV',
  'LI', 'BABA', 'JD', 'PDD', 'SE', 'MELI', 'GRAB', 'ABNB',
  'LOW', 'MCD', 'UBER', 'TJX',

  // 4. Consumer Staples (15)
  'WMT', 'COST', 'PG', 'KO', 'PEP', 'PM', 'MO', 'MDLZ',
  'KMB', 'CL', 'EL', 'KR', 'SYY', 'UL', 'DEO',

  // 5. Financials (28)
  'JPM', 'BAC', 'WFC', 'C', 'GS', 'MS', 'V', 'MA',
  'AXP', 'BLK', 'SPGI', 'SCHW', 'PNC', 'USB', 'COF', 'AIG',
  'MET', 'PRU', 'CB', 'PGR', 'ICE', 'CME', 'KKR', 'BX',
  'MSCI', 'PYPL', 'BRK-B', 'HSBC',

  // 6. Healthcare (26)
  'JNJ', 'UNH', 'PFE', 'MRK', 'ABBV', 'LLY', 'TMO', 'ABT',
  'BMY', 'AMGN', 'GILD', 'CVS', 'ISRG', 'SYK', 'BSX', 'MDT',
  'DHR', 'VRTX', 'REGN', 'ZTS', 'CI', 'ELV', 'HCA', 'MRNA',
  'NVO', 'AZN',

  // 7. Industrials (24)
  'BA', 'CAT', 'GE', 'MMM', 'HON', 'RTX', 'LMT', 'NOC',
  'GD', 'LHX', 'UPS', 'FDX', 'DE', 'EMR', 'ETN', 'ITW',
  'PH', 'CMI', 'CSX', 'UNP', 'NSC', 'WM', 'JCI', 'TT',

  // 8. Energy (13)
  'XOM', 'CVX', 'COP', 'SLB', 'EOG', 'PSX', 'MPC', 'VLO',
  'OXY', 'KMI', 'BP', 'SHEL', 'EQNR',

  // 9. Materials (11)
  'LIN', 'SHW', 'APD', 'ECL', 'DOW', 'NUE', 'NEM', 'FCX',
  'RIO', 'BHP', 'VMC',

  // 10. Real Estate (8)
  'AMT', 'PLD', 'EQIX', 'CCI', 'SPG', 'O', 'PSA', 'DLR',

  // 11. Utilities (8)
  'NEE', 'DUK', 'SO', 'AEP', 'D', 'EXC', 'SRE', 'XEL',
] as const;

/**
 * Baseline institutional market capitalizations (in USD) for the 214 curated equities.
 * Allows the Market Heatmap and Screener to lay out proportionally on frame 0
 * without waiting multiple seconds for network fundamental payloads or displaying
 * an unweighted, uniform checkerboard of squares.
 */
export const CURATED_BASELINE_MARKET_CAPS: Record<string, number> = {
  // 1. Technology (35)
  AAPL: 3.5e12, MSFT: 3.1e12, NVDA: 3.4e12, AVGO: 8.5e11, ORCL: 4.8e11, CRM: 2.8e11, ADBE: 2.2e11, AMD: 2.5e11,
  INTC: 1.0e11, IBM: 2.1e11, CSCO: 2.1e11, ACN: 2.2e11, TXN: 1.8e11, QCOM: 1.9e11, MU: 1.1e11, AMAT: 1.6e11,
  LRCX: 1.0e11, KLAC: 9.5e10, NOW: 1.9e11, INTU: 1.8e11, ADP: 1.2e11, PANW: 1.1e11, SNPS: 8.5e10, CDNS: 7.5e10,
  ADSK: 5.5e10, TEAM: 4.5e10, WDAY: 6.5e10, HUBS: 3.5e10, MDB: 2.2e10, ZS: 3.0e10, CRWD: 8.5e10, MRVL: 6.5e10,
  NXPI: 6.0e10, FTNT: 6.5e10, ANET: 1.1e11,

  // 2. Communication Services (18)
  GOOGL: 2.1e12, META: 1.5e12, NFLX: 3.1e11, DIS: 1.8e11, CMCSA: 1.6e11, T: 1.4e11, VZ: 1.8e11, TMUS: 2.3e11,
  SPOT: 8.5e10, SNAP: 1.8e10, PINS: 2.2e10, RBLX: 2.5e10, EA: 4.0e10, TTWO: 2.8e10, WBD: 2.0e10, ROKU: 1.0e10,
  LYV: 2.2e10, NTES: 6.0e10,

  // 3. Consumer Discretionary (28)
  AMZN: 2.2e12, TSLA: 7.5e11, HD: 4.0e11, NKE: 1.2e11, SBUX: 1.1e11, TGT: 6.5e10, BKNG: 1.6e11, MAR: 8.0e10,
  HLT: 5.5e10, DAL: 3.2e10, F: 4.5e10, GM: 5.5e10, RIVN: 1.2e10, LCID: 8.0e9, NIO: 9.0e9, XPEV: 1.0e10,
  LI: 2.5e10, BABA: 2.2e11, JD: 5.5e10, PDD: 1.6e11, SE: 5.0e10, MELI: 9.5e10, GRAB: 1.8e10, ABNB: 8.5e10,
  LOW: 1.5e11, MCD: 2.1e11, UBER: 1.6e11, TJX: 1.3e11,

  // 4. Consumer Staples (15)
  WMT: 6.5e11, COST: 4.0e11, PG: 4.0e11, KO: 2.8e11, PEP: 2.2e11, PM: 1.8e11, MO: 9.5e10, MDLZ: 9.0e10,
  KMB: 4.5e10, CL: 8.0e10, EL: 3.5e10, KR: 4.0e10, SYY: 3.8e10, UL: 1.4e11, DEO: 7.5e10,

  // 5. Financials (28)
  JPM: 6.5e11, BAC: 3.2e11, WFC: 2.1e11, C: 1.2e11, GS: 1.6e11, MS: 1.7e11, V: 5.5e11, MA: 4.8e11,
  AXP: 1.9e11, BLK: 1.5e11, SPGI: 1.5e11, SCHW: 1.4e11, PNC: 8.0e10, USB: 6.5e10, COF: 6.0e10, AIG: 5.0e10,
  MET: 5.5e10, PRU: 4.5e10, CB: 1.2e11, PGR: 1.4e11, ICE: 8.5e10, CME: 8.0e10, KKR: 1.2e11, BX: 1.8e11,
  MSCI: 4.5e10, PYPL: 8.5e10, 'BRK-B': 1.0e12, HSBC: 1.6e11,

  // 6. Healthcare (26)
  JNJ: 3.8e11, UNH: 5.5e11, PFE: 1.6e11, MRK: 2.8e11, ABBV: 3.4e11, LLY: 8.5e11, TMO: 2.1e11, ABT: 2.0e11,
  BMY: 1.1e11, AMGN: 1.7e11, GILD: 1.1e11, CVS: 7.5e10, ISRG: 1.7e11, SYK: 1.4e11, BSX: 1.2e11, MDT: 1.1e11,
  DHR: 1.8e11, VRTX: 1.2e11, REGN: 1.1e11, ZTS: 8.0e10, CI: 8.5e10, ELV: 9.5e10, HCA: 8.5e10, MRNA: 2.5e10,
  NVO: 4.5e11, AZN: 2.4e11,

  // 7. Industrials (24)
  BA: 1.2e11, CAT: 1.9e11, GE: 2.0e11, MMM: 7.0e10, HON: 1.4e11, RTX: 1.6e11, LMT: 1.3e11, NOC: 7.0e10,
  GD: 8.0e10, LHX: 4.0e10, UPS: 1.1e11, FDX: 6.5e10, DE: 1.1e11, EMR: 7.0e10, ETN: 1.4e11, ITW: 7.5e10,
  PH: 8.0e10, CMI: 4.0e10, CSX: 7.0e10, UNP: 1.5e11, NSC: 6.0e10, WM: 8.5e10, JCI: 4.5e10, TT: 8.5e10,

  // 8. Energy (13)
  XOM: 4.8e11, CVX: 2.8e11, COP: 1.3e11, SLB: 6.5e10, EOG: 7.0e10, PSX: 5.5e10, MPC: 5.5e10, VLO: 4.5e10,
  OXY: 4.5e10, KMI: 4.5e10, BP: 9.5e10, SHEL: 2.1e11, EQNR: 7.5e10,

  // 9. Materials (11)
  LIN: 2.1e11, SHW: 9.5e10, APD: 6.5e10, ECL: 6.5e10, DOW: 3.5e10, NUE: 3.5e10, NEM: 4.5e10, FCX: 6.5e10,
  RIO: 1.1e11, BHP: 1.4e11, VMC: 3.5e10,

  // 10. Real Estate (8)
  AMT: 9.0e10, PLD: 1.1e11, EQIX: 8.5e10, CCI: 4.5e10, SPG: 5.5e10, O: 4.5e10, PSA: 5.5e10, DLR: 4.5e10,

  // 11. Utilities (8)
  NEE: 1.6e11, DUK: 9.0e10, SO: 9.5e10, AEP: 5.0e10, D: 4.5e10, EXC: 3.8e10, SRE: 5.0e10, XEL: 3.5e10,
};

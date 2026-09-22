export interface InstrumentClassification {
  name: string;
  sector: string;
  kind: 'ETF';
}

/** Fund classifications used when company-profile providers correctly return no industry. */
const ETF_CLASSIFICATIONS: Record<string, InstrumentClassification> = {
  SPY: { name: 'SPDR S&P 500 ETF Trust', sector: 'Large-cap equity ETF', kind: 'ETF' },
  QQQ: { name: 'Invesco QQQ Trust', sector: 'Large-cap growth ETF', kind: 'ETF' },
  IWM: { name: 'iShares Russell 2000 ETF', sector: 'Small-cap equity ETF', kind: 'ETF' },
  DIA: { name: 'SPDR Dow Jones Industrial Average ETF', sector: 'Large-cap equity ETF', kind: 'ETF' },
  GLD: { name: 'SPDR Gold Shares', sector: 'Precious metals ETF', kind: 'ETF' },
  SLV: { name: 'iShares Silver Trust', sector: 'Precious metals ETF', kind: 'ETF' },
  USO: { name: 'United States Oil Fund', sector: 'Energy commodity ETF', kind: 'ETF' },
  BNO: { name: 'United States Brent Oil Fund', sector: 'Energy commodity ETF', kind: 'ETF' },
  UNG: { name: 'United States Natural Gas Fund', sector: 'Energy commodity ETF', kind: 'ETF' },
  CPER: { name: 'United States Copper Index Fund', sector: 'Industrial metals ETF', kind: 'ETF' },
  CORN: { name: 'Teucrium Corn Fund', sector: 'Agricultural commodity ETF', kind: 'ETF' },
  WEAT: { name: 'Teucrium Wheat Fund', sector: 'Agricultural commodity ETF', kind: 'ETF' },
  SOYB: { name: 'Teucrium Soybean Fund', sector: 'Agricultural commodity ETF', kind: 'ETF' },
  AIQ: { name: 'Global X Artificial Intelligence & Technology ETF', sector: 'Technology thematic ETF', kind: 'ETF' },
};

export function instrumentClassification(symbol: string): InstrumentClassification | undefined {
  return ETF_CLASSIFICATIONS[symbol.trim().toUpperCase()];
}


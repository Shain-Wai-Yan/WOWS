import type { TradeDTO } from './types.ts';

export interface PositionEpisode {
  id: string;
  version: string;
  symbol: string;
  direction: 'long' | 'short';
  openedAt: string;
  closedAt: string;
  durationMs: number;
  quantity: number;
  averageEntryNative: number;
  averageExitNative: number;
  currency: string;
  realizedPnlUsd: number;
  feesUsd: number;
  fxEffectUsd: number | null;
  plannedRiskUsd: number | null;
  rMultiple: number | null;
  thesis: string | null;
  tradeIds: string[];
}

interface OpenEpisode {
  symbol: string;
  direction: 'long' | 'short';
  openedAt: string;
  signedQuantity: number;
  peakQuantity: number;
  entryQuantity: number;
  entryValueNative: number;
  exitQuantity: number;
  exitValueNative: number;
  realizedPnlUsd: number;
  feesUsd: number;
  plannedRiskUsd: number | null;
  thesis: string | null;
  currency: string;
  tradeIds: string[];
}

const sign = (value: number) => value > 0 ? 1 : value < 0 ? -1 : 0;
const round = (value: number) => Math.round(value * 1e8) / 1e8;

function startEpisode(trade: TradeDTO, signedQuantity: number, fee: number): OpenEpisode {
  const risk = trade.riskSizing?.plannedRiskUsd;
  return {
    symbol: trade.symbol,
    direction: signedQuantity > 0 ? 'long' : 'short',
    openedAt: trade.executedAt,
    signedQuantity,
    peakQuantity: Math.abs(signedQuantity),
    entryQuantity: Math.abs(signedQuantity),
    entryValueNative: Math.abs(signedQuantity) * trade.priceNative,
    exitQuantity: 0,
    exitValueNative: 0,
    realizedPnlUsd: 0,
    feesUsd: fee,
    plannedRiskUsd: Number.isFinite(risk) && Number(risk) > 0 ? Number(risk) : null,
    thesis: trade.note?.trim() || null,
    currency: trade.currency,
    tradeIds: [trade.id],
  };
}

function closeEpisode(open: OpenEpisode, closedAt: string): PositionEpisode {
  const id = `${open.symbol}:${open.openedAt}:${open.tradeIds[0]}`;
  const plannedRisk = open.plannedRiskUsd;
  return {
    id,
    version: `${id}:${closedAt}:${open.tradeIds.join(',')}`,
    symbol: open.symbol,
    direction: open.direction,
    openedAt: open.openedAt,
    closedAt,
    durationMs: Math.max(0, Date.parse(closedAt) - Date.parse(open.openedAt)),
    quantity: open.peakQuantity,
    averageEntryNative: open.entryQuantity ? open.entryValueNative / open.entryQuantity : 0,
    averageExitNative: open.exitQuantity ? open.exitValueNative / open.exitQuantity : 0,
    currency: open.currency,
    realizedPnlUsd: open.realizedPnlUsd,
    feesUsd: open.feesUsd,
    // The ledger preserves fill-time FX and USD P&L, but legacy fills do not
    // preserve a counterfactual constant-FX P&L. Null is more honest than an estimate.
    fxEffectUsd: null,
    plannedRiskUsd: plannedRisk,
    rMultiple: plannedRisk ? open.realizedPnlUsd / plannedRisk : null,
    thesis: open.thesis,
    tradeIds: open.tradeIds,
  };
}

/** Groups fills into episodes that end whenever a symbol goes flat or reverses. */
export function buildPositionEpisodes(trades: TradeDTO[]): PositionEpisode[] {
  const states = new Map<string, OpenEpisode>();
  const completed: PositionEpisode[] = [];
  const ordered = [...trades].sort((a, b) => Date.parse(a.executedAt) - Date.parse(b.executedAt));

  for (const trade of ordered) {
    if (!(trade.quantity > 0) || !(trade.priceNative > 0)) continue;
    const delta = (trade.side === 'buy' ? 1 : -1) * trade.quantity;
    const open = states.get(trade.symbol);
    if (!open) {
      states.set(trade.symbol, startEpisode(trade, delta, trade.commission));
      continue;
    }

    if (sign(open.signedQuantity) === sign(delta)) {
      open.signedQuantity = round(open.signedQuantity + delta);
      open.peakQuantity = Math.max(open.peakQuantity, Math.abs(open.signedQuantity));
      open.entryQuantity += Math.abs(delta);
      open.entryValueNative += Math.abs(delta) * trade.priceNative;
      open.feesUsd += trade.commission;
      open.tradeIds.push(trade.id);
      if (!open.thesis && trade.note?.trim()) open.thesis = trade.note.trim();
      continue;
    }

    const quantityBefore = Math.abs(open.signedQuantity);
    const closeQuantity = Math.min(quantityBefore, Math.abs(delta));
    const closeFraction = closeQuantity / Math.abs(delta);
    open.exitQuantity += closeQuantity;
    open.exitValueNative += closeQuantity * trade.priceNative;
    open.realizedPnlUsd += trade.realizedPnl;
    open.feesUsd += trade.commission * closeFraction;
    open.tradeIds.push(trade.id);
    open.signedQuantity = round(open.signedQuantity + Math.sign(delta) * closeQuantity);

    if (Math.abs(open.signedQuantity) < 1e-8) {
      completed.push(closeEpisode(open, trade.executedAt));
      states.delete(trade.symbol);
    }

    const remainder = Math.abs(delta) - closeQuantity;
    if (remainder > 1e-8) {
      states.set(
        trade.symbol,
        startEpisode(trade, Math.sign(delta) * remainder, trade.commission * (1 - closeFraction)),
      );
    }
  }

  return completed.sort((a, b) => Date.parse(b.closedAt) - Date.parse(a.closedAt));
}

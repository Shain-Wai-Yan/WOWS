// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CompactCentralBanks, CompactCommodityFlows } from "../components/workstation/CompactMacroMonitors";
import type { CentralBank, CommodityFlow, RateDifferential } from "../lib/macro/types";

const bank: CentralBank = {
  id: 'test', name: 'Test Reserve', country: 'Test country', currency: 'USD', flag: '🇺🇸',
  rateName: 'Policy rate', currentRate: { value: 4, status: 'official_reported', period: 'Oct 2026', publishedAt: '', retrievedAt: '', source: 'Test central bank', sourceUrl: 'https://example.com/rate' },
  previousRate: 4, changeBps: 0, stance: 'neutral', lastDecisionDate: '2026-10-01', lastDecisionSummary: 'Policy held steady.', nextMeetingDate: '2026-10-28', meetingSchedule: [], rateHistory: [],
};
const commodity: CommodityFlow = { id: 'oil', name: 'Test oil', category: 'Energy', priceIndicator: '$75', unit: 'barrel', change24h: -1, netExporters: [{ country: 'Exporter', flag: '', share: '20%' }], netImporters: [{ country: 'Importer', flag: '', share: '15%' }], macroImpact: 'Test inflation channel', strategicChokepoint: 'Test strait', source: 'Test source', sourceUrl: 'https://example.com/oil' };
let root: Root; let host: HTMLDivElement;
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

it("shows compact policy summaries with dates, and expands source and decision context on demand", async () => {
  await act(async () => root.render(<CompactCentralBanks centralBanks={[bank]} differentials={[]} />));
  const detail = host.querySelector('details')!;
  expect(detail.open).toBe(false);
  expect(detail.querySelector('summary')?.textContent).toContain('4.00%');
  expect(detail.querySelector('time')?.dateTime).toBe('2026-10-28');
  await act(async () => detail.querySelector('summary')!.click());
  expect(detail.open).toBe(true);
  expect(detail.textContent).toContain('Policy held steady.');
  expect(detail.querySelector('[aria-label="Source for Test Reserve"]')).toBeTruthy();
});

it("shows unavailable policy data as missing and provides a narrow spread view", async () => {
  const pair: RateDifferential = { baseCurrency: 'USD', quoteCurrency: 'JPY', baseRate: 4, quoteRate: 1, spread: 3, pairSymbol: 'USDJPY', carryDirection: 'long_base', commentary: 'Test policy gap.' };
  await act(async () => root.render(<CompactCentralBanks centralBanks={[{ ...bank, currentRate: { ...bank.currentRate, value: 0, status: 'not_available' } }]} differentials={[pair]} />));
  expect(host.querySelector('summary')?.textContent).not.toContain('0.00%');
  const select = host.querySelector('select')!;
  await act(async () => { select.value = 'carry'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(host.querySelector('summary')?.textContent).toContain('USDJPY');
  expect(host.querySelector('summary')?.textContent).toContain('+3.00%');
  expect(host.querySelector('table')).toBeNull();
});

it("filters commodities, includes shipping categories and always offers a way back to all", async () => {
  await act(async () => root.render(<CompactCommodityFlows commodities={[commodity, { ...commodity, id: 'shipping', name: 'Test freight', category: 'Maritime Shipping' }]} />));
  expect(host.querySelectorAll('details')).toHaveLength(2);
  const select = host.querySelector('select')!;
  await act(async () => { select.value = 'Maritime Shipping'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(host.querySelectorAll('details')).toHaveLength(1);
  const clear = Array.from(host.querySelectorAll('button')).find((button) => button.textContent?.includes('Clear filters'))!;
  await act(async () => clear.click());
  expect(host.querySelectorAll('details')).toHaveLength(2);
  const oil = host.querySelector('details')!;
  await act(async () => oil.querySelector('summary')!.click());
  expect(oil.open).toBe(true); expect(oil.textContent).toContain('Exporter'); expect(oil.textContent).toContain('Test strait');
});

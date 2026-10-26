// @vitest-environment jsdom
import React, { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { IChartingLibraryWidget, IChartWidgetApi } from "../public/charting_library/charting_library";

const mocks = vi.hoisted(() => ({
  apply: vi.fn(async () => ({ added: 1, failed: 0 })),
  active: vi.fn(() => [{ id: 'rsi', name: 'Relative Strength Index', isVisible: true }]),
}));
vi.mock('next/navigation', () => ({ usePathname: () => '/workstation', useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/better-auth/client', () => ({ authClient: { useSession: () => ({ data: null }) } }));
vi.mock('@/lib/chart/indicators/indicator-manager', () => ({ IndicatorManager: {
  getActiveStudies: mocks.active, getUserSets: () => [], applyPreset: mocks.apply,
} }));
vi.mock('@/lib/chart/indicators/indicator-presets', async () => import('../lib/chart/indicators/indicator-presets'));
vi.mock('@/lib/actions/indicator-template.actions', () => ({ getUserIndicatorTemplates: vi.fn(), saveUserIndicatorTemplate: vi.fn(), deleteUserIndicatorTemplate: vi.fn() }));
vi.mock('@/components/ui/dialog', async () => import('../components/ui/dialog'));
vi.mock('@/lib/utils', async () => import('../lib/utils'));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), warning: vi.fn() } }));

import { IndicatorModal } from "../components/charts/IndicatorModal";
import { OverlayContainerProvider } from "../components/ui/overlay-container";

let host: HTMLDivElement;
let root: Root;
let fullscreen: HTMLDivElement;
const widget = {} as IChartingLibraryWidget;
const chart = {} as IChartWidgetApi;
function Harness() {
  const [open, setOpen] = useState(false);
  return <OverlayContainerProvider><button type="button" id="launch-indicators" onClick={() => setOpen(true)}>Indicators</button><IndicatorModal open={open} onClose={() => setOpen(false)} widget={widget} chart={chart} isWorkstationRoute /></OverlayContainerProvider>;
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); mocks.apply.mockClear();
  host = document.createElement('div'); host.style.cssText = 'width:320px;overflow:hidden;transform:translateX(0)';
  document.body.appendChild(host); root = createRoot(host);
  fullscreen = document.createElement('div'); fullscreen.id = 'fullscreen-workspace'; document.body.appendChild(fullscreen);
});
afterEach(async () => {
  await act(async () => root.unmount()); host.remove(); fullscreen.remove();
  Reflect.deleteProperty(document, 'fullscreenElement'); vi.unstubAllGlobals();
});
async function open() {
  await act(async () => root.render(<Harness />));
  const launcher = host.querySelector<HTMLButtonElement>('#launch-indicators')!;
  launcher.focus(); await act(async () => launcher.click()); return launcher;
}

it("opens outside the narrow chart container, focuses search, and keeps complete indicator names and actions", async () => {
  await open();
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
  expect(dialog).toBeTruthy(); expect(host.contains(dialog)).toBe(false);
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Search indicators');
  expect(dialog.textContent).toContain('Intraday VWAP + EMA');
  const add = dialog.querySelector<HTMLButtonElement>('[aria-label="Add Intraday VWAP + EMA"]')!;
  await act(async () => add.click());
  expect(mocks.apply).toHaveBeenCalledWith(widget, chart, expect.objectContaining({ id: 'intraday-vwap' }), false);
});

it("mounts inside the fullscreen workspace and can switch to active studies", async () => {
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: fullscreen });
  await open();
  const dialog = fullscreen.querySelector<HTMLElement>('[role="dialog"]')!;
  expect(dialog).toBeTruthy();
  const active = Array.from(dialog.querySelectorAll('nav button')).find((button) => button.textContent?.includes('Active on chart')) as HTMLButtonElement;
  await act(async () => active.click());
  expect(dialog.textContent).toContain('Relative Strength Index');
  expect(dialog.querySelector('[aria-label="Settings for Relative Strength Index"]')).toBeTruthy();
});

it("closes with Escape and returns focus to the launcher", async () => {
  const launcher = await open();
  await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise((resolve) => setTimeout(resolve, 5)); });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  await vi.waitFor(() => expect(document.activeElement).toBe(launcher));
});

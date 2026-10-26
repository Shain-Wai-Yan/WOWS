// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import WorkspaceStylePicker from "../components/workstation/WorkspaceStylePicker";

let root: Root; let host: HTMLDivElement;
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); localStorage.clear(); document.documentElement.setAttribute('data-style', 'tactile'); document.documentElement.classList.add('dark'); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); document.documentElement.removeAttribute('data-style'); document.documentElement.classList.remove('dark'); localStorage.clear(); vi.unstubAllGlobals(); });

it("keeps the toolbar compact and opens the shared style choices without changing light/dark", async () => {
  await act(async () => root.render(<WorkspaceStylePicker />));
  const trigger = host.querySelector<HTMLButtonElement>('[aria-label="Interface style"]')!;
  expect(trigger.textContent).toBe('Style'); expect(document.querySelector('[role="radiogroup"]')).toBeNull();
  await act(async () => trigger.click());
  expect(document.querySelectorAll('[role="radio"]')).toHaveLength(3);
  const popup = document.querySelector('[data-slot="popover-content"]');
  const tactical = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="radio"]')).find((button) => button.textContent === 'Tactical')!;
  await act(async () => tactical.click());
  expect(document.documentElement.getAttribute('data-style')).toBe('tactical');
  expect(document.querySelector('[data-slot="popover-content"]')).toBe(popup);
  expect(host.querySelector('[aria-label="Interface style"]')).toBe(trigger);
  expect(localStorage.getItem('wows-interface-style')).toBe('tactical');
  expect(document.documentElement.classList.contains('dark')).toBe(true);
});

// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SymbolLogo from "../components/SymbolLogo";

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubEnv("NEXT_PUBLIC_LOGO_CDN_URL", "http://127.0.0.1:8788");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("useInstrumentLogo static fallback", () => {
  it("falls back to /api/logo if a static logo errors and marks unavailable only after runtime failure", async () => {
    await act(async () => {
      root.render(<SymbolLogo symbol="AAPL" type="stock" />);
    });

    const badge = host.querySelector("[data-logo-state]")!;
    const staticImg = host.querySelector("img")!;
    expect(badge.getAttribute("data-logo-state")).toBe("loading");
    expect(staticImg.getAttribute("src")).toMatch(/^http:\/\/127\.0\.0\.1:8788\/logos\/v1\/stock\/AAPL\.[0-9a-f]+\.png$/);

    await act(async () => {
      staticImg.dispatchEvent(new Event("error"));
    });

    const runtimeImg = host.querySelector("img")!;
    expect(badge.getAttribute("data-logo-state")).toBe("loading");
    expect(runtimeImg.getAttribute("src")).toMatch(/^\/api\/logo\?symbol=AAPL&type=stock/);

    await act(async () => {
      runtimeImg.dispatchEvent(new Event("error"));
    });

    expect(badge.getAttribute("data-logo-state")).toBe("unavailable");
    expect(host.querySelector("img")).toBeNull();
  });

  it("loads cleanly when runtime fallback succeeds after a static error", async () => {
    await act(async () => {
      root.render(<SymbolLogo symbol="BTC-USD" type="crypto" />);
    });

    const badge = host.querySelector("[data-logo-state]")!;
    await act(async () => {
      host.querySelector("img")!.dispatchEvent(new Event("error"));
    });

    const runtimeImg = host.querySelector("img")!;
    expect(runtimeImg.getAttribute("src")).toMatch(/^\/api\/logo\?symbol=BTC&type=crypto/);

    await act(async () => {
      runtimeImg.dispatchEvent(new Event("load"));
    });

    expect(badge.getAttribute("data-logo-state")).toBe("loaded");
  });
});


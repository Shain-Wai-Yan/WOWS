// @vitest-environment jsdom
import React, { act, Fragment, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Panel, Separator, type Layout } from "react-resizable-panels";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WorkspacePanelGroup from "../components/workstation/WorkspacePanelGroup";

class TestResizeObserver {
  static observers = new Set<TestResizeObserver>();
  targets = new Set<Element>();
  constructor(private callback: ResizeObserverCallback) { TestResizeObserver.observers.add(this); }
  observe(target: Element) { this.targets.add(target); }
  unobserve(target: Element) { this.targets.delete(target); }
  disconnect() { this.targets.clear(); TestResizeObserver.observers.delete(this); }
  static flush() {
    for (const observer of [...this.observers]) observer.callback([...observer.targets].map((target) => ({
      target, borderBoxSize: [{ inlineSize: 1200, blockSize: 800 }],
    } as unknown as ResizeObserverEntry)), observer as unknown as ResizeObserver);
  }
}

let host: HTMLDivElement;
let root: Root;
let measurable = true;
const mounts = new Map<string, number>();

function Content({ id }: { id: string }) {
  useEffect(() => { mounts.set(id, (mounts.get(id) ?? 0) + 1); }, [id]);
  return <input aria-label={`Notes for ${id}`} defaultValue={`draft-${id}`} />;
}

function Desk({ sizes, revision, onLayoutChanged, orientation = "horizontal" }: {
  sizes: Layout; revision: number; onLayoutChanged: (layout: Layout) => void; orientation?: "horizontal" | "vertical";
}) {
  return <WorkspacePanelGroup id="restore-test" revision={revision} sizes={sizes} orientation={orientation} onLayoutChanged={onLayoutChanged}>
    {Object.entries(sizes).map(([id, size], index) => <Fragment key={id}>
      {index > 0 && <Separator />}
      <Panel id={id} defaultSize={`${size}%`} minSize={0}><Content id={id} /></Panel>
    </Fragment>)}
  </WorkspacePanelGroup>;
}

beforeEach(() => {
  measurable = true; mounts.clear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", TestResizeObserver);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) { return measurable ? 300 : 0; });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) { return measurable ? 200 : 0; });
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) { return this.parentElement?.getAttribute("aria-orientation") === "horizontal" ? Array.from(this.parentElement.children).indexOf(this) * 300 : 0; });
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) { return this.parentElement?.getAttribute("aria-orientation") === "vertical" ? Array.from(this.parentElement.children).indexOf(this) * 200 : 0; });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) { return new DOMRect(this.offsetLeft, this.offsetTop, this.offsetWidth, this.offsetHeight); });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount()); host.remove();
  vi.restoreAllMocks(); vi.unstubAllGlobals(); TestResizeObserver.observers.clear();
});

async function renderDesk(sizes: Layout, revision: number, onLayoutChanged: (layout: Layout) => void, orientation: "horizontal" | "vertical" = "horizontal") {
  await act(async () => root.render(<React.StrictMode><Desk sizes={sizes} revision={revision} onLayoutChanged={onLayoutChanged} orientation={orientation} /></React.StrictMode>));
}

function expectSizes(actual: Layout, expected: Layout) {
  expect(Object.keys(actual).sort()).toEqual(Object.keys(expected).sort());
  for (const id of Object.keys(expected)) expect(actual[id]).toBeCloseTo(expected[id], 3);
}

describe("Workspace group restoration with the real resizer", () => {
  for (const orientation of ["horizontal", "vertical"] as const) {
    it(`restores 3 → 4 → 3 → 4 ${orientation} panels without remounting retained tools`, async () => {
      const onLayoutChanged = vi.fn();
      const three = { a: 50, b: 30, c: 20 };
      const four = { a: 35.946999999999996, b: 21.714999999999996, c: 20.711999999999996, d: 21.625999999999998 };
      await renderDesk(three, 0, onLayoutChanged, orientation);
      const initialMounts = mounts.get("a");
      const input = host.querySelector<HTMLInputElement>('[aria-label="Notes for a"]')!;
      input.value = "unsaved chart notes";
      for (const [sizes, revision] of [[four, 1], [three, 2], [four, 3]] as const) {
        onLayoutChanged.mockClear();
        await renderDesk(sizes, revision, onLayoutChanged, orientation);
        expectSizes(onLayoutChanged.mock.lastCall![0], sizes);
        expect(mounts.get("a")).toBe(initialMounts);
        expect(host.querySelector('[aria-label="Notes for a"]')).toBe(input);
        expect(input.value).toBe("unsaved chart notes");
        expect(onLayoutChanged.mock.calls.length).toBeLessThan(20);
      }
    });
  }

  it("restores a different set of IDs with the same panel count", async () => {
    const onLayoutChanged = vi.fn();
    await renderDesk({ a: 50, b: 30, c: 20 }, 0, onLayoutChanged);
    onLayoutChanged.mockClear();
    const next = { a: 25, d: 35, e: 40 };
    await renderDesk(next, 1, onLayoutChanged);
    expectSizes(onLayoutChanged.mock.lastCall![0], next);
    expect(onLayoutChanged.mock.calls.every(([layout]) => Object.keys(layout).sort().join() === "a,d,e")).toBe(true);
  });

  it("restores sizes for unchanged IDs and safely balances them again", async () => {
    const onLayoutChanged = vi.fn();
    await renderDesk({ a: 72, b: 28 }, 0, onLayoutChanged);
    await renderDesk({ a: 40, b: 60 }, 1, onLayoutChanged);
    expectSizes(onLayoutChanged.mock.lastCall![0], { a: 40, b: 60 });
    await renderDesk({ a: 50, b: 50 }, 2, onLayoutChanged);
    expectSizes(onLayoutChanged.mock.lastCall![0], { a: 50, b: 50 });
  });

  it("defers restoration while hidden and applies it when dimensions become available", async () => {
    const onLayoutChanged = vi.fn();
    await renderDesk({ a: 60, b: 40 }, 0, onLayoutChanged);
    measurable = false; onLayoutChanged.mockClear();
    const next = { a: 30, b: 20, c: 50 };
    await renderDesk(next, 1, onLayoutChanged);
    expect(onLayoutChanged).not.toHaveBeenCalled();
    measurable = true;
    await act(async () => TestResizeObserver.flush());
    expectSizes(onLayoutChanged.mock.lastCall![0], next);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';

class FakeScript extends EventTarget {
  dataset: Record<string, string> = {};
  src = '';
  type = '';
  async = false;
  removed = false;

  remove() {
    this.removed = true;
  }
}

function installDom() {
  const scripts: FakeScript[] = [];
  const document = Object.assign(new EventTarget(), {
    visibilityState: 'visible',
    querySelector: () => scripts.find((script) => !script.removed) ?? null,
    createElement: () => new FakeScript(),
    head: {
      appendChild(script: FakeScript) {
        scripts.push(script);
        return script;
      },
    },
  });
  const window = {
    setTimeout: (...args: Parameters<typeof setTimeout>) => globalThis.setTimeout(...args),
    clearTimeout: (timer: ReturnType<typeof setTimeout>) => globalThis.clearTimeout(timer),
    setInterval: (...args: Parameters<typeof setInterval>) => globalThis.setInterval(...args),
    clearInterval: (timer: ReturnType<typeof setInterval>) => globalThis.clearInterval(timer),
    TradingView: undefined as { widget?: unknown } | undefined,
  };

  vi.stubGlobal('document', document);
  vi.stubGlobal('window', window);
  return { scripts, window, document };
}

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('charting-library loader', () => {
  it('shares one in-flight script between concurrent chart panes', async () => {
    const { scripts, window } = installDom();
    const { loadChartingLibrary } = await import('../lib/charting-library-loader');

    const first = loadChartingLibrary();
    const second = loadChartingLibrary();
    expect(first).toBe(second);
    expect(scripts).toHaveLength(1);

    window.TradingView = { widget: function Widget() {} };
    scripts[0].dispatchEvent(new Event('load'));
    await expect(first).resolves.toBeUndefined();
  });

  it('retries a failed request once using a fresh tag shared by all panes', async () => {
    const { scripts, window } = installDom();
    const { loadChartingLibrary } = await import('../lib/charting-library-loader');

    const pending = loadChartingLibrary();
    scripts[0].dispatchEvent(new Event('error'));
    await Promise.resolve();
    expect(scripts[0].removed).toBe(true);
    expect(loadChartingLibrary()).toBe(pending);
    expect(scripts).toHaveLength(2);
    window.TradingView = { widget: function Widget() {} };
    scripts[1].dispatchEvent(new Event('load'));
    await expect(pending).resolves.toBeUndefined();
  });

  it('times out a stuck tag and permits a later retry', async () => {
    vi.useFakeTimers();
    const { scripts, window } = installDom();
    const { loadChartingLibrary } = await import('../lib/charting-library-loader');

    const stuck = loadChartingLibrary();
    const rejected = expect(stuck).rejects.toThrow('Timed out');
    await vi.advanceTimersByTimeAsync(40_000);
    await rejected;
    expect(scripts[0].removed).toBe(true);

    expect(scripts).toHaveLength(2);
    expect(scripts[1].removed).toBe(true);
    const retry = loadChartingLibrary();
    expect(scripts).toHaveLength(3);
    window.TradingView = { widget: function Widget() {} };
    scripts[2].dispatchEvent(new Event('load'));
    await retry;
  });

  it('recognizes an available widget even when its load event was missed', async () => {
    vi.useFakeTimers();
    const { scripts, window } = installDom();
    const { loadChartingLibrary } = await import('../lib/charting-library-loader');
    const pending = loadChartingLibrary();
    window.TradingView = { widget: function Widget() {} };
    await vi.advanceTimersByTimeAsync(250);
    await expect(pending).resolves.toBeUndefined();
    expect(scripts[0].removed).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives a background tab a full foreground deadline when it becomes visible', async () => {
    vi.useFakeTimers();
    const { scripts, window, document } = installDom();
    const { loadChartingLibrary } = await import('../lib/charting-library-loader');
    const pending = loadChartingLibrary();
    document.visibilityState = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(scripts).toHaveLength(1);
    expect(scripts[0].removed).toBe(false);
    document.visibilityState = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(19_000);
    window.TradingView = { widget: function Widget() {} };
    scripts[0].dispatchEvent(new Event('load'));
    await expect(pending).resolves.toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reloads when the widget global disappears after an earlier successful load', async () => {
    const { scripts, window } = installDom();
    const { loadChartingLibrary } = await import('../lib/charting-library-loader');
    const first = loadChartingLibrary();
    window.TradingView = { widget: function Widget() {} };
    scripts[0].dispatchEvent(new Event('load'));
    await first;
    window.TradingView = undefined;
    const retry = loadChartingLibrary();
    expect(scripts).toHaveLength(2);
    window.TradingView = { widget: function Widget() {} };
    scripts[1].dispatchEvent(new Event('load'));
    await retry;
  });
});

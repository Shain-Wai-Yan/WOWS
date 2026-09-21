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
  const document = {
    querySelector: () => scripts.find((script) => !script.removed) ?? null,
    createElement: () => new FakeScript(),
    head: {
      appendChild(script: FakeScript) {
        scripts.push(script);
        return script;
      },
    },
  };
  const window = {
    setTimeout: (...args: Parameters<typeof setTimeout>) => globalThis.setTimeout(...args),
    clearTimeout: (timer: ReturnType<typeof setTimeout>) => globalThis.clearTimeout(timer),
    TradingView: undefined as { widget?: unknown } | undefined,
  };

  vi.stubGlobal('document', document);
  vi.stubGlobal('window', window);
  return { scripts, window };
}

afterEach(() => {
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

  it('removes a failed tag so Try again creates a real new request', async () => {
    const { scripts, window } = installDom();
    const { loadChartingLibrary } = await import('../lib/charting-library-loader');

    const failed = loadChartingLibrary();
    const rejected = expect(failed).rejects.toThrow('Failed to load');
    scripts[0].dispatchEvent(new Event('error'));
    await rejected;
    expect(scripts[0].removed).toBe(true);

    const retry = loadChartingLibrary();
    expect(scripts).toHaveLength(2);
    window.TradingView = { widget: function Widget() {} };
    scripts[1].dispatchEvent(new Event('load'));
    await expect(retry).resolves.toBeUndefined();
  });

  it('times out a stuck tag and permits a later retry', async () => {
    vi.useFakeTimers();
    const { scripts } = installDom();
    const { loadChartingLibrary } = await import('../lib/charting-library-loader');

    const stuck = loadChartingLibrary();
    const rejected = expect(stuck).rejects.toThrow('Timed out');
    await vi.advanceTimersByTimeAsync(20_000);
    await rejected;
    expect(scripts[0].removed).toBe(true);

    void loadChartingLibrary().catch(() => {});
    expect(scripts).toHaveLength(2);
  });
});

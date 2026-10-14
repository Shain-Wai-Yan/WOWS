import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { TradingViewCrosshairSyncEngine } from '../lib/tradingview-crosshair-sync.ts';

type CrosshairCallback = (params: { time?: number | null; price?: number | null } | null) => void;

describe('TradingViewCrosshairSyncEngine', () => {
  test('dispatches movement from active chart to peer charts without loops', () => {
    const engine = new TradingViewCrosshairSyncEngine({
      enableCrossTabSync: false,
    });

    let chart1MovedCb: CrosshairCallback = () => {};
    const state = {
      chart2SetPositionCalledWith: null as { index: number; price: number } | null,
    };

    const chart1Mock = {
      crossHairMoved: () => ({
        subscribe: (_target: unknown, cb: CrosshairCallback) => { chart1MovedCb = cb; },
        unsubscribe: () => {},
      }),
      symbol: () => 'AAPL',
      chartModel: () => ({
        crosshairSource: () => ({
          price: 150.5,
          setPosition: () => {},
          setOnHoveredChartWidget: () => {},
        }),
      }),
    };

    const chart2Mock = {
      crossHairMoved: () => ({
        subscribe: () => {},
        unsubscribe: () => {},
      }),
      symbol: () => 'AAPL',
      chartModel: () => ({
        crosshairSource: () => ({
          price: () => 150.5, // Price as a function
          setPosition: (index: number, price: number) => {
            state.chart2SetPositionCalledWith = { index, price };
          },
          setOnHoveredChartWidget: () => {},
        }),
        timeScale: () => ({
          points: () => ({
            roughIndex: () => 42,
          }),
        }),
        mainPane: () => ({}),
        lightUpdate: () => {},
      }),
    };

    engine.attach('chart1', chart1Mock);
    engine.attach('chart2', chart2Mock);

    // Simulate crosshair move on Chart 1
    chart1MovedCb({ time: 1700000000, price: 155.25 });

    assert.deepEqual(state.chart2SetPositionCalledWith, {
      index: 42,
      price: 155.25,
    });

    engine.destroy();
  });

  test('clears position when cursor leaves active chart', () => {
    const engine = new TradingViewCrosshairSyncEngine({
      enableCrossTabSync: false,
    });

    let chart1MovedCb: CrosshairCallback = () => {};
    const state = {
      chart2Cleared: false,
    };

    const chart1Mock = {
      crossHairMoved: () => ({
        subscribe: (_target: unknown, cb: CrosshairCallback) => { chart1MovedCb = cb; },
        unsubscribe: () => {},
      }),
      symbol: () => 'NVDA',
      chartModel: () => ({
        crosshairSource: () => ({
          price: 500,
          setPosition: () => {},
        }),
      }),
    };

    const chart2Mock = {
      crossHairMoved: () => ({
        subscribe: () => {},
        unsubscribe: () => {},
      }),
      symbol: () => 'NVDA',
      chartModel: () => ({
        crosshairSource: () => ({
          price: () => 500,
          clearPosition: () => { state.chart2Cleared = true; },
          setOnHoveredChartWidget: () => {},
        }),
        invalidate: () => {},
        lightUpdate: () => {},
      }),
    };

    engine.attach('chart1', chart1Mock);
    engine.attach('chart2', chart2Mock);

    // Mouse leave event
    chart1MovedCb(null);

    assert.equal(state.chart2Cleared, true);

    engine.destroy();
  });

  test('calls chartModel.setCurrentPosition with pixel coordinates and suppresses hover button', () => {
    const engine = new TradingViewCrosshairSyncEngine({
      enableCrossTabSync: false,
      syncPrice: true,
    });

    let chart1MovedCb: CrosshairCallback = () => {};
    const state = {
      chart2CurrentPositionArgs: null as { x: number; y: number; pane: unknown } | null,
      hoveredChartWidgetState: null as boolean | null,
      invalidatedMask: null as number | null,
    };

    const dummyPane = {
      defaultPriceScale: () => ({
        priceToCoordinate: (price: number) => 300 - price,
      }),
      mainDataSource: () => ({
        firstValue: () => 100,
      }),
    };

    const chart1Mock = {
      crossHairMoved: () => ({
        subscribe: (_target: unknown, cb: CrosshairCallback) => { chart1MovedCb = cb; },
        unsubscribe: () => {},
      }),
      symbol: () => 'BTCUSDT',
      chartModel: () => ({
        mainSeries: () => ({
          syncModel: () => null,
        }),
        crosshairSource: () => ({
          price: 60000,
          setPosition: () => {},
          setOnHoveredChartWidget: () => {},
        }),
      }),
    };

    const chart2Mock = {
      crossHairMoved: () => ({
        subscribe: () => {},
        unsubscribe: () => {},
      }),
      symbol: () => 'BTCUSDT',
      chartModel: () => ({
        mainSeries: () => ({
          syncModel: () => null,
          priceScale: () => ({
            priceToCoordinate: (price: number) => price / 100,
          }),
        }),
        crosshairSource: () => ({
          clearOriginCoords: () => {},
          setOnHoveredChartWidget: (val: boolean) => {
            state.hoveredChartWidgetState = val;
          },
        }),
        timeScale: () => ({
          points: () => ({
            roughIndex: () => 120,
          }),
          indexToCoordinate: (idx: number) => idx * 10,
        }),
        paneForSource: () => dummyPane,
        panes: () => [dummyPane],
        setCurrentPosition: (x: number, y: number, pane: unknown) => {
          state.chart2CurrentPositionArgs = { x, y, pane };
        },
        invalidate: (mask: number) => {
          state.invalidatedMask = mask;
        },
        lightUpdate: () => {},
      }),
    };

    engine.attach('chart1', chart1Mock);
    engine.attach('chart2', chart2Mock);

    // Move crosshair on chart 1
    chart1MovedCb({ time: 1720000000, price: 65000 });

    assert.deepEqual(state.chart2CurrentPositionArgs, {
      x: 1200, // 120 * 10
      y: 650,  // 65000 / 100
      pane: dummyPane,
    });
    assert.equal(state.hoveredChartWidgetState, false, 'Hovered order button should be suppressed on passive chart');
    assert.equal(state.invalidatedMask, 1, 'Cursor mask should be invalidated');

    engine.destroy();
  });

  test('passes NaN for price coordinate when symbols differ and syncPriceAcrossDifferentSymbols is false', () => {
    const engine = new TradingViewCrosshairSyncEngine({
      enableCrossTabSync: false,
      syncPrice: true,
      syncPriceAcrossDifferentSymbols: false,
    });

    let chart1MovedCb: CrosshairCallback = () => {};
    const state = {
      chart2CurrentPositionArgs: null as { x: number; y: number; pane: unknown } | null,
    };

    const dummyPane = {};

    const chart1Mock = {
      crossHairMoved: () => ({
        subscribe: (_target: unknown, cb: CrosshairCallback) => { chart1MovedCb = cb; },
        unsubscribe: () => {},
      }),
      symbol: () => 'AAPL',
      chartModel: () => ({}),
    };

    const chart2Mock = {
      crossHairMoved: () => ({
        subscribe: () => {},
        unsubscribe: () => {},
      }),
      symbol: () => 'TSLA',
      chartModel: () => ({
        mainSeries: () => ({
          priceScale: () => ({
            priceToCoordinate: (p: number) => p,
          }),
        }),
        crosshairSource: () => ({
          clearOriginCoords: () => {},
          setOnHoveredChartWidget: () => {},
        }),
        timeScale: () => ({
          points: () => ({
            roughIndex: () => 50,
          }),
          indexToCoordinate: (idx: number) => idx * 5,
        }),
        paneForSource: () => dummyPane,
        panes: () => [dummyPane],
        setCurrentPosition: (x: number, y: number, pane: unknown) => {
          state.chart2CurrentPositionArgs = { x, y, pane };
        },
        invalidate: () => {},
        lightUpdate: () => {},
      }),
    };

    engine.attach('chart1', chart1Mock);
    engine.attach('chart2', chart2Mock);

    chart1MovedCb({ time: 1720000000, price: 180 });

    assert.ok(state.chart2CurrentPositionArgs);
    assert.equal(state.chart2CurrentPositionArgs.x, 250);
    assert.equal(Number.isNaN(state.chart2CurrentPositionArgs.y), true, 'Y coordinate should be NaN across different symbols');

    engine.destroy();
  });
});

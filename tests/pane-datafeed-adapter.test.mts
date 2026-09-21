import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { PaneDatafeedAdapter } from '../lib/chart/replay/pane-datafeed-adapter.ts';

function harness(namespace: string) {
  const upstreamSubscribed: string[] = [];
  const upstreamUnsubscribed: string[] = [];
  const replayRegistered: string[] = [];
  const replayUnregistered: string[] = [];

  const sharedDatafeed = {
    subscribeBars(
      _symbolInfo: unknown,
      _resolution: unknown,
      _onTick: unknown,
      uid: string,
    ) {
      upstreamSubscribed.push(uid);
    },
    unsubscribeBars(uid: string) {
      upstreamUnsubscribed.push(uid);
    },
  };

  const replayController = {
    shouldSuppressLiveTicks: () => false,
    registerRealtimeCallback(uid: string) {
      replayRegistered.push(uid);
    },
    unregisterRealtimeCallback(uid: string) {
      replayUnregistered.push(uid);
    },
  };

  const adapter = new PaneDatafeedAdapter(
    namespace,
    sharedDatafeed as never,
    replayController as never,
  );

  return {
    adapter,
    upstreamSubscribed,
    upstreamUnsubscribed,
    replayRegistered,
    replayUnregistered,
  };
}

describe('PaneDatafeedAdapter subscription lifecycle', () => {
  test('scopes a TradingView-local UID to its widget generation', () => {
    const first = harness('pane_0:widget_1');
    const second = harness('pane_0:widget_2');

    first.adapter.subscribeBars({ ticker: 'AAPL', name: 'AAPL' } as never, 'D' as never, () => {}, 'same-local-id', () => {});
    second.adapter.subscribeBars({ ticker: 'AAPL', name: 'AAPL' } as never, 'D' as never, () => {}, 'same-local-id', () => {});

    assert.deepEqual(first.upstreamSubscribed, ['pane_0:widget_1:same-local-id']);
    assert.deepEqual(second.upstreamSubscribed, ['pane_0:widget_2:same-local-id']);
    assert.deepEqual(first.replayRegistered, ['pane_0:widget_1:same-local-id']);
    assert.deepEqual(second.replayRegistered, ['pane_0:widget_2:same-local-id']);
  });

  test('dispose releases every subscription when the widget does not', () => {
    const state = harness('pane_3:widget_7');
    state.adapter.subscribeBars({ ticker: 'AAPL', name: 'AAPL' } as never, 'D' as never, () => {}, 'main', () => {});
    state.adapter.subscribeBars({ ticker: 'AAPL', name: 'AAPL' } as never, '5' as never, () => {}, 'study', () => {});

    state.adapter.dispose();
    state.adapter.dispose();

    assert.deepEqual(state.upstreamUnsubscribed, [
      'pane_3:widget_7:main',
      'pane_3:widget_7:study',
    ]);
    assert.deepEqual(state.replayUnregistered, [
      'pane_3:widget_7:main',
      'pane_3:widget_7:study',
    ]);
  });

  test('replacing a duplicate local UID tears down the old registration first', () => {
    const state = harness('pane_1:widget_4');
    const symbol = { ticker: 'BTCUSD', name: 'BTCUSD' } as never;

    state.adapter.subscribeBars(symbol, 'D' as never, () => {}, 'main', () => {});
    state.adapter.subscribeBars(symbol, 'D' as never, () => {}, 'main', () => {});

    assert.deepEqual(state.upstreamUnsubscribed, ['pane_1:widget_4:main']);
    assert.deepEqual(state.replayUnregistered, ['pane_1:widget_4:main']);
  });
});

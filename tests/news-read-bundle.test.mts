import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

test('public stock news dependency graph excludes collectors and upstream news adapters', async () => {
  for (const entry of ['lib/news/service.ts', 'lib/actions/finnhub.actions.ts']) {
    const result = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, metafile: true, logLevel: 'silent' });
    const inputs = Object.keys(result.metafile!.inputs);
    for (const input of inputs) {
      assert.doesNotMatch(input, /lib\/news\/(aggregator|refresh|ingestion\/)/, `${entry} imports ${input}`);
      assert.doesNotMatch(input, /lib\/news\/ai\//, `${entry} imports ${input}`);
    }
  }
});

test('crypto API and workstation readers exclude ingestion, clustering and market-pulse refresh graphs', async () => {
  for (const entry of ['app/api/crypto/news/route.ts', 'lib/news/workstation.ts']) {
    const result = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, metafile: true, logLevel: 'silent' });
    for (const input of Object.keys(result.metafile!.inputs)) {
      assert.doesNotMatch(input, /crypto-news\/(adapters\/|refresh\.ts|clusterer\.ts|normalizer\.ts)/, `${entry} imports ${input}`);
      assert.doesNotMatch(input, /crypto-pulse\/(aggregator|venues\/|aggregators\/)/, `${entry} imports ${input}`);
    }
  }
});

test('shared telemetry excludes Next and the trading order engine', async () => {
  const result = await build({ entryPoints: ['lib/bot-trading/telemetry.ts'], bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, metafile: true, logLevel: 'silent' });
  for (const input of Object.keys(result.metafile!.inputs)) {
    assert.doesNotMatch(input, /app\/api\/|lib\/paper-trading\/|lib\/better-auth\//);
  }
  for (const output of result.outputFiles) assert.doesNotMatch(output.text, /from ["']next\//);
});

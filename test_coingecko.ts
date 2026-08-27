import { resolveCoinId, getCryptoMarketCap } from './lib/actions/coingecko.actions.ts';
async function run() {
  console.log("BINANCE:BTCUSDT =>", await resolveCoinId("BINANCE:BTCUSDT"));
  console.log("BTC =>", await resolveCoinId("BTC"));
  console.log("Market Cap =>", await getCryptoMarketCap("BINANCE:BTCUSDT"));
}
run();

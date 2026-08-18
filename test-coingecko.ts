import { resolveCoinId, getCryptoMarketCap } from "./lib/actions/coingecko.actions";

async function test() {
  console.log("Testing static mapping (BTCUSDT):");
  const btcId = await resolveCoinId("BTCUSDT");
  console.log("BTC resolved ID:", btcId);
  const btcCap = await getCryptoMarketCap("BTCUSDT");
  console.log("BTC Market Cap:", btcCap);

  console.log("\nTesting dynamic mapping (FETUSDT):");
  const fetId = await resolveCoinId("FETUSDT");
  console.log("FET resolved ID:", fetId);
  if (fetId) {
    const fetCap = await getCryptoMarketCap("FETUSDT");
    console.log("FET Market Cap:", fetCap);
  }

  console.log("\nTesting invalid asset (FAKECOINUSDT):");
  const fakeId = await resolveCoinId("FAKECOINUSDT");
  console.log("FAKECOIN resolved ID:", fakeId);
  const fakeCap = await getCryptoMarketCap("FAKECOINUSDT");
  console.log("FAKECOIN Market Cap:", fakeCap);
}

test();

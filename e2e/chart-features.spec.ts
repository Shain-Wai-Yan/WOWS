import { expect, test } from "@playwright/test";

test("Relative Volume uses the preceding bars and fits in the price pane", async ({ page }) => {
  const day = 86_400;
  const utcToday = Math.floor(Date.now() / 1000 / day) * day;
  const dates = Array.from({ length: 90 }, (_, index) => utcToday - (90 - index) * day)
    .filter((date) => ![0, 6].includes(new Date(date * 1000).getUTCDay()));
  const last = dates.at(-1);
  await page.addInitScript(() => localStorage.setItem("wows:multi-chart", "1"));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route("**/api/tradingview/history?**", async (route) => {
    const { searchParams } = new URL(route.request().url());
    if (!["D", "1D"].includes(searchParams.get("resolution") ?? "")) return route.continue();
    const datesInRequest = dates.filter((date) =>
      date >= Number(searchParams.get("from")) && date < Number(searchParams.get("to"))
    );
    await route.fulfill({ json: datesInRequest.length ? {
      s: "ok",
      t: datesInRequest,
      o: datesInRequest.map(() => 195),
      h: datesInRequest.map(() => 201),
      l: datesInRequest.map(() => 190),
      c: datesInRequest.map(() => 198),
      v: datesInRequest.map((date) => date === last ? 200 : 100),
    } : { s: "no_data" } });
  });

  await page.goto("/workstation?symbol=AAPL");
  const chart = page.frameLocator('iframe[id^="tradingview_"]').first();
  await expect(chart.locator("canvas:visible").first()).toBeVisible();
  const panes = chart.locator('.chart-markup-table.pane');
  await expect(panes).toHaveCount(1);
  await page.getByRole("button", { name: "Indicators & strategies" }).click();
  await page.getByRole("searchbox", { name: "Search indicators" }).fill("RVOL");
  const add = page.getByRole("button", { name: "Add Relative Volume" });
  await add.click();
  await expect(add).toHaveText("Added");
  await page.getByRole("button", { name: "Close indicators" }).click();

  const legend = chart.locator('[data-test-id-value-title="Relative volume"]');
  await expect(legend).toContainText("2.00");
  await expect(panes).toHaveCount(1);
});

test("stock chart keeps its iframe when switching between light and dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/stocks/AAPL");
  const iframe = page.locator('[data-chart-trade-host] iframe[id^="tradingview_"]').first();
  const chart = iframe.contentFrame();
  await expect(chart.locator("canvas:visible").first()).toBeVisible();
  await expect(chart.locator("html")).toHaveClass(/theme-light/);
  await iframe.evaluate((element) => { element.setAttribute("data-theme-check", "original"); });
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(chart.locator("html")).toHaveClass(/theme-dark/);
  await expect(iframe).toHaveAttribute("data-theme-check", "original");
  await expect(chart.locator("canvas:visible").first()).toBeVisible();
});

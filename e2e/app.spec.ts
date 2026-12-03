import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { fixturePassword, fixtureUsers } from "./fixture-users.mjs";

test.beforeEach(async ({ page }) => {
  await page.route(/https?:\/\/(?!localhost:3418\/)/, (route) => route.abort());
  await page.routeWebSocket(/wss?:\/\/(?!localhost:3418\/)/, (socket) => socket.close());
});

async function findInstrument(page: Page, query: string, href: RegExp) {
  await page.goto("/");
  await page.getByRole("button", { name: "Search stocks or crypto", exact: true }).click();
  const search = page.getByRole("dialog", { name: "Search markets" });
  await search.getByRole("searchbox").fill(query);
  await search.locator("a[data-search-result]").filter({ visible: true }).first().waitFor();
  await search.getByRole("link").and(search.locator("a[data-search-result]")).first().click();
  await expect(page).toHaveURL(href);
}

async function signIn(page: Page, email: string) {
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
  await page.locator('input[type="password"]').fill(fixturePassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function requestTrade(page: Page, target: string, email: string) {
  await page.getByRole("button", { name: "Paper trade", exact: true }).click();
  await page.getByRole("dialog", { name: "Sign In" }).getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/sign-in" && url.searchParams.get("redirect") === target);
  await signIn(page, email);
  await expect(page).toHaveURL(target.split("?")[0]);
  return page.getByRole("dialog", { name: "Order Ticket" });
}

test("the cached homepage sends signed-in visitors to the public dashboard", async ({ page, request }) => {
  test.setTimeout(90_000);
  const landing = await request.get("/");
  expect(landing.ok()).toBe(true);
  expect(landing.headers()["cache-control"]).toContain("s-maxage=");
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Market Overview", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Top Gainers", { exact: true }).first()).toBeVisible();

  await page.goto("/sign-in");
  const landingNavigations: string[] = [];
  page.on("request", (entry) => {
    if (entry.isNavigationRequest() && new URL(entry.url()).pathname === "/") landingNavigations.push(entry.url());
  });
  await signIn(page, fixtureUsers.stock.email);
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(landingNavigations).toEqual([]);
  await expect(page.getByRole("button", { name: "Watchlist", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "WOWS Market terminal home" })).toHaveAttribute("href", "/dashboard");
  const signedInLanding = await page.request.get("/");
  expect(signedInLanding.status()).toBe(200);
  expect(await signedInLanding.text()).toBe(await landing.text());
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("Markets shares its snapshot with the API and preserves redirects", async ({ page, request }) => {
  const markets = await request.get("/markets/gainers");
  expect(markets.ok()).toBe(true);
  expect(markets.headers()["cache-control"]).toContain("s-maxage=600");
  const snapshots = [];
  for (const count of [25, 10]) {
    const response = await request.get(`/api/markets/movers?category=gainers&count=${count}`);
    expect(response.ok()).toBe(true);
    snapshots.push(await response.json());
  }
  // A stale cache hit can start a refresh that finishes before the next read.
  expect(Date.parse(snapshots[1].fetchedAt)).toBeGreaterThanOrEqual(Date.parse(snapshots[0].fetchedAt));
  expect(snapshots[1].movers).toEqual(snapshots[0].movers.slice(0, 10));
  expect(snapshots[0].movers).toEqual(expect.arrayContaining([expect.objectContaining({ symbol: "AAPL" })]));
  // The prerendered page may precede the runtime cache after a deployment.
  const initialTimestamp = /<time dateTime="([^"]+)"/i.exec(await markets.text())?.[1];
  expect(initialTimestamp).toBeDefined();
  expect(Number.isFinite(Date.parse(initialTimestamp!))).toBe(true);

  await page.clock.install({ time: new Date(initialTimestamp!) });
  // Keep the document and the clock tied to the same ISR snapshot if the
  // server regenerates the page between the HTTP check and browser load.
  await page.route("**/markets/gainers", (route) => route.fulfill({ response: markets }), { times: 1 });
  let polls = 0;
  page.on("request", (entry) => { if (new URL(entry.url()).pathname === "/api/markets/movers") polls++; });
  await page.goto("/markets/gainers");
  await expect(page.getByRole("link", { name: /Apple Inc/ })).toBeVisible();
  await page.clock.runFor(2_000);
  expect(polls).toBe(0);
  await page.route("**/api/markets/movers?*", (route) => route.fulfill({ status: 502 }));
  await page.clock.fastForward(120_000);
  await expect(page.getByText("Refresh unavailable", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: /Apple Inc/ })).toBeVisible();

  for (const [source, destination] of [
    ["/markets?tab=losers", "/markets/losers"],
    ["/compare/MSFT-vs-AAPL", "/compare/aapl-vs-msft"],
    ["/trade/leaderboard/example", "/trader/example"],
  ]) {
    const response = await request.get(source, { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(new URL(response.headers().location, "https://localhost:3418").pathname).toBe(destination);
  }
  const alias = await request.get("/dashboard?mode=market", { headers: { Host: "legacy.vercel.app" }, maxRedirects: 0 });
  expect(alias.status()).toBe(308);
  expect(alias.headers().location).toBe("https://woww.tech/dashboard?mode=market");
});

test("the first search click works after startup on a slow connection", async ({ page }) => {
  const scripts = Promise.withResolvers<void>();
  await page.route(/\/_next\/static\/chunks\/.*\.js(\?|$)/, async (route) => {
    await scripts.promise;
    await route.continue();
  });

  const trigger = page.getByRole("button", { name: "Search stocks or crypto", exact: true });
  try {
    await page.goto("/", { waitUntil: "commit" });
    await expect(trigger).toBeVisible();
    await expect(trigger).toBeDisabled();
  } finally {
    scripts.resolve();
  }

  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Search markets" });
  await expect(dialog.getByRole("searchbox")).toBeFocused();
});

test("one search dialog, Escape restores focus, and compact pages fit", async ({ page }) => {
  test.setTimeout(90_000);
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 835 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const trigger = page.getByRole("button", { name: "Search stocks or crypto", exact: true });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "Search markets" });
      await expect(dialog).toHaveCount(1);
      await expect(dialog.getByRole("heading", { name: "Search markets" })).toBeInViewport();
      await expect(dialog.getByRole("searchbox")).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(dialog.locator("a[data-search-result]").first()).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  }
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Search markets" });
  await search.getByRole("button", { name: "Crypto", exact: true }).click();
  await search.getByRole("searchbox").fill("bitcoin");
  await page.keyboard.press("Control+k");
  await expect(search).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await expect(search.getByRole("searchbox")).toHaveValue("");
  await expect(search.getByRole("button", { name: "All", exact: true })).toHaveAttribute("aria-pressed", "true");
  const scan = await new AxeBuilder({ page }).include("[data-market-search]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(scan.violations.filter((violation) => ["serious", "critical"].includes(violation.impact ?? ""))).toEqual([]);
});

test("navigation and market picker work with runtime logos", async ({ page, request }) => {
  await page.setViewportSize({ width: 1024, height: 850 });
  await page.goto("/");
  const header = page.getByRole("banner");
  const navigation = header.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("button", { name: "Markets", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await expect(navigation.getByRole("link", { name: /Stock Directory/ })).toBeInViewport();
  await page.keyboard.press("Escape");
  await header.getByRole("button", { name: "Display settings" }).click();
  const display = page.getByRole("dialog", { name: "Display settings" });
  await expect(display.getByRole("radiogroup", { name: "Colour theme" })).toBeVisible();
  await page.keyboard.press("Escape");

  await header.getByRole("button", { name: "Search markets", exact: true }).click();
  const search = page.getByRole("dialog", { name: "Search markets" });
  const apple = search.locator('a[href="/stocks/AAPL"] img');
  const expectedPrefix = process.env.NEXT_PUBLIC_LOGO_CDN_URL?.replace(/\/+$/, "");
  if (expectedPrefix) {
    await expect(apple).toHaveAttribute(
      "src",
      new RegExp(`^${expectedPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/logos/v1/stock/AAPL\\.[0-9a-f]+\\.png$`),
    );
  } else {
    await expect(apple).toHaveAttribute("src", /^\/api\/logo\?symbol=AAPL&type=stock&v=\d+$/);
  }
  await expect.poll(() => apple.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  const appleLogo = await request.get((await apple.getAttribute("src"))!);
  expect(appleLogo.ok()).toBeTruthy();
  expect(appleLogo.headers()["content-type"]).toBe("image/png");
  if (expectedPrefix) {
    expect(appleLogo.headers()["cache-control"]).toContain("immutable");
  } else {
    expect(appleLogo.headers()["x-logo-provider"]).toBe("financialmodelingprep.com");
  }
  await search.getByRole("searchbox").fill("MCHP");
  await expect(search.locator('a[href="/stocks/MCHP"] [data-logo-state]')).toHaveAttribute("data-logo-state", "unavailable");
  await expect(search.locator('a[href="/stocks/MCHP"] [data-logo-state] svg')).toBeVisible();
  await search.getByRole("searchbox").fill("");
  await search.getByRole("button", { name: "Crypto", exact: true }).click();
  const bitcoin = search.locator('a[href="/crypto/BTC-USD"] img');
  if (expectedPrefix) {
    await expect(bitcoin).toHaveAttribute(
      "src",
      new RegExp(`^${expectedPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/logos/v1/crypto/BTC\\.[0-9a-f]+\\.png$`),
    );
  } else {
    await expect(bitcoin).toHaveAttribute("src", /^\/api\/logo\?symbol=BTC&type=crypto&v=\d+$/);
  }
  const cryptoLogo = await request.get((await bitcoin.getAttribute("src"))!);
  expect(cryptoLogo.ok()).toBeTruthy();
  expect(cryptoLogo.headers()["content-type"]).toBe("image/png");
  if (expectedPrefix) {
    expect(cryptoLogo.headers()["cache-control"]).toContain("immutable");
  } else {
    expect(cryptoLogo.headers()["cache-control"]).toContain("max-age=86400");
    expect(cryptoLogo.headers()["x-logo-provider"]).toBe("bin.bnbstatic.com");
  }
  const chartLogo = await request.get("/api/logo?symbol=ALAB&type=stock&placeholder=1");
  expect(chartLogo.headers()["x-logo-provider"]).toBe("api.dharun.dev");
  const chartFallback = await request.get("/api/logo?symbol=TESTUNKNOWN&type=stock&placeholder=1");
  expect(chartFallback.ok()).toBeTruthy();
  expect(chartFallback.headers()["x-logo-provider"]).toBe("placeholder");
  await expect(search.locator('a[href^="/stocks/"]')).toHaveCount(0);
  await search.getByRole("button", { name: "Open market search" }).click();
  await expect(page).toHaveURL(/\/search\?asset=crypto$/);
  await expect(page.getByRole("link", { name: /BTC-USD.*Bitcoin/ })).toBeVisible();

  await page.setViewportSize({ width: 320, height: 850 });
  await header.getByRole("button", { name: "Open menu" }).click();
  const drawer = page.getByRole("dialog", { name: "Navigation" });
  await expect(drawer.getByRole("link", { name: "Sign in" })).toBeVisible();
  await drawer.getByRole("link", { name: "Stock Directory" }).click();
  await expect(page).toHaveURL(/\/stocks$/);
  await expect(drawer).toHaveCount(0);
});

test("desktop display settings keeps its options aligned inside both rows", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 850 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/");

  const trigger = page.getByRole("button", { name: "Display settings", exact: true });
  const dialog = page.getByRole("dialog", { name: "Display settings" });
  await trigger.click();
  await expect(dialog).toBeFocused();

  const appearance = dialog.getByRole("radiogroup", { name: "Colour theme" });
  const style = dialog.getByRole("radiogroup", { name: "Interface style" });
  const standard = style.getByRole("radio", { name: "Standard" });
  await standard.click();
  await expect(standard).toBeChecked();

  for (const group of [appearance, style]) {
    const layout = await group.evaluate((element) => {
      const row = element.getBoundingClientRect();
      const buttons = [...element.querySelectorAll('[role="radio"]')];
      const widths = buttons.map((button) => button.getBoundingClientRect().width);
      return {
        equalWidth: Math.max(...widths) - Math.min(...widths) < 1,
        fits: buttons.every((button) => {
          const bounds = button.getBoundingClientRect();
          const label = button.querySelector('span')?.getBoundingClientRect();
          return bounds.left >= row.left && bounds.right <= row.right &&
            label != null && label.left >= bounds.left && label.right <= bounds.right;
        }),
      };
    });
    expect(layout).toEqual({ equalWidth: true, fits: true });
  }

  await page.keyboard.down("ArrowLeft");
  try {
    await expect(style.getByRole("radio", { name: "Tactical" })).toBeChecked();
  } finally {
    await page.keyboard.up("ArrowLeft");
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("the local preview labels the heatmap's simulated quotes", async ({ page, request }) => {
  const response = await request.get("/api/markets/screener-quotes?symbols=AAPL,NVDA,MSFT");
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["x-wows-market-data"]).toBe("sample");

  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/");
  await expect(page.getByText("Local preview with sample data")).toBeVisible();
  const heatmap = page.getByRole("region", { name: "Stock market performance heatmap" });
  const notice = heatmap.getByText("Sample data for testing");
  await notice.scrollIntoViewIfNeeded();
  await expect(notice).toBeInViewport();
  await expect.poll(() => heatmap.evaluate((element) => element.scrollHeight <= element.clientHeight + 1)).toBe(true);
  await expect(heatmap.getByText("50 stocks", { exact: true })).toBeVisible();
  await heatmap.getByRole("button", { name: "Heatmap display options" }).click();
  const display = page.getByRole("dialog", { name: "Heatmap display options" });
  await display.getByLabel("Stocks", { exact: true }).selectOption("200");
  await display.getByLabel("Tile size").selectOption("equal");
  await page.keyboard.press("Escape");
  await heatmap.getByRole("textbox", { name: "Find a ticker" }).fill("AAPL");
  await heatmap.getByRole("button", { name: "Clear ticker search" }).click();
  await expect(heatmap.getByRole("textbox", { name: "Find a ticker" })).toHaveValue("");
});

test("the stock heatmap reports unavailable quotes and recovers on retry", async ({ page }) => {
  let unavailable = true;
  await page.route("**/api/markets/screener-quotes?*", (route) => {
    if (unavailable) return route.fulfill({ status: 503, json: { quotes: {} } });
    const symbols = new URL(route.request().url()).searchParams.get("symbols")!.split(",");
    return route.fulfill({ json: {
      quotes: Object.fromEntries(symbols.map((symbol) => [symbol, { price: 150, change: 3, changePercent: 2 }])),
    } });
  });
  await page.goto("/dashboard");
  await page.getByRole("heading", { name: "Stock Heatmap", exact: true }).scrollIntoViewIfNeeded();
  const heatmap = page.getByRole("region", { name: "Stock market performance heatmap" });
  await expect(heatmap.getByRole("status")).toHaveText("Some quotes are unavailable. Showing available data.");
  unavailable = false;
  await heatmap.getByRole("button", { name: "Retry heatmap quotes" }).click();
  await expect(heatmap.getByText("Some quotes are unavailable. Showing available data.")).toHaveCount(0);
  await expect(heatmap.getByRole("button", { name: "Retry heatmap quotes" })).toHaveCount(0);
});

test("stock search resumes the ticket after sign-in and retries a lost response once", async ({ page }) => {
  await page.addInitScript(() => {
    if (window.top === window) localStorage.setItem("portfolio_analytics_cache", '{"positions":{"OTHER_USER":{}}}');
  });
  await findInstrument(page, "AAPL", /\/stocks\/AAPL$/);
  const ticket = await requestTrade(page, "/stocks/AAPL?action=paper-trade", fixtureUsers.stock.email);
  await expect(ticket.getByLabel("Order symbol")).toHaveValue("AAPL");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("portfolio_analytics_cache"))).toBeNull();
  await expect(ticket.getByText(/Last available quote/)).toBeVisible();
  await ticket.getByLabel("Limit price").fill("100");
  await ticket.getByLabel("Order quantity").fill("2");
  let dropped = false;
  await page.route("**/stocks/AAPL", async (route) => {
    const request = route.request();
    if (!dropped && request.method() === "POST" && request.postData()?.includes("requestId")) {
      dropped = true;
      await route.fetch();
      await route.abort();
      return;
    }
    await route.continue();
  });
  await ticket.getByRole("button", { name: "Submit paper order" }).click();
  await page.getByRole("button", { name: "I Acknowledge & Trade" }).click();
  await expect(ticket.getByRole("button", { name: "Retry order confirmation" })).toBeVisible();
  await expect(ticket.getByLabel("Order quantity")).toBeDisabled();
  await expect(ticket.getByLabel("Limit price")).toBeDisabled();
  await expect(ticket.getByLabel("Order symbol")).toBeDisabled();
  await ticket.getByRole("button", { name: "Retry order confirmation" }).click();
  await expect(ticket).toHaveCount(0);
  await expect(page.getByText("Queued: Buy 2 AAPL")).toBeVisible();
  await page.getByRole("button", { name: "View orders" }).click();
  await expect(page).toHaveURL(/\/trade\?view=orders/);
  await expect(page.getByRole("tabpanel", { name: /Orders/ }).getByRole("row").filter({ hasText: "AAPL" })).toHaveCount(1);
  await page.getByRole("button", { name: /Account menu/ }).click();
  await Promise.all([
    page.waitForRequest((request) => request.isNavigationRequest() && new URL(request.url()).pathname === "/sign-in"),
    page.getByRole("menuitem", { name: "Sign out" }).click(),
  ]);
  await expect(page).toHaveURL("/sign-in");
  await page.goto("/trade?view=orders");
  await expect(page).toHaveURL((url) => url.pathname === "/sign-in" && url.searchParams.get("redirect") === "/trade?view=orders");
  await signIn(page, fixtureUsers.crypto.email);
  await expect(page.getByRole("tabpanel", { name: /^Orders/ })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: /Orders/ }).getByRole("row").filter({ hasText: "AAPL" })).toHaveCount(0);
});

test("crypto search retains the instrument and venue on the mobile ticket", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await findInstrument(page, "BTC", /\/crypto\/BTC-USD$/);
  await expect(page.getByRole("link", { name: "Set alert" })).toHaveAttribute("href", "/sign-in?redirect=%2Fcrypto%2FBTC-USD%3Faction%3Dalert");
  const ticket = await requestTrade(page, "/crypto/BTC-USD?action=paper-trade", fixtureUsers.crypto.email);
  await expect(ticket.getByLabel("Asset type")).toHaveValue("crypto");
  await expect(ticket.getByLabel("Order symbol")).toHaveValue("BTCUSDT");
  await ticket.getByLabel("Execution venue").selectOption("kraken");
  await expect(ticket.getByText(/Recent quote · Kraken · USDT/)).toBeVisible();
  await ticket.getByLabel("Limit price").fill("50000");
  await expect(ticket.getByText("Estimated cost")).toBeInViewport();
  await expect(ticket.getByRole("button", { name: "Submit paper order" })).toBeInViewport();
  await ticket.getByRole("button", { name: "Submit paper order" }).click();
  await page.getByRole("button", { name: "I Acknowledge & Trade" }).click();
  await expect(page.getByText(/Queued: Buy .* BTCUSDT/)).toBeVisible();
  await expect(ticket).toHaveCount(0);
});

test("macro refresh is a public view reload and the writer requires server authorization", async ({ page, request }) => {
  expect((await request.get("/api/macro/sync")).status()).toBe(405);
  const writer = await request.post("/api/macro/sync", {
    headers: { "Sec-Fetch-Site": "same-origin", Referer: "https://localhost:3418/economy" },
  });
  expect(writer.status()).toBe(503);
  expect(writer.headers()["cache-control"]).toBe("no-store");

  const writerCalls: string[] = [];
  page.on("request", (entry) => {
    if (new URL(entry.url()).pathname === "/api/macro/sync") writerCalls.push(entry.method());
  });
  await page.goto("/economy", { waitUntil: "domcontentloaded" });
  const refresh = page.getByRole("button", { name: "Refresh view" });
  const reload = page.waitForResponse((response) => new URL(response.url()).pathname === "/economy");
  await refresh.click();
  expect((await reload).ok()).toBe(true);
  await expect(refresh).toBeEnabled();
  expect(writerCalls).toEqual([]);
});

test("country aliases redirect and the stock directory filters the full catalog", async ({ page, request }) => {
  for (const [alias, canonical] of [["us", "usa"], ["jp", "jpn"]]) {
    const response = await request.get(`/economy/${alias}`, { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers().location).toBe(`/economy/${canonical}`);
  }
  expect((await request.get("/economy/xyz")).status()).toBe(404);
  await page.goto("/economy/usa");
  await expect(page.getByRole("heading", { name: "United States", exact: true })).toBeVisible();
  await expect(page.getByText(/Showing the reference snapshot/)).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/stocks");
  const directory = page.getByRole("region", { name: /Showing .* compan(?:y|ies)|No matching companies/ });
  await expect(page.getByRole("heading", { name: /Showing 1–36 of/ })).toBeVisible();
  await expect(directory.getByRole("list").first()).toHaveCSS("grid-template-columns", /^\S+ \S+ \S+$/);
  await directory.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Showing 37–72 of/ })).toBeVisible();
  const regions = directory.getByRole("group", { name: "Market region" });
  const exchange = directory.getByRole("combobox", { name: "Filter by exchange" });
  const stockPicker = directory.getByRole("combobox", { name: "Find a stock" });
  await exchange.selectOption("NASDAQ");
  await regions.getByRole("button", { name: "Europe", exact: true }).click();
  await expect(exchange).toHaveValue("");
  await expect(exchange.locator('option[value="LSE"]')).toHaveCount(1);
  await expect(exchange.locator('option[value="NASDAQ"]')).toHaveCount(0);
  await stockPicker.fill("AAPL");
  await expect(page.getByRole("heading", { name: "No matching companies" })).toBeVisible();
  await expect(stockPicker).toHaveAttribute("aria-expanded", "false");
  await regions.getByRole("button", { name: "North America", exact: true }).click();
  await stockPicker.focus();
  const suggestions = directory.getByRole("listbox", { name: "Matching stocks" });
  const appleOption = suggestions.getByRole("option", { name: /Apple.*AAPL.*Nasdaq/ });
  await expect(appleOption).toBeVisible();
  await stockPicker.press("ArrowDown");
  await expect(appleOption).toHaveAttribute("aria-selected", "true");
  await stockPicker.press("Escape");
  await expect(suggestions).toHaveCount(0);
  await expect(stockPicker).toBeFocused();
  const apple = directory.getByRole("link", { name: /Apple.*AAPL/ }).filter({ hasText: "Apple Inc." }).first();
  const badge = apple.locator("[data-logo-state]");
  await expect(badge).toHaveAttribute("data-logo-state", "loaded");
  expect(await badge.evaluate((element) => {
    const artwork = element.querySelector("img")?.parentElement;
    return element.clientWidth === element.clientHeight &&
      parseFloat(getComputedStyle(element).borderRadius) >= element.clientWidth / 2 &&
      !!artwork && getComputedStyle(artwork).overflow === "hidden" &&
      parseFloat(getComputedStyle(artwork).borderRadius) >= artwork.clientWidth / 2;
  })).toBe(true);

  await directory.getByRole("combobox", { name: "Filter by exchange" }).selectOption("NASDAQ");
  await directory.getByRole("combobox", { name: "Filter by sector" }).selectOption("technology");
  await directory.getByRole("button", { name: "Exchange", exact: true }).click();
  await expect(directory.getByRole("heading", { name: "Nasdaq", exact: true })).toBeVisible();
  await directory.getByRole("button", { name: "A–Z", exact: true }).click();
  await expect(directory.getByRole("heading", { name: "A", exact: true })).toBeVisible();

  await page.setViewportSize({ width: 320, height: 800 });
  await expect(apple).toBeVisible();
  await expect(directory.getByRole("list").first()).toHaveCSS("grid-template-columns", /^\S+$/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await stockPicker.focus();
  await stockPicker.press("ArrowDown");
  await stockPicker.press("Enter");
  await expect(page).toHaveURL(/\/stocks\/AAPL$/);
});

test("Schema retries an empty or reasoning-only reply without duplicating the question", async ({ page }) => {
  const login = await page.request.post("/api/auth/sign-in/email", {
    headers: { Origin: "https://localhost:3418" },
    data: { email: fixtureUsers.crypto.email, password: fixturePassword },
  });
  expect(login.ok()).toBe(true);
  await page.goto("/ai-analyst");

  const question = "Check whether an empty response can be retried.";
  const answer = "The complete fixture reply is visible.";
  const replies = ["", "   ", "[THOUGHT]Working on the answer[/THOUGHT]", answer];
  const conversations: unknown[] = [];
  await page.route("**/api/ai-analyst", (route) => {
    conversations.push(route.request().postDataJSON().messages);
    return route.fulfill({ status: 200, contentType: "text/plain;charset=utf-8", body: replies.shift() });
  });

  await page.getByRole("textbox", { name: "Ask Schema" }).fill(question);
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  const retry = page.getByRole("button", { name: "Try again", exact: true });
  for (let attempt = 0; attempt < 3; attempt++) {
    await expect(retry).toBeVisible();
    await retry.click();
  }

  const transcript = page.getByRole("log", { name: "Schema conversation" });
  await expect(transcript.getByText(answer, { exact: true })).toBeVisible();
  await expect(transcript.getByText(question, { exact: true })).toHaveCount(1);
  await expect(retry).toHaveCount(0);
  expect(conversations).toEqual(Array.from({ length: 4 }, () => [{ role: "user", content: question }]));
});

test("closing a portrait workstation tool returns to the same chart", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workstation?symbol=AAPL");
  const chart = page.locator('iframe[id^="tradingview_"]').first();
  await expect(chart).toBeVisible();
  const originalChart = await chart.getAttribute("id");
  const nav = page.getByRole("navigation", { name: "Mobile navigation" });
  const chartTab = nav.getByRole("button", { name: "Chart", exact: true });
  const dock = page.getByRole("region", { name: "Workstation Tools dock" });

  for (const [name, close] of [
    ["Watchlist", "Hide watchlist tools"],
    ["Portfolio", "Close portfolio"],
    ["Alerts", "Close Alert Panel"],
    ["News", "Close news"],
  ]) {
    await nav.getByRole("button", { name, exact: true }).click();
    await expect(dock).toBeVisible();
    await dock.getByRole("button", { name: close, exact: true }).click();
    await expect(chartTab).toHaveAttribute("aria-pressed", "true");
    await expect(dock).toBeHidden();
    await expect(chart).toBeVisible();
    await expect(chart).toHaveAttribute("id", originalChart!);
  }

  await page.keyboard.press("Alt+w");
  await expect(nav.getByRole("button", { name: "Watchlist", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Alt+w");
  await expect(chartTab).toHaveAttribute("aria-pressed", "true");
  await expect(chart).toBeVisible();
});

test("workstation loads only the calendar when it is the only visible macro panel", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/workstation");
  const response = page.waitForResponse((entry) => new URL(entry.url()).pathname === "/api/workstation/economy");
  await page.getByRole("button", { name: "Show Economic calendar", exact: true }).click();

  const calendar = await response;
  expect(new URL(calendar.url()).searchParams.get("sections")).toBe("calendar");
  expect(calendar.ok()).toBe(true);
  const data = await calendar.json();
  expect(data).toEqual({ calendar: expect.any(Array) });
  expect(data.calendar).toHaveLength(6);
  await expect(page.getByRole("heading", { name: "High-Impact Economic Calendar" })).toBeVisible();
});

test("workstation semantics stay valid after keyboard and pointer resizing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/workstation");
  const board = page.locator("#workspace-columns");
  await expect(board).toBeVisible();
  const separator = board.getByRole("separator").first();
  await expect(separator).toBeVisible();
  await expect(separator).toHaveAttribute("aria-orientation", "vertical");
  await expect(separator).toHaveAttribute("aria-valuenow", /^\d+(\.\d+)?$/);
  const startingSize = await separator.getAttribute("aria-valuenow");
  await separator.press("ArrowLeft");
  await expect(separator).not.toHaveAttribute("aria-valuenow", startingSize!);

  const keyboardSize = await separator.getAttribute("aria-valuenow");
  const handle = (await separator.boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 + 24, handle.y + handle.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(separator).not.toHaveAttribute("aria-valuenow", keyboardSize!);

  await expect(page.locator("[data-group][aria-orientation]")).toHaveCount(0);
  await expect(board.getByRole("tablist", { name: "Workspace panel tabs" }).first().getByRole("tab").first()).toBeVisible();
  const scan = await new AxeBuilder({ page }).include("#workspace-columns").withRules(["aria-allowed-attr", "aria-required-children"]).analyze();
  expect(scan.violations).toEqual([]);
});

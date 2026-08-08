/**
 * Guards the curated symbol directory.
 *
 * Every entry in `SYMBOL_DIRECTORY` becomes three things at once: a
 * pre-rendered `/stocks/[symbol]` page, a `<loc>` in sitemap.xml, and a card
 * on `/stocks`. A wrong ticker is therefore not a typo — it is a URL handed
 * to Google for a page that can only ever render empty, which is exactly what
 * `ZOOM`, `SQ` and `DIDI` were doing before this file existed.
 *
 * These tests can't reach the market data providers (a unit test that depends
 * on Yahoo being up is a test that fails on a plane), so they check the things
 * that are checkable offline: internal consistency, no duplicates, no entry
 * that the rest of the codebase silently disagrees with. Whether a ticker
 * still *trades* is verified by hand against Yahoo's chart endpoint when it's
 * added — see the note at the top of `lib/seo/symbol-universe.ts`.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  directoryBySector,
  directoryByExchange,
  EXCHANGES,
  exchangeBreakdown,
  exchangeMeta,
  isCuratedSymbol,
  regionBreakdown,
  SECTORS,
  SYMBOL_DIRECTORY,
  SYMBOL_UNIVERSE,
} from '../lib/seo/symbol-universe.ts';
import { CURATED_PAIRS, parsePairSlug } from '../lib/seo/compare-pairs.ts';
import { exchangeCodeFor, formatForTVWidgets } from '../lib/seo/symbol-format.ts';

describe('SYMBOL_DIRECTORY', () => {
  test('has no duplicate symbols', () => {
    const seen = new Set<string>();
    const duplicates: string[] = [];

    for (const { symbol } of SYMBOL_DIRECTORY) {
      if (seen.has(symbol)) duplicates.push(symbol);
      seen.add(symbol);
    }

    assert.deepEqual(duplicates, [], 'a duplicate would sitemap the same URL twice');
  });

  test('every entry has a non-empty name that is not just the ticker', () => {
    for (const { symbol, name } of SYMBOL_DIRECTORY) {
      assert.ok(name.trim().length > 0, `${symbol} has no company name`);
      assert.notEqual(
        name.trim().toUpperCase(),
        symbol,
        `${symbol}'s name is just its ticker — the name is the anchor text /stocks ` +
          'passes to the symbol page, and a ticker there passes nothing',
      );
    }
  });

  test('every entry sits in a declared sector', () => {
    const ids = new Set(SECTORS.map((s) => s.id));
    for (const { symbol, sector } of SYMBOL_DIRECTORY) {
      assert.ok(ids.has(sector), `${symbol} is in unknown sector "${sector}"`);
    }
  });

  test('every declared sector has at least one company', () => {
    const used = new Set(SYMBOL_DIRECTORY.map((e) => e.sector));
    for (const { id, label } of SECTORS) {
      assert.ok(used.has(id), `${label} has no companies — it would render an empty tile`);
    }
  });

  test('every symbol is a Yahoo-shaped ticker', () => {
    for (const { symbol } of SYMBOL_DIRECTORY) {
      // The optional `-B` is a share class in Yahoo's spelling (`BRK-B`).
      // Deliberately a single trailing letter rather than a free hyphen: it
      // admits the class suffix that Berkshire needs without admitting the
      // hyphen-separated pair forms (`BTC-USD`) that belong to `/compare`,
      // not to a company directory.
      assert.match(
        symbol,
        /^[A-Z0-9]{1,12}(-[A-Z])?(\.[A-Z]{1,2})?$/,
        `${symbol} is not a bare US ticker or an exchange-suffixed one`,
      );
    }
  });

  /**
   * The one that matters most. `entry.exchange` is what `/stocks` renders on
   * the card and groups by; `exchangeCodeFor(symbol)` is what the page itself
   * uses to pick session hours, the market-open badge, the exchange name in
   * the description, and the widget symbol. If those two ever disagree, the
   * directory says a stock is on one exchange while its own page trades it on
   * another — and nothing else in the app would notice.
   */
  test('the declared exchange matches what the symbol formatter derives', () => {
    for (const { symbol, exchange } of SYMBOL_DIRECTORY) {
      // Only the suffixed symbols. `exchangeCodeFor` derives the venue from
      // the suffix, so for a bare US ticker it has nothing to read and
      // returns its documented 'NASDAQ' fallback — it cannot tell AAPL from
      // JPM, and asserting it could would be testing the fallback, not the
      // data. The NYSE/Nasdaq split on US entries comes from Yahoo's
      // `fullExchangeName` at verification time instead.
      if (!symbol.includes('.')) continue;

      assert.equal(
        exchangeCodeFor(symbol),
        exchange,
        `${symbol} is declared as ${exchange} but formatForTVWidgets makes it ` +
          `"${formatForTVWidgets(symbol)}"`,
      );
    }
  });

  test('US entries are declared NYSE or Nasdaq and carry no suffix', () => {
    for (const { symbol, exchange } of SYMBOL_DIRECTORY) {
      const isUs = exchange === 'NYSE' || exchange === 'NASDAQ';
      assert.equal(
        isUs,
        !symbol.includes('.'),
        `${symbol} is declared ${exchange}, which disagrees with its symbol shape`,
      );
    }
  });

  test('every declared exchange is one the directory knows how to display', () => {
    for (const { symbol, exchange } of SYMBOL_DIRECTORY) {
      assert.ok(exchangeMeta(exchange), `${symbol} sits on unlisted exchange "${exchange}"`);
    }
  });

  test('two-letter London TIDMs regain the trailing dot TradingView wants', () => {
    // Sibling of the Hong Kong case below, and found the same way: Yahoo
    // prices `BP.L` perfectly well while `LSE:BP` returns nothing from
    // TradingView's symbol search, because London pads a two-letter TIDM to
    // three characters with a dot. Longer codes must NOT be padded.
    assert.equal(formatForTVWidgets('BP.L'), 'LSE:BP.');
    assert.equal(formatForTVWidgets('RR.L'), 'LSE:RR.');
    assert.equal(formatForTVWidgets('VOD.L'), 'LSE:VOD');
    assert.equal(formatForTVWidgets('LSEG.L'), 'LSE:LSEG');

    for (const { symbol } of SYMBOL_DIRECTORY.filter((e) => e.exchange === 'LSE')) {
      const tidm = formatForTVWidgets(symbol).split(':')[1];
      assert.ok(tidm.length >= 3, `${symbol} makes a ${tidm.length}-character TIDM "${tidm}"`);
    }
  });

  test('US share classes swap Yahoo hyphen for TradingView dot', () => {
    assert.equal(formatForTVWidgets('BRK-B'), 'BRK.B');
    // The rewrite is anchored to a trailing single letter, so an ordinary
    // ticker is untouched and a suffixed international symbol never reaches it.
    assert.equal(formatForTVWidgets('AAPL'), 'AAPL');
    assert.equal(formatForTVWidgets('MAERSK-B.CO'), 'CPH:MAERSK-B');
  });

  test('Hong Kong symbols keep Yahoo padding and lose it for TradingView', () => {
    // The bug this whole verification pass exists to have caught: Yahoo wants
    // `0700.HK`, TradingView wants `HKEX:700`, and a directory entry has to
    // carry the Yahoo form because that is what the URL and the quote use.
    const hk = SYMBOL_DIRECTORY.filter((e) => e.exchange === 'HKEX');
    assert.ok(hk.length > 0, 'no HK listings to check');
    for (const { symbol } of hk) {
      assert.match(symbol, /^\d{4,5}\.HK$/, `${symbol} is not a Yahoo-form HK code`);
      assert.doesNotMatch(
        formatForTVWidgets(symbol),
        /:0/,
        `${symbol} still produces a zero-padded TradingView symbol`,
      );
    }
  });
});

describe('SYMBOL_UNIVERSE', () => {
  test('is the directory, ticker-only and sorted', () => {
    assert.equal(SYMBOL_UNIVERSE.length, SYMBOL_DIRECTORY.length);
    assert.deepEqual(SYMBOL_UNIVERSE, [...SYMBOL_UNIVERSE].sort((a, b) => a.localeCompare(b)));
  });

  test('isCuratedSymbol accepts the universe case-insensitively and rejects the rest', () => {
    assert.ok(isCuratedSymbol('AAPL'));
    assert.ok(isCuratedSymbol('aapl'), '/stocks/aapl must not be treated as uncurated');
    assert.ok(!isCuratedSymbol('NOTATICKER'));
    // The three that were in this list while pointing at delisted or renamed
    // securities. Named explicitly so re-adding one fails here.
    for (const dead of ['ZOOM', 'SQ', 'DIDI']) {
      assert.ok(!isCuratedSymbol(dead), `${dead} no longer trades and must stay out`);
    }
  });
});

describe('directoryBySector', () => {
  test('covers every company exactly once', () => {
    const flat = directoryBySector().flatMap((g) => g.entries.map((e) => e.symbol));
    assert.equal(flat.length, SYMBOL_DIRECTORY.length);
    assert.equal(new Set(flat).size, SYMBOL_DIRECTORY.length);
  });

  test('runs largest sector first', () => {
    const counts = directoryBySector().map((g) => g.entries.length);
    assert.deepEqual(counts, [...counts].sort((a, b) => b - a));
  });

  test('sorts companies by name within a sector', () => {
    for (const { sector, entries } of directoryBySector()) {
      const names = entries.map((e) => e.name);
      assert.deepEqual(
        names,
        [...names].sort((a, b) => a.localeCompare(b)),
        `${sector.label} is not alphabetised`,
      );
    }
  });
});

describe('directoryByExchange', () => {
  test('covers every company exactly once', () => {
    const flat = directoryByExchange().flatMap((g) => g.entries.map((e) => e.symbol));
    assert.equal(flat.length, SYMBOL_DIRECTORY.length);
    assert.equal(new Set(flat).size, SYMBOL_DIRECTORY.length);
  });

  test('counts agree with exchangeBreakdown', () => {
    const counts = exchangeBreakdown();
    for (const { exchange, entries } of directoryByExchange()) {
      assert.equal(counts[exchange.code], entries.length, `${exchange.label} count disagrees`);
    }
    assert.equal(
      Object.values(counts).reduce((a, b) => a + b, 0),
      SYMBOL_DIRECTORY.length,
    );
  });

  test('spans more than one country', () => {
    // The claim `/stocks` makes in its copy. If the directory ever collapses
    // back to US-only, the page's headline stops being true and this fails
    // rather than quietly overstating coverage.
    const countries = new Set(directoryByExchange().map((g) => g.exchange.country));
    assert.ok(countries.size > 1, `only covers ${[...countries].join(', ')}`);
  });
});

describe('regionBreakdown', () => {
  test('accounts for every company and every venue in use', () => {
    const regions = regionBreakdown();
    assert.equal(
      regions.reduce((n, r) => n + r.companies, 0),
      SYMBOL_DIRECTORY.length,
    );
    assert.equal(
      regions.reduce((n, r) => n + r.venues, 0),
      EXCHANGES.length,
    );
  });

  test('every region has companies in it', () => {
    for (const { region, companies } of regionBreakdown()) {
      assert.ok(companies > 0, `${region} is declared but empty`);
    }
  });
});

describe('CURATED_PAIRS', () => {
  test('only pairs symbols that are in the curated universe', () => {
    // A curated pair page is pre-rendered and sitemapped like a symbol page.
    // Pairing against a ticker that isn't curated ships a comparison one half
    // of which has no page to link to — and, when the ticker is dead, no data
    // at all. `PYPL vs SQ` was exactly that.
    for (const slug of CURATED_PAIRS) {
      const symbols = parsePairSlug(slug);
      assert.ok(symbols, `${slug} is not a parseable pair slug`);
      for (const symbol of symbols) {
        assert.ok(
          isCuratedSymbol(symbol),
          `curated pair ${slug} references ${symbol}, which is not in SYMBOL_DIRECTORY`,
        );
      }
    }
  });
});

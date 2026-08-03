/**
 * CSV quoting is the sort of thing that looks obviously right and is wrong for
 * one input in ten thousand — a note containing a quote, a note containing a
 * newline, a symbol that happens to be empty. These pin the rules so the export
 * can be trusted to round-trip through a spreadsheet.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { csvField, toCsv, UTF8_BOM } from '../lib/csv.ts';

describe('csvField', () => {
  test('leaves plain values alone', () => {
    assert.equal(csvField('AAPL'), 'AAPL');
    assert.equal(csvField(42), '42');
    assert.equal(csvField(-13.5), '-13.5');
    assert.equal(csvField(0), '0');
    assert.equal(csvField(false), 'false');
  });

  test('null and undefined are empty, not the words "null" and "undefined"', () => {
    assert.equal(csvField(null), '');
    assert.equal(csvField(undefined), '');
  });

  test('quotes a field containing a comma', () => {
    assert.equal(csvField('Bought the dip, sold the rip'), '"Bought the dip, sold the rip"');
  });

  test('doubles embedded quotes', () => {
    assert.equal(csvField('He said "buy"'), '"He said ""buy"""');
  });

  test('quotes a field containing newlines, either convention', () => {
    assert.equal(csvField('line one\nline two'), '"line one\nline two"');
    assert.equal(csvField('line one\r\nline two'), '"line one\r\nline two"');
  });

  test('quotes surrounding whitespace so trimming parsers cannot eat it', () => {
    assert.equal(csvField('  padded  '), '"  padded  "');
    assert.equal(csvField('inner space'), 'inner space');
  });

  test('a comma and a quote together — the case the export exists to survive', () => {
    assert.equal(csvField('Thesis: "breakout", stop at 100'), '"Thesis: ""breakout"", stop at 100"');
  });
});

describe('toCsv', () => {
  test('writes a header row and CRLF line endings', () => {
    const csv = toCsv(['Symbol', 'Qty'], [['AAPL', 10], ['MSFT', 5]]);
    assert.equal(csv, 'Symbol,Qty\r\nAAPL,10\r\nMSFT,5\r\n');
  });

  test('a header-only export is still a valid document', () => {
    assert.equal(toCsv(['Symbol'], []), 'Symbol\r\n');
  });

  test('an embedded newline does not become a row break', () => {
    const csv = toCsv(['Symbol', 'Note'], [['AAPL', 'one\ntwo']]);
    // Four physical lines, but only two records — the note's newline is inside
    // quotes, which is exactly what a parser needs to see.
    assert.equal(csv, 'Symbol,Note\r\nAAPL,"one\ntwo"\r\n');
    assert.equal(csv.split('\r\n').length - 1, 2);
  });

  test('short rows are written as-is rather than padded', () => {
    assert.equal(toCsv(['a', 'b', 'c'], [[1, 2]]), 'a,b,c\r\n1,2\r\n');
  });
});

describe('UTF8_BOM', () => {
  test('is the byte-order mark and nothing else', () => {
    assert.equal(UTF8_BOM, '﻿');
    assert.equal(UTF8_BOM.length, 1);
    // The three bytes Excel looks for.
    assert.deepEqual([...Buffer.from(UTF8_BOM, 'utf8')], [0xef, 0xbb, 0xbf]);
  });
});

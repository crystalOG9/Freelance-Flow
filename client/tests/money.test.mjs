import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { dollarsToMinor, percentToBps } from '../src/utils/money.js';
import { getStatusMeta } from '../src/components/invoices/invoiceStatus.js';

describe('Frontend Financial Parsing & Invoice Status Helpers', () => {
  test('dollarsToMinor parses valid non-negative decimals strictly without float rounding bugs', () => {
    assert.equal(dollarsToMinor('0'), 0);
    assert.equal(dollarsToMinor('50'), 5000);
    assert.equal(dollarsToMinor('50.5'), 5050);
    assert.equal(dollarsToMinor('19.99'), 1999);
    assert.equal(dollarsToMinor(' 125.40 '), 12540);
  });

  test('dollarsToMinor rejects malformed, negative, or >2-decimal strings', () => {
    assert.equal(dollarsToMinor(''), null);
    assert.equal(dollarsToMinor('50abc'), null);
    assert.equal(dollarsToMinor('-10.00'), null);
    assert.equal(dollarsToMinor('12.345'), null);
    assert.equal(dollarsToMinor(null), null);
  });

  test('percentToBps maps 0-100 percentages to exact basis points', () => {
    assert.equal(percentToBps('0'), 0);
    assert.equal(percentToBps('8.25'), 825);
    assert.equal(percentToBps('100'), 10000);
    assert.equal(percentToBps('100.01'), null);
    assert.equal(percentToBps('-5'), null);
    assert.equal(percentToBps('10%'), null);
  });

  test('getStatusMeta returns accurate display labels', () => {
    assert.equal(getStatusMeta('PAID').label, 'Paid');
    assert.equal(getStatusMeta('PARTIAL').label, 'Partially Paid');
    assert.equal(getStatusMeta('VOID').label, 'Void');
    assert.equal(getStatusMeta('ISSUED').label, 'Unpaid');
  });
});

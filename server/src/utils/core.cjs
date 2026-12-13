function lineAmountMinor(seconds, rate) {
  if (!Number.isSafeInteger(seconds) || seconds < 0 || !Number.isSafeInteger(rate) || rate < 0) {
    throw Error('Nonnegative integer inputs required');
  }
  const result = (BigInt(seconds) * BigInt(rate) + 1800n) / 3600n;
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw Error('Amount too large');
  }
  return Number(result);
}

/**
 * Computes invoice financial breakdown strictly in integer minor units using BigInt.
 * Tax is applied after discount in basis points (e.g., 1000 bps = 10.00%) with half-up rounding.
 */
function calculateInvoiceTotals({ subtotalMinor, discountMinor = 0, taxRateBps = 0 }) {
  if (!Number.isSafeInteger(subtotalMinor) || subtotalMinor < 0) {
    throw Error('subtotalMinor must be a non-negative integer');
  }
  if (!Number.isSafeInteger(discountMinor) || discountMinor < 0 || discountMinor > subtotalMinor) {
    throw Error('discountMinor must be a non-negative integer not exceeding subtotalMinor');
  }
  if (!Number.isSafeInteger(taxRateBps) || taxRateBps < 0 || taxRateBps > 10000) {
    throw Error('taxRateBps must be an integer between 0 and 10000');
  }

  const taxableMinor = subtotalMinor - discountMinor;
  const taxBig = (BigInt(taxableMinor) * BigInt(taxRateBps) + 5000n) / 10000n;
  const totalBig = BigInt(taxableMinor) + taxBig;

  if (totalBig > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw Error('Invoice total exceeds safe integer bounds');
  }

  return {
    subtotalMinor,
    discountMinor,
    taxRateBps,
    taxAmountMinor: Number(taxBig),
    totalAmountMinor: Number(totalBig)
  };
}

module.exports = { lineAmountMinor, calculateInvoiceTotals };

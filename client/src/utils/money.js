/**
 * Strictly converts a non-negative decimal money string (up to 2 decimal places)
 * into integer minor units (cents) without intermediate float rounding errors.
 * Returns null if invalid.
 */
export function dollarsToMinor(input) {
  if (input === null || input === undefined) return null;
  const trimmed = String(input).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const [whole, frac = ''] = trimmed.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents < 0) return null;
  return cents;
}

/**
 * Strictly converts a percentage string (0 - 100, up to 2 decimal places)
 * into basis points (0 - 10000). Returns null if invalid.
 */
export function percentToBps(input) {
  if (input === null || input === undefined) return null;
  const trimmed = String(input).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const [whole, frac = ''] = trimmed.split('.');
  const bps = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10000) return null;
  return bps;
}

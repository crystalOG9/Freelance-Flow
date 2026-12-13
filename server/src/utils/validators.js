function parseRequiredString(value, fieldName, maxLen = 200) {
  if (typeof value !== 'string') {
    return { error: `${fieldName} must be a non-empty string` };
  }
  const trimmed = value.trim().slice(0, maxLen);
  if (!trimmed) {
    return { error: `${fieldName} cannot be empty` };
  }
  return { value: trimmed };
}

function parseOptionalString(value, fieldName, maxLen = 500) {
  if (value === undefined || value === null) {
    return { value: undefined };
  }
  if (typeof value !== 'string') {
    return { error: `${fieldName} must be a string` };
  }
  return { value: value.trim().slice(0, maxLen) };
}

function parseCurrencyCode(value, fallback = 'USD') {
  if (value === undefined || value === null || value === '') {
    return { value: fallback };
  }
  if (typeof value !== 'string') {
    return { error: 'currency must be a 3-letter ISO currency code' };
  }
  const normalized = value.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalized)) {
    return { error: 'currency must be a 3-letter ISO currency code (e.g. USD)' };
  }
  return { value: normalized };
}

function parsePagination(query, defaultLimit = 200, maxLimit = 500) {
  const rawLimit = query?.limit !== undefined ? Number.parseInt(String(query.limit), 10) : defaultLimit;
  const rawOffset = query?.offset !== undefined ? Number.parseInt(String(query.offset), 10) : 0;
  const limit = Number.isSafeInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, maxLimit) : defaultLimit;
  const offset = Number.isSafeInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  return { limit, offset };
}

function validationError(res, message) {
  return res.status(400).json({
    success: false,
    error: { code: 'VALIDATION_ERROR', message }
  });
}

module.exports = {
  parseRequiredString,
  parseOptionalString,
  parseCurrencyCode,
  parsePagination,
  validationError
};

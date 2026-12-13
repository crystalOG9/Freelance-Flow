const API_BASE = '/api';

let unauthorizedHandler = null;

export function registerUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
  return () => {
    if (unauthorizedHandler === handler) {
      unauthorizedHandler = null;
    }
  };
}

export function getAuthToken() {
  return localStorage.getItem('freelanceflow_token');
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem('freelanceflow_token', token);
  } else {
    localStorage.removeItem('freelanceflow_token');
  }
}

export async function apiRequest(endpoint, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (
      response.status === 401 &&
      token &&
      !endpoint.startsWith('/auth/login') &&
      !endpoint.startsWith('/auth/register') &&
      !endpoint.startsWith('/auth/workspace')
    ) {
      unauthorizedHandler?.();
    }
    const error = new Error(data.error?.message || 'Request failed');
    error.code = data.error?.code || 'UNKNOWN_ERROR';
    error.status = response.status;
    error.details = data.error?.details;
    throw error;
  }

  return data.data;
}

export async function downloadProtectedPdf(endpoint, filename) {
  const token = getAuthToken();
  if (!token) {
    const err = new Error('Please sign in again to download PDF invoices.');
    err.code = 'UNAUTHORIZED';
    err.status = 401;
    throw err;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    if (response.status === 401) {
      unauthorizedHandler?.();
    }
    const err = new Error(errPayload?.error?.message || 'Failed to generate invoice PDF.');
    err.code = errPayload?.error?.code || 'PDF_ERROR';
    err.status = response.status;
    throw err;
  }

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
}

// Format minor units (cents) to currency display ($50.00)
export function formatCurrency(cents, currency = 'USD') {
  if (cents === null || cents === undefined) return '$0.00';
  const safeCurrency = /^[A-Z]{3}$/.test(String(currency || '')) ? currency : 'USD';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: safeCurrency
    }).format(cents / 100);
  } catch {
    return `$${(Number(cents || 0) / 100).toFixed(2)}`;
  }
}

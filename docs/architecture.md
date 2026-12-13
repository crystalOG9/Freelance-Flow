# FreelanceFlow — System Architecture & Engineering Reference

This document describes the architecture, database relationships, core algorithms, and security model of **FreelanceFlow**, a full-stack B2B SaaS application built for freelancers to manage clients, projects, tasks, live stopwatch sessions, and transactional PDF invoices.

---

## 1. High-Level System Architecture

FreelanceFlow runs as a single-origin Node.js / Express application serving both RESTful JSON endpoints (`/api/*`) and the compiled React 19 Single Page Application (`client/dist`):

```
┌───────────────────────────────────────────────────────────────────────────────┐
│                         CLIENT APPLICATION (React 19)                         │
│     Vite 8 · Tailwind CSS v4 · Recharts 3.11 · Motion · Lucide · Cloud UI     │
│     • Persistent Header Stopwatch (localStorage + server sync)                │
│     • 2-Step Invoice Creation Wizard · PRO Animated Ring · Light/Dark Mode    │
└───────────────────────────────────────┬───────────────────────────────────────┘
                                        │ HTTP/JSON & Binary PDF Stream
                                        ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                          EXPRESS 4.21 REST SERVER                             │
│    Security Headers · CORS · Sliding-Window Rate Limiters · JWT Auth Guard    │
│    Route Modules (auth, clients, projects, tasks, time-logs, invoices, demo)  │
└───────────────────┬───────────────────────────────────────┬───────────────────┘
                    │                                       │
                    ▼                                       ▼
┌───────────────────────────────────────┐ ┌─────────────────────────────────────┐
│     SQLite (node:sqlite WAL Mode)     │ │      PDFKit 0.21 + core.cjs         │
│  8 Normalized Tables · 12 Indexes     │ │  BigInt Minor-Unit Financial Math   │
│  FK Enforcement · BEGIN IMMEDIATE Tx  │ │  Sanitized Binary application/pdf   │
└───────────────────────────────────────┘ └─────────────────────────────────────┘
```

---

## 2. Design System (`Cloud × Graphite × Coral`)

- **Light Surface Tokens (`:root`)**: Cloud canvas (`#F4F5F7`), crisp white cards (`#FFFFFF`), Graphite ink (`#292D35`), Coral brand accents (`#FF786B` / `#E05547`), semantic Emerald (`#15803D`), Amber (`#B45309`), and Ruby (`#DC2626`).
- **Dark Surface Tokens (`[data-theme="dark"]`)**: Persisted across reloads via `localStorage` with theme-aware tokens including `--ff-pro-avatar-bg`, `--ff-pro-avatar-fg`, and the subtle conic Coral avatar ring (`.ff-pro-avatar-ring`, respecting `prefers-reduced-motion`).
- **Hallmark Canvas Components**: `ContourFlow.jsx` background topology, `RisographSheet.jsx` artisan-textured stationery canvas, and `LaunchLoader.jsx` bespoke SVG intro motion.

---

## 3. Core Logic Explanations (Persevex Requirements)

### 3.1 Dual-State Persistent Stopwatch (`Stopwatch.jsx` + `timelogs.routes.js`)

How the stopwatch survives route changes and full page reloads without clock drift or client manipulation:

1. **Mounting in Persistent Header**: `<Stopwatch />` is rendered inside `Navbar.jsx` outside `<Routes>`, so navigating across `/dashboard`, `/clients`, `/projects`, `/tasks`, `/time-tracking`, and `/invoices` never unmounts or resets the active timer.
2. **Authoritative Server Start & Local Cache**:
   - Clicking **Start** sends `POST /api/time-logs/start` with `projectId`.
   - The server writes a row in `time_logs` with `ended_at = NULL`, server-generated UTC `started_at`, and the client's current `hourly_rate_minor` **snapshotted** at start time. Starting a second timer returns HTTP `409 ACTIVE_TIMER_EXISTS`.
   - The frontend mirrors `{ id, projectId, startedAt }` in `localStorage` under `freelanceflow_timer` for instant display and reconciles with `GET /api/time-logs/active` on mount/refresh so the timer remains synced across browser tabs and full refreshes.
3. **Authoritative Stop Calculation**:
   - Clicking **Stop** sends `POST /api/time-logs/stop`.
   - The backend calculates elapsed duration directly from server timestamps: `duration_seconds = Math.max(1, Math.round((endMs - startMs) / 1000))`, preventing client-side clock tampering, and dispatches a `ff:time-logs-changed` custom event to refresh open project/time tables immediately.

### 3.2 Zero-Float BigInt Minor-Unit Arithmetic (`server/src/utils/core.cjs` & `client/src/utils/money.js`)

To eliminate IEEE-754 floating-point drift (e.g., `0.1 + 0.2 !== 0.3`), all hourly rates, project budgets, discounts, taxes, and invoice amounts are stored as integer minor units (USD cents):

```js
// Line item billing (seconds * centsPerHour / 3600) with half-up integer rounding
const lineAmountMinor = (seconds, rateMinor) =>
  Number((BigInt(seconds) * BigInt(rateMinor) + 1800n) / 3600n);

// Discount & basis-point tax (1000 bps = 10.00%) with half-up integer rounding
const taxAmountMinor =
  Number((BigInt(subtotalMinor - discountMinor) * BigInt(taxRateBps) + 5000n) / 10000n);
```

### 3.3 Atomic Invoicing & Double-Billing Protection (`invoices.routes.js`)

When `POST /api/invoices/generate` runs:
1. Optional `Idempotency-Key` header is checked first against `(owner_id, idempotency_key)` to safely replay interrupted retries without duplicating invoices.
2. A SQLite `BEGIN IMMEDIATE` write transaction locks the database cleanly before verifying that every requested `time_log` belongs to `req.user.id`, matches `clientId` and optional `startDate`/`endDate`, has `ended_at IS NOT NULL`, and still has `invoice_id IS NULL`.
3. The server inserts the immutable `invoices` snapshot, `invoice_items` rows, and initial `invoice_audit_logs` record, then executes `UPDATE time_logs SET invoice_id = ? WHERE id = ? AND owner_id = ? AND invoice_id IS NULL`. Concurrent racing requests receive HTTP `409 LOG_ALREADY_BILLED`, and any mid-transaction failure rolls back completely.

---

## 4. Multi-Tenancy, Tier Limits & Security Hardening

- **Row-Level Tenant Isolation**: Every query in `clients`, `projects`, `tasks`, `time_logs`, `invoices`, `invoice_audit_logs`, and `dashboard` filters strictly by `owner_id = req.user.id`. Cross-tenant resource access returns `404 NOT_FOUND` or `403`.
- **Live Plan Re-Verification (`requireAuth`)**: On every authenticated request, middleware fetches the live `plan` column (`FREE` | `PRO`) from SQLite rather than trusting stale JWT claims alone, so plan changes take effect immediately.
- **Transactional Free Tier Cap**: `POST /api/clients` executes `BEGIN IMMEDIATE` and blocks creating a 3rd client when `plan === 'FREE'` (`403 TIER_LIMIT_REACHED`).
- **Pro PDF Gate & Input Sanitization**: `GET /api/invoices/:id/pdf` verifies `req.user.plan === 'PRO'` (`403 PRO_REQUIRED` otherwise) and strips control characters (`sanitizePdfText`) before streaming PDFKit binary output.
- **Hardened Middleware (`app.js`)**: Disables `x-powered-by`, sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, sliding-window rate limits (`api`, `auth`, `demo`, `pdf`), and strict string/integer payload validators.

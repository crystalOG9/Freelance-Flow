# FreelanceFlow — Client CRM, Time Tracking & PDF Invoicing SaaS

[![GitHub Repo](https://img.shields.io/badge/GitHub-crystalOG9%2FFreelance--Flow-181717?style=for-the-badge&logo=github)](https://github.com/crystalOG9/Freelance-Flow)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B%20node%3Asqlite-339933?style=flat-square&logo=node.js)](package.json)
[![React](https://img.shields.io/badge/React-19%20%C2%B7%20Vite%208-292D35?style=flat-square&logo=react)](client/package.json)
[![Tests](https://img.shields.io/badge/tests-48%20passing-brightgreen?style=flat-square)](server/tests)
[![Security](https://img.shields.io/badge/multi--tenant-isolated%20%26%20hardened-E05547?style=flat-square)](server/src/middleware/auth.js)

FreelanceFlow is a full-stack B2B SaaS application built for independent freelancers and creative studios to manage **clients, projects, tasks, live stopwatch hours, and transactional PDF invoices** in a unified **Cloud (`#F4F5F7`) · Graphite (`#292D35`) · Coral (`#FF786B`)** workspace with full Light & Dark mode support.

---

## Key Capabilities & Persevex Alignment

1. **Client & Project CRM (Phase 1)**
   - Enforces the relational hierarchy **User -> Client -> Project -> Tasks / Time Logs -> Invoice**.
   - Stores hourly rates and budgets strictly in integer minor units (`USD` cents + multi-currency formatting `USD`, `EUR`, `GBP`, `CAD`, `AUD`, `INR`), preserving historical rates snapshotted on past time logs and invoices.
   - Dashboard surfaces **Active Projects**, **Pending Invoices**, **Upcoming Deadlines** (with inline completion toggle), **Logged Hours**, **Recent Activity**, Recharts analytics, and a one-click **"Load Sample Data"** button (`POST /api/demo/seed`) for empty accounts.

2. **Persistent Dual-State Time Tracking Engine (Phase 2)**
   - **Why the Timer Survives Page Transitions & Refreshes**: `<Stopwatch />` mounts inside the persistent `Navbar.jsx` shell outside route transitions, stores `{ id, projectId, startedAt }` in `localStorage` (`freelanceflow_timer`) for immediate UI recovery, and reconciles with `GET /api/time-logs/active`. The server writes authoritative ISO UTC `started_at` / `ended_at` values in SQLite, computes exact elapsed `duration_seconds` on stop to prevent client clock tampering, and blocks overlapping timers (`409 ACTIVE_TIMER_EXISTS`).
   - Supports validated manual entries (`POST /api/time-logs/manual`) and computes real-time project budget burn rates (`budgetConsumedMinor` & `burnRatePercentage`).

3. **Financial Invoicing, Atomic Double-Billing Lock & PDFKit Export (Phase 3)**
   - **2-Step Creation Wizard**: Choose client -> optional `Start / End Date` range -> review eligible unbilled hours -> configure Due Date, Discount (`$`), Tax (`%`), Business Name, Payment Instructions, and Notes.
   - **Deterministic BigInt Minor-Unit Math ([`core.cjs`](./server/src/utils/core.cjs))**:
     - Line amount: `((BigInt(seconds) * BigInt(rateMinor)) + 1800n) / 3600n`
     - Post-discount tax: `((BigInt(subtotalMinor - discountMinor) * BigInt(taxRateBps)) + 5000n) / 10000n`
   - **Atomic Locking Transaction**: `POST /api/invoices/generate` executes inside `BEGIN IMMEDIATE` to create immutable `invoices` + `invoice_items` snapshots, insert an `invoice_audit_logs` record, and lock `time_logs.invoice_id` so concurrent retries fail safely with `409 LOG_ALREADY_BILLED`. `Idempotency-Key` replay safety is supported out of the box.
   - **Server-Side PDFKit Engine ([`invoicePdf.service.js`](./server/src/services/invoicePdf.service.js))**: Streams binary `application/pdf` invoices styled in Cloud, Graphite, and Coral (paired with [`invoice.template.html`](./server/src/templates/invoice.template.html)), while Recharts [`RevenueChart.jsx`](./client/src/components/RevenueChart.jsx) plots **Monthly Revenue vs. Paid & Outstanding**.

4. **Multi-Tenancy, Security & Tier Limits (Phase 4)**
   - Every database query scopes strictly to `owner_id = req.user.id` with live SQLite plan re-checks inside `requireAuth`.
   - **Free Plan**: Enforces max 2 clients transactionally (`403 TIER_LIMIT_REACHED`) and restricts PDF exports (`403 PRO_REQUIRED`).
   - **Pro Plan**: Unlocks unlimited clients, PDF invoice streaming, and displays an animated conic Coral ring around the top-right PRO navbar avatar.
   - Protected by hardened security headers, sliding-window rate limits (`auth`, `api`, `demo`, `pdf`), strict payload validation, and PDF text control-character sanitization.

---

## Documentation & Architecture

- **[System Architecture & Logic Explanations](./docs/architecture.md)** — Stopwatch persistence mechanics, BigInt financial formulas, and security topology.
- **[Local Setup & Deployment Guide](./docs/setup-guide.md)** — Environment setup, auto-seeding, Render/Docker deployment, and verification steps.
- **[Complete REST API Reference](./docs/api-documentation.md)** — Endpoint signatures, tier gates, and error envelope reference.
- **[Database Schema ER Diagram](./docs/database-schema.png)** — Full 8-table SQLite entity-relationship diagram.

---

## Database Schema Diagram

![FreelanceFlow Database Schema ER Diagram](./docs/database-schema.png)

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, Recharts 3.11, Motion, Lucide Icons (`ContourFlow`, `RisographSheet`, `LaunchLoader`) |
| **Backend** | Node.js 22+, Express 4.21, PDFKit 0.21 (`invoicePdf.service.js`) |
| **Database** | Built-in `node:sqlite` (`DatabaseSync` with WAL mode, `PRAGMA foreign_keys = ON`, 8 tables, 12 indexes) |
| **Security & Auth** | `bcryptjs`, `jsonwebtoken`, live SQLite tier check, sliding-window rate limiter, `BigInt` math |
| **Testing & QA** | `node:test` API & security suite (`37` server + `1` core + `10` client = `48` tests) + `oxlint` (`0` warnings/errors) |

---

## Quick Start & Verification

```bash
# Install backend and frontend dependencies
npm run install:all

# Seed Pro (pro@freelanceflow.app) & Free (free@freelanceflow.app) evaluator accounts (password: Freelance@123)
npm run seed

# Build frontend & launch full-stack server on http://localhost:5000
npm run build
npm start
```

### Verification Suite

```bash
# 1. Run backend API, transaction rollback, PDF & security tests (37 tests) + client tests (10 tests)
npm test

# 2. Run frontend linter (oxlint across all client files)
npm run lint

# 3. Verify starter arithmetic & seed template (1 test)
cd freelanceflow-project-management-tool && node --test test.cjs && node validate-seed.cjs
```

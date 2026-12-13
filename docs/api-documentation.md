# FreelanceFlow — REST API Specification

- **Base URL**: `/api` (`http://localhost:5000/api` locally)
- **Authentication**: `Authorization: Bearer <jwt_token>` for all protected endpoints
- **Standard Envelope**:
  - Success: `{ "success": true, "data": ... }`
  - Error: `{ "success": false, "error": { "code": "...", "message": "..." } }`

---

## 1. Health & Evaluator Workspace (`/api/health`, `/api/auth`, `/api/demo`)

| Method | Endpoint | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{ status: 'ok', service: 'FreelanceFlow API', timestamp }` |
| `POST` | `/api/auth/register` | Public | Registers new user (`email`, `password` min 6 chars, `displayName`) on `FREE` plan (`409 EMAIL_EXISTS`) |
| `POST` | `/api/auth/login` | Public | Rate-limited (`60/15m`); returns `{ user, token }` (`401 INVALID_CREDENTIALS`) |
| `GET` | `/api/auth/me` | JWT | Fetches live user metadata & plan from SQLite |
| `POST` | `/api/auth/toggle-plan` | JWT | Toggles `FREE` <-> `PRO` when enabled (`403 DEMO_MODE_ONLY` in strict prod) |
| `POST` | `/api/auth/workspace` | Public* | Resumes/provisions `workspace@freelanceflow.local` (`403 WORKSPACE_AUTH_REQUIRED` in strict prod) |
| `POST` | `/api/demo/seed` | JWT | Rate-limited (`30/15m`); seeds 2 clients, 2 projects, 3 tasks, and 1 unbilled time log strictly for `req.user.id` when account has 0 clients |

---

## 2. Dashboard (`/api/dashboard`)

| Method | Endpoint | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard` | JWT | Returns `activeProjectsCount`, `totalClientsCount`, `pendingInvoicesCount`, `pendingInvoicesAmountMinor`, `totalLoggedHours`, `totalBillableMinor`, `upcomingDeadlines` (top 5 pending), `activeProjects` (top 4), and live `plan` |

---

## 3. Clients CRM (`/api/clients`)

| Method | Endpoint | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/clients?limit=&offset=` | JWT | Lists owned clients with `project_count` subquery |
| `POST` | `/api/clients` | JWT | Creates client (`name`, `hourlyRateMinor`, `currency`, `contact`). Enforces max 2 clients on `FREE` (`403 TIER_LIMIT_REACHED`) |
| `GET` | `/api/clients/:id` | JWT | Client detail + owned linked projects (`404 NOT_FOUND` across tenants) |
| `PUT` | `/api/clients/:id` | JWT | Updates client metadata/rate; past logged rates stay snapshotted |
| `DELETE` | `/api/clients/:id` | JWT | Deletes client (`404 NOT_FOUND` if owned by another tenant) |

---

## 4. Projects & Tasks (`/api/projects`, `/api/tasks`)

| Method | Endpoint | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/projects?clientId=&status=&limit=&offset=` | JWT | Lists owned projects enriched with `totalLoggedSeconds`, `totalLoggedHours`, `budgetConsumedMinor`, `budgetRemainingMinor`, `burnRatePercentage` |
| `POST` | `/api/projects` | JWT | Creates project (`clientId`, `title`, `budgetMinor`, `currency`) verifying client ownership (`404 CLIENT_NOT_FOUND`) |
| `GET` | `/api/projects/:id` | JWT | Project detail with linked tasks, time logs, and live burn-rate breakdown |
| `PUT` | `/api/projects/:id` | JWT | Updates `title`, `budgetMinor`, `currency`, and `status` (`ACTIVE` / `COMPLETED`) |
| `DELETE` | `/api/projects/:id` | JWT | Deletes owned project |
| `GET` | `/api/tasks?projectId=&status=&limit=&offset=` | JWT | Lists owned tasks ordered by `due_date ASC` |
| `POST` | `/api/tasks` | JWT | Creates task linked to owned `projectId` with optional `dueDate` |
| `PATCH` | `/api/tasks/:id` | JWT | Updates task `status` (`PENDING` / `DONE`), `title`, or `dueDate` |
| `DELETE` | `/api/tasks/:id` | JWT | Deletes owned task |

---

## 5. Time Tracking Engine (`/api/time-logs`)

| Method | Endpoint | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/time-logs/active` | JWT | Returns currently running log (`ended_at IS NULL`) or `null` |
| `POST` | `/api/time-logs/start` | JWT | Starts timer for `projectId`, snapshots client rate, blocks 2nd active timer (`409 ACTIVE_TIMER_EXISTS`) |
| `POST` | `/api/time-logs/stop` | JWT | Stops active timer (`404 NO_ACTIVE_TIMER`) and calculates authoritative `duration_seconds` on server |
| `POST` | `/api/time-logs/manual` | JWT | Logs past hours (`projectId`, `durationHours` or `durationSeconds` within 31 days, optional `startedAt`, `description`) |
| `GET` | `/api/time-logs?projectId=&unbilledOnly=&limit=&offset=` | JWT | Lists owned time logs with client & project metadata |
| `DELETE` | `/api/time-logs/:id` | JWT | Deletes unbilled owned log (`400 ALREADY_BILLED` if locked by an invoice) |

---

## 6. Financial Invoicing & PDF Export (`/api/invoices`)

| Method | Endpoint | Auth / Tier | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/invoices/unbilled?clientId=&startDate=&endDate=` | JWT | Fetches client-scoped finished unbilled logs, total hours, and subtotal (`400 INVALID_DATE_RANGE` on invalid/reversed range) |
| `POST` | `/api/invoices/generate` | JWT | Generates invoice atomically inside `BEGIN IMMEDIATE`, snapshots `invoice_items`, locks `time_logs.invoice_id` (`409 LOG_ALREADY_BILLED`), writes `invoice_audit_logs`, and supports `Idempotency-Key` header |
| `GET` | `/api/invoices/analytics/revenue` | JWT | Aggregates monthly `invoicedMinor`, `paidMinor`, and `outstandingMinor` (excludes `VOID` invoices) |
| `GET` | `/api/invoices?status=&search=&clientId=` | JWT | Lists owned invoices filtered by status/client/search text |
| `GET` | `/api/invoices/:id` | JWT | Returns full invoice snapshot, itemized lines, and chronological `auditLogs` |
| `PATCH` | `/api/invoices/:id/status` | JWT | Transitions status (`ISSUED`, `PARTIAL` with `paidAmountMinor`, `PAID`, `VOID`) while preserving immutable financial totals |
| `GET` | `/api/invoices/:id/pdf` | JWT + **PRO** | Rate-limited (`60/15m`); streams sanitized binary PDF (`application/pdf`). Returns `403 PRO_REQUIRED` on `FREE` accounts |

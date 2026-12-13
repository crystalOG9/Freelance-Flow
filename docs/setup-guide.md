# FreelanceFlow — Local Setup, Testing & Deployment Guide

Follow these steps to install dependencies, initialize evaluator demo accounts, verify all test suites, and run or deploy **FreelanceFlow**.

---

## 1. Prerequisites

- **Node.js**: `v22.13.0` or higher (built-in `node:sqlite` requires Node 22+; tested on `v24.19.0`)
- **npm**: `v10+`
- **Git**: For cloning and version control

---

## 2. Local Installation & Startup

```bash
# 1. Install dependencies for both backend and frontend
npm run install:all

# 2. Copy environment template (optional for local development)
cp .env.example .env

# 3. Seed the Pro and Free evaluator test accounts into SQLite (idempotent)
npm run seed

# 4. Build the production frontend bundle & start the unified full-stack server
npm run build
npm start
```

Open **[http://localhost:5000](http://localhost:5000)** in your browser.

### Development Mode (Hot Module Reload)
Run the API server and Vite frontend dev server in two terminals:

```bash
# Terminal 1 — Express REST API on port 5000
npm run dev:server

# Terminal 2 — Vite React dev server on port 3000 (proxies /api to :5000)
npm run dev:client
```

---

## 3. Environment Variables Reference (`.env.example`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | Express server listening port |
| `NODE_ENV` | `development` | `development` or `production` |
| `DATABASE_PATH` | `./freelanceflow.db` | SQLite database file path (parent folder auto-created) |
| `CLIENT_ORIGIN` | *(open)* | Comma-separated allowed CORS origins in production |
| `JWT_SECRET` | dev fallback | Strong random signing secret (**required >=16 chars in production**) |
| `SEED_EVALUATOR_ACCOUNTS` | `true` | Auto-provisions `pro@freelanceflow.app` and `free@freelanceflow.app` on fresh startup when set to anything other than `false` |
| `ALLOW_DEMO_PLAN_SWITCH` | `false` in prod | Set `true` in evaluator previews to enable Settings Free <-> Pro switching |
| `ALLOW_WORKSPACE_AUTO_LOGIN` | `false` in prod | Set `true` in evaluator previews to allow instant `Continue in Local Demo Workspace` |

---

## 4. Verification & Test Commands

```bash
# Full backend integration + frontend regression suites
npm test

# Linter check (oxlint)
npm run lint

# Starter kit core arithmetic & seed validation
cd freelanceflow-project-management-tool
node --test test.cjs
node validate-seed.cjs
```

---

## 5. Cloud Deployment (Render / Railway / Docker)

FreelanceFlow uses Node's built-in `node:sqlite` database paired with single-origin static hosting, making persistent Node hosts (**Render Web Service**, **Railway**, or **Docker**) ideal:

1. **Render Blueprint (`render.yaml`)**:
   - Connect your GitHub repository as a **Web Service** on Render using `render.yaml` (`runtime: node`, `NODE_VERSION: 22.14.0`, `buildCommand: npm run build`, `startCommand: npm start`, `healthCheckPath: /api/health`).
   - On first boot, `ensureEvaluatorAccounts()` creates and populates both evaluator demo accounts (`pro@freelanceflow.app` & `free@freelanceflow.app`, password `Freelance@123`) automatically.
2. **Docker (`Dockerfile`)**:
   ```bash
   docker build -t freelanceflow .
   docker run -p 5000:5000 -e JWT_SECRET="replace-with-32-char-production-secret" freelanceflow
   ```

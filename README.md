# Civic Complaint Management — MERN Monorepo

A TypeScript MERN monorepo using **npm workspaces** with a shared types package, Express backend, React + Vite frontend, Docker Compose for local development, and automated code quality checks (ESLint, Prettier, Husky, Commitlint).

## Project Structure

```text
.
├── backend/              # Express + TypeScript + Mongoose API
│   ├── src/
│   ├── .env.example
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
├── frontend/             # React + Vite + TypeScript SPA
│   ├── src/
│   ├── .env.example
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
├── shared/               # Shared domain types (User, Complaint, Ward, Role)
│   ├── src/
│   ├── package.json
│   └── tsconfig.json
├── .husky/               # Git hooks (pre-commit, commit-msg)
├── commitlint.config.js  # Conventional Commits enforcement
├── docker-compose.yml    # Local dev stack (MongoDB, backend, frontend)
├── eslint.config.mjs     # Flat ESLint config for all workspaces
├── .prettierrc           # Prettier formatting rules
└── package.json          # Root workspace scripts & devDependencies
```

## Prerequisites

- **Node.js** >= 20
- **npm** >= 10
- **Docker** & **Docker Compose** (optional, for containerized local dev)
- **MongoDB** (if running locally without Docker)

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

This installs dependencies for `shared`, `backend`, and `frontend`, links the `@repo/shared` workspace package, and initializes Husky git hooks.

### 2. Configure Environment Variables

Copy the example environment files for both apps:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

On Windows PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

### 3. Run Locally (Without Docker)

Build the shared package once (or run in dev mode) and start both apps:

```bash
npm run build --workspace=shared
npm run dev
```

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:5000
- **Health Check:** http://localhost:5000/api/health

### 4. Run with Docker Compose

Start MongoDB, the backend, and the frontend together:

```bash
docker compose up --build
```

Stop the stack:

```bash
docker compose down
```

## Available Scripts

Run from the repository root:

| Command                | Description                                        |
| ---------------------- | -------------------------------------------------- |
| `npm run dev`          | Run backend and frontend concurrently in dev mode  |
| `npm run dev:backend`  | Run only the backend dev server                    |
| `npm run dev:frontend` | Run only the frontend dev server                   |
| `npm run build`        | Build `shared`, `backend`, and `frontend`          |
| `npm run typecheck`    | Run TypeScript type-checking across all workspaces |
| `npm run lint`         | Lint all workspaces with ESLint                    |
| `npm run lint:fix`     | Auto-fix lint issues                               |
| `npm run format`       | Format files with Prettier                         |
| `npm run format:check` | Check formatting without modifying files           |

## Mongoose Models

The backend uses [Mongoose](https://mongoosejs.com/) with the following models:

- **User** (`backend/src/models/User.ts`): Fields — `name`, `email` (unique), `passwordHash`, `role` (enum: `citizen` | `ward_officer` | `admin`), `wardId` (ref to Ward), `phone`, `avatar`, `isActive`, `lastLogin`. Indexes on `email` (unique) and `wardId`.

- **Ward** (`backend/src/models/Ward.ts`): Fields — `number` (unique), `name`, `boundaries` (GeoJSON Polygon), `officerId` (ref to User). Indexes on `number` (unique) and `officerId`.

- **Complaint** (`backend/src/models/Complaint.ts`): Fields — `title`, `description`, `category` (enum: `pothole` | `streetlight` | `drainage` | `garbage` | `water` | `other`), `status` (enum: `submitted` | `assigned` | `in_progress` | `resolved` | `rejected` | `escalated`), `priority` (enum: `low` | `medium` | `high` | `critical`), `location` (GeoJSON Point), `address`, `wardId` (ref to Ward), `citizenId` (ref to User), `assignedOfficerId` (ref to User), `photos` (array of URL strings), `slaDeadline`, `resolvedAt`. Indexes on `{ wardId: 1, status: 1 }`, `citizenId`, and `assignedOfficerId`.

- **Notification** (`backend/src/models/Notification.ts`): Fields — `userId` (ref to User), `type` (enum: `status_change` | `assignment` | `escalation` | `comment`), `title`, `message`, `read` (boolean), `relatedComplaintId` (ref to Complaint). Index on `{ userId: 1, read: 1 }`.

## Git Workflow & Conventional Commits

This repository enforces [Conventional Commits](https://www.conventionalcommits.org/) via **Commitlint** and runs **lint-staged** (ESLint + Prettier) on staged files via **Husky**:

- `pre-commit`: Runs `npx lint-staged` on staged files.
- `commit-msg`: Validates commit messages against `@commitlint/config-conventional`.

Example commit messages:

- `feat(backend): add complaint creation endpoint`
- `fix(frontend): handle empty ward list state`
- `chore: update docker compose healthcheck`

## Production Deployment

> **Note:** `docker-compose.yml` is intended for **local development only**, not production.

### 1. MongoDB Atlas (M0 Free Tier)

1. Create an **M0** cluster in MongoDB Atlas.
2. Under **Network Access**, add `0.0.0.0/0` to the IP allowlist so Render's dynamic outbound IPs can connect.
3. Create a database user and copy the connection string (`MONGODB_URI`).

### 2. Backend & SLA Cron Job (Render)

Configured via [`render.yaml`](./render.yaml):

- **Web Service (`civic-complaint-backend`)**:
  - Runtime: **Node**
  - Build command: `npm install && npm run build --workspace=shared && npm run build --workspace=backend`
  - Start command: `npm run start --workspace=backend`
  - Environment variables: `MONGODB_URI`, `JWT_SECRET`, `REFRESH_SECRET`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `EMAIL_FROM`, `SENDGRID_API_KEY`, `FRONTEND_URL`
- **Cron Job (`civic-sla-escalation-cron`)**:
  - Schedule: `*/30 * * * *` (every 30 minutes)
  - Start command: `npm run cron:sla --workspace=backend`

### 3. Frontend (Vercel)

Configured via [`frontend/vercel.json`](./frontend/vercel.json):

- Root Directory: `frontend` (or build from monorepo root after building `@repo/shared`)
- Framework Preset: **Vite**
- Build Command: `npm run build`
- Output Directory: `dist`
- SPA Rewrite Rule: `/(.*) -> /index.html`
- Environment variable: `VITE_API_URL=https://<your-render-backend>.onrender.com/api`

## Live Demo & Documentation

- **Frontend (Vercel):** `https://civic-complaint-portal.vercel.app`
- **Backend API (Render):** `https://civic-complaint-backend.onrender.com/api`
- **Health Check:** `https://civic-complaint-backend.onrender.com/api/health`

### Submission Docs (`/docs`)

- [WORKLOG.md](./docs/WORKLOG.md) — Daily engineering log across all 5 roles
- [SPRINT_PLAN.md](./docs/SPRINT_PLAN.md) — 4-sprint plan with stories, points, and demo criteria
- [API_DOCS.md](./docs/API_DOCS.md) — OpenAPI 3.0.3 specification and endpoint reference
- [TEST_REPORT.md](./docs/TEST_REPORT.md) — Test execution summary, V8 coverage, and known issues
- [DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Live URLs, environment variables, and scaling notes
- [ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Mermaid system diagram, data flows, and security decisions

## Tech Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, React Router, Axios, React Hook Form + Zod, Leaflet / `leaflet-draw`, Recharts, Cypress
- **Backend:** Node.js, Express, TypeScript, Mongoose, JWT (`15m` access / `7d` `httpOnly` refresh), `bcryptjs`, Multer + Cloudinary, Nodemailer (Ethereal / SendGrid), `node-cron`, Vitest + Supertest
- **Database:** MongoDB (Atlas M0 in production, Docker `mongo:7` locally) with GeoJSON `2dsphere` indexes
- **Monorepo & Quality:** npm workspaces (`shared`, `backend`, `frontend`), ESLint 9, Prettier, Husky, Commitlint

## Team Roles (Simulated)

All 5 project roles were executed by **Antigravity (AI Coding Assistant)**:

1. **System Architect** — Monorepo structure, shared types, GeoJSON & SLA architecture
2. **Backend Lead** — Express APIs, Mongoose models, auth rotation, cron escalation
3. **Frontend Lead** — React + Tailwind UI, Leaflet maps, Recharts analytics
4. **DevOps Engineer** — Docker Compose (local), Render Blueprint, Vercel SPA config
5. **QA / Security Engineer** — RBAC permission matrix, magic-byte upload validation, Vitest & Cypress suites

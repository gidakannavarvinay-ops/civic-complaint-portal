# Sprint Plan (4 Sprints × 1 Week)

## Sprint 1: Foundation, Domain Models & Authentication

- **Goal:** Establish the TypeScript MERN monorepo, database schemas, and secure JWT authentication.
- **Total Story Points:** 21

| ID   | User Story                                                                                                                                                        | Points | Demo Criteria                                                                                                                |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------- |
| S1-1 | As a developer, I want a monorepo with `shared`, `backend`, `frontend`, ESLint, Prettier, Husky, and Docker Compose so the team has a consistent dev environment. | 5      | `npm run build`, `npm run lint`, and `npm run format:check` pass; `docker compose up` starts MongoDB, backend, and frontend. |
| S1-2 | As a system, I need Mongoose models (`User`, `Ward`, `Complaint`, `Notification`) with GeoJSON and compound indexes so queries are fast and type-safe.            | 5      | Models compile cleanly and enforce enums, refs, and indexes (`wardId+status`, `email`, `number`, `2dsphere`).                |
| S1-3 | As a citizen, I want to register, log in, refresh my session via `httpOnly` cookie, and log out securely.                                                         | 8      | `POST /api/auth/register`, `login`, `refresh`, `logout`, and `GET /api/auth/me` work with 15m access + 7d refresh rotation.  |
| S1-4 | As a security engineer, I want a centralized RBAC permission matrix middleware.                                                                                   | 3      | `requirePermission` returns `401`/`403` for unauthorized roles or cross-ward access.                                         |

---

## Sprint 2: Core Complaint Lifecycle, Geo-Routing & Notifications

- **Goal:** Enable ward management, geo-assigned complaint creation with validated photo uploads, and automated SLA/notification workflows.
- **Total Story Points:** 24

| ID   | User Story                                                                                                      | Points | Demo Criteria                                                                                                                                |
| ---- | --------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| S2-1 | As an admin, I want CRUD endpoints for wards with GeoJSON Polygon boundaries and bulk FeatureCollection import. | 5      | `GET/POST/PUT/DELETE /api/wards` and `POST /api/admin/wards/bulk-import` persist valid Polygon wards.                                        |
| S2-2 | As a citizen, I want to submit complaints with photos and have my ward and SLA deadline assigned automatically. | 8      | `POST /api/complaints` validates JPEG/PNG/WebP magic bytes, runs `$geoIntersects`, sets priority SLA, and cleans up orphaned files on error. |
| S2-3 | As a user, I want in-app notifications and email updates when complaint statuses change or escalate.            | 5      | `GET /api/notifications`, `PATCH /read`, and Nodemailer Ethereal/SendGrid emails trigger on create, status change, assign, and escalate.     |
| S2-4 | As an admin, I want an automated cron job to escalate overdue complaints every 30 minutes.                      | 6      | `runSlaEscalationCheck` transitions overdue active complaints to `escalated` and notifies admins and citizens.                               |

---

## Sprint 3: Frontend Shell, Citizen Portal & Officer Workspace

- **Goal:** Deliver the React + Tailwind UI with auto-refreshing auth, citizen complaint flows, and ward officer management.
- **Total Story Points:** 23

| ID   | User Story                                                                                                                                         | Points | Demo Criteria                                                                                                        |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------- |
| S3-1 | As a user, I want `/login`, `/register`, role-based `/dashboard` redirect, sidebar, header bell, and Axios 401 auto-refresh.                       | 8      | Logging in redirects by role; expired access tokens silently refresh via `/auth/refresh`.                            |
| S3-2 | As a citizen, I want to view my complaints, file new complaints with address autocomplete + Leaflet map + drag-drop photos, and inspect timelines. | 8      | `MyComplaints`, `FileComplaint`, and `ComplaintDetail` render live SLA countdowns, photos, and officer contact info. |
| S3-3 | As a ward officer, I want a filterable table and Leaflet map view of my ward's complaints with inline status updates and self-assignment.          | 7      | `WardComplaints` toggles between table and status-colored map pins inside the ward polygon.                          |

---

## Sprint 4: Admin Console, Testing & Cloud Deployment

- **Goal:** Complete admin analytics/management views, achieve 80%+ backend service test coverage, and prepare Render/Vercel deployment.
- **Total Story Points:** 21

| ID   | User Story                                                                                                                               | Points | Demo Criteria                                                                                                          |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------- |
| S4-1 | As an admin, I want `/admin/users`, `/admin/wards` (`Leaflet.draw`), `/admin/analytics` (Recharts), and `/admin/escalated` reassignment. | 8      | All 4 admin views render live data and persist updates to the backend.                                                 |
| S4-2 | As a QA engineer, I want Vitest unit/integration tests and Cypress E2E specs.                                                            | 8      | `npm test --workspace=backend` passes all suites with 80%+ coverage on core services; Cypress specs cover all 3 roles. |
| S4-3 | As a DevOps engineer, I want `render.yaml`, `vercel.json`, and complete submission documentation.                                        | 5      | Render web + cron config, Vercel SPA rewrite, and `/docs/*` are complete and verified.                                 |

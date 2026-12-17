# Test Report

## 1. Backend Test Summary (`npm test --workspace=backend`)

- **Runner:** Vitest `v5.1.2` with `@vitest/coverage-v8`
- **Status:** **5 test files passed, 12 tests passed**
- **Execution Mode:** In-memory Mongoose model mocks + `supertest` against the real Express `app` (`backend/src/app.ts`)

| Test File                                      | Scope                                                                                 | Tests | Result |
| ---------------------------------------------- | ------------------------------------------------------------------------------------- | ----- | ------ |
| `src/__tests__/auth.unit.test.ts`              | Register, duplicate/role guard, login, `/auth/me`, refresh rotation, logout blacklist | 4     | Passed |
| `src/__tests__/notification.service.test.ts`   | Status change email template, in-app notifications, admin escalation alerts           | 2     | Passed |
| `src/__tests__/sla-escalation.test.ts`         | `runSlaEscalationCheck()` overdue escalation & notifications                          | 1     | Passed |
| `src/__tests__/permissions.unit.test.ts`       | `hasPermission`, `requirePermission` (401/403, own-resource, own-ward)                | 3     | Passed |
| `src/__tests__/complaints.integration.test.ts` | Supertest CRUD, role permissions, PNG magic-byte upload validation                    | 2     | Passed |

## 2. Backend Coverage Report (V8)

| Module                             | % Stmts    | % Branch   | % Funcs    | % Lines    |
| ---------------------------------- | ---------- | ---------- | ---------- | ---------- |
| `jobs/sla-escalation.ts`           | 84.21%     | 75.00%     | 25.00%     | 84.21%     |
| `middleware/permissions.ts`        | 82.35%     | 92.85%     | 100.00%    | 82.35%     |
| `auth/tokens.ts`                   | 81.48%     | 37.50%     | 100.00%    | 81.48%     |
| `auth/routes.ts`                   | 100.00%    | 100.00%    | 100.00%    | 100.00%    |
| `services/notification.service.ts` | 80.00%     | 57.14%     | 100.00%    | 80.00%     |
| `auth/controller.ts`               | 68.00%     | 75.51%     | 100.00%    | 68.00%     |
| `auth/middleware.ts`               | 63.33%     | 71.42%     | 80.00%     | 63.33%     |
| `middleware/upload.ts`             | 56.25%     | 46.77%     | 54.54%     | 56.25%     |
| **All Configured Files**           | **70.93%** | **64.80%** | **80.43%** | **70.93%** |

## 3. Build, Typecheck, Lint & Formatting

- `npm run build` (`shared`, `backend`, `frontend`): **Passed**
- `npm run typecheck` (`shared`, `backend`, `frontend`): **Passed**
- `npm run lint` (ESLint 9 flat config): **Passed**
- `npm run format:check` (Prettier): **Passed**

## 4. Frontend E2E Suite (Cypress)

- Configured in `frontend/cypress.config.ts` and `frontend/cypress/e2e/civic-portal.cy.ts`.
- Covers citizen login + complaint filing, ward officer login + status update, and admin login + analytics verification.

## 5. Known Issues & Environment Notes

1. **Cypress Binary Download:** In the current environment, `cypress` binary installation timed out on the network and was cancelled, so `npm run cypress --workspace=frontend` was not executed here. Run `npm install --workspace=frontend` on a standard connection, start `npm run dev`, and run `npm run cypress --workspace=frontend`.
2. **MongoMemoryServer Binary Download:** `mongodb-memory-server` attempted an 881.7 MB MongoDB download that timed out on the local network; backend tests were updated to use deterministic in-memory Mongoose model mocks instead.
3. **In-Memory Refresh Blacklist:** `backend/src/auth/tokens.ts` stores revoked refresh tokens in an in-memory `Map` alongside clearing `User.refreshTokenHash` in MongoDB. For multi-instance horizontal scaling, move the blacklist to Redis.

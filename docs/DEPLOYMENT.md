# Deployment Guide

## 1. Live Environment URLs (Template)

| Component    | Platform           | URL                                                                      |
| ------------ | ------------------ | ------------------------------------------------------------------------ |
| Frontend SPA | Vercel             | `https://civic-complaint-portal.vercel.app`                              |
| Backend API  | Render Web Service | `https://civic-complaint-backend.onrender.com/api`                       |
| Health Check | Render Web Service | `https://civic-complaint-backend.onrender.com/api/health`                |
| Database     | MongoDB Atlas (M0) | `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/civic_complaints` |

---

## 2. Environment Configuration

### Backend (`Render Web Service` & `Render Cron Job`)

| Variable                | Required    | Description                                                    |
| ----------------------- | ----------- | -------------------------------------------------------------- |
| `NODE_ENV`              | Yes         | `production`                                                   |
| `MONGODB_URI`           | Yes         | MongoDB Atlas M0 connection string                             |
| `JWT_SECRET`            | Yes         | Secret for 15-minute access tokens                             |
| `REFRESH_SECRET`        | Yes         | Secret for 7-day `httpOnly` refresh tokens                     |
| `FRONTEND_URL`          | Yes         | Deployed Vercel origin (used for CORS & email links)           |
| `CLOUDINARY_CLOUD_NAME` | Recommended | Cloudinary cloud name (prevents ephemeral disk loss on Render) |
| `CLOUDINARY_API_KEY`    | Recommended | Cloudinary API key                                             |
| `CLOUDINARY_API_SECRET` | Recommended | Cloudinary API secret                                          |
| `EMAIL_FROM`            | Yes         | Verified sender address for SendGrid                           |
| `SENDGRID_API_KEY`      | Yes         | SendGrid API key for production status-change emails           |

### Frontend (`Vercel`)

| Variable       | Required | Description                                 |
| -------------- | -------- | ------------------------------------------- |
| `VITE_API_URL` | Yes      | `https://<render-backend>.onrender.com/api` |

---

## 3. Infrastructure Setup

1. **MongoDB Atlas (M0 Free Tier):**
   - Create an M0 cluster and database user.
   - Add `0.0.0.0/0` to **Network Access** IP allowlist so Render's dynamic outbound IPs can connect.
2. **Render (`render.yaml`):**
   - Deploy Blueprint from GitHub repo root.
   - Web Service runs `npm install && npm run build --workspace=shared && npm run build --workspace=backend` and starts with `npm run start --workspace=backend`.
   - Cron Job runs `npm run cron:sla --workspace=backend` on schedule `*/30 * * * *`.
3. **Vercel (`frontend/vercel.json`):**
   - Set Root Directory to `frontend` (or build `@repo/shared` first), Framework Preset **Vite**, Output Directory `dist`.
   - `vercel.json` includes the SPA rewrite rule `/(.*) -> /index.html`.
4. **Local Docker (`docker-compose.yml`):**
   - Intended **only for local development** (`mongodb`, `backend`, `frontend`). Never use `docker-compose.yml` in production.

---

## 4. Scaling Notes

- **Stateless Media Storage:** Render's free filesystem is ephemeral; configure Cloudinary credentials in production so uploaded complaint photos persist across deploys.
- **Horizontal Scaling:** If scaling the Render Web Service beyond 1 instance, move the in-memory refresh token blacklist (`backend/src/auth/tokens.ts`) to Redis and disable the in-process `node-cron` scheduler in favor of the dedicated Render Cron Job.
- **Cold Starts:** Render Free Web Services sleep after 15 minutes of inactivity; the first request after idle may take ~30–50s.

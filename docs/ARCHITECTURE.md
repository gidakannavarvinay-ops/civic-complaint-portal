# System Architecture

## 1. System Diagram

```mermaid
flowchart TD
  Citizen["Citizen / Officer / Admin (React + Vite SPA on Vercel)"] -->|"HTTPS + Bearer JWT + httpOnly Cookie"| API["Express + TypeScript API (Render Web Service)"]
  API -->|"Mongoose ODM"| Mongo["MongoDB Atlas (M0)"]
  API -->|"Image Stream Upload"| Cloudinary["Cloudinary CDN (or Local /uploads in Dev)"]
  API -->|"SMTP (Ethereal Dev / SendGrid Prod)"| Email["Email Notification Service"]
  Cron["Render Cron Job (*/30 * * * *)"] -->|"runSlaEscalationCheck()"| Mongo
  Cron -->|"Escalation Alerts"| Email
  Citizen -->|"Geocoding Autocomplete & Map Tiles"| OSM["OpenStreetMap / Nominatim"]
```

## 2. Core Data Flows

### Authentication & Token Rotation

1. User submits credentials to `POST /api/auth/login` (or `POST /api/auth/register` for citizens).
2. Backend validates password via `bcryptjs`, issues a 15-minute JWT access token in the JSON response body, and sets a 7-day JWT refresh token in an `httpOnly`, `SameSite=Lax` cookie scoped to `/api/auth`.
3. The SHA-256 hash of the refresh token is persisted in `User.refreshTokenHash`.
4. On `401` responses in the frontend, the Axios interceptor (`frontend/src/api/client.ts`) deduplicates concurrent refresh calls to `POST /api/auth/refresh`, rotates the refresh token, blacklists the previous token, and retries the original request.

### Complaint Filing, Geo-Routing & SLA Escalation

1. Citizen submits `multipart/form-data` (`title`, `description`, `category`, `priority`, `address`, GeoJSON `Point`, and up to 5 photos) to `POST /api/complaints`.
2. `uploadComplaintPhotos` inspects **magic bytes** (`FF D8 FF` JPEG, `89 50 4E 47` PNG, `RIFF....WEBP` WebP) in memory before uploading to Cloudinary (or local `/uploads`).
3. Backend runs MongoDB `$geoIntersects` against `Ward.boundaries` (`2dsphere` index) to auto-assign the ward and ward officer, and calculates `slaDeadline` (`critical`: 4h, `high`: 24h, `medium`: 72h, `low`: 168h).
4. If complaint creation fails post-upload, `cleanupUploadedPhotos` deletes orphaned files.
5. Every 30 minutes, `sla-escalation.ts` finds active complaints past `slaDeadline`, transitions them to `escalated`, logs the event, notifies admins and the citizen in-app, and dispatches a status-change email.

## 3. Security Decisions

- **In-Memory Access Tokens + `httpOnly` Refresh Cookies:** Prevents XSS from exfiltrating long-lived refresh tokens while keeping access tokens short-lived (`15m`).
- **Refresh Token Reuse Detection:** Comparing incoming refresh token hashes against `User.refreshTokenHash` invalidates the entire session if an old rotated token is replayed.
- **Magic-Byte File Validation:** Prevents spoofed `Content-Type` headers from uploading non-image payloads.
- **RBAC Permission Matrix:** Centralized in `backend/src/middleware/permissions.ts` (`requirePermission`) with own-resource checks for citizens and own-ward checks for ward officers.
- **Self-Registration Guard:** `POST /api/auth/register` rejects any `role` other than `citizen` with `403`.

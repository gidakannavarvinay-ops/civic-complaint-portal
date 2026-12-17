# API Documentation (OpenAPI 3.0.3)

Base URL (local): `http://localhost:5000/api`

## Endpoint Summary

| Method          | Path                                       | Auth / Role             | Description                                                   |
| --------------- | ------------------------------------------ | ----------------------- | ------------------------------------------------------------- |
| `GET`           | `/api/health`                              | Public                  | Health check & available roles                                |
| `POST`          | `/api/auth/register`                       | Public                  | Register citizen account                                      |
| `POST`          | `/api/auth/login`                          | Public                  | Authenticate & issue access + `httpOnly` refresh cookie       |
| `POST`          | `/api/auth/refresh`                        | Cookie                  | Rotate refresh token & issue new access token                 |
| `POST`          | `/api/auth/logout`                         | Cookie                  | Blacklist refresh token & clear session                       |
| `GET`           | `/api/auth/me`                             | Bearer                  | Return current authenticated user                             |
| `GET`           | `/api/wards`                               | `admin`                 | List all wards with officer info                              |
| `POST`          | `/api/wards`                               | `admin`                 | Create ward with GeoJSON Polygon                              |
| `PUT`           | `/api/wards/:id`                           | `admin`                 | Update ward boundaries or officer                             |
| `DELETE`        | `/api/wards/:id`                           | `admin`                 | Delete ward                                                   |
| `GET`           | `/api/complaints`                          | Authenticated           | Paginated, filterable, role-scoped complaints                 |
| `POST`          | `/api/complaints`                          | `citizen`               | Create complaint (`multipart/form-data`, max 5 photos)        |
| `GET`           | `/api/complaints/stats/summary`            | `admin`, `ward_officer` | Counts by status, category, ward, and `escalatedCount`        |
| `GET`           | `/api/complaints/:id`                      | Authenticated           | Complaint details with timeline                               |
| `PUT`           | `/api/complaints/:id/status`               | `ward_officer`, `admin` | Transition status & notify citizen/admins                     |
| `POST`          | `/api/complaints/:id/assign`               | `admin`                 | Reassign complaint to officer                                 |
| `POST`          | `/api/complaints/:id/assign-self`          | `ward_officer`          | Self-assign complaint in officer's ward                       |
| `GET`           | `/api/notifications`                       | Authenticated           | Paginated notifications + `unreadCount`                       |
| `PATCH` / `PUT` | `/api/notifications/:id/read`              | Authenticated           | Mark single notification read                                 |
| `PATCH` / `PUT` | `/api/notifications/read-all`              | Authenticated           | Mark all notifications read                                   |
| `GET`           | `/api/admin/users`                         | `admin`                 | Paginated user list with role & search filters                |
| `PUT`           | `/api/admin/users/:id`                     | `admin`                 | Toggle `isActive`, change `role`, reassign `wardId`           |
| `GET`           | `/api/admin/analytics`                     | `admin`                 | Totals, breakdowns, `avgResolutionTimeHours`, `slaBreachRate` |
| `GET`           | `/api/admin/analytics/officer-performance` | `admin`                 | Resolved, overdue, and avg resolution time per officer        |
| `POST`          | `/api/admin/wards/bulk-import`             | `admin`                 | Batch import GeoJSON `FeatureCollection` wards                |

---

## OpenAPI 3.0.3 Specification

```yaml
openapi: 3.0.3
info:
  title: Civic Complaint Management API
  version: 1.0.0
  description: REST API for citizen complaint reporting, ward geo-routing, SLA escalation, and analytics.
servers:
  - url: http://localhost:5000/api
    description: Local development
components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
    refreshCookie:
      type: apiKey
      in: cookie
      name: refreshToken
  schemas:
    GeoJsonPoint:
      type: object
      required: [type, coordinates]
      properties:
        type:
          type: string
          enum: [Point]
        coordinates:
          type: array
          items:
            type: number
          minItems: 2
          maxItems: 2
    GeoJsonPolygon:
      type: object
      required: [type, coordinates]
      properties:
        type:
          type: string
          enum: [Polygon]
        coordinates:
          type: array
          items:
            type: array
            items:
              type: array
              items:
                type: number
    ErrorResponse:
      type: object
      properties:
        message:
          type: string
security:
  - bearerAuth: []
paths:
  /health:
    get:
      summary: Health check
      security: []
      responses:
        '200':
          description: Service healthy
  /auth/register:
    post:
      summary: Register citizen account
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [name, email, password]
              properties:
                name: { type: string }
                email: { type: string, format: email }
                password: { type: string, minLength: 8 }
                phone: { type: string }
      responses:
        '201': { description: Registered with accessToken and httpOnly refreshToken cookie }
        '403': { description: Non-citizen role rejected }
        '409': { description: Email already exists }
  /auth/login:
    post:
      summary: Login user
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [email, password]
              properties:
                email: { type: string, format: email }
                password: { type: string }
      responses:
        '200': { description: Authenticated with accessToken and user }
        '401': { description: Invalid credentials }
  /auth/refresh:
    post:
      summary: Rotate refresh token and issue new access token
      security:
        - refreshCookie: []
      responses:
        '200': { description: New accessToken issued }
        '401': { description: Missing, revoked, or invalid refresh token }
  /auth/logout:
    post:
      summary: Blacklist refresh token and clear cookie
      security:
        - refreshCookie: []
      responses:
        '200': { description: Logged out }
  /auth/me:
    get:
      summary: Get current authenticated user
      responses:
        '200': { description: Current user object }
        '401': { description: Unauthorized }
  /wards:
    get:
      summary: List all wards (admin)
      responses:
        '200': { description: Array of wards }
    post:
      summary: Create ward (admin)
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [number, name]
              properties:
                number: { type: string }
                name: { type: string }
                officerId: { type: string }
                boundaries: { $ref: '#/components/schemas/GeoJsonPolygon' }
      responses:
        '201': { description: Ward created }
  /wards/{id}:
    put:
      summary: Update ward (admin)
      parameters:
        - name: id
          in: path
          required: true
          schema: { type: string }
      responses:
        '200': { description: Ward updated }
    delete:
      summary: Delete ward (admin)
      parameters:
        - name: id
          in: path
          required: true
          schema: { type: string }
      responses:
        '200': { description: Ward deleted }
  /complaints:
    get:
      summary: List complaints (role-scoped, paginated)
      parameters:
        - { name: page, in: query, schema: { type: integer } }
        - { name: limit, in: query, schema: { type: integer } }
        - { name: status, in: query, schema: { type: string } }
        - { name: category, in: query, schema: { type: string } }
        - { name: priority, in: query, schema: { type: string } }
        - { name: ward, in: query, schema: { type: string } }
      responses:
        '200': { description: Paginated complaints }
    post:
      summary: Create complaint with photos (citizen)
      requestBody:
        required: true
        content:
          multipart/form-data:
            schema:
              type: object
              required: [title, description, category, address, location]
              properties:
                title: { type: string }
                description: { type: string }
                category:
                  { type: string, enum: [pothole, streetlight, drainage, garbage, water, other] }
                priority: { type: string, enum: [low, medium, high, critical] }
                address: { type: string }
                location: { type: string, description: JSON GeoJSON Point }
                photos:
                  type: array
                  items: { type: string, format: binary }
      responses:
        '201': { description: Complaint created with auto-assigned ward and SLA }
        '400': { description: Validation or magic-byte failure }
  /complaints/stats/summary:
    get:
      summary: Complaint summary counts (admin, ward_officer)
      responses:
        '200': { description: Totals, escalatedCount, byStatus, byCategory, byWard }
  /complaints/{id}:
    get:
      summary: Get complaint details with timeline
      parameters:
        - { name: id, in: path, required: true, schema: { type: string } }
      responses:
        '200': { description: Complaint details }
  /complaints/{id}/status:
    put:
      summary: Transition complaint status (ward_officer, admin)
      parameters:
        - { name: id, in: path, required: true, schema: { type: string } }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [status]
              properties:
                status:
                  {
                    type: string,
                    enum: [submitted, assigned, in_progress, resolved, rejected, escalated],
                  }
                comment: { type: string }
      responses:
        '200': { description: Status updated }
        '400': { description: Invalid status transition }
  /complaints/{id}/assign:
    post:
      summary: Reassign complaint to officer (admin)
      parameters:
        - { name: id, in: path, required: true, schema: { type: string } }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [officerId]
              properties:
                officerId: { type: string }
                comment: { type: string }
      responses:
        '200': { description: Complaint reassigned }
  /complaints/{id}/assign-self:
    post:
      summary: Assign complaint in ward to current officer
      parameters:
        - { name: id, in: path, required: true, schema: { type: string } }
      responses:
        '200': { description: Complaint assigned to self }
  /notifications:
    get:
      summary: List paginated notifications for current user
      responses:
        '200': { description: Notifications and unreadCount }
  /notifications/read-all:
    patch:
      summary: Mark all notifications as read
      responses:
        '200': { description: Updated count }
  /notifications/{id}/read:
    patch:
      summary: Mark single notification as read
      parameters:
        - { name: id, in: path, required: true, schema: { type: string } }
      responses:
        '200': { description: Updated notification }
  /admin/users:
    get:
      summary: List users (admin)
      responses:
        '200': { description: Paginated users }
  /admin/users/{id}:
    put:
      summary: Update user role, wardId, or isActive (admin)
      parameters:
        - { name: id, in: path, required: true, schema: { type: string } }
      responses:
        '200': { description: Updated user }
  /admin/analytics:
    get:
      summary: System-wide analytics (admin)
      responses:
        '200': { description: Totals, SLA breach rate, avg resolution time, and breakdowns }
  /admin/analytics/officer-performance:
    get:
      summary: Officer performance leaderboard (admin)
      responses:
        '200': { description: Per-officer assigned, resolved, overdue, and avg time }
  /admin/wards/bulk-import:
    post:
      summary: Bulk import GeoJSON FeatureCollection wards (admin)
      responses:
        '201': { description: Batch import summary }
```

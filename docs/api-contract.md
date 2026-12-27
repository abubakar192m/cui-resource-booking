# API Contract

Two sets of routes share the same controllers and services: the **final-exam contract** under `/api/v1` (first section) and the midterm routes under `/api`, which still work. The machine-readable version is [`server/openapi.json`](../server/openapi.json), served as Swagger UI at **`/api/docs`**.

* **Success:** `{ "success": true, "data": …, "meta"?: { page, pageSize, total, totalPages } }`
* **Error:** `{ "success": false, "code": "STRING_CODE", "message": "Human message", "correlationId": "…", "details"?: … }`. `message` is always a non-empty string.
* **Correlation id:** every response carries `x-correlation-id`. A valid incoming value (`^[\w.-]{1,64}$`, for example `exam-28`) is kept; otherwise the API makes a UUID. The same id is in every error body and every Pino log line for that request.
* Enum values in responses are lowercase (`"pending"`, `"student"`).
* Ids are MongoDB ObjectIds (24 hex characters). A malformed or unknown id returns **404**, never 500.
* Validation errors return **422** with `code: "VALIDATION_ERROR"`, the first problem in `message`, and every problem in `details`.
* Loan status moves forward only. A backward, repeated or skipped change (for example `completed → cancelled`, or `pending → completed`) returns **409 `INVALID_TRANSITION`**.
* Authenticated routes need `Authorization: Bearer <accessToken>`.

## Final-exam contract (`/api/v1`)

| Method | URI | Access | Body / Query | Success | Errors |
|---|---|---|---|---|---|
| POST | /api/v1/auth/login | public | `{username,password}` (or `{email,password}`); username is case-insensitive | 200 `{success,accessToken,user}` (`user.role`). No refresh cookie: the web app keeps the session itself | 401 `INVALID_CREDENTIALS`, 422, 429 |
| GET | /api/v1/resources | public | `?page=1&limit=12&q=` | 200 `{success,data,meta:{page,limit,total,totalPages}}` + `X-Cache` | 422 (for example `page=abc`) |
| GET | /api/v1/resources/:id | public | — | 200 | 404 (unknown or malformed id) |
| POST | /api/v1/bookings | student | `{resourceId, quantity?=1, startDate?=today, endDate?=start+7d, purpose?}` (`equipmentId` accepted as an alias) | 201 | 401, 403, 404, **409 `NOT_ENOUGH_UNITS` "Not enough units left"**, 422 |
| GET | /api/v1/bookings/mine | student | `?status=` | 200 (the caller's own only) | 401, 403 |
| GET | /api/v1/bookings | staff, admin | `?status=&search=&page=&pageSize=` | 200 (everyone's) | 401, 403 |
| PATCH | /api/v1/bookings/:id/status | staff, admin | `{status}` (`pending`, `confirmed`, `completed`, `cancelled`, any case) | 200 | 401, 403, 404, **409 `INVALID_TRANSITION`**, 422 |
| PATCH | /api/v1/bookings/:id/cancel | owner, staff, admin | — | 200 | 401, 404 (another student's booking), 409 |
| POST | /api/v1/waitlist | student | `{resourceId, quantity?=1}` | 201 joined, 200 already waiting (quantity updated, place kept); body has `position` | 401, 403, 404, **409 `UNITS_AVAILABLE`** (units are free: book instead), **409 `MORE_THAN_TOTAL`**, 422 |
| GET | /api/v1/waitlist/mine | student | — | 200 entries with `position` and `notifiedAt` | 401, 403 |
| DELETE | /api/v1/waitlist/:resourceId | student | — | 204 | 401, 403, 404 (not waiting), 422 |
| GET | /api/v1/insights | staff, admin | — | 200 `{totals, utilization, categories, topItems, weekly[8], overdue, waitlist}` | 401, 403 |
| POST | /api/v1/bookings/:id/remind | staff, admin | — | 200 `{loanId, daysOverdue, remindedAt}`; sends `loan:reminder` | 401, 403, 404, **409 `NOT_OVERDUE`** |
| GET | /health | public | — | 200 `{status:"healthy",uptime,timestamp,dependencies:{mongodb,redis}}` | 503 `status:"unhealthy"` (MongoDB down) |

* **`limit`** defaults to 12; values above **50** are reduced to 50 (not rejected). A page past the end returns `data: []` with the correct `meta`.
* **`q`** is a literal, case-insensitive search on name, category and description.
* **Status changes move forward only:** `pending → confirmed`, `pending → cancelled`, `confirmed → completed`, `confirmed → cancelled`. A **backward** change (`completed → pending`) or a **skipped** one (`pending → completed`) returns **409 `INVALID_TRANSITION`**, and so does any change to a completed or cancelled booking. Completing or cancelling gives the units back exactly once, even under parallel requests.
* **"Staff only"** also admits admin, since an admin holds every staff permission.
* `/bookings/mine` is declared before the `/bookings/:id/...` routes.
* **GraphQL (read-only).** `POST /graphql` (Apollo Server) serves `equipmentList`, `equipment(id)` and `categories` from the same service and cache as `GET /api/v1/resources`. There are no mutations. GET requests need Apollo's preflight header (CSRF protection). An unknown id gives `null`; a bad `page` or `limit` gives a `BAD_USER_INPUT` error.
* **Waitlist order.** The queue is first come, first served (`createdAt`, then `_id`). When units come back the API walks the queue from the front, setting units aside for each entry, and stops at the first entry that does not fit. A notice is not a reservation: the units stay free for anyone, and a notified student keeps their claim for 24 hours. Requesting a loan for the item removes the entry.
* **Overdue.** Every loan body has `overdue: true|false` (confirmed and past `endDate`). The demo data has one overdue loan (Hot Air Rework Station, student3).
* **Socket ticket.** `POST /api/v1/socket-ticket` returns a 60-second ticket for the Socket.IO handshake (see realtime-events.md).
* **Metrics.** `GET /metrics` serves Prometheus text. It needs `Authorization: Bearer <METRICS_TOKEN>` when that variable is set (it is on Render).
* Login is rate-limited per **username + IP** (behind Vercel every login shares a few IPs). `TRUST_PROXY` sets Express `trust proxy` so the IP is the client's, not the proxy's.
* Bookings use the same atomic stock update as the midterm routes: of two students racing for the last unit, exactly one gets 201 and the other 409.

### Example: the 409 rule (midterm route)

```http
POST /api/v1/bookings
Authorization: Bearer eyJ…
Content-Type: application/json
x-correlation-id: exam-28

{ "resourceId": "6b303ed002a532a24937ed34", "quantity": 1 }
```

```json
HTTP/1.1 409 Conflict
x-correlation-id: exam-28

{ "success": false, "code": "NOT_ENOUGH_UNITS", "message": "Not enough units left",
  "correlationId": "exam-28", "details": { "availableQuantity": 0, "requestedQuantity": 1 } }
```

Real responses for every status code are in [`evidence/curl-v1.txt`](../evidence/curl-v1.txt), and [`server/requests.http`](../server/requests.http) has them as REST Client requests.

## Midterm endpoints (`/api`)

| Method | URI | Role | Body / Query | Success | Errors |
|---|---|---|---|---|---|
| POST | /auth/register | public | `{name,email,password}` (any `role` is ignored) | 201 `{accessToken,user}` + `rt` cookie | 422, 400 `EMAIL_DOMAIN_NOT_ALLOWED`, 409 `EMAIL_TAKEN`, 429 |
| POST | /auth/login | public | `{email,password}` or `{username,password}` | 200 `{accessToken,user}` + `rt` cookie | 422, 401 `INVALID_CREDENTIALS`, 429 |
| POST | /auth/refresh | `rt` cookie | — | 200 (token rotated) | 401 |
| POST | /auth/logout | `rt` cookie | — | 204 | — |
| GET | /auth/me | auth | — | 200 user | 401 |
| GET | /equipment | auth | `?search=&category=&available=true&page=1&pageSize=12&sort=name\|-name\|category\|newest` (`includeInactive=true` for staff) | 200 + `X-Cache` | 422, 401 |
| GET | /equipment/categories | auth | — | 200 + `X-Cache` | 401 |
| GET | /equipment/:id | auth | — | 200 + `X-Cache` | 404 |
| GET | /equipment/:id/available | auth | — | 200 `{equipmentId,availableQuantity,totalQuantity}` | 404 |
| POST | /equipment | staff, admin | `{name,description?,category,location?,imageUrl?,totalQuantity}` | 201 | 422, 401, 403 |
| PUT | /equipment/:id | staff, admin | same fields, partial; `isActive` | 200 | 422, 401, 403, 404, 409 `QUANTITY_BELOW_ON_LOAN` |
| DELETE | /equipment/:id | staff, admin | — (soft delete) | 204 | 403, 404, 409 `HAS_ACTIVE_LOANS` |
| POST | /equipment/:id/loans | student | `{quantity, startDate, endDate, purpose?}` | 201 | 422, 401, 403, 404, **409 `NOT_ENOUGH_UNITS`** |
| GET | /equipment/:id/loans | staff, admin | `?status=` | 200 | 403, 404 |
| GET | /loans | staff, admin | `?status=&search=&page=&pageSize=` | 200 | 403 |
| GET | /loans/me | auth (own loans) | `?status=` | 200 | 401 |
| GET | /loans/:id | owner, staff, admin | — | 200 | 404 (also for other students' loans) |
| PATCH | /loans/:id/confirm | staff, admin | — | 200 | 403, 404, 409 `INVALID_TRANSITION` |
| PATCH | /loans/:id/complete | staff, admin | — | 200 | 403, 404, 409 `INVALID_TRANSITION` |
| PATCH | /loans/:id/cancel | owner, staff, admin | — | 200 | 404, 409 `INVALID_TRANSITION` |
| GET | /dashboard/stats | auth | — (role-aware) | 200 | 401 |
| GET | /users | admin | `?search=&role=` | 200 | 403 |
| PATCH | /users/:id/role | admin | `{role}` | 200 | 400 `CANNOT_CHANGE_OWN_ROLE`, 403, 404 |
| GET | /activity | staff, admin | `?page=&pageSize=` | 200 | 403 |
| GET | /health | public | — | 200 `{instance, db, redis}` (this is `/api/health`; the load balancer uses it) | 503 (database down) |

## Aliases matching the design sheet

The handwritten API sheet used "booking" names. These routes call the same handlers:

| Design sheet | Implemented as |
|---|---|
| `GET /equipment/:id/available` | its own endpoint (above) |
| `POST /equipment/:id/bookings` | = `POST /equipment/:id/loans` |
| `GET /equipment/:id/bookings` | = `GET /equipment/:id/loans` |
| `GET /bookings/my` | = `GET /loans/me` (also `/loans/my`) |
| `PATCH /bookings/:id/approve` | = `PATCH /loans/:id/confirm` |
| `PATCH /bookings/:id/cancel` | = `PATCH /loans/:id/cancel` |
| `PATCH /bookings/:id/complete` | = `PATCH /loans/:id/complete` |

## Validation rules

* Search text (`search`) is matched literally and case-insensitively; regex characters are escaped.
* Loan quantity: integer 1–50. `startDate ≥ today`, `endDate > startDate`, at most 30 days.
* Equipment must be active, otherwise 404.
* Equipment `totalQuantity`: integer ≥ 0. Lowering it below the units currently on loan returns 409 `QUANTITY_BELOW_ON_LOAN`. Otherwise `available = newTotal − onLoan`.

## Example: the 409 rule

```http
POST /api/equipment/6b303ed002a532a24937ed34/loans
Authorization: Bearer eyJ…
Content-Type: application/json

{ "quantity": 3, "startDate": "2026-11-20", "endDate": "2026-11-23" }
```

```json
HTTP/1.1 409 Conflict
{ "success": false, "code": "NOT_ENOUGH_UNITS", "message": "Not enough units left",
  "correlationId": "3f0c…", "details": { "availableQuantity": 1, "requestedQuantity": 3 } }
```

## Error codes

`VALIDATION_ERROR` (422) · `INVALID_JSON` (400) · `EMAIL_DOMAIN_NOT_ALLOWED` (400) · `CANNOT_CHANGE_OWN_ROLE` (400) · `UNAUTHORIZED` / `INVALID_TOKEN` / `INVALID_CREDENTIALS` / `INVALID_REFRESH_TOKEN` (401) · `FORBIDDEN` (403) · `NOT_FOUND` / `ROUTE_NOT_FOUND` (404) · `EMAIL_TAKEN` / `NOT_ENOUGH_UNITS` / `INVALID_TRANSITION` / `QUANTITY_BELOW_ON_LOAN` / `HAS_ACTIVE_LOANS` / `UNITS_AVAILABLE` / `MORE_THAN_TOTAL` / `NOT_OVERDUE` / `CONFLICT` / `CONSTRAINT_VIOLATION` (409) · `PAYLOAD_TOO_LARGE` (413) · `TOO_MANY_REQUESTS` (429) · `INTERNAL_ERROR` (500)

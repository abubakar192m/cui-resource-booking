# API Contract

Base URL `/api`. The machine-readable version is [`server/openapi.json`](../server/openapi.json), served as Swagger UI at **`/api/docs`**.

* **Success:** `{ "success": true, "data": …, "meta"?: { page, pageSize, total, totalPages } }`
* **Error:** `{ "success": false, "code": "STRING_CODE", "message": "Human message", "details"?: … }`
* Enum values in responses are lowercase (`"pending"`, `"student"`).
* Ids are MongoDB ObjectIds (24 hex characters). A malformed or unknown id returns **404**, never 500.
* Validation errors return **422** with `code: "VALIDATION_ERROR"`, the first problem in `message`, and every problem in `details`.
* Loan status moves forward only. A backward, repeated or skipped change (for example `completed → cancelled`, or `pending → completed`) returns **409 `INVALID_TRANSITION`**.
* Authenticated routes need `Authorization: Bearer <accessToken>`.

## Endpoints

| Method | URI | Role | Body / Query | Success | Errors |
|---|---|---|---|---|---|
| POST | /auth/register | public | `{name,email,password}` (any `role` is ignored) | 201 `{accessToken,user}` + `rt` cookie | 422, 400 `EMAIL_DOMAIN_NOT_ALLOWED`, 409 `EMAIL_TAKEN`, 429 |
| POST | /auth/login | public | `{email,password}` | 200 `{accessToken,user}` + `rt` cookie | 422, 401 `INVALID_CREDENTIALS`, 429 |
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
| GET | /health | public | — | 200 `{db, redis}` | 503 (database down) |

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
  "details": { "availableQuantity": 1, "requestedQuantity": 3 } }
```

## Error codes

`VALIDATION_ERROR` (422) · `INVALID_JSON` (400) · `EMAIL_DOMAIN_NOT_ALLOWED` (400) · `CANNOT_CHANGE_OWN_ROLE` (400) · `UNAUTHORIZED` / `INVALID_TOKEN` / `INVALID_CREDENTIALS` / `INVALID_REFRESH_TOKEN` (401) · `FORBIDDEN` (403) · `NOT_FOUND` / `ROUTE_NOT_FOUND` (404) · `EMAIL_TAKEN` / `NOT_ENOUGH_UNITS` / `INVALID_TRANSITION` / `QUANTITY_BELOW_ON_LOAN` / `HAS_ACTIVE_LOANS` / `CONFLICT` / `CONSTRAINT_VIOLATION` (409) · `PAYLOAD_TOO_LARGE` (413) · `TOO_MANY_REQUESTS` (429) · `INTERNAL_ERROR` (500)

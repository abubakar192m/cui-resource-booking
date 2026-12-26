# Authentication & RBAC

## Authentication

```mermaid
sequenceDiagram
    participant B as Browser (React)
    participant A as API
    participant D as PostgreSQL

    B->>A: POST /auth/login {email, password}
    A->>D: find user, bcrypt.compare
    A->>D: store HMAC-SHA256(refreshToken), expires in 7 days
    A-->>B: { accessToken (JWT, 15 min), user }<br/>Set-Cookie: rt=… HttpOnly; SameSite=Lax; Path=/api/auth; Secure (prod)
    Note over B: access token kept in memory only (never localStorage)
    B->>A: GET /api/… Authorization: Bearer <JWT>
    A-->>B: 401 (token expired)
    B->>A: POST /auth/refresh (cookie sent automatically)
    A->>D: revoke old token (compare-and-set), store new one
    A-->>B: new accessToken + rotated rt cookie
    B->>A: retry original request
```

| Item | Implementation |
|---|---|
| Access token | JWT signed with `JWT_ACCESS_SECRET`, 15 min, claims `{ sub: userId, role }` |
| Refresh token | 64 random bytes, stored only as an HMAC-SHA256 hash, 7 days, **rotated** on every refresh, revoked on logout |
| Cookie | `rt`, `HttpOnly`, `SameSite=Lax`, `Secure` in production, `Path=/api/auth` |
| Passwords | bcrypt cost 10, minimum 8 characters |
| Registration | Always creates `STUDENT`. A `role` in the body is stripped by Zod. Optional `ALLOWED_EMAIL_DOMAIN` (e.g. `.edu.pk`) |
| Brute force | `express-rate-limit`: 20 requests / 15 min / IP on `/auth/login` and `/auth/register` |
| Client | Axios interceptor refreshes once on 401 and retries. Concurrent refreshes share one request. The session is restored on app load via `/auth/refresh` |

## RBAC matrix

| Operation | Student | Staff | Admin |
|---|---|---|---|
| View equipment (list / detail / availability) | ✅ | ✅ | ✅ |
| Create / update / deactivate equipment | ❌ 403 | ✅ | ✅ |
| Create loan | ✅ | ❌ 403 | ❌ 403 |
| View own loans (`/loans/me`) | ✅ | — | — |
| View a single loan | own only (otherwise **404**) | ✅ | ✅ |
| List all loans | ❌ 403 | ✅ | ✅ |
| List loans of one equipment (`/equipment/:id/loans`) | ❌ 403 | ✅ | ✅ |
| Confirm loan | ❌ 403 | ✅ | ✅ |
| Complete loan | ❌ 403 | ✅ | ✅ |
| Cancel loan | own only (otherwise 404) | any | any |
| Manage users / change roles | ❌ 403 | ❌ 403 | ✅ (not own role) |
| View activity log | ❌ 403 | ✅ | ✅ |

This refines the design sheet: **students** view the catalogue and create, view and cancel only their own loans (the sheet's "delete" is a cancel, so history is kept). **Staff** have full CRUD on the catalogue and read and manage every loan.

## Where each rule is enforced

| Rule | Code |
|---|---|
| Who is calling | `middleware/authenticate.js` verifies the JWT and sets `req.user = { id, role }` |
| Role gates | `middleware/authorize.js`, e.g. `authorize('STAFF','ADMIN')`, in each `*.routes.js` |
| Ownership | `loans.service.js`: a student asking for another student's loan gets **404**, so the loan's existence is not leaked |
| Loan owner | `userId` for a new loan is always `req.user.id`. A `userId` in the body is ignored |
| Self-demotion | `users.service.js` rejects a role change on your own account |
| Socket rooms | `realtime/socket.js` joins `user:{id}` and, for staff/admin, `staff`, based only on the verified JWT. No client-callable join handler exists |

Hiding menu items in the React app (`RoleRoute`, sidebar filtering) is only cosmetic. Every rule above is enforced by the server and covered by tests #2, #11, #18, #20 and the auth suite.

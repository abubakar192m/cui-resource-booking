# CUI Campus Resource Booking Service (Variant 0)

[![CI](https://github.com/abubakar192m/cui-resource-booking/actions/workflows/ci.yml/badge.svg)](https://github.com/abubakar192m/cui-resource-booking/actions/workflows/ci.yml)

Staff publish bookable **lab equipment** (with a quantity). Students browse it, request **loans** and cancel their own. Staff confirm, complete or cancel loans. Asking for more units than are left is refused with **409 "Not enough units left"**.

**Live app (Vercel):** https://cui-resource-booking.vercel.app · **Health:** https://cui-resource-booking.vercel.app/api/health · **API (Railway):** https://cui-booking-api-production-4389c1e6.up.railway.app/health ([deployment steps](docs/DEPLOY.md), [live checks](evidence/live/checks.txt)).

Muhammad AbuBakar · Reg. no. SP23-BAI-028 · CSC337 Advanced Web Technologies, final term.

| Variant | Catalogue resource (A) | Booking resource (B) | Rule that returns 409 | Live event |
|---|---|---|---|---|
| **0** | Lab equipment (quantity) | Loan | **Not enough units left** | **`availability:changed`** |

![Application architecture](docs/diagrams/application.png)

**Frontend (`web/`):** Next.js 15 App Router, React 19, TypeScript 5, Tailwind CSS 4, Auth.js v5 (Credentials), TanStack Query 5, Joi, Pino, Jest + React Testing Library, Playwright. Deployed on Vercel.

**Backend (`server/`):** Node.js 20+, Express 5, MongoDB with Mongoose, Redis (node-redis), Socket.IO with the Redis adapter, JWT access tokens with a rotating refresh cookie, bcrypt.js, Joi, Helmet, CORS, express-rate-limit, Pino, OpenAPI 3 with Swagger UI, Jest and Supertest, Docker Compose.

Deployed: web on Vercel; API and Redis on Railway; MongoDB on Atlas (Render needed a payment card, so the API went to Railway, which is also on the course tool list; `render.yaml` is kept for anyone with a Render account). The API serves both the midterm routes (`/api/...`) and the final-exam contract (`/api/v1/...`, see [docs/api-contract.md](docs/api-contract.md)).

## Final exam: where each item is

| Exam item | Files | Proof |
|---|---|---|
| Q1 routes `/`, `/resources`, `/resources/[id]`, `/dashboard` (+ `/staff`, `/login`), custom 404, nav bar, footer | `web/src/app/**/page.tsx`, `web/src/app/not-found.tsx`, `web/src/components/site-header.tsx`, `site-footer.tsx` | [DECISIONS.md](DECISIONS.md) |
| Q1 SSG, ISR (`revalidate`), SSR, Client Components, justified | `web/src/app/page.tsx` (SSG), `resources/page.tsx` (SSR), `resources/[id]/page.tsx` (ISR 60 s) | build table in [DECISIONS.md](DECISIONS.md) |
| Q2a TanStack Query list with loading and error states | `web/src/app/dashboard/my-loans.tsx` | `evidence/screens/` |
| Q2a create form, optimistic row, rollback, 409 message beside the form | `web/src/app/dashboard/loan-request-form.tsx` | `web/e2e/rollback.spec.ts`, `loan-request-form.test.tsx` |
| Q2b Credentials provider calls the API, role in the session | `web/src/auth.ts`, `web/src/auth.config.ts` | [docs/diagrams/auth-flow.png](docs/diagrams/auth-flow.png) |
| Q2b middleware protects `/dashboard` and `/staff`; role checked again on the server | `web/src/middleware.ts`, `web/src/app/staff/page.tsx`, `web/src/lib/route-helpers.ts` | `web/e2e/auth.spec.ts`, `route-handlers.test.ts` |
| Q3 two component tests | `web/src/components/__tests__/resource-card.test.tsx`, `web/src/app/dashboard/__tests__/loan-request-form.test.tsx` | `npm test` |
| Q3 Playwright test + Supertest fallback | `web/e2e/*.spec.ts`, `web/src/app/api/__tests__/route-handlers.test.ts`, `server/tests/v1.test.js` | `npm run test:e2e` |
| Q3 test screenshot | | [evidence/tests.png](evidence/tests.png) |
| Q4.1 `/api/health` 200 / 503 | `web/src/app/api/health/route.ts`, `server/src/app.js` (`/health`) | [evidence/health.txt](evidence/health.txt) |
| Q4.2 Pino logs sharing one correlation id | `web/src/middleware.ts`, `web/src/lib/logger.ts`, `server/src/middleware/correlationId.js` | [evidence/logs.txt](evidence/logs.txt) |
| Q4.3 Vercel deployment, API URL in Vercel settings (`API_BASE_URL`, not committed) | [docs/DEPLOY.md](docs/DEPLOY.md) | https://cui-resource-booking.vercel.app, [evidence/live/](evidence/live/checks.txt) |

A plain guide to the code, question by question: [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md).

### Extras

| Extra | Where | Test |
|---|---|---|
| Live updates: stock changes for everyone, own loan changes for the student, socket opened with a 60 s ticket from a Next.js route (never the access token) | `web/src/lib/live.tsx`, `web/src/app/api/socket-ticket/route.ts`, `server/src/realtime/tickets.js` | `live.test.tsx`, `socket-ticket.test.ts`, `e2e/live.spec.ts`, `server/tests/socket.test.js` |
| Staff equipment management at `/staff/equipment`: add, edit, remove; removing an item with pending or confirmed loans is refused (409), and so is a total below the units on loan | `web/src/app/staff/equipment/*`, `web/src/app/api/staff/equipment/**` | `equipment-manager.test.tsx`, `staff-equipment.test.ts`, `e2e/staff-equipment.spec.ts`, `server/tests/equipment.test.js` #21 |
| Student cancel button with an optimistic update: the row shows "Cancelled" at once and rolls back with the API's message if refused | `web/src/app/dashboard/my-loans.tsx` | `cancel-loan.test.tsx`, `e2e/loan.spec.ts` |
| Metrics: `GET /metrics` (prom-client: requests by route pattern and status, latency histogram, loans created vs "Not enough units left", process metrics). `docker compose --profile monitoring up -d` starts Prometheus (:9090) and Grafana (:3001) with the saved **CUI Booking API** dashboard | `server/src/metrics.js`, `monitoring/`, `docker-compose.yml` | `server/tests/metrics.test.js`; [evidence/metrics/](evidence/metrics/) |
| Circuit breaker (opossum) around every web-to-API call: opens when half of 5+ calls in 30 s fail (5xx or no answer), fails fast for 15 s, then tries one call. A 4xx never counts as a failure | `web/src/lib/api.ts` | `web/src/lib/__tests__/api-breaker.test.ts` |
| Quality evidence: Lighthouse (`/` 93/100/100/100, `/resources` 89/100/100/100, mobile), autocannon (list 1,191 vs 210 req/s with and without Redis), ZAP baseline (0 FAIL; security headers added) | `web/next.config.ts` (headers) | [evidence/quality/](evidence/quality/README.md) |
| Read-only GraphQL (Apollo Server 6) at `POST /graphql`: `equipmentList(q, category, page, limit)`, `equipment(id)`, `categories`; same service and Redis cache as the REST list; no mutations | `server/src/graphql/index.js` | `server/tests/graphql.test.js` |
| GitHub Actions: API lint and tests, web lint, type check, tests and build, then Playwright, with MongoDB and Redis as service containers | [.github/workflows/ci.yml](.github/workflows/ci.yml) | every push; [evidence/ci-run.txt](evidence/ci-run.txt) |

### Features beyond the brief

| Feature | How it works | Where | Test |
|---|---|---|---|
| **Waitlist with live "your turn" notices** | After "Not enough units left" the form offers **Join the waitlist**. When units come back (a loan returned or cancelled, or staff add units) the API walks the queue in strict first-come order and sends `waitlist:available` to each student whose units now fit, stopping at the first that does not, so a small request never jumps a bigger one that joined earlier. Each notice is marked with a conditional update, so two returns at the same moment notify a student once. The student sees a notice on any page, and the dashboard shows the place in line ("2nd in line", "Your turn"). Booking the item removes the entry; leaving is optimistic with rollback | `server/src/modules/waitlist/`, `web/src/app/dashboard/waitlist.tsx`, `web/src/lib/live.tsx` | `server/tests/waitlist.test.js`, `waitlist.test.tsx`, `e2e/waitlist.spec.ts` |
| **Staff insights** at `/staff/insights` | MongoDB aggregation pipelines (`$group`, `$lookup`, `$dateTrunc`): pending / on loan / overdue / units in use, eight weeks of requests (with a table view), units in use by category, most requested items, waitlist demand (what to buy more of) | `server/src/modules/insights/`, `web/src/app/staff/insights/` | `server/tests/waitlist.test.js`, `e2e/waitlist.spec.ts` |
| **Overdue loans and live reminders** | A confirmed loan past its end date is flagged `overdue` in every loan response; students see "Overdue: please return". Staff press **Remind** and the student gets a `loan:reminder` notice live; the reminder is written to the activity log | `server/src/utils/serializers.js`, `insights.service.js` | `server/tests/waitlist.test.js`, `live.test.tsx` |
| **Calendar export** | "Add return date to calendar" downloads an RFC 5545 `.ics` file: an all-day return event with a reminder the day before (own code, about 70 lines) | `web/src/lib/ics.ts`, `web/src/app/api/bookings/[id]/calendar/route.ts` | `ics.test.ts`, `waitlist.test.ts` |
| **Postman collection run by Newman in CI** | 20 requests and 40 assertions against a real, freshly seeded API: login, 409, waitlist, insights, socket ticket, GraphQL, and the correlation id echoed on every response | [postman/](postman/cui-booking.postman_collection.json), `npm run test:api -w server` | [evidence/newman.txt](evidence/newman.txt); CI job `server` |

Screens: [waitlist joined](evidence/screens/12-waitlist-joined.png) · [staff insights](evidence/screens/13-staff-insights.png) · [live reminder](evidence/screens/14-live-reminder.png).

## Design documents

| Deliverable | File |
|---|---|
| Application and infrastructure diagrams (Draw.io sources + exported images) | [docs/architecture.md](docs/architecture.md), [docs/diagrams/](docs/diagrams/) |
| Auth flow (Next.js, Auth.js, API) | [docs/diagrams/auth-flow.png](docs/diagrams/auth-flow.png), [docs/architecture.md](docs/architecture.md#auth-flow) |
| Deployment (Atlas, Railway, Vercel; Render alternative) | [docs/DEPLOY.md](docs/DEPLOY.md), [render.yaml](render.yaml) |
| Rendering decisions (web) | [DECISIONS.md](DECISIONS.md) |
| Data model (schemas, invariants, loan state machine) | [docs/data-model.md](docs/data-model.md) |
| API contract sheet | [docs/api-contract.md](docs/api-contract.md) · Swagger UI at `/api/docs` · [server/openapi.json](server/openapi.json) |
| Auth and RBAC matrix | [docs/rbac.md](docs/rbac.md) |
| Real-time event catalogue | [docs/realtime-events.md](docs/realtime-events.md) |
| Caching plan | [docs/caching-plan.md](docs/caching-plan.md) |

## How the seven rules are met

| # | Rule | Where | Tests |
|---|---|---|---|
| 1 | Staff (and admin) have full CRUD on equipment; students only read it | `authorize('STAFF','ADMIN')` in `equipment.routes.js` | `equipment.test.js` #2–#4 |
| 2 | A student creates loans and reads or cancels only their own | loan owner is always `req.user.id`; another student's loan answers 404 (`loans.service.js`) | `loans.test.js` #7, #11, #12 |
| 3 | Staff list all loans, and the loans of one item through a nested URI | `GET /api/loans`, `GET /api/equipment/:id/loans` | `loans.test.js` #19 |
| 4 | A loan moves forward only: pending → confirmed → completed, or cancelled | `loan.stateMachine.js` + an update that filters on the current status | `loans.test.js` #13–#17 |
| 5 | Asking for more units than are available returns 409 "Not enough units left" | one atomic `findOneAndUpdate` with `availableQuantity: { $gte: qty }`, plus a collection validator | `loans.test.js` #8, `concurrency.test.js` (parallel races, last unit) |
| 6 | Browsing equipment is cached in Redis and invalidated on every write that changes it | list/detail/category keys + a separate stock hash, `X-Cache` header | `cache.test.js` #5, #6, `redis-down.test.js` |
| 7 | Loan changes are pushed live: own loan updates to the owner only; `availability:changed` to everyone | Socket.IO rooms `user:{id}` and `staff`, chosen by the server from the JWT | `socket.test.js` #22–#24 |

## Setup from a clean clone

Prerequisites: **Node.js 20+** and **Docker Desktop** (running).

```bash
git clone https://github.com/abubakar192m/cui-resource-booking.git
cd cui-resource-booking
cp .env.example server/.env   # the defaults work for local development
docker compose up -d          # MongoDB 8 on :27017 and Redis 7 on :6379
npm install                   # root and server (npm workspaces)
npm run db:seed               # 8 demo users, 27 equipment items, 11 loans (safe to rerun)
npm run dev                   # API on http://localhost:4000
```

Then the web app, in a second terminal:

```bash
cd web
npm install
cp .env.example .env.local    # then set AUTH_SECRET, e.g. the output of: npx auth secret
npm run dev                   # http://localhost:3000
```

API docs: **http://localhost:4000/api/docs**. Health: **http://localhost:4000/health** (and `/api/health` for the load balancer).

**Port already taken?** If something else already listens on 27017 or 6379, start Compose with other host ports and use the same ports in `server/.env`:

```bash
MONGO_PORT=27018 REDIS_PORT=6380 docker compose up -d
# then in server/.env: MONGODB_URI=mongodb://localhost:27018/cui_booking
#                      TEST_MONGODB_URI=mongodb://localhost:27018/cui_booking_test
#                      REDIS_URL=redis://localhost:6380   TEST_REDIS_URL=redis://localhost:6380/1
```

(In PowerShell: `$env:MONGO_PORT=27018; docker compose up -d`.)

### Environment variables (`server/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `NODE_ENV` | `development` | `production` requires real JWT secrets and `MONGODB_URI` |
| `PORT` | `4000` | API port |
| `CLIENT_URL` | `http://localhost:3000` | Allowed CORS origin (the frontend) |
| `MONGODB_URI` | `mongodb://localhost:27017/cui_booking` | Database |
| `TEST_MONGODB_URI` | `mongodb://localhost:27017/cui_booking_test` | Test database; **dropped before every test run**, must differ from `MONGODB_URI` |
| `REDIS_URL` | `redis://localhost:6379` | Cache, rate-limit counters, Socket.IO adapter |
| `TEST_REDIS_URL` | `redis://localhost:6379/1` | Redis logical DB the tests may flush |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | dev placeholders | Signing secrets (required in production) |
| `ACCESS_TOKEN_TTL` | `15m` | Access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | Refresh token lifetime |
| `ALLOWED_EMAIL_DOMAIN` | empty | e.g. `.edu.pk` to restrict registration |
| `AUTH_RATE_LIMIT` | `20` | Login/register requests per 15 minutes per account + IP |
| `TRUST_PROXY` | `loopback` | Express `trust proxy`: `true`, `false`, a hop count such as `1`, or an address list. Set `1` behind Railway, Render or Vercel |
| `METRICS_TOKEN` | empty | Empty: `GET /metrics` is open (local Prometheus). Set: it needs `Authorization: Bearer <token>` (set one on the host) |
| `LOG_LEVEL` | `info` | Pino level (`silent` in tests) |

### Environment variables (`web/.env.local`, or Vercel project settings)

| Variable | Example | Meaning |
|---|---|---|
| `API_BASE_URL` | `http://localhost:4000` | The Express API. Read on the server only; the browser never calls the API itself |
| `AUTH_SECRET` | output of `npx auth secret` | Encrypts the session cookie. Required |
| `AUTH_TRUST_HOST` | `true` | Needed for `next start` outside Vercel |
| `AUTH_URL` | `https://<site>` | Optional; the site's own URL when behind a proxy that hides it |
| `NEXT_PUBLIC_SOCKET_URL` | `http://localhost:4000` | Optional. Turns on live updates (Socket.IO with a 60 s ticket). Read at build time |
| `LOG_LEVEL` | `info` | Pino level for the web server |

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | API with `node --watch` (JSON logs) |
| `npm run dev:pretty -w server` | Same, with logs piped through `pino-pretty` (dev only) |
| `npm start` | API without watching |
| `npm run db:seed` | Wipes and reseeds the dev database (same result every run) and clears the equipment cache. With `NODE_ENV=production` it never wipes: it only inserts missing users and items |
| `npm test` | Everything: server Jest + Supertest (test database, Redis DB 1; MongoDB and Redis must be running), then the web Jest suite |
| `npm run test:server` / `npm run test:web` | One side only |
| `npm run test:e2e` | Playwright: builds the web app, starts it on :3100 with its own API on :4100 and a seeded `cui_booking_e2e` database |
| `npm run lint` | ESLint (server and web); `npm run typecheck --prefix web` for TypeScript |
| `npm run lb` | **Load-balanced mode:** balancer on :4000 with 2 API instances (:4001, :4002). `LB_INSTANCES=3` for more |
| `npm run lb:verify` | With `npm run lb` running: checks round-robin, cross-instance Socket.IO events and the shared rate limit |

## Demo accounts

All accounts use the password **`pass1234`** (seed data only). Sign in with the username or the email.

| Role | Username (email is `<username>@cui.edu.pk`) |
|---|---|
| Student | **`student1`**, `student`, `student2`, `student3` |
| Staff | **`staff1`**, `staff`, `staff2` |
| Admin | `admin` |

The seed has 27 items. **Thermal Camera** has 0 units left (good for the 409) and **Quadcopter Drone Kit** has exactly 1.

## Trying the rules by hand

Use Swagger UI at `/api/docs` (Authorize with the `accessToken` from the login response), the REST Client file [server/requests.http](server/requests.http), or curl. Real output of every case is in [evidence/curl-v1.txt](evidence/curl-v1.txt).

**Exam contract (`/api/v1`):**

```bash
curl -s -X POST localhost:4000/api/v1/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"student1","password":"pass1234"}'                 # 200 {accessToken, user}
curl -s 'localhost:4000/api/v1/resources?q=camera&limit=5'           # 200 {data, meta}
curl -s -X POST localhost:4000/api/v1/bookings -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"resourceId":"<Thermal Camera id>"}'   # 409 Not enough units left
curl -si localhost:4000/health -H 'x-correlation-id: exam-28'        # 200, header echoed
```

**GraphQL (read-only):**

```bash
curl -s localhost:4000/graphql -H 'Content-Type: application/json' \
  -d '{"query":"{ equipmentList(q: \"camera\", limit: 5) { items { name availableQuantity } pageInfo { total } } }"}'
```

**Midterm routes:**

1. **409 rule.** Log in as `student1`, pick an item from `GET /api/equipment`, and `POST /api/equipment/{id}/loans` with a `quantity` larger than `availableQuantity`. The answer is `409 { "message": "Not enough units left", "code": "NOT_ENOUGH_UNITS" }`.
2. **Ownership.** Log in as `student2@cui.edu.pk` and `GET /api/loans/{id}` for the first student's loan: **404 "Loan not found"**.
3. **Forward only.** As staff, `PATCH /api/loans/{id}/confirm`, then `/complete`; a later `/cancel` returns **409 `INVALID_TRANSITION`**.
4. **Caching.** Call `GET /api/equipment` twice: `X-Cache: MISS`, then `HIT`. After a staff `PUT /api/equipment/{id}` the next call is a `MISS` with the new data.
5. **Live events.** Connect a Socket.IO client with `auth: { token }`; creating or cancelling a loan emits `availability:changed` to everyone and `loan:updated` only to the owner and staff.

## Load balancer demo

1. Run `npm run lb`, then open http://localhost:4000/lb/status to see the healthy instances.
2. Call http://localhost:4000/api/health a few times. The `instance` field rotates api-1 → api-2 → …
3. Kill one instance, e.g. in PowerShell: `Stop-Process -Id (Get-NetTCPConnection -LocalPort 4002 -State Listen).OwningProcess`. Requests keep succeeding on the others, and the balancer restarts it within seconds.

## Tests

```text
server  12 suites · 121 tests  auth, equipment, cache, loans, concurrency, socket (+ tickets), redis-down, v1 (exam contract), schema, metrics, graphql,
                               waitlist + insights + reminders
web     14 suites · 61 tests   resource card, loan form (optimistic + rollback), cancel (optimistic), live updates and notices, equipment manager,
                               waitlist, calendar file, helpers, API circuit breaker, Route Handlers (Supertest), health
e2e     6 specs   · 10 tests   sign-in and role redirects, request a loan, 409 rollback, live updates (3 browsers), staff equipment,
                               waitlist notice and overdue reminder (2 browsers each)
api     Newman    · 40 checks  postman/cui-booking.postman_collection.json against a seeded API (npm run test:api -w server)
```

The concurrency tests fire parallel requests (`Promise.all`) at real MongoDB. With 5 units left, two requests for 3 each give exactly one 201 and one 409. Ten requests for 1 give exactly five successes. Eight students racing for the last unit give exactly one 201 and seven 409s, and stock never goes negative.

## Project layout

```
web/           Next.js app: src/app (pages, Route Handlers), src/components, src/lib, src/auth*.ts,
               src/middleware.ts · e2e/ (Playwright) · test/ (Jest mocks)
server/        Express API: src/modules/{auth,equipment,loans,waitlist,insights,users,dashboard,activity}, src/models,
               src/realtime, src/middleware, src/seed.js · openapi.json · tests/
loadbalancer/  Round-robin balancer for several API instances, and its checker
postman/       Postman collection (run by Newman in CI)
docs/          Design deliverables (Draw.io sources in docs/diagrams, Mermaid in the .md files)
```

## Security notes

* Access tokens are short-lived JWTs. The refresh token is an `HttpOnly`, `SameSite=Lax` cookie (`Secure` in production) scoped to `/api/auth`, stored only as a hash, and rotated on every use.
* `helmet`, CORS restricted to `CLIENT_URL`, 100 kb JSON limit, rate-limited login and register, Joi validation with unknown fields stripped on every input.
* Passwords, tokens, cookies and authorization headers are redacted from logs.
* `.env` files are git-ignored. Production refuses to start without real JWT secrets.
* Web responses carry a Content-Security-Policy, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` and `Permissions-Policy` (`web/next.config.ts`).
* Web: the API token stays inside the encrypted Auth.js cookie; the browser session holds only id, name and role. Route Handlers refuse cross-origin changes (403), answer 401 without a session and 403 for the wrong role, and pass API errors through with their status.

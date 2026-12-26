# CUI ResourceHub — Campus Resource Booking Service (Variant 0)

Staff publish bookable **lab equipment** (with a quantity). Students request **loans**. Staff approve and manage loans. Everyone sees availability live.

| Variant | Catalogue resource (A) | Booking resource (B) | Rule that returns 409 | Live event |
|---|---|---|---|---|
| **0** | Lab equipment (quantity) | Loan | **Not enough units left** | **`availability:changed`** |

**Stack:** Node 20+, Express 4, Prisma + PostgreSQL 16, Redis 7 (ioredis), Socket.IO 4 + Redis adapter, JWT + refresh-cookie auth, Zod, Vitest + Supertest. The frontend uses React 18 + Vite, Tailwind + shadcn/ui (Radix), TanStack Query, React Router 6, framer-motion, sonner and recharts.

## Design documents

| Deliverable | File |
|---|---|
| Application & infrastructure diagrams | [docs/architecture.md](docs/architecture.md) |
| Data model (ERD + invariants + loan state machine) | [docs/data-model.md](docs/data-model.md) |
| API contract sheet | [docs/api-contract.md](docs/api-contract.md) · Swagger UI at `/api/docs` |
| Auth & RBAC matrix | [docs/rbac.md](docs/rbac.md) |
| Real-time event catalogue | [docs/realtime-events.md](docs/realtime-events.md) |
| Caching plan | [docs/caching-plan.md](docs/caching-plan.md) |

## How the seven mandatory rules are met

| # | Rule | Where |
|---|---|---|
| 1 | Staff (and admin) do full CRUD on equipment; students only read it | `authorize('STAFF','ADMIN')` in `equipment.routes.js` · tests #2–#4 |
| 2 | A student creates loans and reads or cancels only their own | `userId = req.user.id`; ownership check → 404 in `loans.service.js` · tests #11, #12 |
| 3 | Staff list all loans and the loans of one item (nested URI) | `GET /api/loans`, `GET /api/equipment/:id/loans` · test #19 |
| 4 | Loans only move forward | `loan.stateMachine.js` + compare-and-set update · tests #13–#17 |
| 5 | Over-requesting returns 409 `Not enough units left` | Atomic conditional `UPDATE` + CHECK constraints · tests #8–#10 |
| 6 | Browsing equipment is cached | Redis list/detail/category keys + separate stock hash, `X-Cache` header · tests #5, #6 |
| 7 | Live pushes: own loan updates only; availability for everyone | Socket.IO rooms `user:{id}` / `staff` + broadcast · tests #22–#24 |

## Setup

Prerequisites: **Node.js 20+** and either **Docker** or the no-Docker fallback below.

```bash
cd cui-resource-booking
cp .env.example server/.env        # defaults work for local development
cp client/.env.example client/.env # optional; defaults use the Vite proxy

docker compose up -d               # PostgreSQL 16 (cui_booking + cui_booking_test) and Redis 7
npm install                        # installs root, server and client (npm workspaces)
npm run db:migrate                 # prisma migrate dev (includes the CHECK-constraint migration)
npm run db:seed                    # demo users, 14 equipment items, 11 loans
npm run dev                        # API on :4000 and web app on :5173
```

Open **http://localhost:5173**. API docs: **http://localhost:4000/api/docs**.

### Without Docker

```bash
npm run db:local    # in its own terminal: real PostgreSQL 16 from npm binaries on :5432, data in ./.pgdata
```

Redis must still be running locally on `:6379` (any version ≥ 3 works; the code avoids Redis-4+-only commands). If Redis is down, the API still works: caching is skipped and Socket.IO uses its in-memory adapter.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Server (nodemon) + client (Vite) together |
| `npm test` | Server suite (real PostgreSQL test DB + Redis DB 1), then client component tests |
| `npm run lint` | ESLint on both packages |
| `npm run format` | Prettier |
| `npm run build` | Production build of the client into `client/dist` |
| `npm run dev:lb` | **Load-balanced mode:** load balancer on :4000 with 2 API instances (:4001, :4002) + client. Use `LB_INSTANCES=3` for more |
| `npm run lb:verify` | With `dev:lb` running, checks round-robin, cross-instance Socket.IO events and the shared rate limit |

## Demo accounts

All accounts use the password **`Password123!`** (development seed only). The login page also has quick-fill buttons in dev mode.

| Role | Email |
|---|---|
| Admin | `admin@cui.edu.pk` |
| Staff | `staff@cui.edu.pk`, `staff2@cui.edu.pk` |
| Student | `student@cui.edu.pk`, `student2@cui.edu.pk`, `student3@cui.edu.pk` |

## Demo script

1. **Two browsers.** Sign in as `student@cui.edu.pk` in one window and `staff@cui.edu.pk` in another (use a private window for the second, because the refresh cookie is per browser profile). Both topbars show **● Live**.
2. **Live request.** The student opens *Oscilloscope* and requests **2 units**. The staff window toasts "New loan request…", the *All Loans* pending badge increments, and the stock number drops **live** in every open catalogue, with a pulse.
3. **Private updates.** Staff confirm the loan in *All Loans*. Only that student gets the toast "Your loan for Oscilloscope was confirmed ✅". A third browser signed in as `student2` gets nothing.
4. **409 rule.** The student types a quantity larger than what is left and submits. An inline alert says **"Not enough units left — Only N units left"**, and the stepper limit updates.
5. **Ownership.** Signed in as `student2`, open *My Loans*, open a loan, and paste its `/loans/<id>` URL into the first student's window. They get a **404 "Loan not found"** page.
6. **Caching.** Open DevTools → Network, refresh the catalogue twice, and inspect `GET /api/equipment`. The response header shows `X-Cache: MISS`, then `X-Cache: HIT`. Edit an item as staff and the next load is a `MISS` with the new data.

## Load balancer demo

1. Run `npm run dev:lb`, then open http://localhost:4000/lb/status to see the healthy instances.
2. Refresh http://localhost:4000/api/health a few times. The `instance` field rotates api-1 → api-2 → …
3. In the app, hover over **● Live** to see which instance holds your WebSocket. Put the student and staff windows on different instances: the live toasts still arrive (Redis adapter).
4. Kill one instance, e.g. in PowerShell: `Stop-Process -Id (Get-NetTCPConnection -LocalPort 4002 -State Listen).OwningProcess`. Requests keep succeeding on the others, and the balancer restarts it within seconds.

## Tests

```text
server  6 files · 46 tests   auth, equipment, cache, loans, concurrency, socket (spec tests #1–#24 + extras)
client  1 file  · 15 tests   LoanStatusBadge, StockBar, RoleRoute
```

The concurrency tests fire parallel requests (`Promise.all`) at real PostgreSQL. With 5 units left, two requests for 3 each give exactly one 201 and one 409. Ten requests for 1 give exactly five successes, and stock never goes negative.

## Project layout

```
server/   Express API (src/modules/{auth,equipment,loans,users,dashboard,activity}, realtime/, middleware/)
          prisma/ (schema, migrations incl. CHECK constraints, seed) · openapi.yaml · tests/
client/   React app (pages/, components/{ui,layout,equipment,loans,dashboard}, hooks/, context/, lib/)
docs/     Design deliverables (Mermaid diagrams)
scripts/  local-db.mjs — PostgreSQL without Docker
```

## Security notes

* Access tokens live only in memory. The refresh token is an `HttpOnly`, `SameSite=Lax` cookie (`Secure` in production) scoped to `/api/auth`, stored hashed, and rotated on every use.
* `helmet`, CORS restricted to `CLIENT_URL`, 100 kb JSON limit, rate-limited login and register, Zod validation on every input.
* `.env` files are git-ignored. Production refuses to start without real JWT secrets.

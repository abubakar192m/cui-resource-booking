# Application & Infrastructure Architecture — Variant 0

Lab equipment (with a quantity) is lent to students as **loans**. The rule that returns 409 is **"Not enough units left"**, and the live event everyone receives is **`availability:changed`**.

The diagrams are drawn in Draw.io. Sources (open in draw.io or the VS Code Draw.io extension):

| Diagram | Source | Exported image |
|---|---|---|
| Application architecture | [`diagrams/application.drawio`](diagrams/application.drawio) | `diagrams/application.png` |
| Infrastructure (Vercel, Render, Atlas, local) | [`diagrams/infrastructure.drawio`](diagrams/infrastructure.drawio) | `diagrams/infrastructure.png` |
| Auth flow (sign in, protected page, loan request) | [`diagrams/auth-flow.drawio`](diagrams/auth-flow.drawio) | `diagrams/auth-flow.png` |

![Application architecture](diagrams/application.png)

The Mermaid versions below show the same thing as text.

## Application architecture

```mermaid
flowchart LR
    S[Student browser] -->|HTTPS| NMW
    T[Staff browser] -->|HTTPS| NMW
    subgraph WEB["Next.js 15 app (web/, Vercel)"]
        NMW[middleware: correlation id, sign-in and role redirects]
        NMW --> PG[Server Component pages: SSG / SSR / ISR]
        NMW --> RH[Route Handlers /api/bookings, /api/staff/*, /api/health]
        NMW --> NA[Auth.js Credentials /api/auth/*]
        PG --> CC[Client Components: TanStack Query list + optimistic form]
        CC -->|fetch, same origin| RH
    end
    RH -->|REST + Bearer + x-correlation-id| MW
    PG -->|GET /api/v1/resources| MW
    NA -->|POST /api/v1/auth/login| MW
    subgraph API["Express 5 API (Node.js)"]
        MW[helmet · CORS · Pino request log · rate limit · authenticate · authorize · Joi validate]
        MW --> AUTH[auth]
        MW --> EQ[equipment]
        MW --> LOAN[loans]
        MW --> MISC[users · activity · dashboard]
        EQ --> CACHE[equipment.cache]
        LOAN --> CACHE
        LOAN --> RT[realtime: Socket.IO rooms]
        EQ --> RT
    end
    AUTH & EQ & LOAN & MISC --> M[(MongoDB via Mongoose)]
    CACHE --> R[(Redis)]
    RT -. adapter pub/sub .-> R
```

## Auth flow

![Auth flow](diagrams/auth-flow.png)

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as Next.js (middleware, Auth.js, Route Handlers)
    participant A as Express API /api/v1
    B->>N: POST /api/auth/callback/credentials {username, password}
    N->>A: POST /api/v1/auth/login
    A-->>N: 200 {accessToken, user {id, name, role}} or 401
    N-->>B: encrypted session cookie (id, role, API token); session JSON has id, name, role only
    B->>N: GET /dashboard or /staff
    N-->>B: no session → 307 /login · student on /staff → 307 /forbidden
    N->>N: page calls auth() and checks the role again
    B->>N: POST /api/bookings (same origin)
    N->>A: POST /api/v1/bookings, Bearer token, x-correlation-id
    A-->>N: 201, or 409 "Not enough units left"
    N-->>B: same status and message (the form rolls back on 409)
```

## Request flow: student requests a loan (inside the API)

```mermaid
sequenceDiagram
    participant C as Student client
    participant A as API
    participant M as MongoDB
    participant R as Redis
    participant W as Other clients
    C->>A: POST /api/equipment/:id/loans {quantity, dates}
    A->>A: authenticate (JWT) · authorize(STUDENT) · Joi validate
    A->>M: findOneAndUpdate({_id, isActive, availableQuantity ≥ q}, {$inc: -q})
    alt no match
        A-->>C: 409 "Not enough units left" (or 404 if no such item)
    else matched
        A->>M: Loan.create(...) (on failure: $inc +q back, then error)
        A->>M: ActivityLog.create(...)
        A->>R: HINCRBY equipment:stock id -q
        A-)W: availability:changed (everyone)
        A-)W: loan:created (staff room + owner)
        A-->>C: 201 loan
    end
```

## Layers inside the API

`routes → controller (HTTP only) → service (business rules) → Mongoose models`

| Layer | What it does |
|---|---|
| Middleware | `helmet`, CORS (only `CLIENT_URL`, credentials), JSON limit 100 kb, Pino request log, rate limit on login/register, `authenticate`, `authorize(...roles)`, `validate` (Joi; parsed values in `req.validated`, because Express 5's `req.query` is read-only) |
| Controllers | Read the request, call one service function, send `{ success, data, meta? }` |
| Services | Ownership checks, the state machine, atomic stock updates, cache updates, socket events **after** the database write |
| Errors | `ApiError` → `{ success: false, code, message, details? }`. Validation is 422, malformed or unknown ids 404, rule breaks 409 |

## Infrastructure

![Infrastructure](diagrams/infrastructure.png)

Production: the Next.js app on **Vercel**, the API on a **Render** web service with **Render Key Value** (Redis), and **MongoDB Atlas** M0. Steps: [DEPLOY.md](DEPLOY.md). Local development and tests (below) run everything on one machine with Docker Compose.

```mermaid
flowchart TB
    B[Browsers / Postman / REST Client] -->|HTTP / WS| LB
    subgraph Host["Developer machine or any Docker host"]
        LB["Optional load balancer :4000<br/>round-robin + sticky Socket.IO"]
        LB --> A1[api-1] & A2[api-2] & AN[api-N]
        subgraph Compose[Docker Compose]
            MG[(mongo:8)]
            RD[(redis:7-alpine)]
        end
        A1 & A2 & AN --> MG
        A1 & A2 & AN -.-> RD
    end
```

Without the load balancer, one API runs on :4000 (`npm run dev`).

## Load balancer (implemented)

`npm run lb` starts the balancer on :4000 and two API instances on :4001 and :4002 (`LB_INSTANCES=3` for more). It is plain `node:http`: round-robin for requests, a sticky cookie for Socket.IO long-polling, WebSocket upgrades forwarded as raw sockets, health checks every 3 s, and one retry of a failed GET on another instance. `npm run lb:verify` checks round-robin, cross-instance Socket.IO delivery through the Redis adapter, and that the login rate limit is shared through Redis.

## Scaling notes

* MongoDB is the single source of truth for stock. Redis can be lost at any time: the API logs a warning and reads from MongoDB, and Socket.IO falls back to its in-memory adapter (single instance).
* API instances keep no state of their own, so any number can run behind the balancer.
* The Next.js app keeps no server state either: the session lives in an encrypted cookie, so Vercel can run any number of function instances.

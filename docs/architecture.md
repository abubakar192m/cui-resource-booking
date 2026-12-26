# Application & Infrastructure Architecture — Variant 0

| Variant | Catalogue resource (A) | Booking resource (B) | 409 rule | Live event |
|---|---|---|---|---|
| 0 | Lab equipment (quantity) | Loan | Not enough units left | `availability:changed` |

## Infrastructure diagram

This follows the design sheet: Frontend → Load balancer → API (auth, cache check) → booking service → shared database, with Socket.IO pushing availability changes.

```mermaid
flowchart TD
    subgraph Clients
        S[Student browser<br/>React SPA]
        T[Staff / Admin browser<br/>React SPA]
    end

    CDN[(CDN<br/>static JS/CSS/fonts)]
    LB[Load balancer / Nginx<br/>TLS, sticky sessions for WebSocket]

    subgraph API["Express API instances (stateless, N replicas)"]
        GW[API gateway layer<br/>helmet · CORS · rate limit · JWT authenticate · RBAC authorize · Zod validate]
        AUTH[Auth module]
        EQ[Equipment module<br/>catalogue CRUD]
        LOAN[Loan / booking service<br/>state machine · atomic stock]
        DASH[Dashboard · Users · Activity]
        IO[Socket.IO server<br/>JWT handshake · rooms]
    end

    REDIS[(Redis<br/>catalogue cache · stock hash · pub/sub)]
    PG[(PostgreSQL<br/>shared database)]

    S & T -->|static assets| CDN
    S & T -->|HTTPS /api| LB
    S & T <-->|WSS /socket.io| LB
    LB --> GW
    LB <--> IO
    GW --> AUTH & EQ & LOAN & DASH
    EQ -->|"1. cache hit?"| REDIS
    EQ -->|"2. miss → query"| PG
    LOAN -->|transaction| PG
    LOAN -->|after commit: stock write-through| REDIS
    LOAN -->|after commit: emit| IO
    EQ -->|after commit: invalidate + emit| IO
    IO <-->|"@socket.io/redis-adapter"| REDIS
    AUTH --> PG
    DASH --> PG
```

## Request flow: student requests a loan

```mermaid
sequenceDiagram
    autonumber
    participant B as Student browser
    participant A as API (Express)
    participant P as PostgreSQL
    participant R as Redis
    participant O as Other browsers

    B->>A: POST /api/equipment/:id/loans (Bearer JWT)
    A->>A: authenticate → authorize('STUDENT') → validate body
    A->>P: BEGIN
    A->>P: UPDATE Equipment SET available = available - q<br/>WHERE id AND isActive AND available >= q RETURNING
    alt 0 rows
        P-->>A: (row lock released)
        A-->>B: 409 NOT_ENOUGH_UNITS {availableQuantity, requestedQuantity}
    else 1 row
        A->>P: INSERT Loan (userId = token subject), INSERT ActivityLog
        A->>P: COMMIT
        A->>R: HINCRBY equipment:stock id -q (only if cached)
        A-->>O: availability:changed (broadcast)
        A-->>O: loan:created (staff room + owner)
        A-->>B: 201 Loan
    end
```

## Layers inside the API

`routes → controller (HTTP only) → service (business rules, transactions) → Prisma`

| Layer | Responsibility |
|---|---|
| Middleware | `helmet`, CORS (only `CLIENT_URL`, credentials), JSON limit 100 kb, rate limit on login/register, `authenticate`, `authorize(...roles)`, `validate(zod)`, `errorHandler` |
| Controllers | Read `req`, call a service, shape `{ success, data, meta }` |
| Services | Ownership checks, state machine, transactions, cache, emits **after commit** |
| Realtime | `realtime/socket.js` — handshake auth, server-assigned rooms, emit helpers |

## Load balancer (implemented)

`loadbalancer/server.mjs` is a real reverse proxy on **:4000**. It starts and supervises N API replicas (default 2, on :4001, :4002, …).

```mermaid
flowchart LR
    B[Browsers] -->|HTTP + WebSocket| LB["Load balancer :4000<br/>round-robin · health checks · failover"]
    LB --> A1["api-1 :4001"]
    LB --> A2["api-2 :4002"]
    LB --> A3["api-N …"]
    A1 & A2 & A3 <-->|"pub/sub (Socket.IO adapter)<br/>cache · shared rate limit"| R[(Redis)]
    A1 & A2 & A3 --> P[(PostgreSQL)]
```

| Feature | How |
|---|---|
| Distribution | Round-robin over healthy instances. Each response carries `X-Upstream` (chosen by the LB) and `X-Instance-Id` (set by the API) |
| Health checks | `GET /api/health` on every instance every 3 s. A failing instance leaves the rotation and rejoins when it passes |
| Failover | A crashed instance is removed at once and restarted with backoff. Failed `GET`/`HEAD` requests are retried on another instance; request bodies of writes cannot be replayed, so writes get a 502 |
| WebSockets | Upgrades are proxied. One long-lived connection needs no stickiness |
| Socket.IO polling fallback | Pinned to one instance with the `lb_node` cookie, because a polling session lives in one process's memory |
| Events across instances | The Redis adapter delivers an emit from api-2 to a student connected to api-1 |
| Rate limit | The login/register limit is stored in Redis (`ratelimit:auth:*`), so 20 attempts per 15 min holds across all replicas |
| Status page | `GET /lb/status` lists each instance's health, request count and failures |

Run it with `npm run dev:lb` (or `LB_INSTANCES=3 npm run dev:lb`) and verify it with `npm run lb:verify`. In production the same role is played by Nginx or a cloud load balancer. Setting `LB_TARGETS=http://host1:4000,http://host2:4000` makes this balancer front existing servers instead of spawning them.

## Scaling notes

* API instances hold no session state (JWT + Redis), so they scale horizontally behind the load balancer.
* The Socket.IO Redis adapter fans each emit out to every instance, so a student connected to instance B still receives an event raised on instance A.
* The load balancer needs sticky sessions only for Socket.IO's HTTP long-polling fallback. Pure WebSocket transport works without them.
* PostgreSQL is the single source of truth for stock. Redis can be lost at any time: the API logs a warning and reads from the database.
* The CDN serves only the built frontend (`client/dist`). API responses are not CDN-cached because they are per-user and authenticated.

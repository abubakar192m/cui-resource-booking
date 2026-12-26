# Application & Infrastructure Architecture — Variant 0

Lab equipment (with a quantity) is lent to students as **loans**. The rule that returns 409 is **"Not enough units left"**, and the live event everyone receives is **`availability:changed`**.

The diagrams are drawn in Draw.io. Sources (open in draw.io or the VS Code Draw.io extension):

| Diagram | Source | Exported image |
|---|---|---|
| Application architecture | [`diagrams/application.drawio`](diagrams/application.drawio) | `diagrams/application.png` |
| Infrastructure | [`diagrams/infrastructure.drawio`](diagrams/infrastructure.drawio) | `diagrams/infrastructure.png` |

The Mermaid versions below show the same thing as text.

## Application architecture

```mermaid
flowchart LR
    S[Student client] -->|REST + JWT| MW
    T[Staff / admin client] -->|REST + JWT| MW
    S -. WebSocket .-> RT
    T -. WebSocket .-> RT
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

## Request flow: student requests a loan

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
* The final term adds a Next.js frontend (on Vercel) and hosts this API on Render with MongoDB Atlas and Render Key Value; these docs will show that deployment once it exists.

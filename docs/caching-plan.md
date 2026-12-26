# Caching Plan

Browsing equipment is the most frequent read, so it is cached in **Redis**. Static assets go through a **CDN**. Both follow the design sheet ("CDN … Redis cache for frequent data").

The key idea: **static catalogue data and live stock are cached separately**. Loans change stock constantly but rarely change the catalogue, so a loan must not wipe the catalogue cache.

## Keys

| Key | Content | TTL | Invalidated / updated when |
|---|---|---|---|
| `equipment:list:{sha1(normalized query)}` | one page of equipment **static fields** + ids + total | 300 s | equipment create / update / delete → delete all `equipment:list:*` (**SCAN**, never `KEYS`) |
| `equipment:detail:{id}` | static fields of one item | 300 s | that item is updated or deleted |
| `equipment:categories` | distinct active categories | 600 s | any equipment create / update / delete |
| `equipment:stock` (HASH) | `{ equipmentId: availableQuantity }` | none (write-through) | after every committed loan create / cancel / complete (`HINCRBY` delta) and equipment change (`HMSET` absolute value) |

## Read flow: `GET /api/equipment`

```mermaid
flowchart TD
    A[Request] --> N[Normalize query<br/>fixed key order · lowercase search · defaults]
    N --> K{"GET equipment:list:sha1"}
    K -- HIT --> M
    K -- MISS --> D[(PostgreSQL<br/>static fields + count)] --> W["SET … EX 300"] --> M
    M[HMGET equipment:stock ids] --> F{any id missing?}
    F -- yes --> D2[("SELECT id, availableQuantity")] --> H[HMSET equipment:stock] --> G
    F -- no --> G[merge stock into page]
    G --> AV{"available=true?"}
    AV -- yes --> FL["filter &gt; 0, then paginate"] --> R
    AV -- no --> R["Respond + X-Cache: HIT/MISS"]
```

* `X-Cache: HIT | MISS` is set on list, detail and categories responses so the cache can be shown in DevTools (spec tests #5, #6).
* `available=true` is a live property, so that query caches the full matching list without paging. Filtering and pagination happen after the stock merge, which keeps `total` correct.

## Write flow (after commit)

| Change | Redis action |
|---|---|
| Loan created (−q) | `EVAL`: `HINCRBY equipment:stock id -q` only if the field exists |
| Loan cancelled / completed (+q) | the same with `+q` |
| Equipment created / updated / deactivated | delete list keys (SCAN), detail key and categories, then `HMSET` the fresh stock value |

Deltas are used for loans because they commute: two concurrent commits cannot leave a stale absolute value behind. A missing field is simply refilled from the database on the next read.

## Resilience

* The ioredis client runs with `enableOfflineQueue: false` and `maxRetriesPerRequest: 1`, so cache calls fail fast instead of hanging.
* Every cache call is wrapped. If Redis is down, the API logs a throttled warning and reads PostgreSQL, so the app keeps working, only slower.
* `GET /api/health` reports `redis: "down"` while still answering 200, because Redis is not the source of truth.

## Client-side caching

* TanStack Query `staleTime: 30 s`. `availability:changed` events patch cached lists in place, so the catalogue stays fresh without refetching.

## CDN (documented, not implemented)

* Serve `client/dist` (hashed JS/CSS/font files) from a CDN with `Cache-Control: public, max-age=31536000, immutable`, and `index.html` with `no-cache`.
* API responses are **not** CDN-cached: they are per-user, authenticated and live.

# Caching Plan

Browsing equipment is the most frequent read, so it is cached in **Redis**. Static assets of a frontend would go through a **CDN**. Both follow the design sheet ("CDN … Redis cache for frequent data").

The key idea: **static catalogue data and live stock are cached separately**. Loans change stock constantly but rarely change the catalogue, so a loan must not wipe the catalogue cache.

## Keys

| Key | Content | TTL | Invalidated / updated when |
|---|---|---|---|
| `equipment:list:{sha1(normalized query)}` | one page of equipment **static fields** + ids + total | 300 s | equipment create / update / delete → delete all `equipment:list:*` (**SCAN**, never `KEYS`) |
| `equipment:detail:{id}` | static fields of one item | 300 s | that item is updated or deleted |
| `equipment:categories` | distinct active categories | 600 s | any equipment create / update / delete |
| `equipment:stock` (HASH) | `{ equipmentId: availableQuantity }` | none (write-through) | after every committed loan create / cancel / complete (`HINCRBY` delta) and equipment change (`HSET` absolute value) |

## Read flow: `GET /api/equipment`

```mermaid
flowchart TD
    A[Request] --> N[Normalize query<br/>fixed key order · lowercase search · defaults]
    N --> K{"GET equipment:list:sha1"}
    K -- HIT --> M
    K -- MISS --> D[(MongoDB<br/>static fields + count)] --> W["SET … EX 300"] --> M
    M[HMGET equipment:stock ids] --> F{any id missing?}
    F -- yes --> D2[("find _id, availableQuantity")] --> H[HSET equipment:stock] --> G
    F -- no --> G[merge stock into page]
    G --> AV{"available=true?"}
    AV -- yes --> FL["filter &gt; 0, then paginate"] --> R
    AV -- no --> R["Respond + X-Cache: HIT/MISS"]
```

* `X-Cache: HIT | MISS` is set on list, detail and categories responses so the cache can be shown in DevTools (spec tests #5, #6).
* `available=true` is a live property, so that query caches the full matching list without paging. Filtering and pagination happen after the stock merge, which keeps `total` correct.

## Write flow (after the MongoDB write)

| Change | Redis action |
|---|---|
| Loan created (−q) | `EVAL`: `HINCRBY equipment:stock id -q` only if the field exists (Lua script, atomic in Redis) |
| Loan cancelled / completed (+q) | the same with `+q` |
| Equipment created / updated / deactivated | delete list keys (SCAN), detail key and categories, then `HSET` the fresh stock value |

Deltas are used for loans because they commute: two concurrent writes cannot leave a stale absolute value behind. A missing field is simply refilled from the database on the next read.

## Resilience

* The node-redis client runs with `disableOfflineQueue: true`, so cache calls fail at once while Redis is down instead of queueing, and it reconnects in the background (back-off up to 5 s).
* Every cache call goes through `safe()` in `equipment.cache.js`. If Redis is down, the API logs a throttled warning and reads MongoDB, so the app keeps working, only slower. Covered by `server/tests/redis-down.test.js`.
* The login rate limiter keeps its counters in Redis too and falls back to memory while Redis is down.
* `GET /api/health` reports `redis: "down"` while still answering 200, because Redis is not the source of truth.

## Frontend and CDN


## Caching in the Next.js app (final term)

| Layer | What | Freshness |
|---|---|---|
| Static pages (`/`, `/login`, `/forbidden`) | Built once, served from Vercel's CDN | Change only on deploy |
| ISR detail pages `/resources/[id]` | `revalidate = 60`, tag `resource:<id>` | At most 60 s old; `revalidateTag` after a loan change through the app refreshes the item at once |
| `/resources` list | `cache: 'no-store'` (SSR every request) | Always live; the API's Redis cache keeps it cheap |
| TanStack Query `['bookings','mine']` | In-browser cache of the student's loans | Invalidated after every create or cancel; optimistic row while the request runs |

The stock shown on a cached page is only a hint: the API checks live stock in one atomic update on every loan request and answers 409 "Not enough units left" if the units are gone.
* API responses are **not** CDN-cached: they are per-user, authenticated and live.

# Real-Time Event Catalogue (Socket.IO)

Socket.IO gives full-duplex, low-latency push over WebSocket, with automatic reconnection and a long-polling fallback. Each user sees only their own loan changes, and everyone sees availability changes.

## Connection & rooms

```mermaid
flowchart LR
    C["Client<br/>io(URL, { auth: { token } })"] -->|handshake| M{"verify JWT"}
    M -- invalid / missing --> X[connect_error 'UNAUTHORIZED']
    M -- valid --> J[server joins rooms]
    J --> U["user:{userId}<br/>(everyone)"]
    J --> S["staff<br/>(STAFF, ADMIN)"]
```

* Clients **cannot** join rooms themselves because no join/leave handler exists. Room membership comes only from the verified token.
* When the access token is refreshed, the client reconnects with the new token. If the handshake is rejected as `UNAUTHORIZED`, the client refreshes once and reconnects.
* `@socket.io/redis-adapter` relays every emit through Redis pub/sub, so events reach users connected to any API instance.
* Events are emitted **only after the MongoDB write succeeded**, so a client never sees a change that was refused.

## Events (all server → client)

| Event | Recipients | Payload | Trigger |
|---|---|---|---|
| **`availability:changed`** | **broadcast to everyone** | `{ equipmentId, availableQuantity, totalQuantity, at }` | loan created / cancelled / completed; equipment created / updated / deactivated |
| `loan:updated` | `user:{ownerId}` **and** `staff` | `{ loanId, status, equipmentId, equipmentName, quantity, at }` | confirm / complete / cancel |
| `loan:created` | `staff` and `user:{ownerId}` | full loan DTO (with `user` and `equipment`) | student creates a loan |
| `equipment:changed` | broadcast | `{ equipmentId, action: 'created' \| 'updated' \| 'deleted', at }` | equipment CRUD |

## Client handling

The midterm Vite client that consumed these events was retired. The Next.js app in `web/` will subscribe in the final term (extra 1: live updates); this section will describe it then.

## Guarantees verified by tests (`server/tests/socket.test.js`)

* **#22** Students A and B are connected. When A's loan is confirmed, A (and staff) receive `loan:updated` and B receives nothing.
* **#23** Any loan creation reaches **both** students as `availability:changed`. `loan:created` does **not** reach the other student.
* **#24** A connection without a token (or with an invalid one) is rejected with `UNAUTHORIZED`.
* A socket that emits `join` / `subscribe` for another user's room or `staff` still receives nothing from those rooms.

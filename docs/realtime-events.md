# Real-Time Event Catalogue (Socket.IO)

Socket.IO gives full-duplex, low-latency push over WebSocket, with automatic reconnection and a long-polling fallback. Each user sees only their own loan changes, and everyone sees availability changes.

## Connection & rooms

```mermaid
flowchart LR
    W["Web app: POST /api/socket-ticket<br/>(Next.js asks POST /api/v1/socket-ticket)"] --> C
    C["Client<br/>io(URL, { auth: { ticket } })<br/>or midterm { token }"] -->|handshake| M{"verify ticket or JWT"}
    M -- invalid / missing --> X[connect_error 'UNAUTHORIZED']
    M -- valid --> J[server joins rooms]
    J --> G["guest ticket: no room<br/>(broadcasts only)"]
    J --> U["user:{userId}<br/>(every signed-in user)"]
    J --> S["staff<br/>(STAFF, ADMIN)"]
```

* Clients **cannot** join rooms themselves because no join/leave handler exists. Room membership comes only from the verified token.
* **Socket tickets.** The web app never gives the API access token to the socket. `POST /api/v1/socket-ticket` returns a JWT that lives 60 s, signed with its own key (so it is not accepted as an access token, and an access token is not accepted as a ticket). With a valid Bearer token the ticket names the user; without one it is a guest ticket that joins no room; a bad token gets 401.
* Midterm clients may still connect with `auth: { token }` (the access token). A connection with neither is refused.
* `@socket.io/redis-adapter` relays every emit through Redis pub/sub, so events reach users connected to any API instance.
* Events are emitted **only after the MongoDB write succeeded**, so a client never sees a change that was refused.

## Events (all server → client)

| Event | Recipients | Payload | Trigger |
|---|---|---|---|
| **`availability:changed`** | **broadcast to everyone** | `{ equipmentId, availableQuantity, totalQuantity, at }` | loan created / cancelled / completed; equipment created / updated / deactivated |
| `loan:updated` | `user:{ownerId}` **and** `staff` | `{ loanId, status, equipmentId, equipmentName, quantity, at }` | confirm / complete / cancel |
| `loan:created` | `staff` and `user:{ownerId}` | full loan DTO (with `user` and `equipment`) | student creates a loan |
| `waitlist:available` | `user:{waitingStudentId}` only | `{ equipmentId, equipmentName, quantity, availableQuantity, at }` | units come back (loan completed or cancelled, staff add units) and this student is next in line for a quantity that fits |
| `loan:reminder` | `user:{ownerId}` only | `{ loanId, equipmentName, endDate, daysOverdue, at }` | staff press Remind on an overdue loan |
| `equipment:changed` | broadcast | `{ equipmentId, action: 'created' \| 'updated' \| 'deleted', at }` | equipment CRUD |

## Client handling

The Next.js app (`web/src/lib/live.tsx`, `LiveUpdatesProvider` inside `providers.tsx`):

1. Connects only when `NEXT_PUBLIC_SOCKET_URL` is set (the Render URL in production).
2. Its `auth` callback asks the same-origin Route Handler `POST /api/socket-ticket` for a ticket on every (re)connect. The handler reads the session server side and asks the API for a user or guest ticket.
3. `availability:changed` updates a small client store; every `AvailabilityBadge` given an `id` (resource cards, detail page, loan form) shows the live numbers instead of the rendered ones.
4. `loan:updated` / `loan:created` invalidate the TanStack Query `['bookings','mine']`, so the student's list refetches; on `/staff` they also `router.refresh()` the server-rendered list.
5. `waitlist:available` and `loan:reminder` show a notice in the corner of any page (role `status`, stays until dismissed or followed) with a link to the request form or the loan list, and refetch the waitlist or loan list.
6. The footer says "Live updates on" while connected. If the socket cannot connect (no URL, API asleep, ticket refused) it retries a few times and then stays quiet: pages keep the data they were rendered with and everything else works as before.

Tests: `web/src/lib/__tests__/live.test.tsx` (events update the right badge and refetch the list; no URL, no socket), `web/src/app/api/__tests__/socket-ticket.test.ts`, and `web/e2e/live.spec.ts` (a signed-out visitor's detail page drops from 20 to 18 when a student borrows two, and the student's row turns "Confirmed" when staff confirm, both without reloading).

Waitlist and reminder events are tested in `server/tests/waitlist.test.js` (only the first in line is told; one free unit does not skip a bigger request at the front; adding units notifies; a reminder reaches only the owner) and end to end in `web/e2e/waitlist.spec.ts`.

## Guarantees verified by tests (`server/tests/socket.test.js`)

* **#22** Students A and B are connected. When A's loan is confirmed, A (and staff) receive `loan:updated` and B receives nothing.
* **#23** Any loan creation reaches **both** students as `availability:changed`. `loan:created` does **not** reach the other student.
* **#24** A connection without a token (or with an invalid one) is rejected with `UNAUTHORIZED`.
* A socket that emits `join` / `subscribe` for another user's room or `staff` still receives nothing from those rooms.
* A signed-in ticket receives its own `loan:updated` and `availability:changed`; a guest ticket receives `availability:changed` but no loan events; a bad Bearer token gets 401; a ticket is refused as an access token and an access token is refused as a ticket.

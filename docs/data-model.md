# Data Model

MongoDB, accessed through Mongoose. The schemas live in [`server/src/models/index.js`](../server/src/models/index.js). Every document has an ObjectId `_id`; the API returns it as `id`. `createdAt` and `updatedAt` come from Mongoose `timestamps`.

```mermaid
erDiagram
    USER ||--o{ LOAN : "requests"
    EQUIPMENT ||--o{ LOAN : "is lent in"
    USER ||--o{ REFRESH_TOKEN : "has"
    USER ||--o{ ACTIVITY_LOG : "performs"

    USER {
        ObjectId _id PK
        string name
        string email "unique, lowercase"
        string passwordHash "bcrypt"
        string role "STUDENT | STAFF | ADMIN"
        date createdAt
        date updatedAt
    }
    EQUIPMENT {
        ObjectId _id PK
        string name
        string description "nullable"
        string category "indexed"
        string location "nullable"
        string imageUrl "nullable"
        int totalQuantity ">= 0"
        int availableQuantity "0..totalQuantity"
        bool isActive "soft delete"
        date createdAt
        date updatedAt
    }
    LOAN {
        ObjectId _id PK
        ObjectId user FK "indexed with createdAt"
        ObjectId equipment FK "indexed with status"
        int quantity "> 0"
        string status "PENDING | CONFIRMED | COMPLETED | CANCELLED"
        date startDate
        date endDate "> startDate"
        string purpose "nullable"
        date createdAt
        date updatedAt
    }
    REFRESH_TOKEN {
        ObjectId _id PK
        string tokenHash "unique, HMAC-SHA256"
        ObjectId user FK
        date expiresAt "TTL index"
        date revokedAt "nullable"
    }
    ACTIVITY_LOG {
        ObjectId _id PK
        ObjectId actor FK
        string action "LOAN_CREATED, LOAN_CONFIRMED, ..."
        string entity "Loan | Equipment | User"
        string entityId
        mixed meta
        date createdAt "indexed"
    }
```

References (`user`, `equipment`, `actor`) are ObjectIds resolved with `populate()` when a response needs names. Loans keep a reference rather than a copy of the equipment, so renaming an item shows everywhere at once.

## Invariants

| Invariant | Enforced by |
|---|---|
| `0 ≤ availableQuantity ≤ totalQuantity` | A **collection validator** (`$expr`) on `equipment`, created by `ensureSchema()` in [`config/db.js`](../server/src/config/db.js). MongoDB refuses any write that breaks it (error 121), like the old SQL CHECK constraint. Tested in `concurrency.test.js`. |
| No overselling | `createLoan` takes units with one atomic `findOneAndUpdate({ _id, isActive: true, availableQuantity: { $gte: qty } }, { $inc: { availableQuantity: -qty } })`. No match on an existing item → **409 "Not enough units left"**. |
| Units come back exactly once | Status changes run `findOneAndUpdate({ _id, status: <status read> }, …)`. Of two parallel cancels only one matches, and only that one gives the units back. |
| No units lost if the loan insert fails | If `Loan.create` throws after the units were taken, the units are added back before the error is returned. |
| Total cannot drop below units on loan | `updateEquipment` uses one conditional pipeline update: it matches only if `newTotal ≥ total − available`, and sets `available = newTotal − (total − available)` in the same step. Otherwise **409 `QUANTITY_BELOW_ON_LOAN`**. |
| `quantity > 0`, `endDate > startDate` | Collection validator on `loans`, plus Joi (1..50, start ≥ today, at most 30 days). |
| Email unique | Unique index on `users.email`. |
| `availableQuantity = totalQuantity − Σ quantity of PENDING/CONFIRMED loans` | Holds because every stock change is one of the atomic updates above. `concurrency.test.js` checks it after parallel requests. |

No multi-document transactions are used, so the API works on a standalone MongoDB (Docker Compose) as well as on an Atlas replica set.

## Loan lifecycle

```mermaid
stateDiagram-v2
    [*] --> PENDING: student creates (units taken)
    PENDING --> CONFIRMED: staff confirm
    PENDING --> CANCELLED: owner or staff cancel (units returned)
    CONFIRMED --> COMPLETED: staff complete (units returned)
    CONFIRMED --> CANCELLED: owner or staff cancel (units returned)
    COMPLETED --> [*]
    CANCELLED --> [*]
```

Any other change (backward, repeated or skipped) returns **409 `INVALID_TRANSITION`**. The table of allowed moves is in [`loan.stateMachine.js`](../server/src/modules/loans/loan.stateMachine.js).

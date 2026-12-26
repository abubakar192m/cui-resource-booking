# Data Model

The design sheet's model is **Student (1) — places — (\*) Booking (\*) — reserves — (1) Resource**. In the implementation the Student is a `User` with a `role`, the Booking is a `Loan`, and the Resource is `Equipment` with a quantity. Two supporting tables were added: refresh tokens and an activity log.

```mermaid
erDiagram
    User ||--o{ Loan : "places"
    Equipment ||--o{ Loan : "is reserved by"
    User ||--o{ RefreshToken : "has"
    User ||--o{ ActivityLog : "performs"

    User {
        uuid id PK
        string name
        string email UK
        string passwordHash "bcrypt cost 10"
        enum role "STUDENT | STAFF | ADMIN"
        datetime createdAt
        datetime updatedAt
    }

    Equipment {
        uuid id PK
        string name
        string description "nullable"
        string category "indexed"
        string location "nullable"
        string imageUrl "nullable"
        int totalQuantity "CHECK >= 0"
        int availableQuantity "CHECK 0..totalQuantity"
        boolean isActive "soft delete"
        datetime createdAt
        datetime updatedAt
    }

    Loan {
        uuid id PK
        uuid userId FK "indexed"
        uuid equipmentId FK "indexed"
        int quantity "CHECK > 0"
        enum status "PENDING | CONFIRMED | COMPLETED | CANCELLED (indexed)"
        datetime startDate
        datetime endDate "CHECK endDate > startDate"
        string purpose "nullable"
        datetime createdAt
        datetime updatedAt
    }

    RefreshToken {
        uuid id PK
        string tokenHash UK "HMAC-SHA256 of the raw token"
        uuid userId FK "cascade delete"
        datetime expiresAt
        datetime revokedAt "nullable, set on rotation/logout"
        datetime createdAt
    }

    ActivityLog {
        uuid id PK
        uuid actorId FK
        string action "LOAN_CREATED, LOAN_CONFIRMED, EQUIPMENT_UPDATED, ..."
        string entity "Loan | Equipment | User"
        string entityId
        json meta
        datetime createdAt "indexed"
    }
```

## Invariants

| Invariant | Enforced by |
|---|---|
| `0 ≤ availableQuantity ≤ totalQuantity` | CHECK constraint `equipment_avail_range`, plus the conditional `UPDATE … WHERE availableQuantity >= q` |
| `totalQuantity ≥ 0` | CHECK `equipment_total_nonneg` |
| `quantity > 0` | CHECK `loan_qty_pos`, plus Zod (1..50) |
| `endDate > startDate` | CHECK `loan_dates`, plus Zod (start ≥ today, ≤ 30 days) |
| `availableQuantity = totalQuantity − Σ quantity of PENDING/CONFIRMED loans` | Every stock change happens in the same transaction as the loan status change |
| A loan releases units at most once | Compare-and-set `updateMany({ where: { id, status: current } })` |

The CHECK constraints are in [`server/prisma/migrations/*_inventory_check_constraints/migration.sql`](../server/prisma/migrations), because Prisma's schema language cannot express them.

## Loan lifecycle

```mermaid
stateDiagram-v2
    [*] --> PENDING: student requests (units reserved)
    PENDING --> CONFIRMED: staff confirms (stock unchanged)
    PENDING --> CANCELLED: owner / staff cancels (units released)
    CONFIRMED --> COMPLETED: staff completes (units released)
    CONFIRMED --> CANCELLED: owner / staff cancels (units released)
    COMPLETED --> [*]
    CANCELLED --> [*]
```

Any other transition returns **409 `INVALID_TRANSITION`**.

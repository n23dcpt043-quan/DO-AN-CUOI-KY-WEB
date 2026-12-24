---
name: database-design
description: Use when designing or modifying PostgreSQL schema, ERD, Prisma models, migrations, indexes, constraints, seed data, transactions, or booking concurrency.
---

# Database Design Skill

1. Use the approved ERD and PostgreSQL as the source of truth.
2. A seat inventory row is associated with a specific trip; do not model one globally bookable seat without trip context.
3. Use UUID identifiers where appropriate and Decimal/Numeric for money.
4. Add foreign keys, indexes, check constraints, and unique constraints where they enforce real invariants.
5. Design Booking and BookingSeat so one booking can contain multiple passenger/seat records.
6. Payment attempts may need a one-to-many relationship with Booking.
7. Prevent two active bookings from holding/confirming the same trip seat. Explain and implement a transaction-safe approach (e.g. row locks and/or partial unique index over active states where feasible).
8. Avoid check-then-insert race conditions without locking/constraints.
9. Implement 10-minute hold expiry with a reliable server-side expiration process; do not rely only on browser timers.
10. Migrations must be reproducible and must not silently destroy existing data.
11. Seed data must be deterministic enough for development and must never contain real secrets.
12. Test migration from an empty database and test concurrent booking behavior.
13. Document any invariant that cannot be expressed directly in Prisma schema and add a SQL migration if needed.

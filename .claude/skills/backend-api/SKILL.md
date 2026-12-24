---
name: backend-api
description: Use when implementing or reviewing backend APIs, authentication, authorization, validation, booking, payments, cancellation, PDF tickets, email, or business logic.
---

# Backend API Skill

1. Follow the approved API contract and use a layered structure (routes/controllers, services, repositories/data access, schemas).
2. Validate all untrusted input on the server.
3. Enforce CUSTOMER/ADMIN authorization on every protected operation.
4. Hash passwords with a suitable password hashing algorithm; never store plaintext.
5. Protect refresh tokens/sessions and avoid logging credentials.
6. Calculate fares and cancellation refunds on the server using database values and policy settings.
7. Booking must be transactional and concurrency-safe; never rely on the frontend to prevent duplicate seats.
8. A hold expires after 10 minutes; expiry must release inventory server-side.
9. Mock payment must be clearly labelled as simulation and must not imply real money movement.
10. Make payment confirmation idempotent and validate booking ownership/status.
11. PDF/QR ticket must reference a verifiable ticket/booking record; avoid exposing sensitive passenger details in QR payload.
12. Email delivery failures must be observable and handled; never claim email was sent if provider is not configured or delivery failed.
13. Use consistent HTTP status codes and error response shapes.
14. Add unit/integration tests for success, invalid input, unauthorized access, and race conditions.

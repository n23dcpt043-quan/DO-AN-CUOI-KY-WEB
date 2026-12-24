---
name: testing-debugging
description: Use when creating tests, diagnosing bugs, reviewing failures, validating booking/payment workflows, or preparing the project for acceptance.
---

# Testing and Debugging Skill

1. Reproduce the issue before changing code; capture exact command, input, expected result, and actual result.
2. Find the root cause rather than applying a speculative patch.
3. Add or update a regression test for each fixed bug when practical.
4. Test authentication, authorization, validation, database failures, and error paths.
5. Prioritize booking invariants:
   - no duplicate active seat allocation;
   - maximum five seats per booking;
   - hold expiry after ten minutes;
   - expired holds release seats;
   - payment confirmation is idempotent;
   - cancellation refund uses server-side policy and time.
6. Test concurrency with parallel requests/transactions, not only sequential unit tests.
7. Run focused tests first, then the full test suite, lint, and typecheck.
8. Report exact commands and actual outcomes. Do not say “all tests pass” if tests were not run.
9. Separate known limitations from verified defects.
10. Before release, follow `04_ACCEPTANCE_CHECKLIST.md`.

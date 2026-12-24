---
name: frontend-design
description: Use when designing or implementing customer or admin interfaces for the online bus booking website, including responsive layouts, forms, navigation, seat selection, and UI states.
---

# Frontend Design Skill

1. Follow the approved architecture and API contract; do not invent backend behavior.
2. Build responsive, accessible pages for customer and admin roles.
3. Core customer screens: search, results, trip detail, seat map, passenger details, checkout, booking history/detail, profile.
4. Core admin screens: dashboard, buses, routes, trips, bookings, customers, cancellation policy, reports.
5. Every visible control must have a real action. Never add decorative buttons that appear functional.
6. Implement loading, empty, validation, success, and error states.
7. Validate forms on client for usability and on server for security.
8. Never trust client-supplied price, role, booking owner, or seat availability.
9. Use semantic HTML, keyboard-accessible controls, clear focus states, and readable contrast.
10. Avoid excessive UI libraries; follow the project’s existing design system.
11. Test critical flows at desktop and mobile sizes.
12. Do not use mock data for core production flows once real APIs are available. Clearly label any temporary development fixture.

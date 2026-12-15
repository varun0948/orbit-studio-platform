# Phase 1 requirement coverage

Updated 26 November 2026. This checklist follows the Orbit Studio project requirements and frontend brief.

## Requested changes

| Request | Implementation | Evidence |
| --- | --- | --- |
| Animate “Good questions. Clear answers.” | Accessible button accordion; measured grid expansion/collapse, opacity transition, inert closed answers, reduced-motion support | Browser opened/closed by mouse and Enter; computed transitions 320/220 ms |
| Remove image text in workspace comparison | Removed the caption overlay from the shared-desk/private-cabin/meeting-room comparison component | Browser comparison photo has no overlay text |
| Populate Find a Workspace and Ahmedabad locations | Eight fictional, clearly labeled listings in SG Highway and Bodakdev; original local WebP assets; sixteen amenities; idempotent local-only seed | API/database integration test; browser combined filters returned the expected two Bodakdev cabins |
| Cover the supplied Phase 1 requirements | Connected the existing API to the remaining discovery, booking, profile, owner, and admin screens | Build, lint, frontend tests, backend integration tests; detail below |

## Functional coverage

| Requirement | Status and implementation | Verification |
| --- | --- | --- |
| Registration/login and roles | Existing cookie auth retained; guarded user, owner, admin routes; safe returns and logout retry; current roles refresh | Existing auth suite, route tests, browser sign-in during booking |
| Profiles and personalization | Editable name, team, work styles, introduction opt-in, email preferences | Contract audit and backend ownership and validation tests |
| Workspace listings | Capacity, area, type, price basis, location, description, photos, amenities, rules | Public and management APIs; catalog browser check |
| Search hard filters | City/locality, capacity, area bounds, budget, required amenities, type | Backend filter/ranking tests; combined browser search |
| Smart matching | Optional amenities and work style; server score and match reasons; URL state and search attribution | Backend deterministic-ranking tests |
| Live availability | Whole-interval checks, remaining capacity, quote, checked time; one active dated-results poll; hidden-tab pause, focus refresh, backoff, stale gate | Backend interval/DST/conflict tests; browser quote and pending creation. Final two-session browser check remains limited |
| Booking requests | Workspace-zone dates, numeric quote snapshot, notes, review step, safe retry key, guest draft recovery | Browser member request reached Pending with notes; timezone and restored-date regression tests |
| Approvals/rejections/cancellations | Owner queue and detail actions; reason validation; current history; completion and feedback | Backend concurrent approval, transition, snapshot, and feedback tests |
| Inquiries and manager meetings | Four request types; messages, tour/meeting proposals and participant decisions | Existing inquiry integration tests; previously verified tour flow |
| Similar-team expectations | Profile consent, shared style selection, eligible candidate picker, two acceptances, returned contact fields only | Backend eligibility/privacy/revocation tests; contract review |
| Amenities management | Public active definitions; owner assignments; admin create/edit/deactivate | Existing management tests and Ahmedabad seed test |
| Owner dashboard and listings | Overview, filtered lists, drafts, editing, images/alt text, status submission/pause, stale-version feedback | API contract review; management/scoping tests |
| Hours and availability schedules | Recurring local hours, overnight split guidance, date blocks, confirmed month calendar, conflict protection | Backend schedule/slot/DST tests |
| Admin controls | Owner applications, listing moderation, amenities, role-filtered account overview | Backend permission/review tests |
| Five KPIs | Registered users, search-to-booking, match accuracy, completion, satisfaction; date bounds, units and counts, null labels | Backend half-open snapshot and missing-denominator tests |
| Email notifications | PostgreSQL worker, outbox, provider adapter, and profile preferences | Local capture and mocked provider responses. Real inbox testing requires a verified sender and test inboxes |
| Responsive and accessible UI | Existing typography/palette, responsive catalog/forms/queues/calendar, focus styles, native dialogs, reduced motion | Desktop FAQ/catalog/booking browser checks. Owner/admin and final mobile/tablet regression checks need a working browser session |
| Performance and scalability | API pagination, server-wide filtering, route bundles, local optimized images, aborted stale reads, bounded active polling | Production build and existing backend query tests; no new load-test claim |
| Data protection | HttpOnly cookies, role/scoped APIs, JSON mutation rules, identity-keyed reads, private draft cleanup, 401/403 invalidation | Auth/scoping suites and targeted code review |
| Monitoring and 99.5% availability | Readiness/liveness, activity, maintenance worker, deployment monitoring instructions | Local API tests pass; deployed uptime cannot be established locally |

## Validation on 26 November 2026

- Production build: passed.
- Oxlint: zero warnings and zero errors.
- Frontend: 17 tests passed, including time-zone conversion, clock-change rejection, booking limits, idempotent drafts, safe return paths, reduced motion, and edited booking selection recovery through sign-in.
- Backend: 17 tests passed in a new isolated database, including the Ahmedabad sample setup, auth, booking conflicts, versions/scoping, search/matching, schedules, introductions/consent, phone codes, capture/provider protocol, and KPI calculations.
- A final API smoke check also passed booking creation/replay, owner approval, availability changing to booked, unrelated-owner denial, cancellation reopening inventory, and admin KPI/permission checks. See `output/phase1/api-smoke.json`.
- The normal local API still returns all eight Ahmedabad samples across SG Highway and Bodakdev. Temporary verification services and the three isolated test databases were cleaned up after the checks; the normal development API was retained.
- Browser checks completed before the browser service stalled: FAQ animation and keyboard toggle, removed comparison overlay, combined Ahmedabad catalog filters, sign-in/draft recovery, and a booking reaching Pending with preserved notes.
- Available screenshot: `output/phase1/faq-desktop.jpg`. The catalog filter screenshot exposed a scroll-position issue and is retained as `catalog-filter-before-scroll-fix.jpg` for diagnosis. The final catalog now uses a bounded sticky filter panel and focuses/scrolls to updated results after a submitted search, chip removal, or page change. Build, lint and frontend tests passed again after this fix; the final browser rendering could not be recaptured. Earlier homepage/auth screenshots remain in their existing output folders.
- A separate owner browser session repeatedly failed to open and expired its tool continuation. That prevented final two-session availability observation and the remaining owner/admin/mobile browser regression pass. Those checks are not reported as passed.
- Logs: `output/phase1/check-0.log` (build), `check-1.log` (lint), `check-2.log` (frontend), `check-3.log` (backend).

## External acceptance dependencies

No new core API endpoint is missing for the implemented Phase 1 screens.

1. Configure Resend with a verified sending domain, then verify delivery to test inboxes.
2. Deploy the frontend/API/database over HTTPS; configure the API rewrite and SPA fallback; schedule the worker; test direct route reloads, cookies, backup/rollback, and synthetic readiness monitoring.
3. Measure the 99.5% monthly uptime target on the deployment.
4. Complete the recorded browser regression checks once browser control is available.

## Reviewer flow and wireframe mapping

The working screens form the clickable prototype. Desktop discovery uses a filter sidebar and result grid; narrow layouts collapse the filters into a disclosure above the results. Workspace detail stacks description and quote on small screens. Dashboards use an overflow-safe navigation strip, labeled record cards, and native confirmation dialogs.

```mermaid
flowchart LR
  A[Homepage] --> B[Filtered catalog]
  B --> C[Workspace and live quote]
  C --> D[Review request]
  D --> E[Sign in and restore draft]
  E --> F[Pending booking]
  F --> G[Owner decision]
  G --> H[Confirmed status and timeline]
  H --> I[Completion and feedback]
```

For role setup and a complete demonstration path, use the frontend README and the backend’s isolated demo seed. The production feature boundary remains Phase 1: no native app, payment gateway, dynamic pricing, offline booking, ERP, or lease workflow was added.

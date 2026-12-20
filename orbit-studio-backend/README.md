# Orbit Studio PostgreSQL API

Express and PostgreSQL serve the React app's same-origin `/api` routes. Use Node.js 22.18 or a compatible later release with npm. The local proxy targets `http://localhost:5000`.

## Local setup

1. From this folder, run `npm ci` and use the existing `.env` or start from `.env.example`. Set `DATABASE_URL` or the existing PostgreSQL settings. For a fresh setup, generate each secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. For an upgrade, retain the existing `JWT_SECRET` through the one-hour compatibility window.
2. Point the environment at a dedicated development database and run `npm run migrate`. The runner locks migration application and records applied SQL files in `public.schema_migrations`. The first migration also supports the original database with `public.users` and `public.owner_applications`.
3. Run `npm run dev` here and `npm run dev` in the frontend folder. Visit `http://localhost:5173`. Check `GET /api/health` and `GET /api/health/db` through that origin.
4. Run `npm run worker` to process a batch of queued emails, overdue bookings, and expired records.

## Account email

New members and prospective space owners verify their signup with a six-digit email code. Enter the code in the browser where you signed up. If you switch browsers, sign in with your password to continue verification. The code expires after 10 minutes and allows up to five guesses. You can request a fresh code after 60 seconds. Admins use their existing sign-in without a signup code. All roles can reset a password using a single-use link that expires after 30 minutes. Resetting the password signs out prior sessions.

With `NOTIFICATION_MODE=capture`, sign up or request a resend or password reset in the browser, then run `npm run mail:local -- your-email@example.com` in this folder. Enter the captured signup code or open the captured reset link. The command processes pending mail locally and displays only the specified inbox. Treat the captured codes and reset links as credentials.

Set `NOTIFICATION_MODE=provider` to deliver account and booking emails automatically while the API is running. For SMTP, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` in the private backend environment. Gmail SMTP uses `smtp.gmail.com`, port 587 with STARTTLS, and a Google app password. [Google app passwords](https://support.google.com/accounts/answer/185833)

With `SMTP_HOST` unset, provider mode uses the Resend API with `RESEND_API_KEY` and `RESEND_FROM` on a verified domain. Set `APP_PUBLIC_ORIGIN` to the site URL used in email links. Schedule `npm run worker` separately to expire overdue booking requests and process other workflow emails. [Resend sender domain setup](https://resend.com/docs/dashboard/domains/introduction)

## Demo data and tests

The optional `npm run seed:ahmedabad` publishes four fictional listings in Bodakdev, Ahmedabad and adds sample amenities. It pauses the old marked samples outside the current catalog and keeps their bookings. It runs against local development databases after migrations. It can transfer marked sample listings from a removed demo account to the reserved sample operator. `DEMO_CATALOG_PASSWORD` optionally enables the reserved sample operator's local login; without it, a new sample operator receives an unknown random password. Existing sample-operator sessions are revoked when this password is explicitly reset. The operator is `ahmedabad.catalog@flexo.example.test`. Never use sample data as verified operator inventory.

Public workspace responses now include an additive `isDemo` boolean. The React catalog and detail screens identify sample inventory.

Run `npm run seed:ahmedabad -- --single` to publish only Bodakdev Daylight Desks among the fixtures. On an existing database, it pauses the other marked fixtures and preserves their bookings.

Run `npm run seed` on a migrated database named `flexo_demo_*` or `flexo_test_*`. Set `SEED_PASSWORD` in the environment before running it. The seed creates a member, two owners, and an administrator with addresses under `flexo.example.test`. These are `member`, `owner.bengaluru`, `owner.pune`, and `admin` at that domain. It also creates published and draft listings, schedules, blocks, pending and confirmed bookings, and inquiries. `SEED_CLOCK` optionally supplies the fixture clock and `SEED_LISTINGS` sets the published listing count. The default is four. The seed prints the sample interval and can be rerun without duplicating records.

For integration tests, create an empty disposable database such as `flexo_test_local` and make it accessible with the PostgreSQL settings above. Run from this folder in PowerShell.

```powershell
$env:TEST_PGDATABASE = 'flexo_test_local'
npm test
```

Use `TEST_DATABASE_URL` to supply separate test credentials and a URL. The suite migrates the selected database. It runs with simulated delivery and creates synthetic records. For direct HTTP mutation tests, send the frontend origin in `Origin` and an object as JSON.

## Verification on 17 November 2026

- The 16 backend tests passed on both the clean database and the upgraded schema copy.
- Applied all seven migrations to a fresh PostgreSQL 18.4 database and to a schema-only copy of the original database with a synthetic account created by the original API. A repeat migration found everything up to date.
- Verified registration and the existing response envelopes through Vite. Signed in with the pre-upgrade test account in the browser, reloaded to restore its session, and signed out. The backend tests also exercised signed-out logout, token replay after logout, expired and legacy tokens, and current role checks.
- Exercised booking approvals with concurrent HTTP requests and PostgreSQL pooling. The integration tests cover state transitions, snapshot prices, idempotent retries, rollback, inquiries, consent, email verification, password reset, simulated provider retries, and KPI snapshots.
- Confirmed liveness still returned `200` and database readiness returned its established `503` body when PostgreSQL was unavailable. Invoked the maintenance worker locally.
- A dated catalog request on Node 22.18 and local PostgreSQL 18.4 measured **39.5 ms p95** and **34.1 ms p50** over 40 sequential requests after five warm-ups. The fixtures contained 1,000 published listings across Bengaluru and Pune, 7,000 opening windows, 1,533 amenity assignments, 201 blocks, and 115 confirmations. The query selected Bengaluru, three people, required Wi-Fi, preferred parking and quiet, availability only, a one-hour interval, and a page size of 20. There were 363 available results before pagination. `EXPLAIN ANALYZE` used the published location index for discovery. PostgreSQL chose a sequential scan on the small fixture booking table for the sampled overlap query.

See [frontend integration](FRONTEND_HANDOFF.md) for the route mapping and [deployment](DEPLOYMENT.md) for the HTTPS and provider checks.

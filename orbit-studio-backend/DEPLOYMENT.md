# Deploy Orbit Studio

Deploy Express on a persistent HTTPS host and use Netlify for the React build. Keep PostgreSQL persistent and schedule `npm run worker` on the backend host every minute. For a published preview, use a separate test database and dedicated provider test credentials.

## Backend

1. Set Node.js 22.18 or a compatible later release. Install with `npm ci` and run `npm start` from the backend folder. Set `PORT` and `API_HOST` for the host's listener. Use `NODE_ENV=production` for Secure session cookies and structured HTTP logs.
2. Set `DATABASE_URL` to a TLS connection with certificate verification, commonly `sslmode=verify-full` with the provider's trusted CA. Size `PGPOOL_MAX` against the database's total connection allowance and the number of API and worker processes. Use a migration account for schema changes and a separate runtime account with access to the required tables and identity sequences.
3. Take a backup, restore it to staging, and run `npm run migrate` against the restored copy before running it from the deployment job. Keep the original signing key and established cookie origin during the upgrade. For a staged migration where the old backend keeps issuing tokens, advance `public.auth_upgrade.upgraded_at` to `clock_timestamp()` once at the actual traffic switch. An old token is accepted only within its original one-hour lifetime and if issued by that cutoff.
4. Configure `APP_PUBLIC_ORIGIN` with the full HTTPS frontend origin. Add explicitly trusted preview origins to `ALLOWED_ORIGINS` when needed. Configure `TRUST_PROXY_HOPS` only for a fixed trusted ingress topology.

## Netlify

Use this pattern at the workspace root after supplying the HTTPS Express host. The API rewrite belongs before the fallback.

```toml
[build]
  command = "npm --prefix flexo-spaces-frontend ci && npm --prefix flexo-spaces-frontend run build"
  publish = "flexo-spaces-frontend/dist"

[build.environment]
  NODE_VERSION = "22.18.0"

[[redirects]]
  from = "/api/*"
  to = "https://api.your-domain.example/api/:splat"
  status = 200
  force = true

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

[Netlify proxy rewrites](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/)

## Email delivery and scheduled work

- Verify a sending domain in Resend and set `NOTIFICATION_MODE=provider`, `RESEND_API_KEY`, and `RESEND_FROM`. Use a From address on the verified domain, such as `Orbit Studio <no-reply@your-domain.example>`. Admin account addresses receive alerts and are configured with the accounts. Email uses the outbox key as its provider idempotency key. [Resend sender addresses](https://resend.com/docs/knowledge-base/how-do-i-create-an-email-address-or-sender-in-resend)
- Provider mode also supports SMTP. On a host that permits outbound SMTP, configure the private `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` settings instead of the Resend API settings. [SMTP transport settings](https://nodemailer.com/smtp)
- The API delivers account and booking emails in provider mode. Schedule `npm run worker` separately to expire overdue booking requests and process other workflow emails. Monitor the worker summary, queue backlog, and failed deliveries.

## Release checks

1. Through the deployed HTTPS frontend, check direct links, both health endpoints, signup by email code, password reset, and sign-in and sign-out. Check that session cookies have `HttpOnly`, `Secure`, and `SameSite=Lax`. Verify the proxy forwards JSON request bodies, browser origin headers, and session cookies.
2. Test access with a member, two unrelated owners, and an administrator. Run the worker once manually and check a scheduled invocation. Verify that booking and review alerts arrive in the intended test inboxes and respect email preferences.
3. Add synthetic HTTPS checks for the frontend and database-backed readiness. The project target is 99.5% monthly, measured as successful checks across the two surfaces divided by all scheduled checks. Record measured uptime after deployment.
4. For rollback, restore the previous app and frontend deployment with the compatible schema still in place. Keep the existing cookie signing key during the cutover. After successful staging, validate backup restore and the rollback steps before a live rollout.

Local capture, SQL migrations, Vite routing and outage behavior were exercised. The deployed Netlify origin, live provider deliveries, and uptime measurement still require the hosting environment and provider test credentials.

# LocalSpotter — Deployment (Vercel + Supabase + Bird)

Target set-up from `MASTER-PROMPT.md` §4. Replaces the Render + Neon set-up in `RELEASE-GUIDE.md`.
Every value goes into the hosting dashboards; nothing secret is ever committed. Variables: see `ENVIRONMENT.md`.

```text
Vercel team (region fra1, Node 24)
├─ localspotter-web    root=frontend  NEXT_PUBLIC_PORTAL=public  www.<domain>     consumers + shop owners
├─ localspotter-admin  root=frontend  NEXT_PUBLIC_PORTAL=admin   admin.<domain>   super admins only
└─ localspotter-api    root=backend                              api.<domain>     NestJS, the only app with secrets
Supabase (Frankfurt): one project for staging, one for production — Postgres (RLS on) + Storage buckets
Bird (SMS) · Stripe Checkout iDEAL · Resend (e-mail) · DeepL · Google sign-in (optional)
```

## 0. Before anything else (owner)

1. Make the GitHub repository **private**.
2. Rotate every key and password that was ever committed (git history keeps deleted files): the admin password from
   the deleted `backend/prisma/manual-supabase-admin-setup.sql`, the demo logins, any API key ever in a file.
3. Old Neon database (D13): take one `pg_dump` backup and store it **outside** the repository (it holds personal
   data). Keep the Neon project until production runs on Supabase; never write to it.

## 1. Supabase (staging first, then production)

1. Create the project in **EU Central (Frankfurt)**; Pro plan for production.
2. Connection strings (Project Settings → Database):
   - `DATABASE_URL` = **transaction pooler** (port 6543) + `?pgbouncer=true&connection_limit=1`
   - `DIRECT_URL` = **session pooler** (port 5432). The direct host is IPv6-only unless the IPv4 add-on is bought.
3. API keys: the **service role / secret key** goes only into `localspotter-api` (`SUPABASE_SERVICE_ROLE_KEY`).
4. From a trusted machine (never in the Vercel build), in `backend/` with `npm ci` done and the production values in
   `backend/.env` (`DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`). Each write prints and
   requires `CONFIRM_DB=<user@host>`; see `backend/database/README.md`.

   ```bash
   CONFIRM_DB=<user@host> npm run db:prod:migrate      # all migrations; never migrate dev / reset on staging or production
   npm run db:prod:rls                                 # must print "RLS enabled on every public table."
   npm run db:prod:storage
   CONFIRM_DB=<user@host> npm run db:prod:seed:plans -- --webshop=<price> --shoproutes=<price> --workshop=<price>
   CONFIRM_DB=<user@host> ADMIN_EMAIL=you@your-domain.nl npm run db:prod:seed:admin   # password typed, hidden
   ```

   Demo and sample seeds have no `db:prod:` command: they create logins with public passwords or invented shops.
5. Gate: migrations clean, `check-rls` OK, 3 plans, 1 super admin, 4 buckets, no demo users.

## 2. Bird (SMS)

1. Dashboard → SMS → Destinations: enable **the Netherlands** (and any other country in `SMS_ALLOWED_PREFIXES`);
   otherwise sends fail with `422 SMSDestinationNotEnabled`.
2. Create an API key with only the SMS-sending scope (`bk_eu1_…` keys use `https://eu1.platform.bird.com`).
3. Choose the sender (D6): alphanumeric `LocalSpotter` (3–11 characters, one-way) if Bird allows it for NL.
4. API env: `SMS_PROVIDER=bird`, `BIRD_API_KEY`, `BIRD_SMS_FROM`, `OTP_HMAC_SECRET` (32+ random characters).

## 3. Stripe, Resend, DNS

- Stripe: webhook endpoint `https://api.<domain>/api/v1/payments/webhooks/stripe` for `checkout.session.completed`,
  `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`.
  Test keys (`sk_test_…`) on staging; the signing secret is `STRIPE_WEBHOOK_SECRET`.
- Stripe Connect (shop payouts, D-016): enable Connect in the Dashboard (platform profile, Express accounts, NL), then add a second
  endpoint for **events on connected accounts**: `https://api.<domain>/api/v1/payments/webhooks/stripe-connect`, events
  `account.updated` and `transfer.reversed`; its signing secret is `STRIPE_CONNECT_WEBHOOK_SECRET`. The platform balance must hold
  enough available EUR for transfers (iDEAL settles in about 2 business days; payouts are created after the 14-day hold).
- E-mail via Bird: verify `localspotter.nl` as a sending domain in Bird (DNS records at Strato), then `MAIL_TRANSPORT=bird` and
  `MAIL_FROM="LocalSpotter <no-reply@localspotter.nl>"`; the Bird key needs the email-send permission too. (Resend still works: `MAIL_TRANSPORT=resend`, `RESEND_API_KEY`.)
- DNS: `www`, `admin` and `api` point at the three Vercel projects (D5: `*.vercel.app` until a domain exists).

## 4. Vercel (three projects, same repository)

| Project | Root directory | Key settings |
|---|---|---|
| `localspotter-api` | `backend` | Vercel detects `src/main.ts` (NestJS). Region `fra1`. All backend env from `ENVIRONMENT.md`, incl. `CRON_SECRET` (Production) |
| `localspotter-web` | `frontend` | `BACKEND_URL=https://api.<domain>`, `NEXT_PUBLIC_PORTAL=public`, `SUPABASE_STORAGE_HOST` |
| `localspotter-admin` | `admin` | Vite + Refine SPA, build `npm run build`, output `dist`. **No environment variables.** `admin/vercel.json` proxies `/api/v1/*` to `https://api.localspotter.nl` so the session cookie stays same-origin |

- Backend `CORS_ORIGIN=https://www.<domain>,https://admin.<domain>`, `FRONTEND_URL=https://www.<domain>`, `NODE_ENV=production`.
- **Cron**: `backend/vercel.json` schedules the jobs (UTC). Vercel calls them with GET + `Authorization: Bearer <CRON_SECRET>`,
  on production deployments only. Every-10-minute schedules need a paid plan (Hobby allows once a day).
  Weekly payouts run Monday 05:00 UTC (06:00 Amsterdam in winter, 07:00 in summer).
- **`TRUST_PROXY`**: verify on a preview — log `req.ip` against `X-Forwarded-For` for a request through the web → API
  rewrite. A wrong hop count makes all visitors share one IP, and per-IP limits then block everyone or nobody.
- The admin project (`admin/`) sends `X-Robots-Tag: noindex`, a frame-deny and a strict CSP (`connect-src 'self'`). Until the owner approves
  feature parity, the old `(admin)` routes and `NEXT_PUBLIC_PORTAL` in `frontend/` stay; the public project returns 404 for `/admin/**` (`frontend/src/proxy.ts`).
- Domains: `www` → web, `api` → api, `admin` → admin (CNAMEs at Strato, see section 3). Release order: api → web → admin.
- Admin parity gap (not built yet): category CRUD and translation status. Remove `(admin)/admin/**` from `frontend/` only in a separate PR after sign-off.

## 5. Release order and rollback

1. Migrate staging → deploy staging → smoke test (below) → migrate production → deploy production.
2. Rollback: Vercel **Instant Rollback** for code. Migrations are additive; keep them backward-compatible for one release.

Smoke test on staging (MASTER-PROMPT Phase 10 journeys): guest browses a shop; customer signs up, logs in and resets the
password with SMS codes; owner picks a plan and pays in Stripe test mode (plan ACTIVE only after the webhook); owner
uploads a logo and product photos (they land in their Supabase folders); customer orders and pays; owner marks
shipped and delivered (one SMS each); customer reviews with a photo, owner replies; a Webshop owner is refused a
Workshop feature (403 `PLAN_FEATURE_REQUIRED`); admin signs in on the admin domain with the authenticator app and sees
the monthly report; owner A cannot reach owner B's data; `/admin` is 404 on the public domain.

## 6. CI

`.github/workflows/ci.yml` runs on every pull request and on `main`: backend validate, typecheck, unit tests, build,
`migrate deploy` on an empty Postgres, drift check, RLS check, end-to-end tests; frontend typecheck, lint, tests, build;
`npm audit` reported. Merge to `main` only when it is green.

## 5. Backups, restore test and the Pro go-live gate

**Production must not stay on the Supabase Free plan once real customers or orders exist.** Free pauses a project after a
week without activity and makes no automatic backups: a paused or damaged database is an outage with no recovery.
Move production to **Pro before the first real order** (Pro: daily backups with 7-day retention, no pausing, 8 GB disk,
100 GB storage). This is a go-live gate.

Until then `.github/workflows/db-backup.yml` dumps production every Sunday (03:00 UTC), encrypts it with
`BACKUP_PASSPHRASE` and keeps it 30 days as an Actions artifact. Set the secrets `PROD_BACKUP_DATABASE_URL` (session pooler,
port 5432) and `BACKUP_PASSPHRASE`; run it once from the Actions tab ("Run workflow") to check it. Staging on Free is fine.

Restore test (do it once, on an empty scratch database, never on production):

```bash
gpg --output restore.pgdump --decrypt localspotter-YYYY-MM-DD.pgdump.gpg          # asks for the passphrase
createdb restore_test
pg_restore --no-owner --no-privileges -d restore_test restore.pgdump
psql restore_test -c "select count(*) from users;"                                 # counts look plausible
dropdb restore_test && rm restore.pgdump                                           # the dump holds personal data
```

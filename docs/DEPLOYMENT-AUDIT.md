# LocalSpotter — Deployment audit (Phase A0 of DEPLOYEMENT_PROMPT.md v3)

Date: 2026-12-03 · Branch `dev/production` (= `main` + 2 uncommitted password/OTP changes) · Read-only: nothing was changed to produce this file.
Status: **APPROVED by the owner on 2026-12-03.** Phase A1 result is in section 10.

Legend: OK = verified in this audit · BLOCKED = cannot be verified without a deploy or an owner account · GAP = needs a change (ID in section 8).

## 1. Repo inventory

| Item | Finding |
|---|---|
| Prompt "facts" of 2026-12-03 | Out of date. `main` now holds all work through Phase 11 (CI workflow, `backend/vercel.json` with 7 crons, `proxy.ts`, Supabase storage, Bird SMS). The prompt says no `vercel.json` / CI exists: they do. |
| `git` (root file) | **0 bytes, stray.** Created by a mistyped command. Safe to delete (GAP D-02). |
| `pyproject.toml`, `requirements.txt`, `.python-version` | Repo-helper tooling only (`mkdocs-material`, `python-dotenv`, `pre-commit`; `dependencies = []`). Not used by the Node apps or by Vercel. Harmless; keep or remove, owner's call. |
| `.venv/`, `.idea/` | Present locally, git-ignored. OK. |
| Lockfiles / Node | `backend/package-lock.json`, `frontend/package-lock.json`; `.nvmrc` = 24; both `engines.node` = `24.x`. OK. |
| Apps | `frontend/` Next 16.4.6 (consumer + owner + admin in one app), `backend/` NestJS 10 / Prisma 5.22 / REST `/api/v1`. **No `admin/` app exists yet.** |
| CI | `.github/workflows/ci.yml` (Postgres service, migrate, drift, RLS, unit + e2e, frontend build). Passed on PR #2. |

## 2. Backend serverless blockers (`localspotter-api`)

| Topic | Finding | Verdict |
|---|---|---|
| Entrypoint | `src/main.ts` calls `app.listen(port)` and has no exported handler. Relies on Vercel's zero-config NestJS detection. | BLOCKED until a preview deploy proves it (D-04) |
| Rate limit | `rate_limit_hits` table, one atomic upsert per limited request, hashed keys, shared by all instances. A per-process `Map` is only the fallback when the DB is unreachable. | OK |
| Timers / cron | No `setInterval`, `@Cron` or `ScheduleModule`. Jobs are HTTP endpoints; `backend/vercel.json` has 7 crons; `CronSecretGuard` accepts `Authorization: Bearer $CRON_SECRET` (GET) and `x-cron-secret` (POST). | OK |
| File-system writes | Only `mail.provider.ts` and `sms-sender.ts` `dev-file` transports. `env.validation.ts` rejects them in production. | OK |
| Uploads | Browser uploads go straight to Supabase Storage through signed tickets (`media/upload-ticket`). Multer remains only in `chat`, `media` (legacy Cloudinary route) and `visual-search`, all small files. 4.5 MB body limit applies to those. | OK, note D-07 |
| Stripe webhook | `rawBody: true`, signature check over the raw body, idempotent. | OK |
| CORS / proxy | `CORS_ORIGIN` list from env, `credentials: true`; `TRUST_PROXY` honoured. | OK |
| Swagger | Off in production unless `SWAGGER_ENABLED=true`. | OK |
| Prisma | `postinstall: prisma generate`; no explicit `binaryTargets`; engines on disk 72 MB + 43 MB. `DATABASE_URL`/`DIRECT_URL` split is documented. | BLOCKED (bundle size vs 250 MB is only known after a deploy, D-07) |
| Dependencies | 15 runtime dependencies; 417 MB `node_modules` locally (includes dev tools, not the deployed size). | BLOCKED |

## 3. Admin inventory (screen → endpoint → Refine resource)

All 17 screens under `frontend/src/app/(admin)/admin/**` already have a backend endpoint. Every `admin/*` controller uses `JwtAuthGuard` + `RolesGuard` with `@Roles(SUPER_ADMIN)`; the MFA guard applies on top.

| Screen | Endpoints | Refine resource | Status |
|---|---|---|---|
| `/admin` dashboard | `GET admin/dashboard`, `GET admin/analytics`, `GET admin/payment-diagnostics` | dashboard (custom page) | exists |
| `users` | `GET admin/users`, `GET admin/users/:id`, `PATCH admin/users/:id/status`, `GET …/orders`, `GET …/businesses` | `users` | exists |
| `businesses` | `GET admin/businesses`, `GET admin/businesses/:id`, `PATCH …/status`, `GET …/subscriptions|products|orders|reviews|payments|ledger` | `businesses` | exists |
| `orders` | `GET admin/orders`, `GET admin/orders/:id`, `PATCH …/status` | `orders` | exists |
| `payments` | `GET admin/payments`, `GET admin/payments/:id`, `GET admin/payment-stats` | `payments` | exists |
| `payouts` | `GET admin/payouts`, `GET admin/payouts/:id`, `PATCH …/approve`, `POST admin/payouts/run|export`, `PATCH …/paid|reject` | `payouts` | exists |
| `subscriptions` | `GET admin/subscriptions`, `GET admin/subscriptions/:id` | `subscriptions` | exists |
| `commission` | `GET admin/plans`, `PATCH admin/plans/:id`, `PATCH admin/plans/:id/commission` | `plans` | exists |
| `products` | `GET admin/products`, `PATCH …/moderation` | `products` | exists |
| `reviews` | `GET admin/reviews`, `PATCH …/moderation`, `GET admin/comments`, `PATCH admin/comments/:id/moderation` | `reviews`, `comments` | exists |
| `shoproutes` | `GET admin/shop-routes`, `PATCH …/moderation` | `shop-routes` | exists |
| `workshops` | `GET admin/workshops` | `workshops` (read-only) | exists |
| `returns` | `GET admin/returns` (in `returns.controller.ts`) | `returns` | exists |
| `categories` | `GET/POST/PATCH/DELETE admin/categories/:kind[/:id]` | `categories` | exists |
| `chat-reports` | `GET admin/chat-reports`, `POST …/:id/resolve`; `GET admin/reports`, `PATCH admin/reports/:id` | `chat-reports` | exists |
| `reports` | `GET admin/reports/monthly`, `…/businesses`, `…/businesses/:id` (CSV export included) | `reports` | exists |
| `translation` | `GET admin/translation/status` | status widget | exists |

Result: **no missing backend endpoint was found.** Field-level parity (filters, pagination parameter names) must be confirmed when the data provider is written (A4 step 3).

## 4. Environment map

Code reads the variables of `docs/ENVIRONMENT.md`; the backend `.env.example` documents every one of them. Notes:
- `VERCEL` is read by the code and is set by Vercel itself.
- `API_PUBLIC_URL` is in the prompt's matrix but **no code reads it** (only a test fixture). Do not set it (D-08).
- `BIRD_*`, `SMS_PROVIDER`, `JWT_EXPIRES_IN` are read through `env.validation.ts` / `sms-sender.ts`; a simple text scan misses them, they are not unused.
- Web needs only `BACKEND_URL`, `NEXT_PUBLIC_PORTAL`, `SUPABASE_STORAGE_HOST` (+ optional public IDs). Admin app needs no secret.

## 5. Security findings (no values shown)

| ID | Severity | Finding |
|---|---|---|
| D-09 | high, owner action | Repo is **public** and its git history still holds the old admin password and demo logins (removed from the tree in Phase 1). Rotate everything, make the repo private (Vercel Hobby: commits must be authored by the team owner; Pro lifts this). |
| D-03 | high | `npm audit --omit=dev` backend: 12 findings (1 critical `tar` via `@mapbox/node-pre-gyp`, 8 high incl. direct `@nestjs/config`, `@nestjs/platform-express`, `@nestjs/swagger`, plus `multer`, `body-parser`, `lodash`, `js-yaml`). Frontend: 0. Fixing needs a Nest minor upgrade → its own PR with the full test run. |
| — | OK | Session cookie `ls_session`: `httpOnly`, `sameSite=lax`, `secure` in production. CORS limited to the env list. `safeRedirect` guards `next`. No live-looking secret in tracked files (only fixtures in specs). No tracked `.env`. |
| D-10 | info | Admin login uses **TOTP** (`mfaRequired` → `mfaToken` → authenticator code), not the SMS `otp_required` step the prompt describes. The Refine auth provider must follow the real flow; SMS login codes apply to non-admin accounts. |

## 6. Baseline checks run in this audit

| Check | Result |
|---|---|
| `prisma validate` | PASS |
| `npm audit --omit=dev` frontend | PASS, 0 findings |
| `npm audit --omit=dev` backend | FAIL, 12 findings (D-03) |
| Earlier today, same code: backend 96 auth/guest tests, frontend 39 tests, `tsc`, lint, `next build` | PASS (run before this audit; not repeated) |
| CI on PR #2 (unit, e2e, RLS, frontend build) | PASS |
| `npm ci`, backend `build` (Vercel), full backend `npm test` | NOT RUN in this audit |

## 7. Supabase Free-plan fit

Expected size is far below 500 MB (52 tables, no media in the DB). Storage (1 GB) and egress (5 GB) are the first limits once shop photos/videos arrive, which is why production needs Pro before the first real order (decision A4). Free has **no backups and pauses after a week idle**: the weekly `pg_dump` GitHub Action of Phase A2 step 6 does not exist yet (D-11).

## 8. Gap list

| ID | Sev | Evidence | Minimal fix | Proof |
|---|---|---|---|---|
| D-02 | low | root file `git`, 0 bytes | delete it | `git ls-files git` empty |
| D-03 | high | backend audit, section 5 | upgrade `@nestjs/*` minors in a separate PR | audit shows 0 high/critical |
| D-04 | high | `main.ts` has no handler | preview deploy; add a handler export only if Vercel does not detect `listen` | `/api/v1/health` 200 on the preview |
| D-05 | med | `admin/` app missing | Phase A4 | acceptance tests (A6) |
| D-06 | med | no `admin/vercel.json`, no admin Vercel project | Phase A4/A5 | 3 green deployments |
| D-07 | med | bundle size unknown | read Vercel build output; set `includeFiles`/prune only if over 250 MB | build log |
| D-08 | low | `API_PUBLIC_URL` unused | drop it from the matrix and docs | grep shows no reader |
| D-09 | high | public repo, old credentials in history | owner: rotate, go private, set commit e-mail | `git log` author = owner noreply |
| D-10 | med | admin login is TOTP | auth provider follows `mfaRequired` flow | provider test |
| D-11 | high | no backup job on Free | GitHub Action `pg_dump` weekly + restore test | restored copy verified |
| D-12 | med | prompt assumes Vercel **Pro**; project is on Hobby (10-minute crons need Pro) | owner upgrades before cron go-live | `vercel.json` crons accepted |
| D-13 | low | `docs/DEPLOYMENT.md` says "two frontend projects, same code"; this prompt replaces that with the Refine admin | record in `DECISIONS-AND-CONFLICTS.md`, keep `proxy.ts` portal switch until admin parity | docs match |

## 9. Decisions needed (defaults apply meanwhile)

A1 Ant Design for Refine · A2 Vite SPA · A3 domain `localspotter.in` final? (DNS at Strato) · A4 Supabase Pro before the first real order · A5 stay on Vercel for the API.

**Gate: reply "APPROVED" to start Phase A1 (backend project).**

## 10. Phase A1 result (backend project `localspotter-api`)

| Step | Result |
|---|---|
| Entrypoint (D-04) | Vercel docs (read 2026-12-03) list `src/main.ts` as a detected NestJS entrypoint and show `app.listen()` with no default export. Nothing to change. A real preview deploy is still the final proof. |
| Prisma | `binaryTargets = ["native", "rhel-openssl-3.0.x"]` added (Vercel runs on Amazon Linux, OpenSSL 3). `prisma generate` OK, `migrate diff` shows no schema change. Pooler (6543) / direct (5432) split is documented in `docs/ENVIRONMENT.md`. |
| Rate limit | Already shared through the `rate_limit_hits` table. |
| Jobs | Already idempotent; `vercel.json` has 7 crons; Vercel sends `Authorization: Bearer $CRON_SECRET` and the guard accepts it. Per the docs: use letters and digits only in `CRON_SECRET` (a space or line break makes every call 401), cron runs on production only, calls are not retried and can arrive twice, and a changed secret needs a redeploy. |
| `/api/v1/health` | Checks the database and answers 503 when it is down. |
| Stripe webhook, CORS, `TRUST_PROXY`, Swagger | Already in place (section 2). |
| D-02 | Stray root file `git` removed. |
| Checks | `npm run build` PASS; full backend unit suite 760/760 PASS (64 suites); `prisma validate` PASS. NOT RUN: a Vercel preview deploy (needs the owner's Vercel project and Supabase staging keys). |

Gate status: **BLOCKED on owner** for "preview deployment healthy" (create `localspotter-api`, Root Directory `backend`, region `fra1`, env from `docs/ENVIRONMENT.md`). Everything that can be done in code for A1 is done.

## 11. Phases A2-A5 result (2026-12-03)

| Phase | Result |
|---|---|
| A2 Supabase | `.github/workflows/db-backup.yml` (weekly encrypted dump), restore test and Pro gate in `docs/DEPLOYMENT.md` section 5. **BLOCKED on owner**: create staging and production projects, set `PROD_BACKUP_DATABASE_URL` and `BACKUP_PASSPHRASE`. |
| A3 Domains | CNAME steps documented. **BLOCKED on owner**: DNS at Strato, Vercel domain attach. |
| A4 Admin app | `admin/` (Refine 5 + Ant Design 5 + Vite 7): login with TOTP step, MFA setup, dashboard, 14 list resources with filters and confirmed actions (status, approve/paid/reject payouts, weekly run, commission, moderation, resolve), ledger drawer, reports with CSV. Super admin only (also enforced by the API). Read-only data provider; all writes go through the existing service layer. |
| A5 CI | `admin` job in `.github/workflows/ci.yml` (typecheck, lint, test, build, audit). |
| Checks | admin: `tsc` PASS, `eslint` PASS, 9 vitest tests PASS, `vite build` PASS (one 1.5 MB chunk warning, gzip 501 KB; code-split later). NOT RUN: browser click-through against a live API, Vercel preview deploy. |
| Not built | category CRUD, translation status screens (parity gap). |

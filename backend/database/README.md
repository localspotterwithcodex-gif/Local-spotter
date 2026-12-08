# backend/database

Everything that shapes or fills the database and Supabase Storage, for local development and production.
The API code that reads and writes data at runtime stays in `src/` (`src/prisma`, `src/media`).

```
database/
  schema.prisma          the Prisma schema (package.json "prisma.schema" points here)
  migrations/            forward-only SQL migrations, applied in order; never edit one that has run
  db.ts                  the runner behind every `npm run db:*` command
  lib/target.ts          picks local / production / test settings and guards writes
  seeds/                 plans, first admin, demo and sample data, open-data import
  cleanup/               take demo and sample data off a database again (soft delete)
  storage/               Supabase Storage buckets
  checks/                Row Level Security check
```

## Local or production

| Command | Database and Supabase project | Settings from |
|---|---|---|
| `npm run db:<task>` | local | `backend/.env.local`, then `backend/.env` (the same as `npm run start:dev`) |
| `npm run db:prod:<task>` | production | `backend/.env` only |
| `npm run db:test:<task>`, `npm run test:e2e` | disposable test database | `TEST_DATABASE_URL` (refused if it is the local or production database) |

Variables already set in the shell always win. Every run prints its target as `user@host`, never a password.

**Writes to a hosted database must name it.** Read-only tasks run anywhere. A task that changes a database that is
not on this machine stops and prints the value to pass:

```bash
CONFIRM_DB=postgres.<project-ref>@aws-1-eu-west-1.pooler.supabase.com npm run db:prod:migrate
```

The user part matters: Supabase projects in one region share the pooler host and differ only in `postgres.<project-ref>`.
While `.env.local` and `.env` point at the same Supabase project, "local" *is* production, and the runner says so.

## Tasks

Run `npm run db` for this list. Pass extra arguments after `--`.

| Task | What it does | Local | Prod |
|---|---|---|---|
| `status` | which migrations are applied (read-only) | ✓ | ✓ |
| `diff` | SQL between the database and `schema.prisma`, printed, never run | ✓ | ✓ |
| `rls` | fails if a `public` table has Row Level Security off (read-only) | ✓ | ✓ |
| `migrate` | apply pending migrations (`prisma migrate deploy`) | ✓ | ✓ |
| `migrate:dev` | create a new migration from `schema.prisma` changes | database on this machine only | – |
| `seed:plans` | create or update the three plans: `-- --webshop=12 --shoproutes=27 --workshop=57` | ✓ | ✓ |
| `seed:admin` | first super admin: `ADMIN_EMAIL=you@localspotter.nl`, password typed hidden | ✓ | ✓ |
| `seed:demo` | demo shop and logins with **public passwords** | ✓ | never |
| `seed:sample` | 6 sample shops with products, workshops and routes; locked accounts on a hosted database | ✓ | never |
| `seed:open-data` | real shops from OpenStreetMap as demo data: `-- --city=Amsterdam` | database on this machine only | never |
| `sample:remove` | soft-delete the sample and demo shops and accounts; dry run unless `-- --apply` | ✓ | ✓ |
| `demo:disable` | lock the demo logins of `seed:demo` | ✓ | ✓ |
| `demo:products:remove` | soft-delete the old demo product; dry run unless `-- --apply` | ✓ | ✓ |
| `storage` | create or update the Storage buckets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) | ✓ | ✓ |

## Common flows

New Supabase project (production or a dev project):

```bash
npm run db:prod:status
CONFIRM_DB=<user@host> npm run db:prod:migrate
npm run db:prod:rls
npm run db:prod:storage
CONFIRM_DB=<user@host> npm run db:prod:seed:plans -- --webshop=12 --shoproutes=27 --workshop=57
CONFIRM_DB=<user@host> ADMIN_EMAIL=you@localspotter.nl npm run db:prod:seed:admin
```

Before launch, take the sample data off production:

```bash
npm run db:prod:sample:remove                                   # dry run: lists what would change
CONFIRM_DB=<user@host> npm run db:prod:sample:remove -- --apply
```

Changing the schema: edit `schema.prisma`, then run `npm run db:migrate:dev` against a Postgres on this machine
(e.g. `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/localspotter`; `DIRECT_URL` the same). Commit the new
folder in `migrations/`, then apply it elsewhere with `db:migrate` / `db:prod:migrate`. Never `migrate dev` or `reset`
on a shared database. A new table enables RLS in its own migration, or `db:rls` (in CI) fails.

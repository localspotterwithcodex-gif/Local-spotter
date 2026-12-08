import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { parseEnv } from 'util';

/** backend/: the env files, node_modules and the Prisma CLI live here. */
export const BACKEND_DIR = join(__dirname, '..', '..');

export type Target = 'local' | 'prod' | 'test';

export function readEnvFile(name: string): Record<string, string> {
  const file = join(BACKEND_DIR, name);
  return existsSync(file) ? (parseEnv(readFileSync(file, 'utf8')) as Record<string, string>) : {};
}

/**
 * The database a connection string points at, as user@host. Never the password.
 * The user matters: Supabase projects in one region share a pooler host and differ only in the user (postgres.<project-ref>).
 */
export function describeDb(url = process.env.DIRECT_URL || process.env.DATABASE_URL): { id: string; local: boolean } {
  try {
    const u = new URL(url ?? '');
    return { id: `${decodeURIComponent(u.username)}@${u.hostname}`, local: ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) };
  } catch {
    return { id: '(no database url)', local: false };
  }
}

/** Writes to a hosted database must name it on purpose: CONFIRM_DB=<user@host>. A database on this machine needs nothing. */
export function assertWritable(action: string): { id: string; local: boolean } {
  const db = describeDb();
  if (!db.local && process.env.CONFIRM_DB !== db.id) throw new Error(`Refusing to ${action} on ${db.id}: re-run with CONFIRM_DB=${db.id}`);
  return db;
}

/**
 * Fills process.env for a target. What the shell already set always wins.
 *   local: backend/.env.local, then backend/.env (the same values `npm run start:dev` uses, see src/load-env.ts)
 *   prod:  backend/.env only
 *   test:  TEST_DATABASE_URL replaces DATABASE_URL and DIRECT_URL, and is refused when it is the local or production database
 */
export function loadTarget(target: Target): void {
  const prod = readEnvFile('.env');
  const local = { ...prod, ...readEnvFile('.env.local') };
  if (target === 'test') {
    const testUrl = process.env.TEST_DATABASE_URL || local.TEST_DATABASE_URL;
    if (!testUrl) throw new Error('TEST_DATABASE_URL is not set (backend/.env.local or the shell).');
    const test = describeDb(testUrl).id;
    const others = [process.env.DATABASE_URL, process.env.DIRECT_URL, local.DATABASE_URL, local.DIRECT_URL, prod.DATABASE_URL, prod.DIRECT_URL];
    if (others.some((url) => url && describeDb(url).id === test)) throw new Error(`Refusing: TEST_DATABASE_URL (${test}) is the local or production database. Use a separate, disposable one.`);
    // Both, or `prisma migrate` would still follow DIRECT_URL to the real database.
    process.env.DATABASE_URL = testUrl;
    process.env.DIRECT_URL = process.env.TEST_DATABASE_DIRECT_URL || local.TEST_DATABASE_DIRECT_URL || testUrl;
  }
  for (const [key, value] of Object.entries(target === 'prod' ? prod : local)) process.env[key] ??= value;
}

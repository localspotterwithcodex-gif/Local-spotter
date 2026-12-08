/**
 * One entry point for database and storage work, local or production. See database/README.md.
 *
 *   npm run db:<task>          local       backend/.env.local, then backend/.env (what `npm run start:dev` uses)
 *   npm run db:prod:<task>     production  backend/.env only
 *   npm run db:test:<task>     the disposable end-to-end test database (TEST_DATABASE_URL)
 *
 * Writes to a hosted database need CONFIRM_DB=<user@host>; the refusal prints the exact value. Read-only tasks
 * (status, diff, rls) never need it. Connection strings and keys are never printed.
 */
import { spawnSync } from 'child_process';
import { join } from 'path';
import { BACKEND_DIR, Target, assertWritable, describeDb, loadTarget, readEnvFile } from './lib/target';

interface Task {
  about: string;
  cmd: () => string[];
  /** true: always writes. 'apply': the script dry-runs unless --apply is passed. */
  writes?: boolean | 'apply';
  /** Demo data with invented shops or public passwords: never production. */
  demo?: boolean;
  /** Only on a database on this machine. */
  localOnly?: boolean;
  /** Not a database task: prints the Supabase project instead. */
  storage?: boolean;
}

const node = (file: string) => [process.execPath, join(BACKEND_DIR, file)];
const prisma = (...args: string[]) => [...node('node_modules/prisma/build/index.js'), ...args];
const script = (file: string) => [process.execPath, '-r', 'ts-node/register', join(__dirname, file)];

const TASKS: Record<string, Task> = {
  status: { about: 'which migrations are applied (read-only)', cmd: () => prisma('migrate', 'status') },
  // shell-free spawn: the URL travels as one argument and is never printed
  diff: { about: 'SQL between the database and schema.prisma, printed, never run', cmd: () => prisma('migrate', 'diff', '--from-url', process.env.DIRECT_URL || process.env.DATABASE_URL || '', '--to-schema-datamodel', 'database/schema.prisma', '--script') },
  rls: { about: 'fails if a public table has Row Level Security off (read-only)', cmd: () => script('checks/check-rls.ts') },
  migrate: { about: 'apply pending migrations', cmd: () => prisma('migrate', 'deploy'), writes: true },
  'migrate:dev': { about: 'create a new migration from schema.prisma changes', cmd: () => prisma('migrate', 'dev'), writes: true, localOnly: true },
  'seed:plans': { about: 'create or update the three plans, e.g. -- --webshop=12 --shoproutes=27 --workshop=57', cmd: () => script('seeds/seed-plans.ts'), writes: true },
  'seed:admin': { about: 'first super admin (ADMIN_EMAIL=...)', cmd: () => script('seeds/create-admin.ts'), writes: true },
  'seed:demo': { about: 'demo shop and logins with public passwords', cmd: () => script('seeds/seed.ts'), writes: true, demo: true },
  'seed:sample': { about: 'sample shops, products, workshops and routes', cmd: () => script('seeds/seed-sample.ts'), writes: true, demo: true },
  'seed:open-data': { about: 'import real shops from OpenStreetMap as demo data, e.g. -- --city=Amsterdam', cmd: () => script('seeds/import-open-data.ts'), writes: true, demo: true, localOnly: true },
  'sample:remove': { about: 'soft-delete the sample and demo shops and accounts (dry run without --apply)', cmd: () => script('cleanup/remove-sample-data.ts'), writes: 'apply' },
  'demo:disable': { about: 'lock the demo logins of seed:demo', cmd: () => script('cleanup/disable-demo-users.ts'), writes: true },
  'demo:products:remove': { about: 'soft-delete the old demo product (dry run without --apply)', cmd: () => script('cleanup/remove-demo-products.ts'), writes: 'apply' },
  storage: { about: 'create or update the Supabase Storage buckets', cmd: () => script('storage/storage-buckets.ts'), storage: true },
  e2e: { about: 'end-to-end tests (test database only)', cmd: () => [...node('node_modules/jest/bin/jest.js'), '--config', './test/jest-e2e.json', '--runInBand'] },
};

function usage(): never {
  console.log('usage: npm run db:<task> | db:prod:<task> | db:test:<task>   (extra arguments after --)\n');
  for (const [name, task] of Object.entries(TASKS)) console.log(`  ${name.padEnd(22)}${task.about}`);
  process.exit(2);
}

function main(): number {
  const argv = process.argv.slice(2);
  const target: Target = argv[0] === '--prod' ? 'prod' : argv[0] === '--test' ? 'test' : 'local';
  if (target !== 'local') argv.shift();
  const [name, ...args] = argv;
  const task = TASKS[name];
  if (!task) usage();

  loadTarget(target);
  const db = describeDb();
  if (task.storage) {
    console.log(`[db] ${name} on ${target}: Supabase project ${new URL(process.env.SUPABASE_URL || 'https://(SUPABASE_URL not set)').hostname}`);
  } else {
    console.log(`[db] ${name} on ${target} database ${db.id}`);
    if (target === 'local' && !db.local && describeDb(readEnvFile('.env').DIRECT_URL).id === db.id) {
      console.log('[db] note: .env.local and .env point at the same database, so "local" is production here.');
    }
  }

  if (name === 'e2e' && target !== 'test') throw new Error('e2e runs on the test database only: npm run test:e2e');
  if (task.demo && target === 'prod') throw new Error(`${name} creates demo data and never runs on production.`);
  if (task.localOnly && !db.local) throw new Error(`${name} needs a database on this machine (it can reset one); ${db.id} is hosted.`);
  const writes = task.writes === 'apply' ? args.includes('--apply') : !!task.writes;
  if (writes && target !== 'test') assertWritable(name);
  if (task.demo) process.env.ALLOW_DEMO_SEED = 'yes'; // running db:seed:* is the opt-in

  const [cmd, ...cmdArgs] = task.cmd();
  return spawnSync(cmd, [...cmdArgs, ...args], { cwd: BACKEND_DIR, stdio: 'inherit', env: process.env }).status ?? 1;
}

try {
  process.exit(main());
} catch (err) {
  console.error(`[db] ${(err as Error).message}`);
  process.exit(1);
}

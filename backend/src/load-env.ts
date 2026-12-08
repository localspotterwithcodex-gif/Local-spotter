import { existsSync } from 'fs';

/**
 * Loads backend/.env.local into process.env before anything imports Prisma.
 * The Prisma client loads backend/.env as soon as it is imported, and ConfigModule only fills
 * keys that are still unset, so without this a key in both files took its .env value (the live
 * database, for one). Variables already set (Vercel, the shell) are never overwritten.
 */
if (existsSync('.env.local')) process.loadEnvFile('.env.local');

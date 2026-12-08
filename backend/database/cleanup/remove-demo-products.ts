import { PrismaClient } from '@prisma/client';
import { assertWritable, describeDb } from '../lib/target';

/**
 * Removes the demo product(s) created by the OLD version of database/seeds/seed.ts
 * (soft delete: deletedAt + active=false; rows stay for referential integrity).
 *
 *   Dry run (default, changes nothing):   npm run db:demo:products:remove
 *   Apply:  CONFIRM_DB=<user@host, as printed> npm run db:demo:products:remove -- --apply
 *
 * Only the known seed slug is targeted; products you created yourself are never touched.
 * The database is printed as user@host (never credentials) so you can confirm the target.
 */
const SEED_PRODUCT_SLUGS = ['handgemaakte-leren-shopper'];

const prisma = new PrismaClient();

async function main() {
  const apply = process.argv.includes('--apply');
  console.log(`Target database: ${describeDb().id}`);

  const products = await prisma.product.findMany({
    where: { slug: { in: SEED_PRODUCT_SLUGS }, deletedAt: null },
    select: { id: true, name: true, slug: true, business: { select: { name: true } } },
  });
  if (products.length === 0) {
    console.log('No demo products found. Nothing to do.');
    return;
  }
  for (const p of products) console.log(`- ${p.name} (${p.slug}) of "${p.business.name}"`);

  if (!apply) {
    console.log('\nDry run only. Re-run with --apply (and CONFIRM_DB for a hosted database) to remove them.');
    return;
  }
  assertWritable('remove demo products');

  const ids = products.map((p) => p.id);
  const now = new Date();
  const [prod, rev] = await prisma.$transaction([
    prisma.product.updateMany({ where: { id: { in: ids } }, data: { deletedAt: now, active: false } }),
    prisma.review.updateMany({ where: { productId: { in: ids }, deletedAt: null }, data: { deletedAt: now } }),
  ]);
  console.log(`\nRemoved ${prod.count} demo product(s) and hid ${rev.count} related review(s).`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

import { strict as assert } from 'assert';
import { PrismaClient, BusinessStatus, WorkshopStatus, RouteStatus, ReviewStatus, UserRole, UserStatus, Prisma } from '@prisma/client';
import { assertWritable, describeDb } from '../lib/target';

/**
 * Takes the invented sample shops (seeds/seed-sample.ts) and the base seed's demo shop and accounts
 * (seeds/seed.ts) off the site before real shops go live. Removal works like the app's own: soft delete
 * (deletedAt / status), so orders, payments and audit records keep their references. Nothing is hard-deleted.
 *
 *   npm run db:prod:sample:remove                                                      dry run: lists what would change
 *   CONFIRM_DB=<user@host, as the dry run prints it> npm run db:prod:sample:remove -- --apply
 *                                                                                      applies it to that database only
 *
 * Accounts are matched by the seeds' own e-mail addresses only, never by name, and admins are never touched
 * (the demo admin is already locked by `npm run db:demo:disable`).
 */
const prisma = new PrismaClient();

const SAMPLE_OWNER = /^owner\+[a-z0-9-]+@example\.nl$/; // seed-sample.ts shop owners
const SAMPLE_CUSTOMER = /^sample\.klant\d+@example\.nl$/; // seed-sample.ts reviewers
const DEMO_EMAILS = ['eigenaar@boetiek-amsterdam.nl', 'sophie.vis@example.nl']; // seed.ts demo owner and customer

const isSampleEmail = (email: string | null) =>
  !!email && (SAMPLE_OWNER.test(email) || SAMPLE_CUSTOMER.test(email) || DEMO_EMAILS.includes(email));

// Self-check: the matcher must never catch a real address.
assert(isSampleEmail('owner+atelier-linde@example.nl') && isSampleEmail('sample.klant2@example.nl') && isSampleEmail('sophie.vis@example.nl'));
assert(!isSampleEmail('owner@example.nl') && !isSampleEmail('owner+shop@gmail.com') && !isSampleEmail('admin@localspotter.nl') && !isSampleEmail('jan@boetiek-amsterdam.nl') && !isSampleEmail(null));

async function main() {
  const apply = process.argv.includes('--apply');
  const db = (apply ? assertWritable('remove sample data') : describeDb()).id;

  const candidates = await prisma.user.findMany({
    where: { role: { not: UserRole.SUPER_ADMIN }, OR: [{ email: { endsWith: '@example.nl' } }, { email: { in: DEMO_EMAILS } }] },
    select: { id: true, email: true, status: true, businessOwnerProfile: { select: { id: true } }, consumerProfile: { select: { id: true } } },
  });
  const users = candidates.filter((u) => isSampleEmail(u.email));
  const ownerProfileIds = users.flatMap((u) => (u.businessOwnerProfile ? [u.businessOwnerProfile.id] : []));
  const consumerProfileIds = users.flatMap((u) => (u.consumerProfile ? [u.consumerProfile.id] : []));
  const shops = await prisma.business.findMany({ where: { ownerProfileId: { in: ownerProfileIds }, deletedAt: null }, select: { id: true, name: true } });
  const shopIds = shops.map((s) => s.id);

  const where = {
    product: { businessId: { in: shopIds }, deletedAt: null },
    workshop: { businessId: { in: shopIds }, status: { notIn: [WorkshopStatus.CANCELLED, WorkshopStatus.COMPLETED] } },
    route: { businessId: { in: shopIds }, deletedAt: null },
    review: { OR: [{ businessId: { in: shopIds } }, { consumerProfileId: { in: consumerProfileIds } }], deletedAt: null },
  };
  const [products, workshops, routes, reviews] = await Promise.all([
    prisma.product.count({ where: where.product }),
    prisma.workshop.count({ where: where.workshop }),
    prisma.shopRoute.count({ where: where.route }),
    prisma.review.count({ where: where.review }),
  ]);
  const activeUsers = users.filter((u) => u.status !== UserStatus.DELETED);

  console.log(`Database: ${db}`);
  console.log(`Shops to close (${shops.length}): ${shops.map((s) => s.name).join(', ') || '-'}`);
  console.log(`Products ${products}, workshops ${workshops}, routes ${routes}, reviews ${reviews}, accounts ${activeUsers.length}`);
  if (!apply) {
    console.log('Dry run: nothing changed. Add --apply with CONFIRM_DB to remove them.');
    return;
  }

  const now = new Date();
  await prisma.$transaction(
    async (tx) => {
      await tx.business.updateMany({ where: { id: { in: shopIds } }, data: { status: BusinessStatus.DISABLED, deletedAt: now } });
      await tx.product.updateMany({ where: where.product, data: { active: false, deletedAt: now } });
      await tx.workshop.updateMany({ where: where.workshop, data: { status: WorkshopStatus.CANCELLED } });
      await tx.shopRoute.updateMany({ where: where.route, data: { status: RouteStatus.ARCHIVED, deletedAt: now } });
      await tx.review.updateMany({ where: where.review, data: { status: ReviewStatus.HIDDEN, deletedAt: now } });
      for (const u of activeUsers) {
        await tx.user.update({
          where: { id: u.id },
          data: { email: `deleted+${u.id}@deleted.invalid`, mobile: null, username: null, passwordHash: null, status: UserStatus.DELETED, deletedAt: now },
        });
      }
      await tx.auditLog.create({
        data: {
          action: 'SAMPLE_DATA_REMOVED',
          targetType: 'Database',
          metadata: { shops: shops.map((s) => s.name), products, workshops, routes, reviews, accounts: activeUsers.length } as Prisma.InputJsonValue,
        },
      });
    },
    { timeout: 120_000 }, // a remote database needs a round trip per statement
  );
  console.log('Sample and demo data removed from the site.');
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

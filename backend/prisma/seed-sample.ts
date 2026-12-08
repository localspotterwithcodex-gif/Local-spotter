import { PrismaClient, UserRole, UserStatus, BusinessStatus, SubscriptionPlanSlug, SubscriptionStatus, ReviewStatus, WorkshopStatus, SessionStatus, RouteStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';

/**
 * LOCAL sample data: 2 shops per subscription plan, 5 products each, plus workshops, shop routes and
 * reviews where the plan allows them. Shops and people are invented; photos are Unsplash (free licence),
 * logos live in frontend/public/sample/logos. Dates are relative to "now": re-run to move workshops forward.
 *
 *   ALLOW_DEMO_SEED=yes npx ts-node prisma/seed-sample.ts     (after `npm run seed`, which creates the plans)
 *
 * A hosted dev/test database must be named on purpose, and its sample accounts get an unknown random password
 * (shops and products show, nobody can log in as them):
 *   ALLOW_DEMO_SEED=yes SAMPLE_SEED_HOST=<exact database host> npx ts-node prisma/seed-sample.ts
 */
const prisma = new PrismaClient();
const DAY = 24 * 60 * 60 * 1000;
const photo = (id: string) => `https://images.unsplash.com/photo-${id}?w=1200&q=80&auto=format&fit=crop`;

type P = [name: string, price: number, compareAt: number | null, photoId: string, category: string, stock: number];
interface Shop {
  slug: string; name: string; plan: SubscriptionPlanSlug; category: [string, string];
  owner: string; city: string; state: string; street: string; houseNumber: string; postalCode: string;
  lat: number; lng: number; cover: string; description: string; products: P[];
  workshops?: [title: string, price: number, capacity: number, daysAhead: number[], hour: number, description: string][];
}

const SHOPS: Shop[] = [
  {
    slug: 'atelier-linde', name: 'Atelier Linde', plan: SubscriptionPlanSlug.WEBSHOP, category: ['Sieraden & accessoires', 'sieraden-accessoires'],
    owner: 'Linde Bakker', city: 'Haarlem', state: 'Noord-Holland', street: 'Zijlstraat', houseNumber: '41', postalCode: '2011 TL', lat: 52.3819, lng: 4.6327,
    cover: '1606760227091-3dd870d97f1d', description: 'Handgemaakte sieraden en accessoires uit ons atelier in hartje Haarlem.',
    products: [
      ['Zilveren oorbellen met blauwe steen', 45, 55, '1535632066927-ab7c9ab60908', 'sieraden', 6],
      ['Ring met zirkonia, zilver', 79, null, '1605100804763-247f67b3557e', 'sieraden', 4],
      ['Halsketting met maanhanger', 39, null, '1599643478518-a784e5dc4c8f', 'sieraden', 9],
      ['Armband rosé, gevlochten', 29, null, '1611591437281-460bfbe1220a', 'sieraden', 12],
      ['Ronde zonnebril, goud montuur', 35, 42, '1511499767150-a48a237f0083', 'accessoires', 7],
    ],
  },
  {
    slug: 'bakkerij-korenschoof', name: 'Bakkerij Korenschoof', plan: SubscriptionPlanSlug.WEBSHOP, category: ['Bakkerij', 'bakkerij'],
    owner: 'Jeroen Smit', city: 'Utrecht', state: 'Utrecht', street: 'Twijnstraat', houseNumber: '18', postalCode: '3511 ZL', lat: 52.0857, lng: 5.1236,
    cover: '1517433670267-08bbd4be890f', description: 'Ambachtelijke bakker: elke ochtend vers desembrood, croissants en taart.',
    products: [
      ['Spelt zuurdesembrood', 5.25, null, '1509440159596-0249088772ff', 'eten-drinken', 20],
      ['Roomboter croissants, 4 stuks', 6.5, null, '1555507036-ab1f4038808a', 'eten-drinken', 30],
      ['Volkoren desem, gesneden', 4.1, null, '1549931319-a545dcf3bc73', 'eten-drinken', 18],
      ['Hollandse appeltaart', 18.5, 21, '1568571780765-9276ac8b75a2', 'eten-drinken', 6],
      ['Chocolate chip koekjes, 6 stuks', 5.95, null, '1558961363-fa8fdf82db35', 'eten-drinken', 25],
    ],
  },
  {
    slug: 'tulp-en-twijg', name: 'Bloemenatelier Tulp & Twijg', plan: SubscriptionPlanSlug.SHOPROUTES, category: ['Bloemen & planten', 'bloemen-planten'],
    owner: 'Fleur de Wit', city: 'Haarlem', state: 'Noord-Holland', street: 'Botermarkt', houseNumber: '9', postalCode: '2011 XL', lat: 52.3795, lng: 4.6339,
    cover: '1487070183336-b863922373d4', description: 'Seizoensbloemen, kamerplanten en boeketten op bestelling.',
    products: [
      ['Boeket van het seizoen', 24.95, null, '1526047932273-341f2a7631f9', 'planten-bloemen', 10],
      ['Bos tulpen, 20 stuks', 9.95, null, '1520763185298-1b434c919102', 'planten-bloemen', 40],
      ['Monstera deliciosa, 60 cm', 34.95, null, '1614594975525-e45190c55d0b', 'planten-bloemen', 5],
      ['Vetplant in mintgroene pot', 12.5, null, '1485955900006-10f4d324d411', 'planten-bloemen', 14],
      ['Cactus in terracotta pot', 9.5, 12, '1459411552884-841db9b3cc2a', 'planten-bloemen', 16],
    ],
  },
  {
    slug: 'koffiebranderij-de-gracht', name: 'Koffiebranderij De Gracht', plan: SubscriptionPlanSlug.SHOPROUTES, category: ['Koffie & thee', 'koffie-thee'],
    owner: 'Sanne Peters', city: 'Utrecht', state: 'Utrecht', street: 'Oudegracht', houseNumber: '112', postalCode: '3511 AW', lat: 52.0908, lng: 5.1213,
    cover: '1554118811-1e0d58224f24', description: 'We branden onze bonen zelf, aan de werf van de Oudegracht.',
    products: [
      ['Huismelange koffiebonen, 500 g', 14.5, null, '1447933601403-0c6688de566e', 'koffie-thee', 35],
      ['Espresso blend, 1 kg', 26, null, '1517668808822-9ebb02f2a0e6', 'koffie-thee', 15],
      ['Barista starterset', 49, 59, '1497935586351-b67a49e012bf', 'koffie-thee', 4],
      ['Cappuccinokopjes, set van 2', 22, null, '1509042239860-f550ce710b93', 'woonaccessoires', 10],
      ['Thee & koekjes cadeaupakket', 19.95, null, '1544787219-7f47ccb76574', 'koffie-thee', 8],
    ],
  },
  {
    slug: 'studio-klei-en-kom', name: 'Studio Klei & Kom', plan: SubscriptionPlanSlug.WORKSHOP, category: ['Keramiek', 'keramiek'],
    owner: 'Noor Visser', city: 'Haarlem', state: 'Noord-Holland', street: 'Kleine Houtstraat', houseNumber: '70', postalCode: '2011 DP', lat: 52.3786, lng: 4.6383,
    cover: '1610701596061-2ecf227e85b2', description: 'Keramiekstudio met eigen collectie en draaiworkshops voor beginners.',
    products: [
      ['Witte mok, handgedraaid', 24, null, '1514228742587-6b1558fcca3d', 'woonaccessoires', 12],
      ['Kommen met patroon, set van 2', 38, null, '1603199506016-b9a594b593c0', 'woonaccessoires', 8],
      ['Vazenset mat wit, 3 stuks', 54, 64, '1565193566173-7a0ee3dbe261', 'woonaccessoires', 5],
      ['Bloempotten, set van 4', 42, null, '1610701596007-11502861dcfa', 'woonaccessoires', 6],
      ['Grote vaas, zandkleur', 69, null, '1612196808214-b8e1d6145a8c', 'woonaccessoires', 3],
    ],
    workshops: [
      ['Draaien op de pottenbakkersschijf', 65, 8, [6, 13, 20], 10, 'In drie uur leer je centreren en een kom of mok draaien. Klei, glazuur en stoken zijn inbegrepen.'],
      ['Kommen handvormen voor beginners', 45, 10, [9, 23], 14, 'Zonder draaischijf maak je twee kommen met de hand. Geschikt vanaf 12 jaar.'],
    ],
  },
  {
    slug: 'delicatessen-het-pakhuis', name: 'Delicatessen Het Pakhuis', plan: SubscriptionPlanSlug.WORKSHOP, category: ['Delicatessen', 'delicatessen'],
    owner: 'Tim Jansen', city: 'Utrecht', state: 'Utrecht', street: 'Voorstraat', houseNumber: '27', postalCode: '3512 AH', lat: 52.0947, lng: 5.1219,
    cover: '1597528662465-55ece5734101', description: 'Kaas, olie, bonbons en thee van kleine producenten, met proeverijen in de winkel.',
    products: [
      ['Oude boerenkaas, 500 g', 8.95, null, '1486297678162-eb2a19b0a32d', 'eten-drinken', 20],
      ['Extra vierge olijfolie, 500 ml', 13.5, null, '1474979266404-7eaacbcd87c5', 'eten-drinken', 18],
      ['Bonbons, doos van 16', 17.95, 19.95, '1481391319762-47dff72954d9', 'eten-drinken', 10],
      ['Losse thee proefset', 12.95, null, '1563822249366-3efb23b8e0c9', 'koffie-thee', 14],
      ['Bijenwaskaars in glas', 16.95, null, '1602874801007-bd458bb1b8b6', 'woonaccessoires', 9],
    ],
    workshops: [
      ['Kaasproeverij: vijf Hollandse kazen', 32.5, 12, [4, 11, 25], 19, 'Proef vijf kazen van boerderijen rond Utrecht en leer hoe rijping de smaak verandert.'],
      ['Bonbons maken', 49, 8, [8, 22], 15, 'Tempereer chocolade en maak je eigen doos bonbons om mee naar huis te nemen.'],
    ],
  },
];

const ROUTES = [
  { business: 'tulp-en-twijg', city: 'Haarlem', title: 'Haarlem: bloemen, sieraden en klei', theme: 'Makers', km: 1.2, minutes: 45,
    description: 'Een korte wandeling door het centrum van Haarlem langs drie zelfstandige makers.', stops: ['tulp-en-twijg', 'atelier-linde', 'studio-klei-en-kom'] },
  { business: 'koffiebranderij-de-gracht', city: 'Utrecht', title: 'Utrecht: proeven langs de Oudegracht', theme: 'Eten & drinken', km: 1.6, minutes: 60,
    description: 'Van versgebrande koffie naar desembrood en kaas: proef Utrecht in een uur.', stops: ['koffiebranderij-de-gracht', 'bakkerij-korenschoof', 'delicatessen-het-pakhuis'] },
  { business: 'studio-klei-en-kom', city: 'Haarlem', title: 'Haarlem cadeauroute', theme: 'Cadeaus', km: 0.9, minutes: 30,
    description: 'Op zoek naar een cadeau? Keramiek, bloemen en sieraden binnen tien minuten lopen.', stops: ['studio-klei-en-kom', 'tulp-en-twijg', 'atelier-linde'] },
];

const REVIEWERS = [
  ['Emma de Vries', '+31610000101'],
  ['Lucas Mulder', '+31610000102'],
  ['Sara Bos', '+31610000103'],
] as const;

const REVIEW_TEXTS: [number, string, string][] = [
  [5, 'Prachtig gemaakt', 'Mooier dan op de foto en snel klaar om op te halen.'],
  [4, 'Fijne winkel', 'Goede kwaliteit en vriendelijk advies in de winkel.'],
  [5, 'Aanrader', 'Al de tweede keer besteld, weer helemaal tevreden.'],
];

const slugify = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

/** true for a local database; a hosted one is allowed only when SAMPLE_SEED_HOST names exactly that host. */
function assertTarget(): boolean {
  if (process.env.ALLOW_DEMO_SEED !== 'yes') throw new Error('Refusing to seed: re-run with ALLOW_DEMO_SEED=yes on a local or dev database.');
  const host = new URL(process.env.DIRECT_URL || process.env.DATABASE_URL || 'x://invalid').hostname;
  if (host === 'localhost' || host === '127.0.0.1') return true;
  if (process.env.SAMPLE_SEED_HOST !== host) throw new Error(`Refusing to seed sample data into ${host}: set SAMPLE_SEED_HOST=${host} if this is a dev/test database.`);
  return false;
}

async function main() {
  const local = assertTarget();
  const now = Date.now();
  // The known password is for local databases only; elsewhere a random one nobody sees locks the sample accounts.
  const ownerHash = await bcrypt.hash(local ? 'Owner@123' : randomBytes(32).toString('hex'), 10);
  const plans = new Map((await prisma.subscriptionPlan.findMany()).map((p) => [p.slug, p]));
  if (plans.size < 3) throw new Error('Plans missing: run `ALLOW_DEMO_SEED=yes npm run seed` first.');

  const productCats = new Map<string, string>();
  for (const [name, slug, sortOrder] of [
    ['Eten & drinken', 'eten-drinken', 5], ['Planten & bloemen', 'planten-bloemen', 6], ['Koffie & thee', 'koffie-thee', 7],
    ['Sieraden', 'sieraden', 20], ['Accessoires', 'accessoires', 25], ['Woonaccessoires', 'woonaccessoires', 40],
  ] as const) {
    const c = await prisma.productCategory.upsert({ where: { slug }, update: {}, create: { name, slug, sortOrder } });
    productCats.set(slug, c.id);
  }

  const reviewers = [];
  for (const [i, [name, mobile]] of REVIEWERS.entries()) {
    const [firstName, ...rest] = name.split(' ');
    const user = await prisma.user.upsert({
      where: { email: `sample.klant${i + 1}@example.nl` },
      update: {},
      create: {
        email: `sample.klant${i + 1}@example.nl`, mobile, passwordHash: ownerHash, role: UserRole.CONSUMER, status: UserStatus.ACTIVE, emailVerifiedAt: new Date(),
        consumerProfile: { create: { displayName: name, firstName, lastName: rest.join(' ') } },
      },
      include: { consumerProfile: true },
    });
    reviewers.push(user.consumerProfile!.id);
  }

  const businessIds = new Map<string, { id: string; lat: number; lng: number; name: string }>();
  for (const [i, s] of SHOPS.entries()) {
    const cat = await prisma.businessCategory.upsert({ where: { slug: s.category[1] }, update: {}, create: { name: s.category[0], slug: s.category[1] } });
    const owner = await prisma.user.upsert({
      where: { email: `owner+${s.slug}@example.nl` },
      update: {},
      create: {
        email: `owner+${s.slug}@example.nl`, mobile: `+3161000020${i}`, passwordHash: ownerHash, role: UserRole.BUSINESS_OWNER, status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(), businessOwnerProfile: { create: { displayName: s.owner } },
      },
      include: { businessOwnerProfile: true },
    });

    let business = await prisma.business.findUnique({ where: { slug: s.slug } });
    if (!business) {
      const logo = await prisma.mediaAsset.create({ data: { url: `/sample/logos/${s.slug}.png`, mimeType: 'image/png', fileSize: 0 } });
      const cover = await prisma.mediaAsset.create({ data: { url: photo(s.cover), mimeType: 'image/jpeg', fileSize: 0 } });
      business = await prisma.business.create({
        data: {
          ownerProfileId: owner.businessOwnerProfile!.id, name: s.name, slug: s.slug, description: s.description,
          email: `owner+${s.slug}@example.nl`, phone: '030-0000000', kvkNumber: String(90000001 + i), categoryId: cat.id,
          state: s.state, city: s.city, street: s.street, houseNumber: s.houseNumber, postalCode: s.postalCode,
          address: `${s.street} ${s.houseNumber}, ${s.postalCode} ${s.city}`, latitude: s.lat, longitude: s.lng,
          status: BusinessStatus.ACTIVE, followerCount: 40 + i * 37, logoAssetId: logo.id, coverAssetId: cover.id,
          shippingFee: 4.95, freeShippingThreshold: 50,
          hours: {
            create: [1, 2, 3, 4, 5, 6, 0].map((dayOfWeek) =>
              dayOfWeek === 0 ? { dayOfWeek, openTime: null, closeTime: null, isClosed: true } : { dayOfWeek, openTime: dayOfWeek === 6 ? '10:00' : '09:00', closeTime: '17:30', isClosed: false }),
          },
        },
      });
    }
    businessIds.set(s.slug, { id: business.id, lat: s.lat, lng: s.lng, name: s.name });

    // Always active for the next 30 days, so the sample shops stay visible.
    const period = { planId: plans.get(s.plan)!.id, status: SubscriptionStatus.ACTIVE, currentPeriodStart: new Date(now - 5 * DAY), currentPeriodEnd: new Date(now + 30 * DAY) };
    await prisma.businessSubscription.upsert({ where: { businessId: business.id }, update: period, create: { businessId: business.id, ...period } });

    for (const [j, [name, price, compareAt, photoId, catSlug, stock]] of s.products.entries()) {
      const slug = slugify(name);
      const existing = await prisma.product.findUnique({ where: { businessId_slug: { businessId: business.id, slug } } });
      if (existing) continue;
      const asset = await prisma.mediaAsset.create({ data: { url: photo(photoId), mimeType: 'image/jpeg', fileSize: 0, businessId: business.id } });
      const product = await prisma.product.create({
        data: {
          businessId: business.id, categoryId: productCats.get(catSlug), name, slug, price, compareAtPrice: compareAt, stock, vatRate: catSlug === 'eten-drinken' || catSlug === 'koffie-thee' ? 9 : 21,
          description: `${name}. ${s.description}`, viewCount: 30 + j * 11, createdAt: new Date(now - (j + i * 5) * DAY),
          images: { create: [{ mediaAssetId: asset.id, sortOrder: 0 }] },
        },
      });
      // Reviews exist only where the plan has them switched on (Workshop plan).
      if (plans.get(s.plan)!.reviewsEnabled) {
        for (const [k, consumerProfileId] of reviewers.entries()) {
          if ((j + k) % 2) continue;
          const [rating, title, comment] = REVIEW_TEXTS[(j + k) % REVIEW_TEXTS.length];
          await prisma.review.create({ data: { businessId: business.id, consumerProfileId, productId: product.id, rating, title, comment, status: ReviewStatus.PUBLISHED, createdAt: new Date(now - (k + 1) * 3 * DAY) } });
        }
      }
    }

    const agg = await prisma.review.aggregate({ where: { businessId: business.id, status: ReviewStatus.PUBLISHED }, _avg: { rating: true }, _count: true });
    await prisma.business.update({ where: { id: business.id }, data: { averageRating: agg._avg.rating ?? 0, ratingCount: agg._count } });

    for (const [title, price, capacity, daysAhead, hour, description] of s.workshops ?? []) {
      const slug = slugify(title);
      const at = (d: number, h: number) => { const t = new Date(now + d * DAY); t.setHours(h, 0, 0, 0); return t; };
      const sessions = daysAhead.map((d) => ({ startTime: at(d, hour), endTime: at(d, hour + 3), capacity, bookedCount: Math.min(capacity, (d % 5) + 2), status: SessionStatus.OPEN }));
      const summary = { startTime: sessions[0].startTime, endTime: sessions[0].endTime, capacity: capacity * sessions.length, bookedCount: sessions.reduce((n, x) => n + x.bookedCount, 0) };
      const existing = await prisma.workshop.findUnique({ where: { businessId_slug: { businessId: business.id, slug } } });
      if (existing) {
        // Re-running moves the sessions forward again ("dynamic dates").
        await prisma.workshopSession.deleteMany({ where: { workshopId: existing.id, bookings: { none: {} } } });
        await prisma.workshop.update({ where: { id: existing.id }, data: { ...summary, sessions: { create: sessions } } });
        continue;
      }
      await prisma.workshop.create({
        data: {
          businessId: business.id, title, slug, description, price, ...summary, imageUrl: photo(s.cover),
          location: `${s.street} ${s.houseNumber}, ${s.city}`, latitude: s.lat, longitude: s.lng, status: WorkshopStatus.PUBLISHED, sessions: { create: sessions },
        },
      });
    }
  }

  for (const [i, r] of ROUTES.entries()) {
    const owner = businessIds.get(r.business)!;
    const slug = slugify(r.title);
    if (await prisma.shopRoute.findUnique({ where: { businessId_slug: { businessId: owner.id, slug } } })) continue;
    await prisma.shopRoute.create({
      data: {
        businessId: owner.id, createdByBusinessId: owner.id, title: r.title, slug, description: r.description, city: r.city, theme: r.theme,
        distanceKm: r.km, durationMinutes: r.minutes, statsManual: true, featured: i === 0, status: RouteStatus.PUBLISHED,
        coverImageUrl: photo(SHOPS.find((x) => x.slug === r.business)!.cover),
        stops: { create: r.stops.map((stop, n) => { const b = businessIds.get(stop)!; return { businessId: b.id, title: b.name, sequence: n + 1, latitude: b.lat, longitude: b.lng }; }) },
      },
    });
  }

  console.log(`Sample data ready: ${SHOPS.length} shops, ${SHOPS.length * 5} products, ${ROUTES.length} routes.`);
  console.log(local ? 'Shop owners log in with owner+<shop-slug>@example.nl / Owner@123 (local only).' : 'Sample accounts are locked (random password): shops and products are visible, nobody can log in as them.');
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

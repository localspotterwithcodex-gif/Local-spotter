/**
 * LOCAL DEVELOPMENT ONLY: fills the local database with real-world open data, fetched live on every run.
 *
 *   ALLOW_DEMO_SEED=yes npx ts-node scripts/import-open-data.ts [--city=Amsterdam] [--max=60]
 *
 * - Shops: OpenStreetMap via the Overpass API (name, address, GPS, opening hours, phone, website).
 *   © OpenStreetMap contributors, ODbL — https://www.openstreetmap.org/copyright
 * - Products for food & drink shops: Open Food Facts (name, brand, photo, barcode).
 *   Open Food Facts, ODbL — https://world.openfoodfacts.org
 * - NOT real: prices and stock (generated, deterministic per barcode) and the placeholder KvK number. Every
 *   imported shop and product says so in its description. Imported shops belong to one local owner account
 *   without a password (nobody can log in as it).
 *
 * Refuses to run unless ALLOW_DEMO_SEED=yes and the database is on localhost: it must never touch staging or
 * production (real businesses must not appear there with invented prices). Safe to re-run: upserts by OSM id.
 */
import { PrismaClient, SubscriptionPlanSlug } from '@prisma/client';

const USER_AGENT = 'LocalSpotter-local-dev/1.0 (open-data import for local development)';
const OWNER_EMAIL = 'open-data-import@localspotter.invalid';
const PLACEHOLDER_KVK = '00000000';

// OSM shop=* value -> [business category slug, Open Food Facts category tag or null]
export const SHOP_TYPES: Record<string, [string, string | null]> = {
  bakery: ['eten-drinken', 'en:breads'],
  pastry: ['eten-drinken', 'en:biscuits-and-cakes'],
  cheese: ['eten-drinken', 'en:cheeses'],
  deli: ['eten-drinken', 'en:spreads'],
  chocolate: ['eten-drinken', 'en:chocolates'],
  confectionery: ['eten-drinken', 'en:confectioneries'],
  coffee: ['eten-drinken', 'en:coffees'],
  tea: ['eten-drinken', 'en:teas'],
  wine: ['eten-drinken', 'en:wines'],
  alcohol: ['eten-drinken', 'en:beers'],
  beverages: ['eten-drinken', 'en:beverages'],
  butcher: ['eten-drinken', 'en:meats'],
  greengrocer: ['eten-drinken', 'en:fruit-juices'],
  convenience: ['eten-drinken', 'en:snacks'],
  clothes: ['fashion-kleding', null],
  boutique: ['fashion-kleding', null],
  shoes: ['shoes', null],
  jewelry: ['jewelry', null],
  interior_decoration: ['home-living', null],
  houseware: ['home-living', null],
  gift: ['home-living', null],
};

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/**
 * The common OSM opening_hours forms only ("Mo-Fr 09:00-18:00; Sa 10:00-17:00; Su off").
 * Returns null for anything else (holidays, multiple ranges per day, comments...) rather than guessing.
 * Result: dayOfWeek (0=Sunday) -> [open, close] or 'closed'.
 */
export function parseOpeningHours(value: string | undefined): Map<number, [string, string] | 'closed'> | null {
  if (!value) return null;
  const out = new Map<number, [string, string] | 'closed'>();
  for (const rule of value.split(';').map((r) => r.trim()).filter(Boolean)) {
    const m = /^((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?(?:,(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)*)\s+(off|closed|([0-2]\d:[0-5]\d)-([0-2]\d:[0-5]\d))$/.exec(rule);
    if (!m) return null;
    const days: number[] = [];
    for (const part of m[1].split(',')) {
      const [from, to] = part.split('-').map((d) => DAYS.indexOf(d));
      if (to === undefined) days.push(from);
      else for (let d = from; ; d = (d + 1) % 7) {
        days.push(d);
        if (d === to) break;
      }
    }
    for (const d of days) out.set(d, m[2] === 'off' || m[2] === 'closed' ? 'closed' : [m[3], m[4]]);
  }
  return out.size ? out : null;
}

/** Deterministic demo price (EUR, x.49 / x.99) and stock from a barcode, so re-runs keep the same numbers. */
export function demoPriceAndStock(code: string): { price: number; stock: number } {
  let h = 0;
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  // Unsigned shifts: `>>` would turn large hashes negative (negative stock).
  return { price: Math.floor(1 + (h % 14)) + ((h >>> 4) % 2 ? 0.99 : 0.49), stock: 5 + ((h >>> 8) % 36) };
}

export const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';

interface OsmElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags: Record<string, string>;
}
interface OffProduct {
  code: string;
  product_name?: string;
  product_name_nl?: string;
  brands?: string;
  image_front_url?: string;
  quantity?: string;
}

async function fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, headers: { 'User-Agent': USER_AGENT, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(90_000) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return (await res.json()) as T;
}

async function fetchShops(city: string): Promise<OsmElement[]> {
  const types = Object.keys(SHOP_TYPES).join('|');
  const query = `[out:json][timeout:90];area["name"="${city}"]["boundary"="administrative"]["admin_level"="8"]->.a;nwr["shop"~"^(${types})$"]["name"]["addr:street"]["addr:housenumber"](area.a);out center tags;`;
  const data = await fetchJson<{ elements: OsmElement[] }>('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(query)}`,
  });
  return data.elements;
}

async function fetchProducts(category: string): Promise<OffProduct[]> {
  const url = `https://world.openfoodfacts.org/api/v2/search?categories_tags=${encodeURIComponent(category)}&countries_tags=en:netherlands&fields=code,product_name,product_name_nl,brands,image_front_url,quantity&page_size=24&sort_by=unique_scans_n`;
  const data = await fetchJson<{ products: OffProduct[] }>(url);
  return data.products.filter((p) => p.code && (p.product_name_nl || p.product_name) && p.image_front_url?.startsWith('https://images.openfoodfacts.org/'));
}

/** Spread shops over the types so one type (e.g. clothes) does not fill the whole import. */
function pick(elements: OsmElement[], max: number): OsmElement[] {
  const byType = new Map<string, OsmElement[]>();
  for (const e of elements) byType.set(e.tags.shop, [...(byType.get(e.tags.shop) ?? []), e]);
  const out: OsmElement[] = [];
  for (let i = 0; out.length < max; i++) {
    let added = false;
    for (const list of byType.values()) if (list[i] && out.length < max) (out.push(list[i]), (added = true));
    if (!added) break;
  }
  return out;
}

function assertLocal() {
  if (process.env.ALLOW_DEMO_SEED !== 'yes') throw new Error('Refusing: set ALLOW_DEMO_SEED=yes (local development database only).');
  const host = new URL(process.env.DIRECT_URL || process.env.DATABASE_URL || 'x://').hostname;
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error(`Refusing: database host "${host}" is not local. This import is for local development only.`);
}

async function main() {
  assertLocal();
  const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
  const city = arg('city') ?? 'Amsterdam';
  const max = Number(arg('max') ?? 60);
  const prisma = new PrismaClient();
  try {
    console.log(`Fetching ${city} shops from OpenStreetMap (live)...`);
    const shops = pick(await fetchShops(city), max);
    console.log(`  ${shops.length} shops with a name and street address selected`);

    const cats: Record<string, string> = { 'eten-drinken': 'Eten & Drinken' };
    for (const [slug, name] of Object.entries(cats)) {
      await prisma.businessCategory.upsert({ where: { slug }, update: {}, create: { slug, name } });
      await prisma.productCategory.upsert({ where: { slug }, update: {}, create: { slug, name } });
    }
    const bizCat = new Map((await prisma.businessCategory.findMany({ select: { id: true, slug: true } })).map((c) => [c.slug, c.id]));
    const foodCatId = (await prisma.productCategory.findUniqueOrThrow({ where: { slug: 'eten-drinken' } })).id;
    const plan = await prisma.subscriptionPlan.findUnique({ where: { slug: SubscriptionPlanSlug.WEBSHOP } });
    if (!plan) throw new Error('No WEBSHOP plan in this database: run the demo seed or scripts/seed-plans.ts first.');

    const owner = await prisma.user.upsert({
      where: { email: OWNER_EMAIL },
      update: {},
      create: { email: OWNER_EMAIL, role: 'BUSINESS_OWNER', status: 'ACTIVE', businessOwnerProfile: { create: { displayName: 'Open data import (local)' } } },
      include: { businessOwnerProfile: true },
    });
    const ownerProfileId = owner.businessOwnerProfile!.id;

    const offCache = new Map<string, OffProduct[]>();
    let shopCount = 0;
    let productCount = 0;
    for (const [index, el] of shops.entries()) {
      const t = el.tags;
      const [catSlug, offCategory] = SHOP_TYPES[t.shop];
      const lat = el.lat ?? el.center?.lat;
      const lon = el.lon ?? el.center?.lon;
      const street = `${t['addr:street']} ${t['addr:housenumber']}`;
      const data = {
        name: t.name.slice(0, 120),
        description: `${t.shop.replace(/_/g, ' ')} in ${t['addr:city'] ?? city}. Winkelgegevens: © OpenStreetMap-bijdragers (ODbL). Lokale demo: dit is geen account van de winkel zelf.`,
        phone: t.phone ?? t['contact:phone'] ?? null,
        websiteUrl: (t.website ?? t['contact:website'] ?? '').startsWith('http') ? (t.website ?? t['contact:website']) : null,
        kvkNumber: PLACEHOLDER_KVK,
        categoryId: bizCat.get(catSlug) ?? null,
        state: 'Noord-Holland',
        city: t['addr:city'] ?? city,
        street,
        houseNumber: t['addr:housenumber'],
        postalCode: t['addr:postcode'] ?? null,
        address: `${street}, ${t['addr:postcode'] ?? ''} ${t['addr:city'] ?? city}`.replace(/\s+/g, ' ').trim(),
        latitude: lat ?? null,
        longitude: lon ?? null,
        status: 'ACTIVE' as const,
      };
      const slug = `osm-${el.type[0]}${el.id}`;
      const biz = await prisma.business.upsert({ where: { slug }, update: data, create: { ...data, slug, ownerProfileId } });
      await prisma.businessSubscription.upsert({
        where: { businessId: biz.id },
        update: { status: 'ACTIVE', currentPeriodEnd: new Date(Date.now() + 365 * 864e5) },
        create: { businessId: biz.id, planId: plan.id, status: 'ACTIVE', currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 365 * 864e5) },
      });
      const hours = parseOpeningHours(t.opening_hours);
      if (hours) {
        for (const [dayOfWeek, v] of hours) {
          const row = v === 'closed' ? { openTime: null, closeTime: null, isClosed: true } : { openTime: v[0], closeTime: v[1], isClosed: false };
          await prisma.businessHours.upsert({ where: { businessId_dayOfWeek: { businessId: biz.id, dayOfWeek } }, update: row, create: { businessId: biz.id, dayOfWeek, ...row } });
        }
      }
      shopCount++;

      if (offCategory) {
        if (!offCache.has(offCategory)) {
          await new Promise((r) => setTimeout(r, 6500)); // Open Food Facts: at most ~10 searches per minute
          offCache.set(offCategory, await fetchProducts(offCategory).catch((e: Error) => (console.warn(`  products for ${offCategory}: ${e.message}`), [])));
        }
        const pool = offCache.get(offCategory)!;
        // 3 (product images max) .. 6 products per shop, rotating through the category so shops differ.
        const chosen = pool.length ? Array.from({ length: Math.min(6, pool.length) }, (_, k) => pool[(index * 3 + k) % pool.length]) : [];
        for (const p of chosen) {
          const name = (p.product_name_nl || p.product_name)!.slice(0, 120);
          const { price, stock } = demoPriceAndStock(p.code);
          const productData = {
            name,
            brand: p.brands?.split(',')[0]?.trim().slice(0, 80) || null,
            description: `${p.quantity ? `${p.quantity}. ` : ''}Productgegevens en foto: Open Food Facts (ODbL), barcode ${p.code}. Lokale demo: prijs en voorraad zijn gegenereerd.`,
            price,
            stock,
            vatRate: 9,
            categoryId: foodCatId,
            active: true,
            deletedAt: null,
          };
          const pslug = `${slugify(name)}-${p.code.slice(-6)}`;
          const product = await prisma.product.upsert({
            where: { businessId_slug: { businessId: biz.id, slug: pslug } },
            update: productData,
            create: { ...productData, businessId: biz.id, slug: pslug },
          });
          if (!(await prisma.productImage.count({ where: { productId: product.id } }))) {
            const asset = await prisma.mediaAsset.create({ data: { url: p.image_front_url!, mimeType: 'image/jpeg', fileSize: 0 } });
            await prisma.productImage.create({ data: { productId: product.id, mediaAssetId: asset.id, sortOrder: 0 } });
          }
          productCount++;
        }
      }
    }
    console.log(`Done: ${shopCount} shops and ${productCount} products (re-run any time to refresh from the live sources).`);
    console.log('Attribution: © OpenStreetMap contributors (ODbL); Open Food Facts (ODbL).');
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err: Error) => {
    console.error(`import-open-data: ${err.message}`);
    process.exit(1);
  });
}

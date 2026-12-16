import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionEntitlementService } from '../subscriptions/subscription-entitlement.service';
import { CreateShopRouteDto, CreateRouteStopDto, UpdateShopRouteDto, UpdateRouteStopDto, QueryShopRouteDto, ReorderStopsDto } from './dto';
import { Prisma, RouteStatus, UserRole, BusinessStatus, SubscriptionStatus } from '@prisma/client';
import { TranslationService } from '../translation/translation.service';

import { boundingBox, hasGeo, haversineKm, routeStats } from '../common/geo';
import { walkingPath } from './walking-path';

@Injectable()
export class ShopRoutesService {
  constructor(
    private prisma: PrismaService,
    private entitlementService: SubscriptionEntitlementService,
    private translation: TranslationService,
  ) {}

  // ==========================================
  // ROUTE CRUD
  // ==========================================

  async createRoute(user: any, dto: CreateShopRouteDto) {
    if (user.role !== UserRole.BUSINESS_OWNER && user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Alleen geregistreerde ondernemers of admins kunnen routes aanmaken');
    }

    let businessId: string | undefined;

    if (user.role === UserRole.BUSINESS_OWNER) {
      const ownerProfile = await this.prisma.businessOwnerProfile.findUnique({
        where: { userId: user.id },
      });
      if (!ownerProfile) {
        throw new BadRequestException('Geen bedrijfsprofiel gevonden voor deze gebruiker');
      }

      // The owner's shop is found through the owner profile.
      const businesses = await this.prisma.business.findMany({
        where: { ownerProfileId: ownerProfile.id },
      });
      if (businesses.length === 0) {
        throw new BadRequestException('Geen actieve winkel gevonden voor deze eigenaar');
      }
      businessId = businesses[0].id;

      await this.entitlementService.assertFeature(businessId, 'SHOPROUTES', 'Deze winkel heeft geen actief Shoproutes abonnement');
    }

    const existingSlug = await this.prisma.shopRoute.findFirst({
      where: { slug: this.slugify(dto.title), businessId },
    });
    let slug = this.slugify(dto.title);
    if (existingSlug) {
      slug = `${slug}-${Math.floor(1000 + Math.random() * 9000)}`;
    }

    // Published immediately unless the owner explicitly asks for a draft.
    const shouldPublish = dto.publish !== false;
    const status = shouldPublish ? RouteStatus.PUBLISHED : RouteStatus.DRAFT;

    const i18n = await this.translation.translateFields({ title: dto.title, description: dto.description });

    const route = await this.prisma.shopRoute.create({
      data: {
        businessId,
        createdByBusinessId: businessId || null,
        createdByUserId: user.id,
        translations: i18n.translations ?? undefined,
        sourceLocale: i18n.sourceLocale,
        title: dto.title,
        slug,
        description: dto.description || null,
        city: dto.city,
        status,
        theme: dto.theme?.trim() || null,
        coverImageUrl: dto.coverImageUrl || null,
        ...(dto.distanceKm !== undefined || dto.durationMinutes !== undefined
          ? { statsManual: true, distanceKm: dto.distanceKm ?? null, durationMinutes: dto.durationMinutes ?? null }
          : {}),
      },
    });

    if (dto.stops && dto.stops.length > 0) {
      await this.createStops(route.id, dto.stops);
      await this.recomputeStats(route.id);
    }

    return this.getRouteById(route.id, user);
  }

  async getPublicRoutes(query: QueryShopRouteDto) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 100);
    const skip = (page - 1) * limit;

    const where: any = this.publicRouteWhere();

    if (query.city) {
      where.city = { contains: query.city, mode: 'insensitive' };
    }

    if (query.businessId) {
      where.businessId = query.businessId;
    }

    if (query.theme) where.theme = { equals: query.theme, mode: 'insensitive' };
    if (query.maxDistanceKm !== undefined) where.distanceKm = { lte: query.maxDistanceKm };
    if (query.maxDurationMinutes !== undefined) where.durationMinutes = { lte: query.maxDurationMinutes };
    if (query.featured) where.featured = true;

    const geo = hasGeo(query) ? query : null;
    if (geo) {
      // Database pre-filter: a visible stop inside the square around the circle; the exact distance is checked below.
      const box = boundingBox(geo.lat, geo.lng, geo.radiusKm);
      where.stops = {
        some: {
          business: this.paidShoproutesShop(),
          latitude: { gte: box.minLat, lte: box.maxLat },
          longitude: { gte: box.minLng, lte: box.maxLng },
        },
      };
    }

    const orderBy: any =
      query.sort === 'distance'
        ? [{ distanceKm: 'asc' }]
        : query.sort === 'duration'
          ? [{ durationMinutes: 'asc' }]
          : query.sort === 'newest'
            ? [{ createdAt: 'desc' }]
            : [{ featured: 'desc' }, { createdAt: 'desc' }];

    if (query.search) {
      where.AND = [
        {
          OR: [
            { title: { contains: query.search, mode: 'insensitive' } },
            { description: { contains: query.search, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const [routes, total] = await Promise.all([
      this.prisma.shopRoute.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          business: {
            select: { id: true, name: true, slug: true, city: true, latitude: true, longitude: true },
          },
          stops: {
            where: { business: this.paidShoproutesShop() },
            orderBy: { sequence: 'asc' },
            include: { business: { select: { id: true, name: true, slug: true, city: true } } },
          },
        },
      }),
      this.prisma.shopRoute.count({ where }),
    ]);

    await this.translation.backfill(routes, ['title', 'description'], (r, b) =>
      this.prisma.shopRoute.update({ where: { id: r.id }, data: { translations: b.translations as any, sourceLocale: b.sourceLocale } }),
    );

    // shortcut: the exact radius check runs per page, so `total` may count a route just outside the circle; fine while the map loads one page of 100.
    const data = geo
      ? routes
          .map((r) => ({ ...r, nearestStopKm: Math.min(...r.stops.map((s) => haversineKm(geo.lat, geo.lng, Number(s.latitude), Number(s.longitude)))) }))
          .filter((r) => r.nearestStopKm <= geo.radiusKm)
      : routes;

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Public routes belong to a shop that is approved and has a running plan that includes
   * Shoproutes (SHOPROUTES or WORKSHOP). Admin-created routes (no business) stay visible.
   */
  private publicRouteWhere(): Prisma.ShopRouteWhereInput {
    return {
      status: RouteStatus.PUBLISHED,
      deletedAt: null,
      OR: [{ businessId: null }, { business: this.paidShoproutesShop() }],
    };
  }

  /** An approved shop whose running plan includes Shoproutes: the only shops the public sees in routes and on the map. */
  private paidShoproutesShop(): Prisma.BusinessWhereInput {
    return {
      deletedAt: null,
      status: BusinessStatus.ACTIVE,
      subscription: {
        status: SubscriptionStatus.ACTIVE,
        currentPeriodEnd: { gt: new Date() },
        plan: { shoproutesEnabled: true },
      },
    };
  }

  /** The walking line for the route map (OpenRouteService when OPENROUTESERVICE_API_KEY is set, else straight lines). */
  async getRoutePath(routeId: string, user?: any) {
    const route = await this.getRouteById(routeId, user);
    const stops = route.stops
      .map((s) => ({ lat: Number(s.latitude), lng: Number(s.longitude) }))
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && (p.lat !== 0 || p.lng !== 0));
    return walkingPath(stops, process.env.OPENROUTESERVICE_API_KEY?.trim() || undefined);
  }

  async getRouteById(routeId: string, user?: any) {
    const route = await this.prisma.shopRoute.findUnique({
      where: { id: routeId },
      include: {
        business: {
          select: { id: true, name: true, slug: true, city: true, latitude: true, longitude: true },
        },
        stops: {
          where: { business: this.paidShoproutesShop() },
          orderBy: { sequence: 'asc' },
          include: { business: { select: { id: true, name: true, slug: true, city: true, latitude: true, longitude: true } } },
        },
      },
    });

    if (!route || route.deletedAt) {
      throw new NotFoundException('Route niet gevonden');
    }

    // A link to a route of a shop whose plan no longer includes Shoproutes is not public either.
    const isPublic = route.status === RouteStatus.PUBLISHED && (await this.prisma.shopRoute.count({ where: { id: routeId, ...this.publicRouteWhere() } })) > 0;
    if (!isPublic) {
      if (!user) {
        throw new ForbiddenException('Deze route is niet openbaar');
      }
      await this.verifyRouteOwnership(route, user);
    }

    return route;
  }

  async getBusinessRoutes(businessId: string, user: any, query: QueryShopRouteDto) {
    await this.verifyBusinessOwnership(businessId, user);

    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 100);
    const skip = (page - 1) * limit;

    const [routes, total] = await Promise.all([
      this.prisma.shopRoute.findMany({
        where: { businessId, deletedAt: null },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          business: { select: { id: true, name: true, slug: true, city: true } },
          stops: { orderBy: { sequence: 'asc' } },
        },
      }),
      this.prisma.shopRoute.count({ where: { businessId, deletedAt: null } }),
    ]);

    return {
      data: routes,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async updateRoute(routeId: string, user: any, dto: UpdateShopRouteDto) {
    const route = await this.prisma.shopRoute.findUnique({
      where: { id: routeId },
      include: { business: true },
    });

    if (!route || route.deletedAt) {
      throw new NotFoundException('Route niet gevonden');
    }

    await this.verifyRouteOwnership(route, user);

    let slug = route.slug;
    if (dto.title && dto.title !== route.title) {
      slug = this.slugify(dto.title);
      const existingSlug = await this.prisma.shopRoute.findFirst({
        where: { businessId: route.businessId, slug, id: { not: routeId } },
      });
      if (existingSlug) {
        slug = `${slug}-${Math.floor(1000 + Math.random() * 9000)}`;
      }
    }

    const textChanged =
      (dto.title !== undefined && dto.title !== route.title) ||
      (dto.description !== undefined && dto.description !== route.description);
    const i18n = textChanged
      ? await this.translation.translateFields({
          title: dto.title ?? route.title,
          description: dto.description !== undefined ? dto.description : route.description,
        })
      : null;

    return this.prisma.shopRoute.update({
      where: { id: routeId },
      data: {
        title: dto.title,
        ...(i18n ? { translations: i18n.translations ?? Prisma.DbNull, sourceLocale: i18n.sourceLocale } : {}),
        slug,
        description: dto.description !== undefined ? dto.description : undefined,
        city: dto.city !== undefined ? dto.city : undefined,
        status: dto.status,
        theme: dto.theme !== undefined ? dto.theme.trim() || null : undefined,
        coverImageUrl: dto.coverImageUrl,
        // only admins may feature a route
        featured: user.role === UserRole.SUPER_ADMIN ? dto.featured : undefined,
        ...(dto.distanceKm !== undefined || dto.durationMinutes !== undefined
          ? {
              statsManual: true,
              distanceKm: dto.distanceKm ?? (route.distanceKm as any),
              durationMinutes: dto.durationMinutes ?? route.durationMinutes,
            }
          : {}),
      },
      include: {
        business: { select: { id: true, name: true, slug: true, city: true } },
        stops: { orderBy: { sequence: 'asc' } },
      },
    });
  }

  async cancelRoute(routeId: string, user: any) {
    const route = await this.prisma.shopRoute.findUnique({
      where: { id: routeId },
      include: { business: true },
    });

    if (!route || route.deletedAt) {
      throw new NotFoundException('Route niet gevonden');
    }

    await this.verifyRouteOwnership(route, user);

    return this.prisma.$transaction(async (tx) => {
      await tx.shopRoute.update({
        where: { id: routeId },
        data: { status: RouteStatus.ARCHIVED, deletedAt: new Date() },
      });

      return tx.shopRoute.findUnique({
        where: { id: routeId },
        include: {
          business: { select: { id: true, name: true, slug: true, city: true } },
          stops: true,
        },
      });
    });
  }

  // ==========================================
  // ROUTE STOPS
  // ==========================================

  async addStop(routeId: string, user: any, dto: CreateRouteStopDto) {
    const route = await this.prisma.shopRoute.findUnique({
      where: { id: routeId },
      include: { business: true },
    });

    if (!route || route.deletedAt) {
      throw new NotFoundException('Route niet gevonden');
    }

    await this.verifyRouteOwnership(route, user);

    const business = await this.prisma.business.findUnique({
      where: { id: dto.businessId },
    });

    if (!business || business.deletedAt || business.status !== BusinessStatus.ACTIVE) {
      throw new BadRequestException('De referentiebedrijf is niet actief');
    }

    await this.entitlementService.assertFeature(business.id, 'SHOPROUTES', 'Het referentiebedrijf heeft geen actief Shoproutes abonnement');

    const existingStopCount = await this.prisma.routeStop.count({
      where: { routeId, businessId: dto.businessId },
    });
    if (existingStopCount > 0) {
      throw new ConflictException('Deze bedrijf is al een stop in deze route');
    }

    const stop = await this.prisma.routeStop.create({
      data: {
        routeId,
        businessId: dto.businessId,
        title: dto.title,
        latitude: dto.latitude,
        longitude: dto.longitude,
        description: dto.description || null,
        sequence: dto.sequence,
      },
      include: { business: { select: { id: true, name: true, slug: true, city: true } } },
    });

    await this.recomputeStats(routeId);
    return stop;
  }

  async updateStop(routeId: string, stopId: string, user: any, dto: UpdateRouteStopDto) {
    const stop = await this.prisma.routeStop.findUnique({
      where: { id: stopId },
      include: { route: { include: { business: true } } },
    });

    if (!stop || stop.route.deletedAt) {
      throw new NotFoundException('Stop niet gevonden');
    }

    await this.verifyRouteOwnership(stop.route, user);

    const business = await this.prisma.business.findUnique({
      where: { id: dto.businessId },
    });
    if (!business || business.deletedAt || business.status !== BusinessStatus.ACTIVE) {
      throw new BadRequestException('Het referentiebedrijf is niet actief');
    }

    await this.entitlementService.assertFeature(business.id, 'SHOPROUTES', 'Het referentiebedrijf heeft geen actief Shoproutes abonnement');

    const updatedStop = await this.prisma.routeStop.update({
      where: { id: stopId },
      data: {
        businessId: dto.businessId,
        latitude: dto.latitude,
        longitude: dto.longitude,
        description: dto.description,
        sequence: dto.sequence,
      },
      include: { business: { select: { id: true, name: true, slug: true, city: true } } },
    });
    await this.recomputeStats(stop.routeId);
    return updatedStop;
  }

  async removeStop(routeId: string, stopId: string, user: any) {
    const stop = await this.prisma.routeStop.findUnique({
      where: { id: stopId },
      include: { route: { include: { business: true } } },
    });

    if (!stop || stop.route.deletedAt) {
      throw new NotFoundException('Stop niet gevonden');
    }

    await this.verifyRouteOwnership(stop.route, user);

    const removed = await this.prisma.routeStop.delete({
      where: { id: stopId },
    });
    await this.recomputeStats(stop.routeId);
    return removed;
  }

  async reorderStops(routeId: string, user: any, dto: ReorderStopsDto) {
    const route = await this.prisma.shopRoute.findUnique({
      where: { id: routeId },
      include: { business: true },
    });

    if (!route || route.deletedAt) {
      throw new NotFoundException('Route niet gevonden');
    }

    await this.verifyRouteOwnership(route, user);

    const reordered = await this.prisma.$transaction(async (tx) => {
      for (const item of dto.stops) {
        await tx.routeStop.update({
          where: { id: item.id },
          data: { sequence: item.sequence },
        });
      }

      return tx.routeStop.findMany({
        where: { routeId },
        orderBy: { sequence: 'asc' },
        include: { business: { select: { id: true, name: true, slug: true, city: true, latitude: true, longitude: true } } },
      });
    });
    await this.recomputeStats(routeId);
    return reordered;
  }

  async getStops(routeId: string) {
    const route = await this.prisma.shopRoute.findUnique({
      where: { id: routeId },
    });

    if (!route || route.deletedAt) {
      throw new NotFoundException('Route niet gevonden');
    }

    return this.prisma.routeStop.findMany({
      where: { routeId },
      orderBy: { sequence: 'asc' },
      include: { business: { select: { id: true, name: true, slug: true, city: true, latitude: true, longitude: true } } },
    });
  }

  // ==========================================
  // MAP BUSINESSES
  // ==========================================

  async getMapBusinesses(query: QueryShopRouteDto) {
    const where: any = this.paidShoproutesShop();

    if (query.city) {
      where.city = { contains: query.city, mode: 'insensitive' };
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (query.businessId) {
      where.id = query.businessId;
    }

    return this.prisma.business.findMany({
      where,
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        description: true,
        latitude: true,
        longitude: true,
        status: true,
        category: { select: { id: true, name: true, slug: true } },
      },
    });
  }

  // ==========================================
  // HELPERS
  // ==========================================

  private async verifyRouteOwnership(route: any, user: any) {
    if (user.role === UserRole.SUPER_ADMIN) {
      return;
    }

    if (route.status === RouteStatus.PUBLISHED || route.status === RouteStatus.ARCHIVED) {
      if (route.createdByUserId === user.id) {
        return;
      }
    }

    if (route.businessId) {
      if (user.role === UserRole.BUSINESS_OWNER) {
        const ownerProfile = await this.prisma.businessOwnerProfile.findUnique({
          where: { userId: user.id },
        });
        const business = await this.prisma.business.findUnique({
          where: { id: route.businessId },
        });
        if (business && ownerProfile && business.ownerProfileId === ownerProfile.id) {
          return;
        }
      }
    }

    throw new ForbiddenException('Je bent niet gemachtigd om deze route te beheren');
  }

  private async verifyBusinessOwnership(businessId: string, user: any) {
    if (user.role === UserRole.SUPER_ADMIN) {
      return;
    }

    const ownerProfile = await this.prisma.businessOwnerProfile.findUnique({
      where: { userId: user.id },
    });
    if (!ownerProfile) {
      throw new ForbiddenException('Geen bedrijfsprofiel gevonden');
    }

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
    });
    if (!business || business.deletedAt) {
      throw new NotFoundException('Winkel niet gevonden');
    }

    if (business.ownerProfileId !== ownerProfile.id) {
      throw new ForbiddenException('Je bent niet de eigenaar van deze winkel');
    }

    return business;
  }

  /** Keeps distance/duration in sync with the stops, unless the owner set them by hand. */
  private async recomputeStats(routeId: string) {
    try {
      const route = await this.prisma.shopRoute.findUnique({ where: { id: routeId }, select: { statsManual: true } });
      if (!route || route.statsManual) return;
      const stops = await this.prisma.routeStop.findMany({
        where: { routeId },
        select: { latitude: true, longitude: true, sequence: true },
      });
      const { distanceKm, durationMinutes } = routeStats(stops ?? []);
      await this.prisma.shopRoute.update({ where: { id: routeId }, data: { distanceKm, durationMinutes } });
    } catch (err) {
      // The stop change itself succeeded; stale stats are corrected on the next change.
      new Logger(ShopRoutesService.name).warn(`Could not recompute route stats for ${routeId}: ${(err as Error).message}`);
    }
  }

  private async createStops(routeId: string, stops: CreateRouteStopDto[]) {
    for (const stop of stops) {
      const business = await this.prisma.business.findUnique({
        where: { id: stop.businessId },
      });
      if (!business || business.deletedAt || business.status !== BusinessStatus.ACTIVE) {
        throw new BadRequestException(`Bedrijf ${stop.businessId} is niet actief`);
      }

      await this.entitlementService.assertFeature(business.id, 'SHOPROUTES', `Bedrijf ${stop.businessId} heeft geen Shoproutes abonnement`);
    }

    await this.prisma.routeStop.createMany({
      data: stops.map((stop) => ({
        routeId,
        businessId: stop.businessId,
        title: stop.title,
        latitude: stop.latitude,
        longitude: stop.longitude,
        description: stop.description || null,
        sequence: stop.sequence,
      })),
    });
  }

  private slugify(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}

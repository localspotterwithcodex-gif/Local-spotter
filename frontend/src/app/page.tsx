"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Sparkles, SlidersHorizontal, MapPin, Store, ShieldCheck, BadgeCheck, Truck, RotateCcw, ChevronRight, Search, CreditCard, PackageCheck, LocateFixed } from "lucide-react";
import { ConsumerLayout } from "@/layouts/ConsumerLayout";
import { SegmentedSwitch } from "@/components/ui/SegmentedSwitch";
import { SmartSearchInput } from "@/components/search/SmartSearchInput";
import { ProductCard } from "@/components/cards/ProductCard";
import { BusinessCard } from "@/components/cards/BusinessCard";
import { WorkshopCard } from "@/components/cards/WorkshopCard";
import { ShoprouteCard } from "@/components/cards/ShoprouteCard";
import { CategoryModal } from "@/components/modals/CategoryModal";
import { LoadingState, ProductCardSkeleton } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { api } from "@/lib/api";
import { useApiResource } from "@/lib/hooks/useApiResource";
import { useLocale } from "@/i18n/LocaleContext";
import { useFormat } from "@/i18n/useFormat";
import { ShopRegistrationModal } from "@/components/modals/ShopRegistrationModal";
import type { PlanSlug } from "@/types/subscription";
import { useRecentlyViewed, clearRecentlyViewed } from "@/features/recentlyViewed";
import { useNearMe } from "@/lib/hooks/useNearMe";

type DiscoveryTab = "producten" | "workshops" | "shoproutes";

/** The home page shows only products from shops this close to the visitor (owner's decision). */
const HOME_RADIUS_KM = 5;

export default function DiscoveryHomePage() {
  const { t } = useLocale();
  const f = useFormat();
  const [joinOpen, setJoinOpen] = useState(false);
  const plansRes = useApiResource("home-plans", () => api.getSubscriptionPlans());
  const [activeTab, setActiveTab] = useState<DiscoveryTab>("producten");
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [searchQuery, setSearchQueryRaw] = useState("");
  const [photoWords, setPhotoWords] = useState<string[]>([]);
  const setSearchQuery = (v: string) => {
    setSearchQueryRaw(v);
    setPhotoWords([]);
  };

  const onProducts = activeTab === "producten";
  const nearMe = useNearMe(HOME_RADIUS_KM);
  const { coords: here, enable: enableNearMe } = nearMe;
  // Visitors who already allowed location see nearby products without a click; others get the prompt below.
  useEffect(() => {
    navigator.permissions?.query({ name: "geolocation" }).then((p) => p.state === "granted" && enableNearMe(), () => {});
  }, [enableNearMe]);
  // No products until we know where the visitor is: the home page never lists far-away shops.
  const productsRes = useApiResource(
    here ? `home-products:${selectedCategory ?? ""}:${searchQuery}:${photoWords.join(",")}:${here.lat}:${here.lng}` : null,
    () =>
      api.getProducts({
        category: selectedCategory || undefined,
        query: searchQuery || undefined,
        anyOf: photoWords.length ? photoWords : undefined,
        lat: here!.lat,
        lng: here!.lng,
        radiusKm: HOME_RADIUS_KM,
      })
  );
  const nearbyPrompt = (
    <EmptyState
      icon={<LocateFixed className="w-12 h-12 text-ls-pink-text" aria-hidden="true" />}
      title={t("home.nearby.title", { km: HOME_RADIUS_KM })}
      description={nearMe.error ? t(nearMe.error) : t("home.nearby.desc")}
      actionLabel={t("home.nearby.cta")}
      onAction={nearMe.enable}
    />
  );
  const businessesRes = useApiResource(`home-businesses:${selectedCity ?? ""}`, () =>
    api.getBusinesses({ city: selectedCity || undefined })
  );
  const workshopsRes = useApiResource("home-workshops", () => api.getWorkshops());
  const routesRes = useApiResource(`home-routes:${selectedCity ?? ""}`, () => api.getShoproutes({ city: selectedCity || undefined }));
  const recent = useRecentlyViewed();

  const products = productsRes.data ?? [];
  const heroPhotos = products.map((p) => p.images[0]).filter((u): u is string => !!u).slice(0, 6);
  const businesses = businessesRes.data ?? [];
  const workshops = workshopsRes.data ?? [];
  const shoproutes = routesRes.data ?? [];

  const searchPlaceholder =
    activeTab === "shoproutes"
      ? t("home.searchCity")
      : activeTab === "workshops"
      ? t("home.searchWorkshop")
      : t("home.searchProduct");

  return (
    <ConsumerLayout>
      <div className="space-y-6 md:space-y-14">
        {/* Desktop hero (mobile keeps the Figma discovery layout below). */}
        <section className="hidden md:flex relative overflow-hidden rounded-[28px] bg-ls-pink-light min-h-[380px] items-center">
          <div aria-hidden="true" className="absolute inset-y-7 right-7 w-[56%] grid grid-cols-3 grid-rows-2 gap-3.5">
            {["bg-[#F9DCCD]", "bg-[#DDE8D9]", "bg-[#EFE4D8]", "bg-[#FCE7BD]", "bg-[#DCE1EA]", "bg-[#E6DDF2]"].map((c, i) => {
              // Real product photos when the catalogue has them; soft brand tiles otherwise.
              const photo = heroPhotos[i];
              return (
                <div key={i} className={`relative overflow-hidden rounded-[22px] ${c}`}>
                  {photo && <Image src={photo} alt="" fill className="object-cover" sizes="240px" />}
                </div>
              );
            })}
          </div>
          <div className="relative m-10 max-w-md bg-white rounded-3xl p-9 shadow-[0_20px_50px_rgba(10,24,46,0.10)] flex flex-col gap-4">
            <h1 className="font-rubik font-medium text-[40px] leading-[1.1] text-ls-navy">{t("site.hero.title")}</h1>
            <p className="text-base text-ls-muted">{t("site.hero.desc")}</p>
            <div className="flex items-center gap-5 pt-1">
              <Link href="/products" className="h-14 px-7 rounded-xl bg-ls-pink text-ls-navy text-base font-bold hover:bg-ls-pink-hover inline-flex items-center">
                {t("site.hero.cta")}
              </Link>
              <button type="button" onClick={() => setJoinOpen(true)} className="text-[15px] font-bold text-ls-navy underline underline-offset-4">
                {t("site.openShop")}
              </button>
            </div>
          </div>
        </section>


        {/* Desktop discovery, after the design HTML home: trust bar, categories, then one row per kind. */}
        <div className="hidden md:flex flex-col gap-14">
          <section aria-label={t("site.trust.label")} className="grid grid-cols-4 gap-6 rounded-[20px] bg-white border border-ls-line px-7 py-5">
            {([
              { icon: ShieldCheck, title: "site.trust.pay", desc: "site.trust.payDesc" },
              { icon: BadgeCheck, title: "site.trust.verified", desc: "site.trust.verifiedDesc" },
              { icon: Truck, title: "site.trust.pickup", desc: "site.trust.pickupDesc" },
              { icon: RotateCcw, title: "site.trust.returns", desc: "site.trust.returnsDesc" },
            ] as const).map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-3">
                <span className="w-10 h-10 shrink-0 rounded-full bg-ls-pink-light text-ls-pink-text flex items-center justify-center">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-ls-navy">{t(title)}</p>
                  <p className="text-[13px] leading-snug text-ls-muted mt-0.5">{t(desc)}</p>
                </div>
              </div>
            ))}
          </section>

          {recent.length > 0 && (
            <HomeRow title={t("site.home.recent")} action={<button type="button" onClick={clearRecentlyViewed} className="text-sm font-bold text-ls-navy underline underline-offset-4">{t("site.home.clearHistory")}</button>}>
              <div className="grid grid-cols-6 gap-5">
                {recent.slice(0, 6).map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </HomeRow>
          )}

          <HomeRow title={t("home.popularProducts")} href="/products" linkLabel={t("site.home.seeAll")}>
            {!here ? (
              nearbyPrompt
            ) : productsRes.loading ? (
              <div className="grid grid-cols-5 gap-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : productsRes.error ? (
              <ErrorState message={productsRes.error} onRetry={productsRes.reload} />
            ) : products.length === 0 ? (
              <EmptyState title={t("home.noProductsTitle")} description={t("home.nearby.none", { km: HOME_RADIUS_KM })} />
            ) : (
              <div className="grid grid-cols-5 gap-x-5 gap-y-8">
                {products.slice(0, 10).map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </HomeRow>

          <HomeRow title={t("site.home.shops")} href="/businesses" linkLabel={t("site.home.seeAllShops")}>
            {businessesRes.loading ? (
              <LoadingState label={t("home.loadingShops")} />
            ) : businessesRes.error ? (
              <ErrorState message={businessesRes.error} onRetry={businessesRes.reload} />
            ) : businesses.length === 0 ? (
              <EmptyState title={t("home.noShopsTitle")} description={t("home.noShopsDesc")} />
            ) : (
              <div className="grid grid-cols-4 gap-5">
                {businesses.slice(0, 4).map((business) => (
                  <BusinessCard key={business.id} business={business} />
                ))}
              </div>
            )}
          </HomeRow>

          {workshops.length > 0 && (
            <HomeRow title={t("site.home.workshops")} href="/workshops" linkLabel={t("site.home.allWorkshops")}>
              <div className="grid grid-cols-4 gap-5">
                {workshops.slice(0, 4).map((workshop) => (
                  <WorkshopCard key={workshop.id} workshop={workshop} />
                ))}
              </div>
            </HomeRow>
          )}

          {shoproutes.length > 0 && (
            <HomeRow title={t("nav.shopRoutes")} href="/shoproutes" linkLabel={t("site.home.allRoutes")}>
              <div className="grid grid-cols-3 gap-5">
                {shoproutes.slice(0, 3).map((route) => (
                  <ShoprouteCard key={route.id} route={route} />
                ))}
              </div>
            </HomeRow>
          )}

          <section className="flex flex-col gap-5">
            <h2 className="font-rubik font-medium text-2xl text-ls-navy">{t("site.how.title")}</h2>
            <ol className="grid grid-cols-3 gap-5">
              {([
                { icon: Search, title: "site.how.find", desc: "site.how.findDesc" },
                { icon: CreditCard, title: "site.how.pay", desc: "site.how.payDesc" },
                { icon: PackageCheck, title: "site.how.get", desc: "site.how.getDesc" },
              ] as const).map(({ icon: Icon, title, desc }, i) => (
                <li key={title} className="rounded-[20px] bg-white border border-ls-line p-6 flex flex-col gap-3">
                  <span className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-ls-pink-light text-ls-navy font-extrabold flex items-center justify-center">{i + 1}</span>
                    <Icon className="w-5 h-5 text-ls-pink-text" aria-hidden="true" />
                  </span>
                  <p className="text-base font-extrabold text-ls-navy">{t(title)}</p>
                  <p className="text-sm text-ls-muted leading-relaxed">{t(desc)}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* Mobile: the design's discovery tabs (Products / Workshops / Shoproutes). */}
        <div className="md:hidden space-y-6">
        {/* Segmented Switch Discovery Tabs */}
        <div className="pt-2">
          <SegmentedSwitch
            options={[
              { id: "producten", label: t("nav.products") },
              { id: "workshops", label: t("nav.workshops") },
              { id: "shoproutes", label: t("nav.shopRoutes") },
            ]}
            activeId={activeTab}
            onChange={(id) => {
              setActiveTab(id as DiscoveryTab);
              setSelectedCategory(null);
              setSelectedCity(null);
            }}
          />
        </div>

        {/* Search Bar & Filter Action */}
        <div className="flex items-start gap-2 max-w-2xl mx-auto">
          <div className="flex-1">
            <SmartSearchInput
              placeholder={searchPlaceholder}
              value={searchQuery}
              onChange={setSearchQuery}
              onImageKeywords={
                onProducts
                  ? (k) => {
                      setSearchQueryRaw("");
                      setPhotoWords(k);
                    }
                  : undefined
              }
            />
          </div>
          <button
            onClick={() => setIsCategoryModalOpen(true)}
            className="h-12 w-12 rounded-xl bg-[#FCE1F0] text-[#EA89B1] flex items-center justify-center hover:bg-[#F8D4E6] transition-colors shrink-0 shadow-2xs"
            aria-label={t("home.filterCategories")}
          >
            <SlidersHorizontal className="w-5 h-5" />
          </button>
        </div>

        {photoWords.length > 0 && (
          <div className="flex items-center gap-2 max-w-2xl mx-auto flex-wrap">
            <span className="text-xs font-bold text-[#5F6B7D]">{t("manage.vsearch.byPhoto")}</span>
            <span className="inline-flex items-center gap-1 px-3 py-1 bg-[#EA89B1] text-[#0A182E] text-xs font-bold rounded-full">
              {photoWords.join(", ")}
              <button type="button" onClick={() => setPhotoWords([])} aria-label={t("common.close")} className="ml-1">×</button>
            </span>
          </div>
        )}

        {/* Active Filter Chips */}
        {(selectedCategory || selectedCity) && (
          <div className="flex items-center gap-2 max-w-2xl mx-auto flex-wrap">
            <span className="text-xs font-bold text-[#5F6B7D]">{t("home.activeFilter")}</span>
            {selectedCategory && (
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-[#EA89B1] text-[#0A182E] text-xs font-bold rounded-full shadow-2xs">
                {selectedCategory}
                <button onClick={() => setSelectedCategory(null)} className="ml-1 hover:opacity-75" aria-label={t("home.removeFilter")}>
                  ×
                </button>
              </span>
            )}
            {selectedCity && (
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-[#FBBC3E] text-[#0A182E] text-xs font-bold rounded-full shadow-2xs">
                <MapPin className="w-3 h-3" />
                {selectedCity}
                <button onClick={() => setSelectedCity(null)} className="ml-1 hover:opacity-75" aria-label={t("home.removeFilter")}>
                  ×
                </button>
              </span>
            )}
          </div>
        )}

        {/* TAB 1: PRODUCTEN */}
        {activeTab === "producten" && (
          <section className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg md:text-2xl font-medium font-rubik text-ls-navy flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#EA89B1]" />
                {t("home.popularProducts")}
              </h2>
              {here && <span className="text-xs font-bold text-[#5F6B7D]">{t("home.results", { n: products.length })}</span>}
            </div>

            {!here ? (
              nearbyPrompt
            ) : productsRes.loading ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : productsRes.error ? (
              <ErrorState message={productsRes.error} onRetry={productsRes.reload} />
            ) : products.length === 0 ? (
              <EmptyState
                title={t("home.noProductsTitle")}
                description={t("home.noProductsDesc")}
                actionLabel={t("home.clearFilters")}
                onAction={() => {
                  setSearchQuery("");
                  setSelectedCategory(null);
                }}
              />
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-6 md:gap-x-5">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}

            {/* "Onze Locals" Business Section */}
            <div className="pt-6 border-t border-[#EAEAEA] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg md:text-2xl font-medium font-rubik text-ls-navy flex items-center gap-2">
                  <Store className="w-4 h-4 text-[#EA89B1]" />
                  {t("home.ourLocals")}
                </h2>
              </div>
              {businessesRes.loading ? (
                <LoadingState label={t("home.loadingShops")} />
              ) : businessesRes.error ? (
                <ErrorState message={businessesRes.error} onRetry={businessesRes.reload} />
              ) : businesses.length === 0 ? (
                <EmptyState title={t("home.noShopsTitle")} description={t("home.noShopsDesc")} />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {businesses.slice(0, 4).map((business) => (
                    <BusinessCard key={business.id} business={business} />
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 2: WORKSHOPS */}
        {activeTab === "workshops" && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg md:text-2xl font-medium font-rubik text-ls-navy">{t("home.availableWorkshops")}</h2>
              <span className="text-xs font-bold text-ls-muted">{t("home.workshopsCount", { n: workshops.length })}</span>
            </div>

            {workshopsRes.loading ? (
              <LoadingState label={t("home.loadingWorkshops")} />
            ) : workshopsRes.error ? (
              <ErrorState message={workshopsRes.error} onRetry={workshopsRes.reload} />
            ) : workshops.length === 0 ? (
              <EmptyState
                title={t("home.noWorkshopsTitle")}
                description={t("home.noWorkshopsDesc")}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {workshops.map((workshop) => (
                  <WorkshopCard key={workshop.id} workshop={workshop} />
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: SHOPROUTES */}
        {activeTab === "shoproutes" && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg md:text-2xl font-medium font-rubik text-ls-navy">{t("home.interactiveRoutes")}</h2>
              <span className="text-xs font-bold text-ls-muted">{t("home.routesCount", { n: shoproutes.length })}</span>
            </div>

            {routesRes.loading ? (
              <LoadingState label={t("home.loadingRoutes")} />
            ) : routesRes.error ? (
              <ErrorState message={routesRes.error} onRetry={routesRes.reload} />
            ) : shoproutes.length === 0 ? (
              <EmptyState
                title={t("home.noRoutesTitle")}
                description={t("home.noRoutesDesc")}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {shoproutes.map((route) => (
                  <ShoprouteCard key={route.id} route={route} />
                ))}
              </div>
            )}
          </section>
        )}
        </div>

        {/* For shop owners: plans come from the API (database-driven prices). */}
        <section className="hidden md:flex flex-wrap items-center justify-between gap-8 rounded-[28px] bg-ls-navy text-white p-11 mt-6">
          <div className="max-w-md flex flex-col gap-4">
            <span className="w-fit px-3 py-1 rounded-full bg-ls-pink text-ls-navy text-xs font-bold">{t("site.sell.badge")}</span>
            <h2 className="font-rubik font-medium text-[34px] leading-tight">{t("site.sell.title")}</h2>
            <p className="text-base text-[#C8CEDA]">{t("site.sell.desc")}</p>
            <button type="button" onClick={() => setJoinOpen(true)} className="w-fit h-14 px-7 rounded-xl bg-ls-pink text-ls-navy text-base font-bold hover:bg-ls-pink-hover">
              {t("site.sell.cta")}
            </button>
          </div>
          {(plansRes.data ?? []).length > 0 && (
            <div className="flex flex-wrap gap-3.5">
              {(plansRes.data ?? []).map((plan) => {
                const tone: Record<PlanSlug, string> = { webshop: "bg-ls-pink", shoproutes: "bg-[#54D1CA]", workshop: "bg-ls-yellow" };
                const desc: Record<PlanSlug, "site.sell.webshop" | "site.sell.shoproutes" | "site.sell.workshop"> = {
                  webshop: "site.sell.webshop",
                  shoproutes: "site.sell.shoproutes",
                  workshop: "site.sell.workshop",
                };
                return (
                  <div key={plan.id} className="w-48 p-5 rounded-[20px] bg-white/5 border border-white/10 flex flex-col gap-2.5">
                    <span className={`w-fit px-2.5 py-1 rounded-full text-xs font-bold text-ls-navy ${tone[plan.slug] ?? "bg-ls-pink"}`}>{plan.name}</span>
                    <span className="font-rubik text-3xl">
                      {f.currency(plan.monthlyPrice)}
                      <span className="text-[13px] text-[#C8CEDA]">{t("site.sell.perMonth")}</span>
                    </span>
                    {desc[plan.slug] && <span className="text-[13px] text-[#C8CEDA]">{t(desc[plan.slug])}</span>}
                  </div>
                );
              })}
            </div>
          )}
        </section>
        <ShopRegistrationModal isOpen={joinOpen} onClose={() => setJoinOpen(false)} />

        {/* Category Modal */}
        <CategoryModal
          isOpen={isCategoryModalOpen}
          onClose={() => setIsCategoryModalOpen(false)}
          mode={activeTab === "producten" ? "products" : activeTab}
          onSelectCategory={(cat) => setSelectedCategory(cat)}
          onSelectCity={(city) => setSelectedCity(city)}
        />
      </div>
    </ConsumerLayout>
  );
}

/** Home section: title with an optional "see all" link and the content underneath. */
function HomeRow({ title, href, linkLabel, action, children }: { title: string; href?: string; linkLabel?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-4">
        <h2 className="font-rubik font-medium text-2xl text-ls-navy">{title}</h2>
        {action}
        {href && linkLabel && (
          <Link href={href} className="flex items-center gap-1 text-sm font-bold text-ls-navy underline underline-offset-4 hover:text-ls-pink-text">
            {linkLabel}
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { LocateFixed, SlidersHorizontal, ChevronDown, ChevronRight, X, Check } from "lucide-react";
import { ConsumerLayout } from "@/layouts/ConsumerLayout";
import { ProductCard } from "@/components/cards/ProductCard";
import { SmartSearchInput } from "@/components/search/SmartSearchInput";
import { CategoryModal } from "@/components/modals/CategoryModal";
import { ProductCardSkeleton } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { api } from "@/lib/api";
import { useApiResource } from "@/lib/hooks/useApiResource";
import { useLocale } from "@/i18n/LocaleContext";
import { useNearMe } from "@/lib/hooks/useNearMe";

function ProductListing() {
  const { t } = useLocale();
  // The header search sends people here with ?q=…; follow it when it changes (state adjusted during render).
  const params = useSearchParams();
  const urlQuery = params.get("q") ?? "";
  // Category links (header bar, home, breadcrumbs) arrive as ?category=<name>.
  const urlCategory = params.get("category");
  const [seenUrlCategory, setSeenUrlCategory] = useState(urlCategory);
  const [seenUrlQuery, setSeenUrlQuery] = useState(urlQuery);
  const [searchQuery, setSearchQueryRaw] = useState(urlQuery);
  if (urlQuery !== seenUrlQuery) {
    setSeenUrlQuery(urlQuery);
    setSearchQueryRaw(urlQuery);
  }
  const [photoWords, setPhotoWords] = useState<string[]>([]);
  const setSearchQuery = (v: string) => {
    setSearchQueryRaw(v);
    setPhotoWords([]);
  };
  const [selectedCategory, setSelectedCategory] = useState<string | null>(urlCategory);
  if (urlCategory !== seenUrlCategory) {
    setSeenUrlCategory(urlCategory);
    setSelectedCategory(urlCategory);
  }
  const [priceOpen, setPriceOpen] = useState(false);
  const priceRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!priceOpen) return;
    const onDown = (e: MouseEvent) => !priceRef.current?.contains(e.target as Node) && setPriceOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPriceOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [priceOpen]);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [inStock, setInStock] = useState(false);
  const [sort, setSort] = useState<"newest" | "price_asc" | "price_desc" | "popular" | "distance">("newest");
  const nearMe = useNearMe();
  const geo = nearMe.active && nearMe.coords ? { lat: nearMe.coords.lat, lng: nearMe.coords.lng, radiusKm: nearMe.radiusKm } : {};
  const min = minPrice !== "" && Number.isFinite(Number(minPrice)) ? Number(minPrice) : undefined;
  const max = maxPrice !== "" && Number.isFinite(Number(maxPrice)) ? Number(maxPrice) : undefined;
  const {
    data,
    error,
    loading: isLoading,
    reload,
  } = useApiResource(
    `products:${selectedCategory ?? ""}:${searchQuery}:${photoWords.join(",")}:${min ?? ""}:${max ?? ""}:${inStock}:${sort}:${geo.lat ?? ""}:${geo.lng ?? ""}:${geo.radiusKm ?? ""}`,
    () =>
      api.getProducts({
        category: selectedCategory || undefined,
        query: searchQuery || undefined,
        anyOf: photoWords.length ? photoWords : undefined,
        minPrice: min,
        maxPrice: max,
        inStock: inStock || undefined,
        sort: sort === "distance" && !geo.lat ? undefined : sort,
        ...geo,
      })
  );
  const products = data ?? [];
  const hasFilters = !!selectedCategory || min !== undefined || max !== undefined || inStock || nearMe.active;
  const resetFilters = () => {
    setSelectedCategory(null);
    setMinPrice("");
    setMaxPrice("");
    setInStock(false);
    setSort("newest");
    nearMe.disable();
  };

  return (
    <ConsumerLayout>
      <div className="space-y-5">
        <nav aria-label={t("site.breadcrumb")} className="flex items-center gap-1.5 text-xs text-ls-muted">
          <Link href="/" className="hover:text-ls-navy">{t("manage.nav.home")}</Link>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          {selectedCategory ? (
            <>
              <Link href="/products" className="hover:text-ls-navy">{t("nav.products")}</Link>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="font-bold text-ls-navy" aria-current="page">{selectedCategory}</span>
            </>
          ) : (
            <span className="font-bold text-ls-navy" aria-current="page">{t("nav.products")}</span>
          )}
        </nav>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-[34px] md:leading-tight font-medium font-rubik text-ls-navy">
              {selectedCategory ?? (searchQuery ? t("site.catalog.resultsFor", { q: searchQuery }) : t("products.title"))}
            </h1>
            <p className="text-sm text-ls-muted mt-1">{isLoading ? t("products.subtitle") : t("site.catalog.count", { n: products.length })}</p>
          </div>
          <div className="w-full md:w-80">
            <SmartSearchInput
              placeholder={t("products.search")}
              value={searchQuery}
              onChange={setSearchQuery}
              onImageKeywords={(k) => {
                setSearchQueryRaw("");
                setPhotoWords(k);
              }}
            />
          </div>
        </div>

        {/* Filter chips (Vinted pattern): each opens or toggles one filter; sort stays on the right. */}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setIsCategoryModalOpen(true)} className={chip(!!selectedCategory)}>
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            {selectedCategory ?? t("site.catalog.category")}
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          </button>

          <div ref={priceRef} className="relative">
            <button type="button" onClick={() => setPriceOpen((o) => !o)} aria-expanded={priceOpen} className={chip(min !== undefined || max !== undefined)}>
              {min !== undefined || max !== undefined ? `€${min ?? 0} – ${max !== undefined ? `€${max}` : "…"}` : t("site.catalog.price")}
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            </button>
            {priceOpen && (
              <div className="absolute left-0 top-12 z-30 w-64 rounded-2xl bg-white border border-ls-line shadow-ls-card p-4 flex flex-col gap-3">
                <div className="flex gap-2 text-xs">
                  <label className="flex-1 flex flex-col gap-1 font-bold text-ls-muted">
                    {t("filters.minPrice")}
                    <input type="number" min={0} inputMode="decimal" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} className="h-10 w-full rounded-xl border border-ls-border bg-white px-3 text-sm text-ls-navy" />
                  </label>
                  <label className="flex-1 flex flex-col gap-1 font-bold text-ls-muted">
                    {t("filters.maxPrice")}
                    <input type="number" min={0} inputMode="decimal" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className="h-10 w-full rounded-xl border border-ls-border bg-white px-3 text-sm text-ls-navy" />
                  </label>
                </div>
                <button type="button" onClick={() => setPriceOpen(false)} className="h-10 rounded-xl bg-ls-navy text-white text-sm font-bold">
                  {t("site.catalog.done")}
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => (nearMe.active ? nearMe.disable() : nearMe.enable())}
            aria-pressed={nearMe.active}
            className={chip(nearMe.active)}
          >
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
            {nearMe.active ? t("filters.nearMeOn", { km: nearMe.radiusKm }) : t("filters.nearMe")}
          </button>
          {nearMe.active && (
            <select value={nearMe.radiusKm} onChange={(e) => nearMe.setRadiusKm(Number(e.target.value))} aria-label={t("filters.radius")} className="h-10 rounded-full border border-ls-border bg-white px-3 text-[13px] font-bold text-ls-navy">
              {[5, 10, 25, 50, 100].map((km) => (
                <option key={km} value={km}>{km} km</option>
              ))}
            </select>
          )}

          <button type="button" onClick={() => setInStock((v) => !v)} aria-pressed={inStock} className={chip(inStock)}>
            {inStock && <Check className="w-4 h-4" aria-hidden="true" />}
            {t("filters.inStock")}
          </button>

          <label className="ml-auto flex items-center gap-2 text-[13px] font-bold text-ls-muted">
            {t("filters.sort")}
            <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="h-10 rounded-full border border-ls-border bg-white px-3 text-ls-navy">
              <option value="newest">{t("filters.sortNewest")}</option>
              <option value="price_asc">{t("filters.sortPriceAsc")}</option>
              <option value="price_desc">{t("filters.sortPriceDesc")}</option>
              <option value="popular">{t("filters.sortPopular")}</option>
              {nearMe.active && <option value="distance">{t("filters.sortDistance")}</option>}
            </select>
          </label>
        </div>
        {nearMe.error && <p className="text-xs text-[#ED4C5C]" role="alert">{t(nearMe.error)}</p>}

        {hasFilters && (
          <div className="flex flex-wrap items-center gap-2">
            {selectedCategory && <ActiveChip label={selectedCategory} onRemove={() => setSelectedCategory(null)} removeLabel={t("products.removeFilter")} />}
            {(min !== undefined || max !== undefined) && (
              <ActiveChip label={`€${min ?? 0} – ${max !== undefined ? `€${max}` : "…"}`} onRemove={() => { setMinPrice(""); setMaxPrice(""); }} removeLabel={t("site.catalog.remove")} />
            )}
            {inStock && <ActiveChip label={t("filters.inStock")} onRemove={() => setInStock(false)} removeLabel={t("site.catalog.remove")} />}
            {nearMe.active && <ActiveChip label={`≤ ${nearMe.radiusKm} km`} onRemove={() => nearMe.disable()} removeLabel={t("site.catalog.remove")} />}
            <button type="button" onClick={resetFilters} className="text-[13px] font-bold text-ls-navy underline underline-offset-4 ml-1">
              {t("site.catalog.clearAll")}
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-6 md:gap-x-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : products.length === 0 ? (
          <EmptyState
            title={t("products.noneTitle")}
            description={t("products.noneDesc")}
            actionLabel={t("products.resetFilters")}
            onAction={() => {
              setSearchQuery("");
              resetFilters();
            }}
          />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-6 md:gap-x-5">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

        <CategoryModal
          isOpen={isCategoryModalOpen}
          onClose={() => setIsCategoryModalOpen(false)}
          mode="products"
          onSelectCategory={(cat) => setSelectedCategory(cat)}
        />
      </div>
    </ConsumerLayout>
  );
}

const chip = (on: boolean) =>
  `h-10 px-4 rounded-full border text-[13px] font-bold flex items-center gap-1.5 transition-colors ${
    on ? "border-ls-navy bg-ls-navy text-white" : "border-ls-border bg-white text-ls-navy hover:border-ls-navy"
  }`;

function ActiveChip({ label, onRemove, removeLabel }: { label: string; onRemove: () => void; removeLabel: string }) {
  return (
    <span className="inline-flex items-center gap-1 h-8 pl-3 pr-1.5 rounded-full bg-ls-pink-light text-ls-navy text-xs font-bold">
      {label}
      <button type="button" onClick={onRemove} aria-label={`${removeLabel}: ${label}`} className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white">
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </span>
  );
}

export default function ProductListingPage() {
  return (
    <Suspense fallback={null}>
      <ProductListing />
    </Suspense>
  );
}

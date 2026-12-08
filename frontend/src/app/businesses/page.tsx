"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, LocateFixed } from "lucide-react";
import { ConsumerLayout } from "@/layouts/ConsumerLayout";
import { BusinessCard } from "@/components/cards/BusinessCard";
import { ShopsMap } from "@/components/maps/ShopsMap";
import { SegmentedSwitch } from "@/components/ui/SegmentedSwitch";
import { SmartSearchInput } from "@/components/search/SmartSearchInput";
import { LoadingState } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { api } from "@/lib/api";
import { useApiResource } from "@/lib/hooks/useApiResource";
import { uniqueCities } from "@/lib/cities";
import { useLocale } from "@/i18n/LocaleContext";
import { useNearMe } from "@/lib/hooks/useNearMe";

export default function BusinessListingPage() {
  const { t } = useLocale();
  const router = useRouter();
  const [view, setView] = useState<"list" | "map">("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [sort, setSort] = useState<"newest" | "rating" | "name" | "distance">("newest");
  const nearMe = useNearMe();
  const geo = nearMe.active && nearMe.coords ? { lat: nearMe.coords.lat, lng: nearMe.coords.lng, radiusKm: nearMe.radiusKm } : {};
  const {
    data,
    error,
    loading: isLoading,
    reload,
  } = useApiResource(`businesses:${selectedCity ?? ""}:${searchQuery}:${sort}:${geo.lat ?? ""}:${geo.lng ?? ""}:${geo.radiusKm ?? ""}`, () =>
    api.getBusinesses({
      query: searchQuery || undefined,
      city: selectedCity || undefined,
      sort: sort === "distance" && !geo.lat ? undefined : sort,
      ...geo,
    })
  );
  const businesses = data ?? [];
  // Every listed shop gets a pin at its address, whatever its plan; shops without coordinates are left off the map.
  const mapShops = useMemo(
    () =>
      (data ?? [])
        .filter((b) => b.location.lat && b.location.lng)
        .map((b) => ({ id: b.id, name: b.name, lat: b.location.lat, lng: b.location.lng, logoUrl: b.logoUrl, address: b.location.addressLine })),
    [data]
  );

  // City chips come from the cities of shops owners have actually published.
  const { data: allBusinesses } = useApiResource("businesses:all", () => api.getBusinesses());
  const cities = uniqueCities([
    ...(allBusinesses ?? []).map((b) => b.location.city),
    selectedCity,
  ]);

  return (
    <ConsumerLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#EAEAEA]">
          <div>
            <h1 className="text-xl font-bold font-rubik text-ls-navy">{t("shops.title")}</h1>
            <p className="text-xs text-ls-muted">{t("shops.subtitle")}</p>
          </div>

          <div className="w-full sm:w-72">
            <SmartSearchInput
              placeholder={t("shops.search")}
              value={searchQuery}
              onChange={setSearchQuery}
            />
          </div>
        </div>

        {/* City Filter Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-xs font-bold text-ls-muted">{t("shops.city")}</span>
          <button
            onClick={() => setSelectedCity(null)}
            className={`shrink-0 whitespace-nowrap min-h-9 px-3.5 py-2 rounded-full text-xs font-bold transition-colors ${
              selectedCity === null ? "bg-ls-pink text-ls-navy" : "bg-[#EAEAEA] text-ls-navy"
            }`}
          >
            {t("shops.allCities")}
          </button>
          {cities.length > 0 && cities.map((city) => (
            <button
              key={city}
              onClick={() => setSelectedCity(city)}
              className={`shrink-0 whitespace-nowrap min-h-9 px-3.5 py-2 rounded-full text-xs font-bold transition-colors flex items-center gap-1 ${
                selectedCity === city ? "bg-[#54D1CA] text-ls-navy" : "bg-[#EAEAEA] text-ls-navy"
              }`}
            >
              <MapPin className="w-3 h-3" />
              {city}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-3 text-xs">
          <SegmentedSwitch
            options={[
              { id: "list", label: t("shops.view.list") },
              { id: "map", label: t("shops.view.map") },
            ]}
            activeId={view}
            onChange={setView}
            className="mx-0 h-11 w-auto min-w-[180px] p-1"
          />
          <label className="flex flex-col gap-1 font-bold text-ls-muted">
            {t("filters.sort")}
            <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="h-10 rounded-xl border border-[#EAEAEA] bg-white px-3 text-ls-navy">
              <option value="newest">{t("filters.sortNewest")}</option>
              <option value="rating">{t("filters.sortRating")}</option>
              <option value="name">{t("filters.sortName")}</option>
              {nearMe.active && <option value="distance">{t("filters.sortDistance")}</option>}
            </select>
          </label>
          <button
            type="button"
            onClick={() => (nearMe.active ? nearMe.disable() : nearMe.enable())}
            aria-pressed={nearMe.active}
            className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 font-bold ${nearMe.active ? "border-ls-pink bg-ls-pink-light text-ls-accent-text" : "border-[#EAEAEA] text-ls-navy"}`}
          >
            <LocateFixed className="h-4 w-4" />
            {nearMe.active ? t("filters.nearMeOn", { km: nearMe.radiusKm }) : t("filters.nearMe")}
          </button>
          {nearMe.active && (
            <select value={nearMe.radiusKm} onChange={(e) => nearMe.setRadiusKm(Number(e.target.value))} aria-label={t("filters.radius")} className="h-10 rounded-xl border border-[#EAEAEA] bg-white px-3 text-ls-navy">
              {[5, 10, 25, 50, 100].map((km) => (
                <option key={km} value={km}>{km} km</option>
              ))}
            </select>
          )}
        </div>
        {nearMe.error && <p className="text-xs text-[#ED4C5C]" role="alert">{t(nearMe.error)}</p>}

        {isLoading ? (
          <LoadingState label={t("shops.loading")} />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : businesses.length === 0 ? (
          <EmptyState
            title={t("shops.noneTitle")}
            description={t("shops.noneDesc")}
            actionLabel={t("shops.resetSearch")}
            onAction={() => {
              setSearchQuery("");
              setSelectedCity(null);
            }}
          />
        ) : view === "map" ? (
          <div className="isolate overflow-hidden rounded-3xl border border-[#EAEAEA] bg-white">
            <ShopsMap
              shops={mapShops}
              onOpen={(id) => router.push(`/businesses/${id}`)}
              openLabel={t("routes.detail.viewShop")}
              ariaLabel={t("shops.mapLabel")}
              className="h-[65vh] min-h-[360px] w-full"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {businesses.map((business) => (
              <BusinessCard key={business.id} business={business} />
            ))}
          </div>
        )}
      </div>
    </ConsumerLayout>
  );
}

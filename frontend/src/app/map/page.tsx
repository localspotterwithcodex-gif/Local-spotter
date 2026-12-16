"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { LocateFixed, Navigation } from "lucide-react";
import { ConsumerLayout } from "@/layouts/ConsumerLayout";
import { ShopsMap } from "@/components/maps/ShopsMap";
import { ShoprouteCard } from "@/components/cards/ShoprouteCard";
import { LoadingState } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { api } from "@/lib/api";
import { useApiResource } from "@/lib/hooks/useApiResource";
import { useNearMe } from "@/lib/hooks/useNearMe";
import { geocodeFirst, googleDirectionsUrl } from "@/lib/geocode";
import { useLocale } from "@/i18n/LocaleContext";
import { useFormat } from "@/i18n/useFormat";

const RADIUS_KM = 5;
/** With no shop inside RADIUS_KM, the nearest one is still looked up this far out. */
const NEAREST_MAX_KM = 25;

/** Shops and shop routes within 5 km of the visitor, with the nearest shop on top. */
export default function NearbyMapPage() {
  const { t, locale } = useLocale();
  const f = useFormat();
  const router = useRouter();
  const nearMe = useNearMe(RADIUS_KM);
  const { enable: enableNearMe, disable: disableNearMe } = nearMe;
  const [typed, setTyped] = useState<{ lat: number; lng: number } | null>(null);
  const [place, setPlace] = useState("");
  const [lookup, setLookup] = useState<"idle" | "busy" | "notFound">("idle");
  const here = nearMe.active ? nearMe.coords : typed;

  // As on the home page: visitors who already allowed location get the map without a click.
  useEffect(() => {
    navigator.permissions?.query({ name: "geolocation" }).then((p) => p.state === "granted" && enableNearMe(), () => {});
  }, [enableNearMe]);

  const at = here ? `${here.lat}:${here.lng}` : null;
  const shopsRes = useApiResource(at && `map-shops:${at}`, () => api.getBusinesses({ lat: here!.lat, lng: here!.lng, radiusKm: RADIUS_KM, sort: "distance" }));
  const routesRes = useApiResource(at && `map-routes:${at}`, () => api.getShoproutes({ lat: here!.lat, lng: here!.lng, radiusKm: RADIUS_KM, limit: 100 }));
  const shops = useMemo(() => shopsRes.data ?? [], [shopsRes.data]);
  const routes = useMemo(() => routesRes.data ?? [], [routesRes.data]);
  // shortcut: the shop search keeps its newest 100 inside the square before sorting by distance; fine until a 25 km area has more shops.
  const fartherRes = useApiResource(at && shopsRes.data?.length === 0 ? `map-nearest:${at}` : null, () =>
    api.getBusinesses({ lat: here!.lat, lng: here!.lng, radiusKm: NEAREST_MAX_KM, sort: "distance" })
  );
  const nearest = shops[0] ?? fartherRes.data?.[0];

  const center = useMemo(() => (here ? { ...here, radiusKm: RADIUS_KM, label: t("routes.detail.youAreHere") } : null), [here, t]);
  const mapShops = useMemo(
    () => shops.map((b) => ({ id: b.id, name: b.name, lat: b.location.lat, lng: b.location.lng, logoUrl: b.logoUrl, address: b.location.addressLine })),
    [shops]
  );
  const mapRoutes = useMemo(() => routes.map((r) => ({ id: r.id, name: r.title, points: r.stops })), [routes]);

  const distance = (km: number) =>
    km < 1 ? f.number(Math.round(km * 100) * 10, { style: "unit", unit: "meter" }) : f.number(km, { style: "unit", unit: "kilometer", maximumFractionDigits: 1 });

  const findPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!place.trim()) return;
    setLookup("busy");
    const hit = await geocodeFirst([`${place}, Nederland`], locale);
    setLookup(hit ? "idle" : "notFound");
    if (hit) {
      disableNearMe();
      setTyped(hit);
    }
  };

  return (
    <ConsumerLayout>
      <div className="space-y-6">
        <div className="pb-2 border-b border-[#EAEAEA] flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold font-rubik text-ls-navy">{t("map.title")}</h1>
            <p className="text-xs text-ls-muted">{t("map.subtitle", { km: RADIUS_KM })}</p>
          </div>
          {here && (
            <button
              type="button"
              onClick={() => {
                disableNearMe();
                setTyped(null);
              }}
              className="text-sm font-bold text-ls-navy underline underline-offset-4"
            >
              {t("map.otherLocation")}
            </button>
          )}
        </div>

        {!here ? (
          <section className="mx-auto max-w-md rounded-[20px] bg-white border border-ls-line p-8 flex flex-col items-center text-center gap-4">
            <span className="w-14 h-14 rounded-full bg-ls-pink-light flex items-center justify-center">
              <LocateFixed className="w-7 h-7 text-ls-pink-text" aria-hidden="true" />
            </span>
            <p className="text-sm text-ls-muted">{t("map.why", { km: RADIUS_KM })}</p>
            <button type="button" onClick={enableNearMe} className="h-12 px-6 rounded-xl bg-ls-pink text-ls-navy text-sm font-bold hover:bg-ls-pink-hover">
              {t("home.nearby.cta")}
            </button>
            {nearMe.error && <p role="alert" className="text-xs text-red-600">{t(nearMe.error)}</p>}
            <form onSubmit={findPlace} className="w-full flex flex-col gap-2 pt-4 border-t border-ls-line text-left">
              <label htmlFor="map-place" className="text-xs font-bold text-ls-muted">
                {t("map.orPlace")}
              </label>
              <div className="flex gap-2">
                <input
                  id="map-place"
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                  placeholder="1012 AB"
                  autoComplete="postal-code"
                  className="flex-1 min-w-0 h-11 rounded-xl border border-ls-line px-3 text-sm text-ls-navy"
                />
                <button type="submit" disabled={lookup === "busy"} className="h-11 px-4 rounded-xl bg-ls-navy text-white text-sm font-bold disabled:opacity-60">
                  {t("map.find")}
                </button>
              </div>
              {lookup === "notFound" && <p role="alert" className="text-xs text-red-600">{t("map.placeNotFound")}</p>}
            </form>
          </section>
        ) : (
          <>
            {shopsRes.loading || fartherRes.loading ? (
              <LoadingState label={t("home.loadingShops")} />
            ) : shopsRes.error ? (
              <ErrorState message={shopsRes.error} onRetry={shopsRes.reload} />
            ) : nearest ? (
              <section aria-labelledby="nearest-shop" className="rounded-[20px] bg-white border border-ls-line p-5 flex flex-wrap items-center gap-4">
                <span className="relative w-14 h-14 shrink-0 overflow-hidden rounded-full bg-ls-pink-light flex items-center justify-center font-extrabold text-ls-navy">
                  {nearest.logoUrl ? <Image src={nearest.logoUrl} alt="" fill className="object-cover" sizes="56px" /> : nearest.name.charAt(0)}
                </span>
                <div className="flex-1 min-w-[180px]">
                  <p id="nearest-shop" className="text-xs font-bold text-ls-pink-text">{t("map.nearest")}</p>
                  <p className="text-base font-extrabold text-ls-navy">{nearest.name}</p>
                  <p className="text-[13px] text-ls-muted">
                    {nearest.distanceKm !== undefined && `${distance(nearest.distanceKm)} · `}
                    {nearest.location.addressLine}
                  </p>
                  {shops.length === 0 && <p className="text-[13px] text-ls-muted">{t("map.nearestFar", { km: RADIUS_KM })}</p>}
                </div>
                <div className="flex gap-2">
                  <Link href={`/businesses/${nearest.id}`} className="h-10 px-4 rounded-xl border border-ls-line text-sm font-bold text-ls-navy inline-flex items-center">
                    {t("routes.detail.viewShop")}
                  </Link>
                  <a
                    href={googleDirectionsUrl(nearest.location.lat, nearest.location.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-4 rounded-xl bg-ls-pink text-ls-navy text-sm font-bold inline-flex items-center gap-1.5 hover:bg-ls-pink-hover"
                  >
                    <Navigation className="w-4 h-4" aria-hidden="true" />
                    {t("map.directions")}
                  </a>
                </div>
              </section>
            ) : (
              <EmptyState title={t("map.noShops", { km: NEAREST_MAX_KM })} />
            )}

            <div className="isolate overflow-hidden rounded-3xl border border-[#EAEAEA] bg-white">
              <ShopsMap
                shops={mapShops}
                onOpen={(id) => router.push(`/businesses/${id}`)}
                openLabel={t("routes.detail.viewShop")}
                ariaLabel={t("map.label")}
                className="h-[60vh] min-h-[360px] w-full"
                center={center}
                routes={mapRoutes}
                onOpenRoute={(id) => router.push(`/shoproutes/${id}`)}
                highlightId={nearest?.id}
              />
            </div>

            <section className="space-y-4">
              <h2 className="text-lg md:text-2xl font-medium font-rubik text-ls-navy">{t("map.routes")}</h2>
              {routesRes.loading ? (
                <LoadingState label={t("home.loadingRoutes")} />
              ) : routesRes.error ? (
                <ErrorState message={routesRes.error} onRetry={routesRes.reload} />
              ) : routes.length === 0 ? (
                <p className="text-sm text-ls-muted">{t("map.noRoutes", { km: RADIUS_KM })}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {routes.map((route) => (
                    <ShoprouteCard key={route.id} route={route} />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </ConsumerLayout>
  );
}

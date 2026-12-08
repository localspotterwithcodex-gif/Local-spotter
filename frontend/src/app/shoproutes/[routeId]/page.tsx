"use client";

import React, { useMemo, useState, use } from "react";
import Link from "next/link";
import { MapPin, Navigation, Store, ArrowLeft, LocateFixed, Eye } from "lucide-react";
import { RouteMap } from "@/components/maps/RouteMap";
import { ConsumerLayout } from "@/layouts/ConsumerLayout";
import { Button } from "@/components/ui/Button";
import { LoadingState } from "@/components/feedback/LoadingState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { api } from "@/lib/api";
import { usePageView } from "@/lib/hooks/usePageView";
import { useApiResource } from "@/lib/hooks/useApiResource";
import { useLocale } from "@/i18n/LocaleContext";
import { useFormat } from "@/i18n/useFormat";
import { appleStopUrl, formatDuration, googleRouteUrl, googleStopUrl } from "@/lib/maps";

export default function ShoprouteDetailPage({ params }: { params: Promise<{ routeId: string }> }) {
  const { routeId } = use(params);
  const { t } = useLocale();
  const f = useFormat();

  const { data: route, error, loading: isLoading, reload } = useApiResource(`shoproute:${routeId}`, () =>
    api.getShoprouteById(routeId)
  );
  // A missing line is not an error for the visitor: the map then joins the stops with straight lines.
  const { data: path } = useApiResource(route ? `shoproute-path:${routeId}` : null, () => api.getShoproutePath(routeId));
  const liveViews = usePageView("route", route?.id);
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const selectedStop = route ? route.stops.find((st) => st.id === selectedStopId) ?? route.stops[0] ?? null : null;

  const geoStops = useMemo(() => (route?.stops ?? []).filter((st) => st.lat !== 0 || st.lng !== 0), [route]);
  const mapStops = useMemo(() => geoStops.map((st) => ({ id: st.id, lat: st.lat, lng: st.lng, label: String(st.sequenceOrder), name: st.businessName })), [geoStops]);
  const walking = path?.source === "openrouteservice";

  const routeLink = googleRouteUrl(geoStops.map((st) => ({ lat: st.lat, lng: st.lng })), userLocation);

  /** One position read, only when the visitor asks; never tracked or stored. */
  const locate = () => {
    setLocationError(null);
    if (!("geolocation" in navigator)) {
      setLocationError(t("routes.detail.locationUnsupported"));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setUserLocation({ lat: position.coords.latitude, lng: position.coords.longitude });
      },
      () => {
        setLocating(false);
        setLocationError(t("routes.detail.locationDenied"));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  const handleStartRoute = () => {
    setIsNavigating(true);
    locate();
  };

  if (isLoading) {
    return (
      <ConsumerLayout>
        <LoadingState label={t("routes.detail.loading")} />
      </ConsumerLayout>
    );
  }

  if (error) {
    return (
      <ConsumerLayout>
        <ErrorState title={t("routes.detail.unavailable")} message={error} onRetry={reload} />
      </ConsumerLayout>
    );
  }

  if (!route) {
    return (
      <ConsumerLayout>
        <ErrorState title={t("routes.detail.notFound")} message={t("routes.detail.notFoundDesc")} />
      </ConsumerLayout>
    );
  }

  return (
    <ConsumerLayout>
      <div className="space-y-6 max-w-5xl mx-auto">
        <Link href="/shoproutes" className="flex w-fit ml-auto items-center py-2 gap-1.5 text-xs font-bold text-ls-muted hover:text-ls-navy">
          <ArrowLeft className="w-4 h-4" />
          {t("routes.detail.back")}
        </Link>

        {/* Route Title Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-[#EAEAEA]">
          <div>
            <div className="inline-flex items-center gap-1 text-xs font-bold text-[#54D1CA] bg-[#54D1CA]/10 px-3 py-1 rounded-full mb-1">
              <MapPin className="w-3.5 h-3.5" />
              {route.cityName}
            </div>
            <h1 className="text-xl md:text-2xl font-bold font-rubik text-ls-navy">{route.title}</h1>
            {liveViews !== null && (
              <p className="inline-flex items-center gap-1 text-[11px] text-ls-muted mt-1">
                <Eye className="w-3.5 h-3.5" /> {t("shops.detail.viewsN", { n: liveViews })}
              </p>
            )}
            <p className="text-xs text-[#555555] mt-1">{route.description}</p>
          </div>

          <div className="flex flex-col items-stretch gap-2 shrink-0">
            {routeLink ? (
              <a
                href={routeLink.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleStartRoute}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#54D1CA] px-5 text-sm font-bold text-ls-navy hover:bg-[#43B8B1]"
              >
                <Navigation className="w-5 h-5" />
                {isNavigating ? t("routes.detail.active") : t("routes.detail.start")}
              </a>
            ) : (
              <Button variant="primary" size="lg" disabled className="gap-2 bg-[#54D1CA] text-ls-navy">
                <Navigation className="w-5 h-5" />
                {t("routes.detail.noCoords")}
              </Button>
            )}
            {routeLink?.truncated && <p className="text-[11px] text-ls-muted">{t("routes.detail.truncated")}</p>}
          </div>
        </div>

        {(route.theme || route.distanceKm != null || (route.durationMinutes ?? 0) > 0) && (
          <dl className="flex flex-wrap gap-x-6 gap-y-2 rounded-2xl border border-[#EAEAEA] bg-white px-5 py-3 text-xs">
            {route.theme && (
              <div><dt className="text-ls-muted">{t("routes.theme")}</dt><dd className="font-bold text-ls-navy">{route.theme}</dd></div>
            )}
            {(path?.distanceKm ?? route.distanceKm) != null && (
              <div><dt className="text-ls-muted">{t("routes.distance")}</dt><dd className="font-bold text-ls-navy">{f.number((path?.distanceKm ?? route.distanceKm)!, { maximumFractionDigits: 1 })} km</dd></div>
            )}
            {(route.durationMinutes ?? 0) > 0 && (
              <div><dt className="text-ls-muted">{t("routes.duration")}</dt><dd className="font-bold text-ls-navy">{formatDuration(route.durationMinutes!)}</dd></div>
            )}
          </dl>
        )}

        {locationError && <p className="text-xs text-[#ED4C5C]">{locationError}</p>}

        {/* MAP & STOPS CONTAINER */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* MAP CANVAS PANEL (2 cols on desktop) */}
          <div className="md:col-span-2 bg-white rounded-3xl p-4 border border-[#EAEAEA] flex flex-col justify-between min-h-[400px] relative overflow-hidden">
            {mapStops.length > 0 ? (
              <div className="relative isolate">
                <RouteMap
                  stops={mapStops}
                  path={path?.points}
                  pathIsWalking={walking}
                  selectedId={selectedStop?.id}
                  onSelect={setSelectedStopId}
                  userLocation={userLocation}
                  youAreHereLabel={t("routes.detail.youAreHere")}
                  ariaLabel={t("routes.detail.mapLabel")}
                  className="h-[340px] sm:h-[420px] w-full rounded-2xl border border-[#54D1CA]/30 overflow-hidden"
                />
                <button
                  type="button"
                  onClick={locate}
                  disabled={locating}
                  className="absolute bottom-3 left-3 z-[500] inline-flex min-h-11 items-center gap-1.5 rounded-full bg-ls-navy px-4 text-xs font-bold text-white shadow-lg hover:opacity-90 disabled:opacity-70"
                >
                  <LocateFixed className="h-4 w-4 text-[#54D1CA]" aria-hidden="true" />
                  {locating ? t("routes.detail.locating") : userLocation ? t("routes.detail.youAreHere") : t("routes.detail.showMe")}
                </button>
              </div>
            ) : (
              <div className="flex h-72 items-center justify-center rounded-2xl border border-[#54D1CA]/20 bg-[#54D1CA]/10 p-6 text-center text-xs text-ls-muted">
                {t("routes.detail.noCoords")}
              </div>
            )}
            {mapStops.length > 1 && path && !walking && <p className="mt-2 text-[11px] text-ls-muted">{t("routes.detail.straightNote")}</p>}

            {/* Selected Stop Card Overlay */}
            {selectedStop && (
              <div className="mt-4 p-4 bg-ls-bg rounded-2xl border border-[#EAEAEA] flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-[#54D1CA] uppercase">
                    {t("routes.detail.stop", { n: selectedStop.sequenceOrder })}
                  </span>
                  <h4 className="text-sm font-bold text-ls-navy">{selectedStop.businessName}</h4>
                  <p className="text-xs text-ls-muted">{selectedStop.address}</p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <Link
                    href={`/businesses/${selectedStop.businessId}`}
                    className="inline-flex min-h-10 items-center px-3.5 rounded-xl bg-ls-pink text-ls-navy text-xs font-bold hover:bg-ls-pink-hover transition-colors"
                  >
                    {t("routes.detail.viewShop")}
                  </Link>
                  <div className="flex gap-3 text-[11px] font-bold text-[#2F7FD6]">
                    {googleStopUrl({ lat: selectedStop.lat, lng: selectedStop.lng }) && (
                      <a href={googleStopUrl({ lat: selectedStop.lat, lng: selectedStop.lng })!} target="_blank" rel="noopener noreferrer">
                        {t("routes.detail.directionsGoogle")}
                      </a>
                    )}
                    {appleStopUrl({ lat: selectedStop.lat, lng: selectedStop.lng }) && (
                      <a href={appleStopUrl({ lat: selectedStop.lat, lng: selectedStop.lng })!} target="_blank" rel="noopener noreferrer">
                        {t("routes.detail.directionsApple")}
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ROUTE STOPS LIST PANEL */}
          <div className="bg-white rounded-3xl p-5 border border-[#EAEAEA] space-y-4">
            <h3 className="text-base font-bold font-rubik text-ls-navy flex items-center gap-2">
              <Store className="w-4 h-4 text-ls-accent-text" />
              {t("routes.detail.participating", { n: route.stops.length })}
            </h3>

            <div className="space-y-2.5">
              {route.stops.map((stop) => {
                const isSelected = selectedStop?.id === stop.id;
                return (
                  <div
                    key={stop.id}
                    onClick={() => setSelectedStopId(stop.id)}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? "bg-ls-pink-light/40 border-ls-pink shadow-xs"
                        : "bg-ls-bg border-[#EAEAEA] hover:border-[#54D1CA]"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-full bg-[#54D1CA] text-ls-navy font-bold text-xs flex items-center justify-center shrink-0">
                      {stop.sequenceOrder}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-bold text-ls-navy truncate">{stop.businessName}</h4>
                      <p className="text-[11px] text-ls-muted truncate">{stop.address}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </ConsumerLayout>
  );
}

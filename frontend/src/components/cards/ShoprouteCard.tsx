"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { MapPin, Route, Store, ArrowRight } from "lucide-react";
import { Shoproute } from "@/types/shoproute";
import { useLocale } from "@/i18n/LocaleContext";
import { useFormat } from "@/i18n/useFormat";
import { formatDuration } from "@/lib/maps";

interface ShoprouteCardProps {
  route: Shoproute;
}

/** Shop route tile: photo (or teal placeholder), city, title, distance and duration, number of shops. */
export const ShoprouteCard: React.FC<ShoprouteCardProps> = ({ route }) => {
  const { t } = useLocale();
  const f = useFormat();
  const meta = [
    route.theme,
    route.distanceKm != null ? `${f.number(route.distanceKm, { maximumFractionDigits: 1 })} km` : null,
    route.durationMinutes != null && route.durationMinutes > 0 ? formatDuration(route.durationMinutes) : null,
  ].filter(Boolean);

  return (
    <Link
      href={`/shoproutes/${route.id}`}
      className="group flex flex-col bg-white rounded-[20px] border border-ls-line overflow-hidden hover:border-[#54D1CA] transition-colors min-w-0"
    >
      <div className="relative h-40 w-full bg-ls-teal-light">
        {route.imageUrl ? (
          <Image src={route.imageUrl} alt={route.title} fill className="object-cover" sizes="(max-width: 768px) 100vw, 400px" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-[#11615C]/60" aria-hidden="true">
            <Route className="w-10 h-10" />
          </div>
        )}
        {route.featured && (
          <span className="absolute top-3 right-3 bg-ls-pink px-2.5 py-1 rounded-full text-[11px] font-bold text-ls-navy">{t("routes.featured")}</span>
        )}
      </div>

      <div className="p-4 flex flex-col gap-2.5 flex-1">
        <div className="flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-ls-teal-light text-[#11615C] text-[11px] font-bold">
            <Route className="w-3 h-3" aria-hidden="true" />
            {t("nav.shopRoutes")}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-ls-bg text-ls-navy text-[11px] font-bold">
            <MapPin className="w-3 h-3" aria-hidden="true" />
            {route.cityName}
          </span>
        </div>
        <h3 className="text-base font-extrabold text-ls-navy leading-snug">{route.title}</h3>
        {route.description && <p className="text-[13px] text-ls-muted line-clamp-2 leading-relaxed">{route.description}</p>}
        {meta.length > 0 && <p className="text-[13px] font-semibold text-ls-muted">{meta.join(" · ")}</p>}
        <div className="mt-auto flex items-center justify-between pt-2.5 border-t border-ls-line text-[13px]">
          <span className="flex items-center gap-1.5 font-semibold text-ls-navy">
            <Store className="w-3.5 h-3.5" aria-hidden="true" />
            {t("cards.participatingShops", { n: route.shopCount })}
          </span>
          <ArrowRight className="w-4 h-4 text-ls-navy group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </div>
      </div>
    </Link>
  );
};

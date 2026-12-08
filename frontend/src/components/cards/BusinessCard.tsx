"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { Star, MapPin, Store } from "lucide-react";
import { Business } from "@/types/business";
import { useLocale } from "@/i18n/LocaleContext";
import { useFormat } from "@/i18n/useFormat";
import { pastelFor } from "@/lib/utils";

interface BusinessCardProps {
  business: Business;
}

/** Shop tile: cover photo, round logo, name, city and category, rating, products and followers. */
export const BusinessCard: React.FC<BusinessCardProps> = ({ business }) => {
  const { t } = useLocale();
  const f = useFormat();
  // Plan badge colours follow the design: Workshop amber, Shoproutes teal (Webshop has none).
  const plan =
    business.subscriptionPlan === "workshop"
      ? { label: t("nav.workshops"), cls: "bg-ls-yellow-light text-[#7F5210]" }
      : business.subscriptionPlan === "shoproutes"
        ? { label: t("nav.shopRoutes"), cls: "bg-ls-teal-light text-[#11615C]" }
        : null;
  return (
    <Link
      href={`/businesses/${business.id}`}
      className="group flex flex-col bg-white rounded-[20px] border border-ls-line overflow-hidden hover:border-ls-pink transition-colors min-w-0"
    >
      <div className={`relative h-28 w-full ${pastelFor(business.id)}`}>
        {business.heroImageUrl ? (
          <Image src={business.heroImageUrl} alt="" fill className="object-cover" sizes="(max-width: 768px) 100vw, 320px" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-ls-navy/30" aria-hidden="true">
            <Store className="w-9 h-9" />
          </div>
        )}
      </div>

      <div className="px-4 pb-4 flex flex-col gap-2.5 flex-1">
        <div className="relative z-10 -mt-7 w-14 h-14 rounded-full border-[3px] border-white bg-ls-pink-light overflow-hidden flex items-center justify-center">
          {business.logoUrl ? (
            <Image src={business.logoUrl} alt={business.name} fill className="object-cover" sizes="56px" />
          ) : (
            <span className="font-extrabold text-lg text-ls-navy" aria-hidden="true">
              {business.name.charAt(0)}
            </span>
          )}
        </div>

        <div className="min-w-0">
          <h3 className="text-base font-extrabold text-ls-navy truncate">{business.name}</h3>
          <p className="flex items-center gap-1 text-[13px] text-ls-muted mt-0.5 truncate">
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {business.location.city} · {business.category}
          </p>
        </div>

        {business.description && <p className="text-[13px] text-ls-muted line-clamp-2 leading-snug">{business.description}</p>}

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 pt-2.5 border-t border-ls-line text-xs mt-auto">
          {business.reviewCount > 0 && (
            <span className="flex items-center gap-1 font-bold text-ls-navy">
              <Star className="w-3.5 h-3.5 fill-ls-yellow text-ls-yellow" aria-hidden="true" />
              {f.number(business.rating, { maximumFractionDigits: 1 })}
              <span className="font-medium text-ls-muted">({business.reviewCount})</span>
            </span>
          )}
          {plan && <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${plan.cls}`}>{plan.label}</span>}
          <span className="font-semibold text-ls-muted whitespace-nowrap">
            {business.followerCount > 0 ? t("cards.followers", { n: f.number(business.followerCount) }) : t("cards.productsCount", { n: business.productCount })}
          </span>
        </div>
      </div>
    </Link>
  );
};

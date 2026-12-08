"use client";

import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { useLocale } from "@/i18n/LocaleContext";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { SUPPORT_EMAIL } from "@/lib/support";

/** Public footer (md and up; mobile uses the bottom navigation instead). */
export const SiteFooter: React.FC = () => {
  const { t } = useLocale();
  const columns = [
    {
      title: t("site.footer.discover"),
      links: [
        { label: t("nav.products"), href: "/products" },
        { label: t("nav.localShops"), href: "/businesses" },
        { label: t("nav.shopRoutes"), href: "/shoproutes" },
        { label: t("nav.workshops"), href: "/workshops" },
      ],
    },
    {
      title: t("site.footer.forOwners"),
      links: [
        { label: t("site.footer.ownerLogin"), href: "/login" },
      ],
    },
    {
      title: t("site.footer.help"),
      links: [
        { label: t("site.footer.helpCentre"), href: "/help" },
        { label: t("site.footer.terms"), href: "/terms" },
        { label: t("site.footer.privacy"), href: "/privacy-policy" },
        { label: t("site.footer.guestOrder"), href: "/guest/orders" },
        { label: t("site.footer.contact"), href: `mailto:${SUPPORT_EMAIL}` },
      ],
    },
  ];

  return (
    <footer className="hidden md:block bg-ls-navy text-white mt-16">
      <div className="max-w-7xl mx-auto px-6 pt-14 pb-8 flex flex-col gap-10">
        <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr] gap-8">
          <div className="flex flex-col gap-4">
            <div className="bg-white rounded-2xl px-4 py-2.5 w-fit">
              <BrandLogo className="h-8 w-auto" />
            </div>
            <p className="text-sm leading-relaxed text-[#C8CEDA] max-w-xs">{t("site.footer.tagline")}</p>
            <LanguageSwitcher className="w-fit" />
          </div>
          {columns.map((c) => (
            <nav key={c.title} aria-label={c.title} className="flex flex-col gap-2.5">
              <span className="text-sm font-extrabold">{c.title}</span>
              {c.links.map((l) => (
                <Link key={l.href + l.label} href={l.href} className="text-sm text-[#C8CEDA] hover:text-white">
                  {l.label}
                </Link>
              ))}
            </nav>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-white/10">
          <div className="flex items-center gap-2 text-xs text-[#C8CEDA]">
            <span>{t("site.footer.payWith")}</span>
            {["iDEAL", "PayPal", "Tikkie"].map((m) => (
              <span key={m} className="px-2.5 py-1 rounded-md bg-white text-ls-navy text-[11px] font-extrabold">
                {m}
              </span>
            ))}
          </div>
          <p className="text-xs text-[#AEB6C6]">{t("site.footer.rights", { year: new Date().getFullYear() })}</p>
        </div>
      </div>
    </footer>
  );
};

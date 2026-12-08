"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BadgeCheck, ShieldCheck, Store, Truck } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { ShopRegistrationModal } from "@/components/modals/ShopRegistrationModal";
import { useLocale } from "@/i18n/LocaleContext";

const BENEFITS = [
  { icon: BadgeCheck, title: "site.trust.verified", desc: "site.trust.verifiedDesc" },
  { icon: ShieldCheck, title: "site.trust.pay", desc: "site.trust.payDesc" },
  { icon: Truck, title: "site.trust.pickup", desc: "site.trust.pickupDesc" },
] as const;

/** Sign-up / login frame: header, benefits panel (md+) and the form card. `showOwner` adds the "Open your shop" entry. */
export function AuthSplitLayout({ children, showOwner = true }: { children: React.ReactNode; showOwner?: boolean }) {
  const { t } = useLocale();
  const [shopOpen, setShopOpen] = useState(false);
  const openShop = (
    <button type="button" onClick={() => setShopOpen(true)} className="inline-flex items-center gap-2 text-sm font-bold text-ls-navy underline underline-offset-4 hover:text-ls-accent-text">
      <Store className="w-4 h-4" aria-hidden="true" />
      {t("site.openShop")}
    </button>
  );

  return (
    <div className="min-h-screen bg-ls-bg flex flex-col">
      <header className="h-16 md:h-20 px-4 md:px-8 flex items-center justify-between">
        <Link href="/" aria-label="LocalSpotter">
          <BrandLogo className="h-9 md:h-10 w-auto" />
        </Link>
        <LanguageSwitcher />
      </header>

      <main className="flex-1 flex items-start justify-center px-4 pb-10 md:items-center">
        <div className="w-full max-w-[440px] md:max-w-[1040px] md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] bg-white rounded-[20px] border border-ls-line shadow-ls-card overflow-hidden">
          <aside className="hidden md:flex flex-col justify-between gap-10 bg-ls-pink-light p-10">
            <div className="space-y-8">
              <h2 className="font-rubik font-medium text-[32px] leading-tight text-ls-navy">{t("site.hero.title")}</h2>
              <ul className="space-y-5">
                {BENEFITS.map(({ icon: Icon, title, desc }) => (
                  <li key={title} className="flex gap-3">
                    <span className="w-10 h-10 shrink-0 rounded-full bg-white text-ls-navy flex items-center justify-center">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-bold text-ls-navy">{t(title)}</span>
                      <span className="block text-[13px] text-ls-ink-2 leading-snug">{t(desc)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            {showOwner && (
              <div className="rounded-xl bg-white p-5 space-y-2">
                <p className="text-sm font-bold text-ls-navy">{t("authx.signup.ownerTitle")}</p>
                <p className="text-[13px] text-ls-ink-2 leading-snug">{t("authx.signup.ownerDesc")}</p>
                {openShop}
              </div>
            )}
          </aside>

          <section className="p-6 sm:p-8 md:p-10 space-y-5">
            {children}
            {showOwner && (
              <p className="md:hidden text-center text-sm text-ls-muted">
                {t("authx.signup.ownerTitle")} {openShop}
              </p>
            )}
          </section>
        </div>
      </main>

      {showOwner && <ShopRegistrationModal isOpen={shopOpen} onClose={() => setShopOpen(false)} />}
    </div>
  );
}

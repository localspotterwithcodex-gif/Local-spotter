"use client";

import Link from "next/link";
import { SearchX } from "lucide-react";
import { ConsumerLayout } from "@/layouts/ConsumerLayout";
import { useLocale } from "@/i18n/LocaleContext";

/** 404 page from the design HTML ("Page not found"): friendly message and two ways back. */
export default function NotFound() {
  const { t } = useLocale();
  return (
    <ConsumerLayout>
      <section className="max-w-xl mx-auto py-16 md:py-24 flex flex-col items-center text-center gap-5">
        <span className="w-20 h-20 rounded-full bg-ls-pink-light text-ls-pink-text flex items-center justify-center">
          <SearchX className="w-9 h-9" aria-hidden="true" />
        </span>
        <p className="font-rubik text-5xl font-medium text-ls-navy">404</p>
        <h1 className="font-rubik text-2xl md:text-[34px] font-medium text-ls-navy">{t("site.notFound.title")}</h1>
        <p className="text-[15px] text-ls-muted">{t("site.notFound.desc")}</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link href="/" className="h-12 px-6 rounded-xl bg-ls-pink text-ls-navy font-bold flex items-center hover:bg-ls-pink-hover">
            {t("site.notFound.home")}
          </Link>
          <Link href="/products" className="h-12 px-6 rounded-xl border border-ls-border bg-white text-ls-navy font-bold flex items-center hover:border-ls-navy">
            {t("site.notFound.browse")}
          </Link>
        </div>
      </section>
    </ConsumerLayout>
  );
}

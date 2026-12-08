"use client";

import React from "react";
import { useLocale } from "@/i18n/LocaleContext";

export const Skeleton: React.FC<{ className?: string }> = ({ className = "" }) => (
  <div className={`animate-pulse bg-[#F2E8ED] rounded-lg ${className}`} />
);

export const ProductCardSkeleton: React.FC = () => (
  <div className="flex flex-col gap-2.5" aria-hidden="true">
    <Skeleton className="w-full aspect-[4/5] rounded-[14px]" />
    <Skeleton className="h-3.5 w-1/2" />
    <Skeleton className="h-4 w-5/6" />
    <Skeleton className="h-5 w-16" />
  </div>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label }) => {
  const { t } = useLocale();
  return (
  <div className="flex flex-col items-center justify-center p-12 text-center">
    <div className="w-10 h-10 border-4 border-ls-pink-light border-t-ls-pink rounded-full animate-spin mb-3"></div>
    <span className="text-sm font-medium text-ls-muted">{label ?? t("common.loading")}</span>
  </div>
  );
};

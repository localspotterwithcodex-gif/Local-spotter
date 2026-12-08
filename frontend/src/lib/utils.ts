import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Intl locale per app language. Prefer the `useFormat()` hook in components. */
const INTL: Record<"en" | "nl", string> = { en: "en-GB", nl: "nl-NL" };

export function formatCurrency(amount: number, locale: "en" | "nl" = "nl"): string {
  return new Intl.NumberFormat(INTL[locale], {
    style: "currency",
    currency: "EUR",
  }).format(amount);
}

export function formatDate(dateString: string, locale: "en" | "nl" = "nl"): string {
  const date = new Date(dateString);
  return new Intl.DateTimeFormat(INTL[locale], {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function formatShortDate(dateString: string, locale: "en" | "nl" = "nl"): { month: string; day: string } {
  const date = new Date(dateString);
  const month = date.toLocaleString(INTL[locale], { month: "short" }).toUpperCase();
  const day = date.getDate().toString();
  return { month, day };
}

/** Design HTML placeholder tints: a stable pastel per id, for items without a photo. */
const PASTELS = ["bg-ls-peach", "bg-ls-sage", "bg-ls-sand", "bg-ls-butter", "bg-ls-slate", "bg-ls-lilac", "bg-ls-mint", "bg-ls-pink-light"] as const;
export function pastelFor(id: string): (typeof PASTELS)[number] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return PASTELS[Math.abs(h) % PASTELS.length];
}

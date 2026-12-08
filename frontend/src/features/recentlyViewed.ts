"use client";

import { useSyncExternalStore } from "react";
import type { Product } from "@/types/product";

/** "Recently viewed" products, kept only in this browser (no account data, no backend). */
const KEY = "ls_recently_viewed";
const MAX = 12;
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cached: Product[] = [];
const EMPTY: Product[] = [];

export function getRecentlyViewed(): Product[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY; // storage blocked (private mode): just show nothing
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      cached = Array.isArray(parsed) ? (parsed as Product[]) : [];
    } catch {
      cached = [];
    }
  }
  return cached;
}

function write(list: Product[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // quota or blocked storage: the list is a convenience, never an error
  }
  listeners.forEach((l) => l());
}

export function rememberProduct(product: Product) {
  write([product, ...getRecentlyViewed().filter((p) => p.id !== product.id)].slice(0, MAX));
}

export function clearRecentlyViewed() {
  write([]);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function useRecentlyViewed(): Product[] {
  return useSyncExternalStore(subscribe, getRecentlyViewed, () => EMPTY);
}

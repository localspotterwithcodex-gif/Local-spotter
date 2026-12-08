"use client";

import React, { useEffect, useRef } from "react";
import { useLeafletMap } from "@/components/maps/RouteMap";

export interface ShopsMapShop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  logoUrl?: string;
  address: string;
}

interface ShopsMapProps {
  shops: ShopsMapShop[];
  /** Called when the visitor opens a shop from its pin (a plain click; ctrl/cmd-click keeps the browser's new tab). */
  onOpen: (id: string) => void;
  openLabel: string;
  ariaLabel: string;
  className?: string;
}

/** Netherlands, for when no shop has coordinates yet. */
const NL_CENTER: [number, number] = [52.2, 5.3];

// Built as DOM nodes, not HTML strings: shop names and logo URLs come from shop owners.
function pin(shop: ShopsMapShop): HTMLElement {
  const el = document.createElement("span");
  el.className = "flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-ls-pink-light font-extrabold text-ls-navy shadow-md";
  if (shop.logoUrl) {
    const img = document.createElement("img");
    img.src = shop.logoUrl;
    img.alt = "";
    img.className = "h-full w-full object-cover";
    el.append(img);
  } else {
    el.textContent = shop.name.charAt(0).toUpperCase();
  }
  return el;
}

function popup(shop: ShopsMapShop, openLabel: string, onOpen: (id: string) => void): HTMLElement {
  const box = document.createElement("div");
  box.className = "min-w-[180px] space-y-1 font-manrope";
  const name = document.createElement("p");
  name.className = "!m-0 text-sm font-bold text-ls-navy";
  name.textContent = shop.name;
  const address = document.createElement("p");
  address.className = "!m-0 text-xs text-ls-muted";
  address.textContent = shop.address;
  const link = document.createElement("a");
  link.href = `/businesses/${encodeURIComponent(shop.id)}`;
  link.className = "!mt-2 inline-flex min-h-9 items-center rounded-full bg-ls-pink px-3.5 text-xs font-bold !text-ls-navy no-underline";
  link.textContent = openLabel;
  link.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onOpen(shop.id);
  });
  box.append(name, address, link);
  return box;
}

/** OpenStreetMap map of shops: each shop's logo at its address; its pin opens a card that links to the shop profile. */
export function ShopsMap({ shops, onOpen, openLabel, ariaLabel, className }: ShopsMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const m = useLeafletMap(el);
  const onOpenRef = useRef(onOpen);
  useEffect(() => {
    onOpenRef.current = onOpen;
  });

  useEffect(() => {
    if (!m) return;
    m.layer.clearLayers();
    for (const s of shops) {
      m.L.marker([s.lat, s.lng], {
        icon: m.L.divIcon({ className: "", html: pin(s), iconSize: [44, 44], iconAnchor: [22, 22] }),
        title: s.name,
        alt: s.name,
        keyboard: true,
      })
        .on("click", () => {
          // Shops in one street overlap when zoomed out: the first tap zooms in so the visitor can pick the right one.
          const here = m.map.latLngToContainerPoint([s.lat, s.lng]);
          const crowded = shops.some((o) => o !== s && m.map.latLngToContainerPoint([o.lat, o.lng]).distanceTo(here) < 40);
          if (crowded && m.map.getZoom() < 17) {
            m.map.flyTo([s.lat, s.lng], Math.min(m.map.getZoom() + 4, 17));
            return;
          }
          m.L.popup({ offset: [0, -18], autoPanPaddingTopLeft: [56, 16] })
            .setLatLng([s.lat, s.lng])
            .setContent(popup(s, openLabel, (id) => onOpenRef.current(id)))
            .openOn(m.map);
        })
        .addTo(m.layer);
    }
    if (shops.length === 0) m.map.setView(NL_CENTER, 7);
    else if (shops.length === 1) m.map.setView([shops[0].lat, shops[0].lng], 15);
    else m.map.fitBounds(m.L.latLngBounds(shops.map((s) => [s.lat, s.lng] as [number, number])), { padding: [48, 48], maxZoom: 16 });
  }, [m, shops, openLabel]);

  return <div ref={el} role="region" aria-label={ariaLabel} className={`z-0 bg-[#54D1CA]/10 ${className ?? ""}`} />;
}

"use client";

import React, { useEffect, useRef } from "react";
import { useLeafletMap, youAreHereMarker, type MapPoint } from "@/components/maps/RouteMap";

export interface ShopsMapShop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  logoUrl?: string;
  address: string;
}

export interface ShopsMapRoute {
  id: string;
  name: string;
  /** The stops in order; joined by straight lines (the route page shows the walking line). */
  points: MapPoint[];
}

interface ShopsMapProps {
  shops: ShopsMapShop[];
  /** Called when the visitor opens a shop from its pin (a plain click; ctrl/cmd-click keeps the browser's new tab). */
  onOpen: (id: string) => void;
  openLabel: string;
  ariaLabel: string;
  className?: string;
  /** The visitor's position and search radius: drawn as a dot and a circle, and the map fits the circle. */
  center?: (MapPoint & { radiusKm: number; label: string }) | null;
  routes?: ShopsMapRoute[];
  onOpenRoute?: (id: string) => void;
  /** Shop drawn with a ring, e.g. the nearest one. */
  highlightId?: string | null;
}

/** Netherlands, for when no shop has coordinates yet. */
const NL_CENTER: [number, number] = [52.2, 5.3];
const ROUTE_COLOURS = ["#54D1CA", "#EA89B1", "#FBBC3E", "#8B7FD6"];

// Built as DOM nodes, not HTML strings: shop names and logo URLs come from shop owners.
function pin(shop: ShopsMapShop, highlight = false): HTMLElement {
  const el = document.createElement("span");
  el.className = `flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-ls-pink-light font-extrabold text-ls-navy shadow-md${highlight ? " ring-4 ring-ls-pink" : ""}`;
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
export function ShopsMap({ shops, onOpen, openLabel, ariaLabel, className, center, routes, onOpenRoute, highlightId }: ShopsMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const m = useLeafletMap(el);
  const onOpenRef = useRef(onOpen);
  const onOpenRouteRef = useRef(onOpenRoute);
  useEffect(() => {
    onOpenRef.current = onOpen;
    onOpenRouteRef.current = onOpenRoute;
  });

  useEffect(() => {
    if (!m) return;
    m.layer.clearLayers();
    // Routes first, so the shop pins sit on top of the lines.
    (routes ?? []).forEach((r, i) => {
      if (r.points.length < 2) return;
      const name = document.createElement("span");
      name.textContent = r.name; // route titles come from shop owners: text, never HTML
      m.L.polyline(r.points.map((p) => [p.lat, p.lng] as [number, number]), { color: ROUTE_COLOURS[i % ROUTE_COLOURS.length], weight: 5, opacity: 0.85, dashArray: "8 10" })
        .bindTooltip(name, { sticky: true })
        .on("click", () => onOpenRouteRef.current?.(r.id))
        .addTo(m.layer);
    });
    if (center) {
      m.L.circle([center.lat, center.lng], { radius: center.radiusKm * 1000, color: "#EA89B1", weight: 2, fillOpacity: 0.06, interactive: false }).addTo(m.layer);
      youAreHereMarker(m.L, center, center.label).addTo(m.layer);
    }
    for (const s of shops) {
      m.L.marker([s.lat, s.lng], {
        icon: m.L.divIcon({ className: "", html: pin(s, s.id === highlightId), iconSize: [44, 44], iconAnchor: [22, 22] }),
        zIndexOffset: s.id === highlightId ? 1000 : 0,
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
    if (center) m.map.fitBounds(m.L.latLng(center.lat, center.lng).toBounds(center.radiusKm * 2000), { padding: [16, 16] });
    else if (shops.length === 0) m.map.setView(NL_CENTER, 7);
    else if (shops.length === 1) m.map.setView([shops[0].lat, shops[0].lng], 15);
    else m.map.fitBounds(m.L.latLngBounds(shops.map((s) => [s.lat, s.lng] as [number, number])), { padding: [48, 48], maxZoom: 16 });
  }, [m, shops, openLabel, center, routes, highlightId]);

  return <div ref={el} role="region" aria-label={ariaLabel} className={`z-0 bg-[#54D1CA]/10 ${className ?? ""}`} />;
}

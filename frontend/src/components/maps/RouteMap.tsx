"use client";

import React, { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";

export interface MapPoint {
  lat: number;
  lng: number;
}
export interface RouteMapStop extends MapPoint {
  id: string;
  /** Number shown in the pin (the stop's place in the route). */
  label: string;
  name: string;
}

interface RouteMapProps {
  stops: RouteMapStop[];
  /** Walking line; when absent the stops are joined by straight lines. */
  path?: MapPoint[] | null;
  /** true when `path` follows real streets; a straight-line fallback is drawn dashed. */
  pathIsWalking?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  userLocation?: MapPoint | null;
  youAreHereLabel: string;
  ariaLabel: string;
  className?: string;
}

const TEAL = "#54D1CA";

export interface LeafletHandle {
  L: typeof Leaflet;
  map: Leaflet.Map;
  /** Cleared and redrawn by the owning component whenever its data changes. */
  layer: Leaflet.LayerGroup;
}

/** An OpenStreetMap map inside `el`, or null until Leaflet has loaded (it touches `window`, so browser only). */
export function useLeafletMap(el: React.RefObject<HTMLDivElement | null>): LeafletHandle | null {
  const [handle, setHandle] = useState<LeafletHandle | null>(null);
  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    let map: Leaflet.Map | undefined;
    void import("leaflet").then((mod) => {
      const L = (mod.default ?? mod) as typeof Leaflet;
      if (cancelled || !el.current) return;
      map = L.map(el.current, { scrollWheelZoom: false, zoomControl: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      // The box can still change size after the map starts (layout, fonts); Leaflet only loads tiles for the size it knows.
      const m = map;
      observer = new ResizeObserver(() => m.invalidateSize());
      observer.observe(el.current);
      setHandle({ L, map, layer: L.layerGroup().addTo(map) });
    });
    return () => {
      cancelled = true;
      observer?.disconnect();
      map?.remove();
    };
  }, [el]);
  return handle;
}

/** The visitor's own position: a navy dot with a permanent label. */
export function youAreHereMarker(L: typeof Leaflet, at: MapPoint, label: string): Leaflet.Marker {
  return L.marker([at.lat, at.lng], {
    icon: L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9], html: '<span class="block h-[18px] w-[18px] rounded-full border-[3px] border-white bg-ls-navy shadow-md"></span>' }),
    title: label,
    zIndexOffset: 2000,
  }).bindTooltip(label, { permanent: true, direction: "top", offset: [0, -10] });
}

function stopIcon(L: typeof Leaflet, label: string, selected: boolean) {
  const size = selected ? 40 : 32;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span style="width:${size}px;height:${size}px" class="flex items-center justify-center rounded-full border-2 border-white font-bold text-sm text-ls-navy shadow-md ${selected ? "bg-ls-pink ring-4 ring-ls-pink-light" : "bg-[#54D1CA]"}">${label}</span>`,
  });
}

/** OpenStreetMap route map: numbered stops, the walking line and, once the visitor asks for it, their own position. */
export function RouteMap({ stops, path, pathIsWalking, selectedId, onSelect, userLocation, youAreHereLabel, ariaLabel, className }: RouteMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const m = useLeafletMap(el);
  const markers = useRef(new Map<string, Leaflet.Marker>());
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  // Stops and line.
  useEffect(() => {
    if (!m) return;
    m.layer.clearLayers();
    markers.current.clear();
    const line = path && path.length > 1 ? path : stops;
    if (line.length > 1) {
      m.L.polyline(line.map((p) => [p.lat, p.lng] as [number, number]), { color: TEAL, weight: 5, opacity: 0.9, dashArray: pathIsWalking ? undefined : "8 10" }).addTo(m.layer);
    }
    for (const s of stops) {
      const marker = m.L.marker([s.lat, s.lng], { icon: stopIcon(m.L, s.label, s.id === selectedId), title: `${s.label}. ${s.name}`, alt: `${s.label}. ${s.name}`, keyboard: true })
        .on("click", () => onSelectRef.current?.(s.id))
        .addTo(m.layer);
      markers.current.set(s.id, marker);
    }
    const pts = [...line, ...stops, ...(userLocation ? [userLocation] : [])];
    if (pts.length === 1) m.map.setView([pts[0].lat, pts[0].lng], 16);
    else if (pts.length > 1) m.map.fitBounds(m.L.latLngBounds(pts.map((p) => [p.lat, p.lng] as [number, number])), { padding: [48, 48] });
    // Only the data, not the selection, redraws everything (the selection effect below restyles the pins).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, stops, path, pathIsWalking]);

  // Selected stop.
  useEffect(() => {
    if (!m) return;
    for (const s of stops) markers.current.get(s.id)?.setIcon(stopIcon(m.L, s.label, s.id === selectedId)).setZIndexOffset(s.id === selectedId ? 1000 : 0);
    const sel = stops.find((s) => s.id === selectedId);
    if (sel) m.map.panTo([sel.lat, sel.lng]);
  }, [m, selectedId, stops]);

  // "You are here", only after the visitor asked for their location.
  useEffect(() => {
    if (!m || !userLocation) return;
    const me = youAreHereMarker(m.L, userLocation, youAreHereLabel).addTo(m.map);
    const pts = [userLocation, ...stops];
    m.map.fitBounds(m.L.latLngBounds(pts.map((p) => [p.lat, p.lng] as [number, number])), { padding: [48, 48], maxZoom: 17 });
    return () => {
      me.remove();
    };
  }, [m, userLocation, stops, youAreHereLabel]);

  return <div ref={el} role="region" aria-label={ariaLabel} className={`z-0 bg-[#54D1CA]/10 ${className ?? ""}`} />;
}

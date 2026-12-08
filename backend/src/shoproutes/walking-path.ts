export interface LatLng {
  lat: number;
  lng: number;
}

/** Line to draw on the route map: the real walking path, or straight lines between the stops. */
export interface WalkingPath {
  source: 'openrouteservice' | 'straight';
  points: LatLng[];
  /** Walking distance and time from OpenRouteService; null for straight lines. */
  distanceKm: number | null;
  durationMinutes: number | null;
}

const ORS_URL = 'https://api.openrouteservice.org/v2/directions/foot-walking/geojson';
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHED = 500;
// shortcut: per-instance memory cache (a cold serverless start asks again); store the line on the route if the free ORS quota (2000/day) gets tight.
const cache = new Map<string, { at: number; value: WalkingPath }>();

/**
 * Walking path through the stops in order. Without an OpenRouteService key, with fewer than two stops,
 * or when the provider fails, the stops are joined by straight lines so the map always shows a route.
 */
export async function walkingPath(stops: LatLng[], apiKey: string | undefined, fetchImpl: typeof fetch = fetch, now = Date.now()): Promise<WalkingPath> {
  const straight: WalkingPath = { source: 'straight', points: stops, distanceKm: null, durationMinutes: null };
  if (!apiKey || stops.length < 2) return straight;

  const key = stops.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';');
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.value;

  try {
    const res = await fetchImpl(ORS_URL, {
      method: 'POST',
      headers: { Authorization: apiKey, 'Content-Type': 'application/json', Accept: 'application/geo+json' },
      body: JSON.stringify({ coordinates: stops.map((p) => [p.lng, p.lat]) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return straight;
    const json = (await res.json()) as { features?: { geometry?: { coordinates?: unknown }; properties?: { summary?: { distance?: number; duration?: number } } }[] };
    const feature = json.features?.[0];
    const coords = feature?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return straight;
    const points = coords
      .filter((c): c is [number, number] => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]))
      .map(([lng, lat]) => ({ lat, lng }));
    if (points.length < 2) return straight;
    const summary = feature?.properties?.summary;
    const value: WalkingPath = {
      source: 'openrouteservice',
      points,
      distanceKm: Number.isFinite(summary?.distance) ? Math.round((summary!.distance! / 1000) * 100) / 100 : null,
      durationMinutes: Number.isFinite(summary?.duration) ? Math.round(summary!.duration! / 60) : null,
    };
    if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string);
    cache.set(key, { at: now, value });
    return value;
  } catch {
    return straight;
  }
}

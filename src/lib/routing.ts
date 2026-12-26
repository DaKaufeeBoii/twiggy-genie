import type { OrderStatus } from "@prisma/client";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteResult {
  source: "osrm" | "haversine";
  distanceKm: number;
  durationMin: number;
  /** Array of [lat, lng] points for Leaflet polyline */
  geometry: Array<[number, number]>;
}

function haversineKmInternal(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

const ROUTE_CACHE_TTL_MS = 10 * 60 * 1000;
const routeCache = new Map<string, { value: RouteResult; expiresAt: number }>();

function cacheKey(from: LatLng, to: LatLng): string {
  return `${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
}

/**
 * Fetches the best real-time driving route from OSRM (free, zero API key)
 * with in-memory caching and Haversine fallback on timeout/error.
 */
export async function getBestRoute(from: LatLng, to: LatLng): Promise<RouteResult> {
  const key = cacheKey(from, to);
  const cached = routeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(3000),
      headers: { "User-Agent": "TwiggyGenie/1.0" },
    });
    if (res.ok) {
      const json = (await res.json()) as {
        code?: string;
        routes?: Array<{
          distance: number;
          duration: number;
          geometry?: { coordinates?: Array<[number, number]> };
        }>;
      };
      const best = json.routes?.[0];
      const coords = best?.geometry?.coordinates;
      if (json.code === "Ok" && best && Array.isArray(coords) && coords.length >= 2) {
        const result: RouteResult = {
          source: "osrm",
          distanceKm: Number((best.distance / 1000).toFixed(2)),
          durationMin: Math.max(3, Math.round(best.duration / 60) + 4),
          // Convert GeoJSON [lng, lat] -> Leaflet [lat, lng]
          geometry: coords.map(([lng, lat]) => [lat, lng]),
        };
        if (routeCache.size > 500) routeCache.clear();
        routeCache.set(key, { value: result, expiresAt: Date.now() + ROUTE_CACHE_TTL_MS });
        return result;
      }
    }
  } catch {
    // Graceful fallback to Haversine below
  }

  const distanceKm = Number(haversineKmInternal(from, to).toFixed(2));
  const fallback: RouteResult = {
    source: "haversine",
    distanceKm,
    durationMin: Math.max(5, Math.round(distanceKm * 2.5 + 5)),
    geometry: [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ],
  };
  if (routeCache.size > 500) routeCache.clear();
  routeCache.set(key, { value: fallback, expiresAt: Date.now() + 60_000 });
  return fallback;
}

export function getRiderProgress(status: OrderStatus | string): number {
  switch (status) {
    case "PLACED":
      return 0;
    case "ACCEPTED":
      return 0.1;
    case "PREPARING":
      return 0.2;
    case "OUT_FOR_DELIVERY":
      return 0.65;
    case "DELIVERED":
      return 1;
    default:
      return 0;
  }
}

export function interpolateAlongRoute(
  geometry: Array<[number, number]>,
  fraction: number,
): [number, number] {
  if (geometry.length === 0) return [12.9716, 77.5946];
  if (geometry.length === 1 || fraction <= 0) return geometry[0];
  if (fraction >= 1) return geometry[geometry.length - 1];

  const segLengths: number[] = [];
  let totalLength = 0;
  for (let i = 1; i < geometry.length; i++) {
    const len = haversineKmInternal(
      { lat: geometry[i - 1][0], lng: geometry[i - 1][1] },
      { lat: geometry[i][0], lng: geometry[i][1] },
    );
    segLengths.push(len);
    totalLength += len;
  }

  if (totalLength === 0) return geometry[0];
  const target = fraction * totalLength;
  let accumulated = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (accumulated + segLen >= target) {
      const t = segLen === 0 ? 0 : (target - accumulated) / segLen;
      const [lat1, lng1] = geometry[i];
      const [lat2, lng2] = geometry[i + 1];
      return [lat1 + (lat2 - lat1) * t, lng1 + (lng2 - lng1) * t];
    }
    accumulated += segLen;
  }
  return geometry[geometry.length - 1];
}

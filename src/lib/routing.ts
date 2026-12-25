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

/**
 * Fetches the best real-time driving route from OSRM (free, zero API key)
 * with automatic fallback to Haversine straight-line estimation on timeout/error.
 */
export async function getBestRoute(from: LatLng, to: LatLng): Promise<RouteResult> {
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
        return {
          source: "osrm",
          distanceKm: Number((best.distance / 1000).toFixed(2)),
          durationMin: Math.max(3, Math.round(best.duration / 60) + 4),
          // Convert GeoJSON [lng, lat] -> Leaflet [lat, lng]
          geometry: coords.map(([lng, lat]) => [lat, lng]),
        };
      }
    }
  } catch {
    // Graceful fallback to Haversine below
  }

  const distanceKm = Number(haversineKmInternal(from, to).toFixed(2));
  return {
    source: "haversine",
    distanceKm,
    durationMin: Math.max(5, Math.round(distanceKm * 2.5 + 5)),
    geometry: [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ],
  };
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
  const idx = Math.min(
    geometry.length - 1,
    Math.round(fraction * (geometry.length - 1)),
  );
  return geometry[idx];
}

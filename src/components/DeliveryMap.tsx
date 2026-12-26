"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, LayerGroup, LatLngBounds } from "leaflet";
import { Navigation, MapPin } from "lucide-react";

interface RouteApiPayload {
  restaurant: { id: string; name: string };
  restaurantLocation: { lat: number; lng: number };
  deliveryLocation: { lat: number; lng: number };
  riderPosition: { lat: number; lng: number };
  orderStatus?: string | null;
  isApproximate: boolean;
  source: "osrm" | "haversine";
  distanceKm: number;
  durationMin: number;
  geometry: Array<[number, number]>;
}

export function DeliveryMap({
  orderId,
  orderStatus,
  restaurantId,
  heightClass = "h-44",
  pickMode = false,
  initialCenter,
  onPickLocation,
}: {
  orderId?: string;
  orderStatus?: string;
  restaurantId?: string;
  heightClass?: string;
  pickMode?: boolean;
  initialCenter?: { lat: number; lng: number };
  onPickLocation?: (coords: { lat: number; lng: number }) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const boundsRef = useRef<LatLngBounds | null>(null);
  const [route, setRoute] = useState<RouteApiPayload | null>(null);
  const [picked, setPicked] = useState<{ lat: number; lng: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Fetch OSRM route when displaying an order or restaurant cart (and when status advances)
  useEffect(() => {
    if (pickMode) return;
    if (!orderId && !restaurantId) return;
    const qs = orderId
      ? `orderId=${encodeURIComponent(orderId)}`
      : `restaurantId=${encodeURIComponent(restaurantId!)}`;
    let cancelled = false;
    fetch(`/api/route?${qs}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Route unavailable"))))
      .then((data: RouteApiPayload) => {
        if (!cancelled) {
          setRoute(data);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setError("Map route unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, [orderId, orderStatus, restaurantId, pickMode]);

  // Initialize Leaflet map client-side only
  useEffect(() => {
    let active = true;
    let mapInstance: LeafletMap | null = null;

    async function init() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      if (!active || !containerRef.current) return;

      const center: [number, number] = initialCenter
        ? [initialCenter.lat, initialCenter.lng]
        : route
          ? [route.deliveryLocation.lat, route.deliveryLocation.lng]
          : [12.9716, 77.5946];

      mapInstance = L.map(containerRef.current, {
        center,
        zoom: 13,
        zoomControl: false,
        attributionControl: false,
      });

      L.tileLayer(
        "https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=cb1_5vih_1_f9e9d6dd40a48ad4755199d6",
        {
          maxZoom: 19,
          subdomains: "abcd",
        },
      ).addTo(mapInstance);

      layerRef.current = L.layerGroup().addTo(mapInstance);
      mapRef.current = mapInstance;

      // Ensure tiles and bounds render properly when container becomes visible from hidden tab
      const resizeObserver = new ResizeObserver(() => {
        if (!mapInstance) return;
        mapInstance.invalidateSize();
        if (boundsRef.current) {
          mapInstance.fitBounds(boundsRef.current, { padding: [34, 34], maxZoom: 15 });
        }
      });
      if (containerRef.current) {
        resizeObserver.observe(containerRef.current);
      }
      setTimeout(() => mapInstance?.invalidateSize(), 120);

      if (pickMode && onPickLocation) {
        mapInstance.on("click", (e) => {
          const coords = { lat: e.latlng.lat, lng: e.latlng.lng };
          setPicked(coords);
          onPickLocation(coords);
        });
      }
    }

    void init();

    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickMode]);

  // Draw route polyline and markers whenever route or picked location changes
  useEffect(() => {
    async function draw() {
      const map = mapRef.current;
      const layer = layerRef.current;
      if (!map || !layer) return;
      const L = (await import("leaflet")).default;
      layer.clearLayers();

      if (pickMode) {
        const pt = picked ?? initialCenter;
        if (pt) {
          L.circleMarker([pt.lat, pt.lng], {
            radius: 8,
            color: "#174C3A",
            fillColor: "#174C3A",
            fillOpacity: 0.9,
            weight: 2,
          })
            .bindTooltip("Delivery pin")
            .addTo(layer);
          map.setView([pt.lat, pt.lng], 14);
        }
        return;
      }

      if (!route) return;

      // Restaurant pin (saffron) — construct DOM element with textContent to prevent HTML injection
      const restTooltip = document.createElement("span");
      restTooltip.textContent = route.restaurant.name;
      L.circleMarker([route.restaurantLocation.lat, route.restaurantLocation.lng], {
        radius: 7,
        color: "#FFFFFF",
        fillColor: "#FF5A1F",
        fillOpacity: 1,
        weight: 2,
      })
        .bindTooltip(restTooltip)
        .addTo(layer);

      // Delivery pin (forest green)
      L.circleMarker([route.deliveryLocation.lat, route.deliveryLocation.lng], {
        radius: 7,
        color: "#FFFFFF",
        fillColor: "#174C3A",
        fillOpacity: 1,
        weight: 2,
      })
        .bindTooltip(route.isApproximate ? "Delivery (city center)" : "Your location")
        .addTo(layer);

      // Route polyline
      const poly = L.polyline(route.geometry, {
        color: "#FF5A1F",
        weight: 4,
        opacity: 0.9,
        dashArray: route.source === "haversine" ? "6 6" : undefined,
      }).addTo(layer);

      // Rider dot only while an order is actively in progress
      if (orderId && route.orderStatus !== "DELIVERED" && route.orderStatus !== "CANCELLED") {
        L.circleMarker([route.riderPosition.lat, route.riderPosition.lng], {
          radius: 6,
          color: "#141413",
          fillColor: "#FBBF24",
          fillOpacity: 1,
          weight: 2,
        })
          .bindTooltip("Delivery partner")
          .addTo(layer);
      }

      const bounds = poly.getBounds();
      boundsRef.current = bounds;
      map.fitBounds(bounds, { padding: [34, 34], maxZoom: 15 });
    }

    void draw();
  }, [route, picked, pickMode, initialCenter, orderId]);

  if (error) {
    return (
      <div className="rounded-xl border border-[#E8E1D8] bg-[#FAF7F2] px-3 py-2 text-[11px] text-[#6B7280]">
        {error}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[#E8E1D8] bg-[#FAF7F2]">
      <div ref={containerRef} className={`w-full ${heightClass} z-0`} />
      {!pickMode && route && (
        <div className="flex items-center justify-between border-t border-[#E8E1D8] bg-white px-2.5 py-1.5 text-[10px] text-[#4B5563]">
          <span className="inline-flex items-center gap-1 font-medium text-[#1F2937]">
            <Navigation className="h-3 w-3 text-[#FF5A1F]" />
            {route.distanceKm} km road • ~{route.durationMin}m drive
          </span>
          <span className="rounded-full bg-[#174C3A]/10 px-2 py-0.5 text-[9px] font-semibold text-[#174C3A]">
            {route.isApproximate ? "Approx. route" : "Live route"}
          </span>
        </div>
      )}
      {pickMode && (
        <div className="flex items-center gap-1 border-t border-[#E8E1D8] bg-white px-2.5 py-1.5 text-[10px] text-[#6B7280]">
          <MapPin className="h-3 w-3 text-[#174C3A]" />
          <span>
            {picked
              ? `Pinned: ${picked.lat.toFixed(4)}, ${picked.lng.toFixed(4)}`
              : "Click anywhere on the map to drop your delivery pin"}
          </span>
        </div>
      )}
    </div>
  );
}

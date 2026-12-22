"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { UserProfile } from "./AuthModal";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

export function ProfileDrawer({
  user,
  onClose,
  onUpdated,
}: {
  user: UserProfile;
  onClose: () => void;
  onUpdated: (user: UserProfile) => void;
}) {
  const [city, setCity] = useState(user.city);
  const [address, setAddress] = useState(user.address);
  const [diet, setDiet] = useState(user.diet);
  const [allergens, setAllergens] = useState<string[]>(user.allergens);
  const [defaultBudget, setDefaultBudget] = useState(user.defaultBudget);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [saving, setSaving] = useState(false);

  const handleUseLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    });
  };

  const handleGeocodeAddress = async () => {
    if (!address.trim()) return;
    const res = await fetch(
      `/api/geocode?q=${encodeURIComponent(address)}&city=${encodeURIComponent(city)}`,
    );
    if (res.ok) {
      const data = (await res.json()) as { lat: number; lng: number };
      setCoords({ lat: data.lat, lng: data.lng });
    }
  };

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city,
          address,
          lat: coords?.lat,
          lng: coords?.lng,
          diet,
          allergens,
          defaultBudget,
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        onUpdated(updated);
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
      <div className="flex h-full w-full max-w-sm flex-col bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
          <h3 className="text-lg font-semibold text-slate-900">Dietary & Delivery Profile</h3>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-slate-100">
            <X className="h-5 w-5 text-slate-500" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-xs font-medium text-slate-700">City</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-700">Address</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleGeocodeAddress}
                  className="text-[11px] font-medium text-slate-600 hover:underline"
                >
                  Find coords
                </button>
                <button
                  type="button"
                  onClick={handleUseLocation}
                  className="text-[11px] font-medium text-orange-600 hover:underline"
                >
                  {coords ? `GPS (${coords.lat.toFixed(2)}, ${coords.lng.toFixed(2)})` : "Use my location"}
                </button>
              </div>
            </div>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Diet</label>
            <select
              value={diet}
              onChange={(e) => setDiet(e.target.value as typeof diet)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {DIETS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Allergens to Avoid</label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {ALLERGENS.map((a) => (
                <button
                  type="button"
                  key={a}
                  onClick={() => toggleAllergen(a)}
                  className={`rounded-full border px-2.5 py-1 text-xs ${
                    allergens.includes(a)
                      ? "border-orange-500 bg-orange-50 font-medium text-orange-700"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Default Budget (₹)</label>
            <input
              type="number"
              min={100}
              value={defaultBudget}
              onChange={(e) => setDefaultBudget(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-orange-600 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </form>
      </div>
    </div>
  );
}

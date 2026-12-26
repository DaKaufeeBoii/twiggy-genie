"use client";

import { useEffect, useState } from "react";
import { X, Loader2, MapPin, Search, CheckCircle2, AlertCircle, Map as MapIcon } from "lucide-react";
import type { UserProfile } from "./AuthModal";
import { DeliveryMap } from "./DeliveryMap";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

export function ProfileDrawer({
  user,
  onClose,
  onUpdated,
  onOpenMcp,
}: {
  user: UserProfile;
  onClose: () => void;
  onUpdated: (user: UserProfile) => void;
  onOpenMcp?: () => void;
}) {
  const [city, setCity] = useState(user.city);
  const [address, setAddress] = useState(user.address);
  const [diet, setDiet] = useState(user.diet);
  const [allergens, setAllergens] = useState<string[]>(user.allergens);
  const [defaultBudget, setDefaultBudget] = useState(user.defaultBudget);
  const [voiceSummaryMode, setVoiceSummaryMode] = useState(user.voiceSummaryMode ?? true);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      setFeedback({ ok: false, msg: "Geolocation is not supported in this browser." });
      return;
    }
    setGeoLoading(true);
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setFeedback({
          ok: true,
          msg: `GPS coordinates captured (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}).`,
        });
        setGeoLoading(false);
      },
      () => {
        setFeedback({ ok: false, msg: "Location permission denied. Try 'Find coords' instead." });
        setGeoLoading(false);
      },
    );
  };

  const handleGeocodeAddress = async () => {
    if (!address.trim()) {
      setFeedback({ ok: false, msg: "Enter an address or landmark first." });
      return;
    }
    setGeoLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/geocode?q=${encodeURIComponent(address)}&city=${encodeURIComponent(city)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, msg: data.error || "Address not found in India." });
        return;
      }
      setCoords({ lat: data.lat, lng: data.lng });
      setFeedback({
        ok: true,
        msg: `Matched: ${data.displayName?.split(",").slice(0, 3).join(", ") || "Coordinates found"}.`,
      });
    } catch {
      setFeedback({ ok: false, msg: "Network error while looking up coordinates." });
    } finally {
      setGeoLoading(false);
    }
  };

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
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
          voiceSummaryMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, msg: data.error || "Could not save profile." });
        return;
      }
      onUpdated(data);
      onClose();
    } catch {
      setFeedback({ ok: false, msg: "Network error while saving profile." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141413]/35 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Dietary and delivery profile"
        className="flex h-full w-full max-w-sm flex-col border-l border-[#E7E4DC] bg-white p-6 shadow-2xl"
      >
        <div className="mb-5 flex items-center justify-between border-b border-[#E7E4DC] pb-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#141413]">Dietary &amp; Delivery Profile</h3>
            <p className="text-[11px] text-[#8A847A]">Press Esc or click outside to close</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile drawer"
            className="rounded-lg p-1.5 text-[#5C5852] hover:bg-[#F4F1EA]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex flex-1 flex-col space-y-4 overflow-y-auto">
          <div>
            <label className="block text-xs font-medium text-[#5C5852]">City</label>
            <select
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                setCoords(null);
              }}
              className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 px-3 py-2 text-sm focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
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
              <label className="block text-xs font-medium text-[#5C5852]">Address</label>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={geoLoading}
                  onClick={handleGeocodeAddress}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5C5852] hover:text-[#141413] hover:underline disabled:opacity-50"
                >
                  <Search className="h-3 w-3" /> Find coords
                </button>
                <button
                  type="button"
                  disabled={geoLoading}
                  onClick={handleUseLocation}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FF5A1F] hover:underline disabled:opacity-50"
                >
                  <MapPin className="h-3 w-3" />
                  {coords ? `GPS (${coords.lat.toFixed(2)}, ${coords.lng.toFixed(2)})` : "Use GPS"}
                </button>
              </div>
            </div>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 px-3 py-2 text-sm focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowMapPicker((v) => !v)}
              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#174C3A] hover:underline"
            >
              <MapIcon className="h-3 w-3" />
              {showMapPicker ? "Hide map picker" : "Pick exact pin on map"}
            </button>
            {showMapPicker && (
              <div className="mt-2">
                <DeliveryMap
                  pickMode
                  heightClass="h-44"
                  initialCenter={coords ?? undefined}
                  onPickLocation={(c) => {
                    setCoords(c);
                    setFeedback({
                      ok: true,
                      msg: `Pinned delivery location (${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}).`,
                    });
                  }}
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5C5852]">Diet</label>
            <select
              value={diet}
              onChange={(e) => setDiet(e.target.value as typeof diet)}
              className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 px-3 py-2 text-sm focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
            >
              {DIETS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5C5852]">Allergens to Avoid</label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {ALLERGENS.map((a) => (
                <button
                  type="button"
                  key={a}
                  onClick={() => toggleAllergen(a)}
                  className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                    allergens.includes(a)
                      ? "border-[#FF5A1F] bg-[#FFF1EB] font-medium text-[#E54912]"
                      : "border-[#E7E4DC] bg-white text-[#5C5852] hover:border-[#DCD7CC]"
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5C5852]">Default Budget (₹)</label>
            <input
              type="number"
              min={100}
              value={defaultBudget}
              onChange={(e) => setDefaultBudget(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5C5852]">Voice Reply Mode</label>
            <p className="mt-0.5 text-[11px] text-[#8A847A]">
              Choose whether Genie speaks a quick summary or the full reply.
            </p>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVoiceSummaryMode(true)}
                className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  voiceSummaryMode
                    ? "border-[#174C3A] bg-[#EBF5EE] text-[#174C3A]"
                    : "border-[#E7E4DC] bg-white text-[#5C5852] hover:bg-[#FAF8F4]"
                }`}
              >
                Summary (Recommended)
              </button>
              <button
                type="button"
                onClick={() => setVoiceSummaryMode(false)}
                className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  !voiceSummaryMode
                    ? "border-[#174C3A] bg-[#EBF5EE] text-[#174C3A]"
                    : "border-[#E7E4DC] bg-white text-[#5C5852] hover:bg-[#FAF8F4]"
                }`}
              >
                Full reply
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs ${
                feedback.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>{feedback.msg}</span>
            </div>
          )}

          <div className="mt-auto space-y-2.5 pt-3">
            <button
              type="submit"
              disabled={saving || geoLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF5A1F] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#E54912] disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? "Saving..." : "Save Profile"}
            </button>
            {onOpenMcp && (
              <button
                type="button"
                onClick={onOpenMcp}
                className="flex w-full items-center justify-center rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] py-2 text-xs font-medium text-[#5C5852] transition-colors hover:bg-[#F4F0E8] hover:text-[#141413]"
              >
                Developer: Connect via MCP
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

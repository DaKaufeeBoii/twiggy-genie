"use client";

import { useState } from "react";
import { Check, Loader2, MapPin, ShieldCheck, Sparkles, UtensilsCrossed } from "lucide-react";
import type { UserProfile } from "./AuthModal";
import { TwiggyLogo } from "./TwiggyLogo";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];
const DIETS = [
  { value: "veg", label: "Vegetarian" },
  { value: "jain", label: "Jain" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "nonveg", label: "Non-veg" },
] as const;
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

export function OnboardingModal({
  user,
  onCompleted,
}: {
  user: UserProfile;
  onCompleted: (updated: UserProfile) => void;
}) {
  const [city, setCity] = useState(user.city || "Bengaluru");
  const [address, setAddress] = useState(user.address || "");
  const [diet, setDiet] = useState<UserProfile["diet"]>(user.diet || "veg");
  const [allergens, setAllergens] = useState<string[]>(user.allergens ?? []);
  const [defaultBudget, setDefaultBudget] = useState(user.defaultBudget || 500);
  const [voiceSummaryMode, setVoiceSummaryMode] = useState(user.voiceSummaryMode ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city,
          address: address.trim() || undefined,
          diet,
          allergens,
          defaultBudget,
          voiceSummaryMode,
          onboarded: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save preferences.");
        return;
      }
      onCompleted(data);
    } catch {
      setError("Network error while saving preferences.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/50 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Set your food preferences"
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#E7E4DC] bg-white shadow-2xl"
      >
        <div className="flex items-center gap-3 bg-[#3D1D11] px-6 py-4 text-white">
          <TwiggyLogo className="h-10 w-10 shrink-0 rounded-xl shadow" />
          <div>
            <h2 className="font-display text-lg font-extrabold leading-tight">
              Welcome, {user.name}! Set your preferences
            </h2>
            <p className="text-xs text-white/80">
              Genie automatically filters every restaurant and dish to keep your orders safe.
            </p>
          </div>
        </div>

        <form onSubmit={handleContinue} className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[#174C3A]">
                <MapPin className="h-3.5 w-3.5 text-[#FF5A1F]" /> Delivery city
              </label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] px-3 py-2 text-sm text-[#141413] focus:border-[#174C3A] focus:bg-white focus:outline-none"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[#174C3A]">
                <UtensilsCrossed className="h-3.5 w-3.5 text-[#FF5A1F]" /> Diet
              </label>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value as UserProfile["diet"])}
                className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] px-3 py-2 text-sm text-[#141413] focus:border-[#174C3A] focus:bg-white focus:outline-none"
              >
                {DIETS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#174C3A]">
                Area / Street (optional)
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={`e.g. Indiranagar, ${city}`}
                className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] px-3 py-2 text-sm text-[#141413] focus:border-[#174C3A] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#174C3A]">
                Typical budget (₹)
              </label>
              <input
                type="number"
                min={100}
                max={100000}
                value={defaultBudget}
                onChange={(e) => setDefaultBudget(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] px-3 py-2 font-mono text-sm tabular-nums focus:border-[#174C3A] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#174C3A]">
              Allergens to strictly avoid
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {ALLERGENS.map((a) => {
                const active = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                      active
                        ? "border-[#FF5A1F] bg-[#FFF1EB] text-[#E54912]"
                        : "border-[#E7E4DC] bg-white text-[#174C3A]"
                    }`}
                  >
                    <span
                      className={`flex h-3.5 w-3.5 items-center justify-center rounded border text-[9px] ${
                        active ? "border-[#FF5A1F] bg-[#FF5A1F] text-white" : "border-[#C4BEB0]"
                      }`}
                    >
                      {active && <Check className="h-2.5 w-2.5" />}
                    </span>
                    {a.replace("_", " ")}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] px-3.5 py-2.5 text-xs">
            <div>
              <div className="font-semibold text-[#141413]">Voice Reply Summaries</div>
              <div className="text-[11px] text-[#6B7280]">
                Speak a quick summary instead of the full text
              </div>
            </div>
            <button
              type="button"
              onClick={() => setVoiceSummaryMode((v) => !v)}
              className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                voiceSummaryMode
                  ? "bg-[#174C3A] text-white"
                  : "border border-[#E7E4DC] bg-white text-[#5C5852]"
              }`}
            >
              {voiceSummaryMode ? "Summary On" : "Full Reply"}
            </button>
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#174C3A] py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#123D2E] disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-[#D8F72C]" />}
            {saving ? "Saving preferences..." : "Browse restaurants"}
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#6B7280]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#174C3A]" />
            <span>Simulated food ordering · No real payments or charges</span>
          </div>
        </form>
      </div>
    </div>
  );
}

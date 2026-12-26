"use client";

import { useState } from "react";
import {
  Clock,
  Flame,
  MapPin,
  Plus,
  Star,
  Check,
  AlertCircle,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  Utensils,
} from "lucide-react";
import { getCuisineImage } from "@/lib/food-images";

export interface RestaurantCardData {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  isOpen: boolean;
  openHours: string;
  distanceKm: number;
  estimatedEtaMin: number;
  etaIsApproximate?: boolean;
  safeDishCount: number;
}

export interface DishCardData {
  id: string;
  restaurantId: string;
  name: string;
  vegType: "veg" | "egg" | "nonveg" | string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  etaMin: number;
  rating: number;
  dietCompatible: boolean;
  allergenConflicts: string[];
  isSafeForUser: boolean;
}

export function RestaurantCardList({
  restaurants,
  onViewMenu,
}: {
  restaurants: RestaurantCardData[];
  onViewMenu: (restaurant: RestaurantCardData) => void;
}) {
  if (!restaurants || restaurants.length === 0) return null;

  return (
    <div className="my-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
      {restaurants.slice(0, 6).map((r) => (
        <div
          key={r.id}
          className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#E8E1D8] bg-white text-xs shadow-[0_1px_2px_rgba(31,41,55,0.03)] transition-colors hover:border-[#FF5A1F]/40"
        >
          <div className="relative h-24 w-full overflow-hidden bg-[#EDE8DE]">
            <img
              src={getCuisineImage(r.cuisine)}
              alt={r.name}
              className="h-full w-full object-cover"
            />
            <span className="absolute right-2 top-2 inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#EBF5EE]/95 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#174C3A] tabular-nums shadow-sm">
              <Star className="h-2.5 w-2.5 fill-current" /> {r.rating}
            </span>
          </div>
          <div className="space-y-1 p-3 pb-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-semibold text-[#1F2937]">{r.name}</div>
                <div className="text-[11px] text-[#6B7280]">{r.cuisine}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1 font-mono text-[10px] text-[#6B7280] tabular-nums">
              <span className="inline-flex items-center gap-0.5">
                <Clock className="h-3 w-3" /> ~{r.estimatedEtaMin}m
                {r.etaIsApproximate ? "*" : ""}
              </span>
              <span className="inline-flex items-center gap-0.5">
                <MapPin className="h-3 w-3" /> {r.distanceKm} km
              </span>
              <span className={r.isOpen ? "font-medium text-[#174C3A]" : "font-medium text-red-600"}>
                {r.isOpen ? "Open" : "Closed"}
              </span>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-[#F4F1EA] px-3 py-2">
            <span className="inline-flex items-center gap-1 text-[10px] text-[#174C3A]">
              <Utensils className="h-3 w-3" /> {r.safeDishCount} matching
            </span>
            <button
              type="button"
              onClick={() => onViewMenu(r)}
              className="rounded-lg bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-semibold text-[#1F2937] border border-[#E8E1D8] hover:border-[#FF5A1F]/40 hover:bg-[#FFF1EB] hover:text-[#FF5A1F]"
            >
              View menu
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function DishCardList({
  restaurantName,
  dishes,
  onAddedToCart,
}: {
  restaurantName: string;
  dishes: DishCardData[];
  onAddedToCart: () => void;
}) {
  const [states, setStates] = useState<Record<string, "idle" | "adding" | "added" | string>>({});

  if (!dishes || dishes.length === 0) return null;

  const handleAdd = async (dish: DishCardData) => {
    setStates((s) => ({ ...s, [dish.id]: "adding" }));
    try {
      const res = await fetch("/api/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dishId: dish.id, quantity: 1 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStates((s) => ({ ...s, [dish.id]: data.error || "Could not add" }));
        return;
      }
      setStates((s) => ({ ...s, [dish.id]: "added" }));
      onAddedToCart();
      setTimeout(() => {
        setStates((s) => (s[dish.id] === "added" ? { ...s, [dish.id]: "idle" } : s));
      }, 1800);
    } catch {
      setStates((s) => ({ ...s, [dish.id]: "Network error" }));
    }
  };

  return (
    <div className="my-2.5 space-y-2">
      <div className="text-[11px] font-semibold text-[#6B7280]">
        Dishes from <span className="text-[#1F2937]">{restaurantName}</span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {dishes.slice(0, 6).map((d) => {
          const st = states[d.id] ?? "idle";
          const isError = st !== "idle" && st !== "adding" && st !== "added";
          const isVeg = d.vegType === "veg";
          return (
            <div
              key={d.id}
              className="flex flex-col justify-between rounded-xl border border-[#E8E1D8] bg-white p-3 text-xs shadow-[0_1px_2px_rgba(31,41,55,0.03)]"
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <span
                      title={d.vegType}
                      className={`mt-1 flex h-3 w-3 shrink-0 items-center justify-center rounded-[3px] border ${
                        isVeg ? "border-[#174C3A]" : "border-red-600"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isVeg ? "bg-[#174C3A]" : "bg-red-600"
                        }`}
                      />
                    </span>
                    <div className="truncate font-semibold text-[#1F2937]">{d.name}</div>
                  </div>
                  <span className="shrink-0 font-mono font-bold text-[#1F2937] tabular-nums">
                    ₹{d.price}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#6B7280]">
                  {d.jainFriendly && (
                    <span className="rounded bg-[#174C3A]/10 px-1.5 py-0.5 font-medium text-[#174C3A]">
                      Jain
                    </span>
                  )}
                  <span className="inline-flex items-center gap-0.5">
                    <Flame className="h-3 w-3 text-[#FF5A1F]" /> {d.spiceLevel}/5
                  </span>
                  <span className="font-mono tabular-nums">Prep {d.prepMinutes}m</span>
                  <span className="font-mono tabular-nums">• ETA ~{d.etaMin}m</span>
                </div>

                <div className="flex items-center gap-1 pt-0.5 text-[10px]">
                  {d.isSafeForUser ? (
                    <span className="inline-flex items-center gap-1 text-[#174C3A]">
                      <ShieldCheck className="h-3 w-3" />
                      {d.allergens.length === 0
                        ? "No listed allergens"
                        : `Listed: ${d.allergens.join(", ")}`}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-red-600">
                      <ShieldAlert className="h-3 w-3" />
                      {d.allergenConflicts.length > 0
                        ? `Contains ${d.allergenConflicts.join(", ")}`
                        : "Diet mismatch"}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#F4F1EA] pt-2">
                {isError ? (
                  <span className="inline-flex items-center gap-1 truncate text-[10px] text-red-600">
                    <AlertCircle className="h-3 w-3 shrink-0" /> {st}
                  </span>
                ) : (
                  <span className="font-mono text-[10px] text-[#6B7280] tabular-nums">
                    ★ {d.rating}
                  </span>
                )}
                <button
                  type="button"
                  disabled={!d.isSafeForUser || st === "adding"}
                  onClick={() => handleAdd(d)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:bg-[#E8E1D8] disabled:text-[#6B7280] ${
                    st === "added"
                      ? "bg-[#174C3A] text-white"
                      : "bg-[#FF5A1F] text-white hover:bg-[#E54912]"
                  }`}
                >
                  {st === "adding" ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : st === "added" ? (
                    <>
                      <Check className="h-3 w-3" /> Added
                    </>
                  ) : (
                    <>
                      <Plus className="h-3 w-3" /> Add
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

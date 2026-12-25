"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ShoppingBag,
  Users,
  CheckCircle2,
  AlertCircle,
  Search,
  ShieldCheck,
  Clock,
} from "lucide-react";
import { RollingCounter } from "@/components/ui/RollingCounter";
import { SpotlightCard } from "@/components/ui/SpotlightCard";

const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

interface GroupDish {
  id: string;
  name: string;
  price: number;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
}

interface GroupState {
  ownerName: string;
  city: string;
  expiresAt: string;
  cart: {
    restaurant: { id: string; name: string } | null;
    items: Array<{ dishId: string; name: string; quantity: number; lineTotal: number }>;
    totalAmount: number;
    maxTotal: number | null;
  };
  restaurants: Array<{
    id: string;
    name: string;
    cuisine: string;
    rating: number;
    dishes: GroupDish[];
  }>;
}

function getCompatibilityIssue(
  dish: GroupDish,
  diet: (typeof DIETS)[number],
  allergens: string[],
): string | null {
  if (diet === "jain" && (dish.vegType !== "veg" || !dish.jainFriendly)) {
    return "Not Jain-friendly";
  }
  if (diet === "veg" && dish.vegType !== "veg") {
    return `Contains ${dish.vegType}`;
  }
  if (diet === "eggetarian" && dish.vegType === "nonveg") {
    return "Non-veg dish";
  }
  const hit = dish.allergens.filter((a) => allergens.includes(a));
  if (hit.length > 0) {
    return `Contains ${hit.join(", ")}`;
  }
  return null;
}

export default function GroupOrderPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<GroupState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [participantName, setParticipantName] = useState("Friend");
  const [diet, setDiet] = useState<(typeof DIETS)[number]>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [selectedRestId, setSelectedRestId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [safeOnly, setSafeOnly] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/group/${token}`);
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Group order link expired or invalid.");
      return;
    }
    setData(json);
    if (json.restaurants?.length > 0) {
      setSelectedRestId((prev) => prev || json.restaurants[0].id);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleAdd = async (dishId: string) => {
    setFeedback(null);
    const res = await fetch(`/api/group/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dishId,
        quantity: 1,
        participantName: participantName.trim() || "Friend",
        diet,
        allergens,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ ok: false, msg: json.error || "Could not add item." });
      return;
    }
    setFeedback({ ok: true, msg: `Added item for ${json.addedBy}!` });
    load();
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F4] p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-800">
          {error}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F4] text-sm text-[#5C5852]">
        Loading group cart...
      </div>
    );
  }

  const activeRest = data.restaurants.find((r) => r.id === selectedRestId) ?? data.restaurants[0];
  const filteredDishes = (activeRest?.dishes ?? []).filter((d) => {
    if (searchQuery.trim() && !d.name.toLowerCase().includes(searchQuery.trim().toLowerCase())) {
      return false;
    }
    if (safeOnly && getCompatibilityIssue(d, diet, allergens) !== null) {
      return false;
    }
    return true;
  });

  const minsLeft = Math.max(
    0,
    Math.round((new Date(data.expiresAt).getTime() - Date.now()) / 60_000),
  );

  return (
    <div className="min-h-screen bg-[#FAF8F4]">
      <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <SpotlightCard className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF1EB] text-[#FF5A1F]">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-[#141413]">
                {data.ownerName}&apos;s Group Order ({data.city})
              </h1>
              <p className="text-xs text-[#5C5852]">
                Add your items below. Only {data.ownerName} can preview and place the final order.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#E7E4DC] bg-[#FAF8F4] px-3 py-1.5 font-mono text-[#5C5852] tabular-nums">
              <Clock className="h-3.5 w-3.5" /> {minsLeft}m left
            </span>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#141413] px-3.5 py-1.5 font-medium text-white">
              <ShoppingBag className="h-3.5 w-3.5 text-[#FF5A1F]" />
              <span className="font-mono tabular-nums">
                {data.cart.items.reduce((s, i) => s + i.quantity, 0)} items •{" "}
              </span>
              <RollingCounter value={data.cart.totalAmount} className="text-white" />
            </div>
          </div>
        </SpotlightCard>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Friend Profile */}
          <div className="space-y-4 rounded-2xl border border-[#E7E4DC] bg-white p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <h2 className="font-display text-sm font-bold text-[#141413]">Your Dietary Profile</h2>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C5852]">Your Name</label>
              <input
                type="text"
                value={participantName}
                onChange={(e) => setParticipantName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 px-3 py-2 text-sm focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
              />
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
              <label className="block text-xs font-medium text-[#5C5852]">Allergens</label>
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

            {data.cart.items.length > 0 && (
              <div className="border-t border-[#E7E4DC] pt-3">
                <h3 className="mb-2 text-xs font-semibold text-[#5C5852]">Current Group Cart</h3>
                <ul className="space-y-1 text-xs text-[#5C5852]">
                  {data.cart.items.map((i) => (
                    <li key={i.dishId} className="flex justify-between">
                      <span className="truncate text-[#141413]">
                        {i.quantity}× {i.name}
                      </span>
                      <span className="font-mono font-medium text-[#141413] tabular-nums">
                        ₹{i.lineTotal}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Menu Browser */}
          <div className="space-y-4 rounded-2xl border border-[#E7E4DC] bg-white p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)] lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#141413]">Menu</h2>
              <select
                value={activeRest?.id ?? ""}
                onChange={(e) => setSelectedRestId(e.target.value)}
                className="rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] px-3 py-1.5 text-xs focus:border-[#FF5A1F] focus:outline-none"
              >
                {data.restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.cuisine} • ★{r.rating})
                  </option>
                ))}
              </select>
            </div>

            {/* Search + Safe Only Filter */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#8A847A]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search dishes..."
                  className="w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 py-2 pl-8 pr-3 text-xs focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setSafeOnly((v) => !v)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  safeOnly
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-[#E7E4DC] bg-white text-[#5C5852] hover:bg-[#F4F1EA]"
                }`}
              >
                Safe for me only
              </button>
            </div>

            {feedback && (
              <div
                className={`flex items-center gap-2 rounded-xl border p-3 text-xs ${
                  feedback.ok
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                {feedback.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{feedback.msg}</span>
              </div>
            )}

            <div className="divide-y divide-[#F4F1EA]">
              {filteredDishes.map((d) => {
                const issue = getCompatibilityIssue(d, diet, allergens);
                return (
                  <div key={d.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#141413]">{d.name}</span>
                        {issue ? (
                          <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-medium text-red-700">
                            {issue}
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                            Safe
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#8A847A] tabular-nums">
                        ₹{d.price} • {d.vegType}
                        {d.jainFriendly ? " • jain" : ""} • spice {d.spiceLevel}/5
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(issue)}
                      onClick={() => handleAdd(d.id)}
                      className="shrink-0 rounded-xl bg-[#FF5A1F] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#E54912] disabled:cursor-not-allowed disabled:bg-[#E7E4DC] disabled:text-[#8A847A]"
                    >
                      + Add
                    </button>
                  </div>
                );
              })}
              {filteredDishes.length === 0 && (
                <div className="py-6 text-center text-xs text-[#8A847A]">
                  No dishes match your filter.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

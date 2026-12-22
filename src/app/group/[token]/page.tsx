"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ShoppingBag, Users, CheckCircle2, AlertCircle } from "lucide-react";

const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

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
    dishes: Array<{
      id: string;
      name: string;
      price: number;
      vegType: string;
      jainFriendly: boolean;
      spiceLevel: number;
      allergens: string[];
    }>;
  }>;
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
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-800">
          {error}
        </div>
      </div>
    );
  }

  if (!data) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading group cart...</div>;
  }

  const activeRest = data.restaurants.find((r) => r.id === selectedRestId) ?? data.restaurants[0];

  return (
    <div className="mx-auto max-w-5xl p-6 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <Users className="h-6 w-6 text-orange-600" />
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {data.ownerName}&apos;s Group Order ({data.city})
            </h1>
            <p className="text-xs text-slate-500">
              Add your items below. Only {data.ownerName} can preview and place the final order.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-800">
          <ShoppingBag className="h-4 w-4 text-orange-600" />
          <span>
            {data.cart.items.reduce((s, i) => s + i.quantity, 0)} items • ₹{data.cart.totalAmount}
          </span>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Your Dietary Profile</h2>
          <div>
            <label className="block text-xs font-medium text-slate-700">Your Name</label>
            <input
              type="text"
              value={participantName}
              onChange={(e) => setParticipantName(e.target.value)}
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
            <label className="block text-xs font-medium text-slate-700">Allergens</label>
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

          {data.cart.items.length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <h3 className="mb-2 text-xs font-semibold text-slate-700">Current Group Cart</h3>
              <ul className="space-y-1 text-xs text-slate-600">
                {data.cart.items.map((i) => (
                  <li key={i.dishId} className="flex justify-between">
                    <span>
                      {i.quantity}x {i.name}
                    </span>
                    <span className="font-medium text-slate-900">₹{i.lineTotal}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Menu</h2>
            <select
              value={activeRest?.id ?? ""}
              onChange={(e) => setSelectedRestId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              {data.restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.cuisine} • ★{r.rating})
                </option>
              ))}
            </select>
          </div>

          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-lg p-3 text-xs ${
                feedback.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"
              }`}
            >
              {feedback.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
              <span>{feedback.msg}</span>
            </div>
          )}

          <div className="divide-y divide-slate-100">
            {activeRest?.dishes.map((d) => (
              <div key={d.id} className="flex items-center justify-between py-3">
                <div>
                  <div className="text-sm font-medium text-slate-900">{d.name}</div>
                  <div className="text-xs text-slate-500">
                    ₹{d.price} • {d.vegType}
                    {d.jainFriendly ? " • jain" : ""} • spice {d.spiceLevel}/5
                    {d.allergens.length > 0 ? ` • allergens: ${d.allergens.join(", ")}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleAdd(d.id)}
                  className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                >
                  + Add
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

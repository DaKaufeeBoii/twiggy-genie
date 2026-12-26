"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  Users,
  CheckCircle2,
  AlertCircle,
  Search,
  ShieldCheck,
  Clock,
  Send,
  Lock,
  MessageCircle,
} from "lucide-react";
import { RollingCounter } from "@/components/ui/RollingCounter";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { TwiggyLogo } from "@/components/TwiggyLogo";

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
  friendsOnly: boolean;
  viewerName: string | null;
  expiresAt: string;
  cart: {
    restaurant: { id: string; name: string } | null;
    items: Array<{
      dishId: string;
      name: string;
      quantity: number;
      lineTotal: number;
      addedByName?: string | null;
    }>;
    totalAmount: number;
    maxTotal: number | null;
  };
  participants: Array<{ name: string; status: string; updatedAt: string }>;
  messages: Array<{ id: string; senderName: string; text: string; createdAt: string }>;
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
  const [requiresSignIn, setRequiresSignIn] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [participantName, setParticipantName] = useState("Friend");
  const [diet, setDiet] = useState<(typeof DIETS)[number]>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [selectedRestId, setSelectedRestId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [safeOnly, setSafeOnly] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [chatText, setChatText] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/group/${token}`);
      const json = await res.json();
      if (!res.ok) {
        setRequiresSignIn(res.status === 401);
        setError(json.error || "Group order link expired or invalid.");
        return;
      }
      setError(null);
      setRequiresSignIn(false);
      setData(json);
      if (json.viewerName) {
        setParticipantName(json.viewerName);
      }
      if (json.restaurants?.length > 0) {
        setSelectedRestId((prev) => prev || json.restaurants[0].id);
      }
      const meName = json.viewerName || participantName.trim() || "Friend";
      const me = (json.participants ?? []).find(
        (p: { name: string; status: string }) => p.name.toLowerCase() === meName.toLowerCase(),
      );
      if (me) setIsDone(me.status === "DONE");
    } catch {
      setError("Network error while loading group order.");
    }
  }, [token]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, 6000);
    return () => window.clearInterval(timer);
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
        action: "add_item",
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
    setIsDone(false);
    setFeedback({ ok: true, msg: `Added item for ${json.addedBy}!` });
    void load();
  };

  const handleToggleDone = async () => {
    const nextDone = !isDone;
    const res = await fetch(`/api/group/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "mark_done",
        participantName: participantName.trim() || "Friend",
        done: nextDone,
      }),
    });
    if (res.ok) {
      setIsDone(nextDone);
      setFeedback({
        ok: true,
        msg: nextDone
          ? "Marked yourself as Done! The host can see you're ready."
          : "Reopened your order — add more dishes anytime.",
      });
      void load();
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed || sendingChat) return;
    setSendingChat(true);
    try {
      const res = await fetch(`/api/group/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_message",
          senderName: participantName.trim() || "Friend",
          text: trimmed,
        }),
      });
      if (res.ok) {
        setChatText("");
        void load();
      }
    } finally {
      setSendingChat(false);
    }
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F4] p-6">
        <div className="max-w-md space-y-3 rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-800">
          <Lock className="mx-auto h-6 w-6 text-red-600" />
          <p className="font-semibold">{error}</p>
          {requiresSignIn && (
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-full bg-[#174C3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#123D2E]"
            >
              Sign in to Twiggy Genie
            </Link>
          )}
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

  const activeRest =
    data.restaurants.find((r) => r.id === selectedRestId) ?? data.restaurants[0];

  const q = searchQuery.trim().toLowerCase();
  const visibleDishes = (activeRest?.dishes ?? []).filter((d) => {
    if (q && !d.name.toLowerCase().includes(q)) return false;
    if (safeOnly && getCompatibilityIssue(d, diet, allergens) !== null) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-[#FAF8F4] px-4 py-6 text-[#141413]">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E4DC] bg-white p-4 shadow-[0_1px_3px_rgba(20,20,19,0.04)]">
          <div className="flex items-center gap-3">
            <TwiggyLogo className="h-10 w-10 rounded-xl shadow-sm" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-base font-bold text-[#141413]">
                  {data.ownerName}&apos;s Group Order
                </h1>
                {data.friendsOnly && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#174C3A]/10 px-2 py-0.5 text-[10px] font-semibold text-[#174C3A]">
                    <Lock className="h-2.5 w-2.5" /> Friends only
                  </span>
                )}
              </div>
              <p className="inline-flex items-center gap-1 text-xs text-[#5C5852]">
                <Users className="h-3.5 w-3.5 text-[#FF5A1F]" />
                {data.city} • Add dishes and tap &ldquo;I&apos;m Done&rdquo; when ready
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleDone}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-all ${
                isDone
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "border border-[#174C3A] bg-[#EBF5EE] text-[#174C3A] hover:bg-[#174C3A] hover:text-white"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {isDone ? "Done ✓ (Click to edit)" : "I'm Done Adding"}
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] px-3 py-1.5 text-xs">
              <Clock className="h-3.5 w-3.5 text-[#8A847A]" />
              <span className="font-mono font-semibold text-[#141413] tabular-nums">
                {new Date(data.expiresAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
          </div>
        </header>

        {/* Participants Status Bar */}
        {data.participants.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E7E4DC] bg-white px-4 py-2.5 text-xs">
            <span className="font-semibold text-[#5C5852]">Group status:</span>
            {data.participants.map((p) => (
              <span
                key={p.name}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  p.status === "DONE"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-[#FFF1EB] text-[#E54912]"
                }`}
              >
                {p.name} · {p.status === "DONE" ? "Done ✓" : "Ordering"}
              </span>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Menu & Participant Preferences */}
          <div className="space-y-4 lg:col-span-2">
            <SpotlightCard className="space-y-3 rounded-2xl border border-[#E7E4DC] bg-white p-4 shadow-[0_1px_3px_rgba(20,20,19,0.04)]">
              <h2 className="font-display text-sm font-bold text-[#141413]">
                Your Name &amp; Dietary Preferences
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#5C5852]">Your name</label>
                  <input
                    type="text"
                    value={participantName}
                    onChange={(e) => setParticipantName(e.target.value)}
                    disabled={Boolean(data.viewerName)}
                    className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 px-3 py-1.5 text-xs focus:border-[#FF5A1F] focus:bg-white focus:outline-none disabled:opacity-75"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5C5852]">Your diet</label>
                  <select
                    value={diet}
                    onChange={(e) => setDiet(e.target.value as (typeof DIETS)[number])}
                    className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 px-3 py-1.5 text-xs focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                  >
                    {DIETS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALLERGENS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                      allergens.includes(a)
                        ? "border-[#FF5A1F] bg-[#FFF1EB] font-medium text-[#E54912]"
                        : "border-[#E7E4DC] bg-white text-[#5C5852] hover:border-[#DCD7CC]"
                    }`}
                  >
                    no {a}
                  </button>
                ))}
              </div>
            </SpotlightCard>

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

            <div className="space-y-3 rounded-2xl border border-[#E7E4DC] bg-white p-4 shadow-[0_1px_3px_rgba(20,20,19,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#141413]">
                  {data.cart.restaurant
                    ? `Menu: ${data.cart.restaurant.name}`
                    : "Pick a restaurant"}
                </h2>
                {!data.cart.restaurant && (
                  <select
                    value={activeRest?.id ?? ""}
                    onChange={(e) => setSelectedRestId(e.target.value)}
                    className="rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] px-2.5 py-1 text-xs"
                  >
                    {data.restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.cuisine})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[180px] flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#8A847A]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search dishes..."
                    className="w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 py-1.5 pl-8 pr-3 text-xs focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSafeOnly((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                    safeOnly
                      ? "border-[#174C3A] bg-[#174C3A]/10 text-[#174C3A]"
                      : "border-[#E7E4DC] bg-white text-[#5C5852] hover:bg-[#FAF8F4]"
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Safe for me
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {visibleDishes.map((d) => {
                  const issue = getCompatibilityIssue(d, diet, allergens);
                  const blocked = issue !== null;
                  return (
                    <div
                      key={d.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs ${
                        blocked
                          ? "border-[#E7E4DC] bg-[#FAF8F4]/60 opacity-65"
                          : "border-[#E7E4DC] bg-[#FAF8F4]/60"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#141413]">{d.name}</div>
                        <div className="font-mono text-[10px] text-[#5C5852] tabular-nums">
                          <span className="font-sans uppercase">{d.vegType}</span> • ₹{d.price}
                          {d.allergens.length > 0 && ` • ${d.allergens.join(", ")}`}
                        </div>
                        {issue && (
                          <div className="mt-0.5 text-[10px] font-medium text-red-600">
                            {issue}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={blocked}
                        onClick={() => handleAdd(d.id)}
                        className="shrink-0 rounded-lg bg-[#FF5A1F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#E54912] disabled:cursor-not-allowed disabled:bg-[#DCD7CC] disabled:text-[#8A847A]"
                      >
                        + Add
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Group Cart & Group Chat */}
          <div className="space-y-4">
            <div className="space-y-3 rounded-2xl border border-[#E7E4DC] bg-white p-4 shadow-[0_1px_3px_rgba(20,20,19,0.04)]">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-[#141413]">
                <ShoppingBag className="h-4 w-4 text-[#FF5A1F]" /> Shared Cart
              </div>
              {data.cart.items.length === 0 ? (
                <p className="text-xs text-[#8A847A]">No items added yet.</p>
              ) : (
                <ul className="divide-y divide-[#F4F1EA] text-xs">
                  {data.cart.items.map((item) => (
                    <li key={item.dishId} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {item.quantity}x {item.name}
                        </div>
                        {item.addedByName && (
                          <div className="text-[10px] text-[#174C3A]">
                            Added by {item.addedByName}
                          </div>
                        )}
                      </div>
                      <span className="shrink-0 font-mono font-semibold tabular-nums">
                        ₹{item.lineTotal}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex items-center justify-between border-t border-[#E7E4DC] pt-3 text-sm font-bold">
                <span>Total</span>
                <RollingCounter value={data.cart.totalAmount} prefix="₹" className="text-base font-bold" />
              </div>
              <p className="text-[11px] text-[#8A847A]">
                Only {data.ownerName} can confirm and place the final order.
              </p>
            </div>

            {/* Group Chat */}
            <div className="flex flex-col rounded-2xl border border-[#E7E4DC] bg-white p-4 shadow-[0_1px_3px_rgba(20,20,19,0.04)]">
              <div className="mb-2 flex items-center gap-2 font-display text-sm font-bold text-[#141413]">
                <MessageCircle className="h-4 w-4 text-[#174C3A]" /> Group Chat
              </div>
              <div className="mb-3 max-h-48 space-y-2 overflow-y-auto pr-1 text-xs">
                {data.messages.length === 0 ? (
                  <p className="py-4 text-center text-[11px] text-[#8A847A]">
                    Coordinate dishes or dietary notes with the group.
                  </p>
                ) : (
                  data.messages.map((m) => (
                    <div key={m.id} className="rounded-xl bg-[#FAF8F4] px-2.5 py-1.5">
                      <span className="font-semibold text-[#174C3A]">{m.senderName}: </span>
                      <span className="text-[#141413]">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleSendChat} className="flex gap-1.5">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Say something to the group..."
                  maxLength={300}
                  className="flex-1 rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] px-2.5 py-1.5 text-xs focus:border-[#174C3A] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!chatText.trim() || sendingChat}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#174C3A] text-white hover:bg-[#123D2E] disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

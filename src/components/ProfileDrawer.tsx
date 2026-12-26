"use client";

import { useEffect, useState } from "react";
import {
  X,
  Loader2,
  MapPin,
  Search,
  CheckCircle2,
  AlertCircle,
  Map as MapIcon,
  UtensilsCrossed,
  Users,
  UserPlus,
  Check,
  Trash2,
  ShieldCheck,
  LogOut,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import type { UserProfile } from "./AuthModal";
import { DeliveryMap } from "./DeliveryMap";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];
const DIETS = [
  { value: "veg", label: "Vegetarian" },
  { value: "jain", label: "Jain" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "nonveg", label: "Non-veg" },
] as const;
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

interface FriendItem {
  friendshipId: string;
  userId: string;
  name: string;
  email: string;
  city?: string;
}

export function ProfileDrawer({
  user,
  onClose,
  onUpdated,
  onOpenMcp,
  onSignOut,
}: {
  user: UserProfile;
  onClose: () => void;
  onUpdated: (user: UserProfile) => void;
  onOpenMcp?: () => void;
  onSignOut?: () => void;
}) {
  const [tab, setTab] = useState<"preferences" | "friends">("preferences");
  const [city, setCity] = useState(user.city);
  const [address, setAddress] = useState(user.address);
  const [diet, setDiet] = useState(user.diet);
  const [allergens, setAllergens] = useState<string[]>(user.allergens);
  const [defaultBudget, setDefaultBudget] = useState(user.defaultBudget);
  const [voiceSummaryMode, setVoiceSummaryMode] = useState(user.voiceSummaryMode ?? true);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [showPinSection, setShowPinSection] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Friends state
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incoming, setIncoming] = useState<FriendItem[]>([]);
  const [outgoing, setOutgoing] = useState<FriendItem[]>([]);
  const [friendEmail, setFriendEmail] = useState("");
  const [friendMsg, setFriendMsg] = useState<{ ok: boolean; msg: string } | null>(null);
  const [friendBusy, setFriendBusy] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const loadFriends = async () => {
    try {
      const res = await fetch("/api/friends");
      if (res.ok) {
        const data = await res.json();
        setFriends(data.friends ?? []);
        setIncoming(data.incoming ?? []);
        setOutgoing(data.outgoing ?? []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadFriends();
  }, []);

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
        setFeedback({ ok: true, msg: "GPS pin captured. Save preferences to apply." });
        setGeoLoading(false);
      },
      () => {
        setFeedback({ ok: false, msg: "Location permission denied." });
        setGeoLoading(false);
      },
    );
  };

  const handleGeocodeAddress = async () => {
    if (!address.trim()) return;
    setGeoLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/geocode?q=${encodeURIComponent(address)}&city=${encodeURIComponent(city)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, msg: data.error || "Address lookup failed." });
        return;
      }
      setCoords({ lat: data.lat, lng: data.lng });
      setFeedback({ ok: true, msg: "Pinned address coordinates." });
    } catch {
      setFeedback({ ok: false, msg: "Network error while geocoding address." });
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
          onboarded: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, msg: data.error || "Could not save preferences." });
        return;
      }
      onUpdated(data);
      onClose();
    } catch {
      setFeedback({ ok: false, msg: "Network error while saving preferences." });
    } finally {
      setSaving(false);
    }
  };

  const handleSendFriendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendEmail.trim() || friendBusy) return;
    setFriendBusy(true);
    setFriendMsg(null);
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: friendEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFriendMsg({ ok: false, msg: data.error || "Could not send request." });
        return;
      }
      setFriendEmail("");
      setFriendMsg({
        ok: true,
        msg: data.status === "ACCEPTED" ? "Friend added!" : "Friend request sent!",
      });
      await loadFriends();
    } catch {
      setFriendMsg({ ok: false, msg: "Network error." });
    } finally {
      setFriendBusy(false);
    }
  };

  const handleFriendAction = async (friendshipId: string, action: "accept" | "decline" | "remove") => {
    try {
      if (action === "remove") {
        await fetch(`/api/friends/${friendshipId}`, { method: "DELETE" });
      } else {
        await fetch(`/api/friends/${friendshipId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
      }
      await loadFriends();
    } catch {
      // ignore
    }
  };

  const initial = (user.name?.trim()[0] || user.email[0] || "T").toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141413]/40 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Your preferences"
        className="flex h-full w-full max-w-md flex-col border-l border-[#E7E4DC] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E7E4DC] px-5 py-4">
          <h2 className="font-display text-lg font-extrabold text-[#174C3A]">
            Your preferences
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E7E4DC] text-[#5C5852] hover:bg-[#F4F1EA] hover:text-[#141413]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Dark Espresso User Identity Card */}
          <div className="flex items-center gap-3.5 rounded-2xl bg-[#3D1D11] p-4 text-white shadow-sm">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#D8F72C] bg-[#646B72] font-display text-lg font-bold text-white">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-sm font-bold">{user.name}</div>
              <div className="truncate text-xs text-white/75">{user.email}</div>
            </div>
            {incoming.length > 0 && (
              <span className="rounded-full bg-[#D8F72C] px-2 py-0.5 text-[10px] font-bold text-[#2A1812]">
                {incoming.length} req
              </span>
            )}
          </div>

          {/* Sub-navigation: Preferences vs Friends */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F4F0E8] p-1">
            <button
              type="button"
              onClick={() => setTab("preferences")}
              className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                tab === "preferences"
                  ? "bg-white text-[#141413] shadow-sm"
                  : "text-[#5C5852] hover:text-[#141413]"
              }`}
            >
              Preferences
            </button>
            <button
              type="button"
              onClick={() => setTab("friends")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                tab === "friends"
                  ? "bg-white text-[#141413] shadow-sm"
                  : "text-[#5C5852] hover:text-[#141413]"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Friends ({friends.length})
              {incoming.length > 0 && (
                <span className="h-2 w-2 rounded-full bg-[#FF5A1F]" />
              )}
            </button>
          </div>

          {tab === "preferences" ? (
            <form id="profile-prefs-form" onSubmit={handleSave} className="space-y-5">
              {/* Delivery Section */}
              <div className="space-y-3 border-b border-[#F4F0E8] pb-4">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-[#174C3A]">
                  <MapPin className="h-4 w-4 text-[#FF5A1F]" />
                  <span>Delivery</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#174C3A]">Home city</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 px-3 py-2 text-sm text-[#141413] focus:border-[#174C3A] focus:bg-white focus:outline-none"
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
                    <label className="block text-xs font-semibold text-[#174C3A]">
                      Delivery address
                    </label>
                    <button
                      type="button"
                      onClick={handleGeocodeAddress}
                      disabled={geoLoading}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#174C3A] hover:underline"
                    >
                      <Search className="h-3 w-3" /> Find coords
                    </button>
                  </div>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder={`Street, area in ${city}`}
                    className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 px-3 py-2 text-sm text-[#141413] focus:border-[#174C3A] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowPinSection((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#5C5852] hover:text-[#141413]"
                  >
                    {showPinSection ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    Delivery pin (optional)
                  </button>

                  {showPinSection && (
                    <div className="mt-2 space-y-2.5 rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] p-3">
                      <p className="text-[11px] leading-relaxed text-[#5C5852]">
                        Without a pin, tracking uses the {city} city center.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleUseLocation}
                          disabled={geoLoading}
                          className="rounded-full bg-[#D8F72C] px-3.5 py-1.5 text-xs font-bold text-[#141413] shadow-sm transition-transform hover:scale-[1.02]"
                        >
                          Use my current location
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowMapPicker((v) => !v)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E7E4DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#174C3A]"
                        >
                          <MapIcon className="h-3 w-3" />
                          {showMapPicker ? "Hide map" : "Pick on map"}
                        </button>
                        {coords && (
                          <button
                            type="button"
                            onClick={() => setCoords(null)}
                            className="rounded-full border border-[#E7E4DC] bg-white px-3 py-1.5 text-xs font-medium text-[#5C5852]"
                          >
                            Clear pin
                          </button>
                        )}
                      </div>
                      {showMapPicker && (
                        <DeliveryMap
                          pickMode
                          heightClass="h-36"
                          onPickLocation={(c) => {
                            setCoords(c);
                            setFeedback({ ok: true, msg: "Dropped pin on map." });
                          }}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Food Preferences Section */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-[#174C3A]">
                  <UtensilsCrossed className="h-4 w-4 text-[#FF5A1F]" />
                  <span>Food preferences</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#174C3A]">Diet</label>
                    <select
                      value={diet}
                      onChange={(e) => setDiet(e.target.value as typeof diet)}
                      className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 px-3 py-2 text-sm text-[#141413] focus:border-[#174C3A] focus:bg-white focus:outline-none"
                    >
                      {DIETS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#174C3A]">
                      Saved budget (₹)
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={100000}
                      value={defaultBudget}
                      onChange={(e) => setDefaultBudget(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/70 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#174C3A] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#174C3A]">Allergies</label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {ALLERGENS.map((a) => {
                      const active = allergens.includes(a);
                      return (
                        <button
                          type="button"
                          key={a}
                          onClick={() => toggleAllergen(a)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                            active
                              ? "border-[#FF5A1F] bg-[#FFF1EB] text-[#E54912]"
                              : "border-[#E7E4DC] bg-white text-[#174C3A] hover:border-[#C4BEB0]"
                          }`}
                        >
                          <span
                            className={`flex h-3.5 w-3.5 items-center justify-center rounded border text-[9px] ${
                              active
                                ? "border-[#FF5A1F] bg-[#FF5A1F] text-white"
                                : "border-[#C4BEB0] bg-white"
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

                <div>
                  <label className="block text-xs font-semibold text-[#174C3A]">
                    Voice Reply Mode
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setVoiceSummaryMode(true)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        voiceSummaryMode
                          ? "border-[#174C3A] bg-[#EBF5EE] text-[#174C3A]"
                          : "border-[#E7E4DC] bg-white text-[#5C5852]"
                      }`}
                    >
                      Summary (Quick)
                    </button>
                    <button
                      type="button"
                      onClick={() => setVoiceSummaryMode(false)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        !voiceSummaryMode
                          ? "border-[#174C3A] bg-[#EBF5EE] text-[#174C3A]"
                          : "border-[#E7E4DC] bg-white text-[#5C5852]"
                      }`}
                    >
                      Full reply
                    </button>
                  </div>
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
            </form>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleSendFriendRequest} className="space-y-2">
                <label className="block text-xs font-semibold text-[#174C3A]">
                  Add a friend by email
                </label>
                <div className="flex gap-2">
                  <input
                    type="email"
                    required
                    value={friendEmail}
                    onChange={(e) => setFriendEmail(e.target.value)}
                    placeholder="friend@example.com"
                    className="flex-1 rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] px-3 py-2 text-xs focus:border-[#174C3A] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={friendBusy}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#174C3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#123D2E] disabled:opacity-50"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Add
                  </button>
                </div>
                {friendMsg && (
                  <p className={`text-xs ${friendMsg.ok ? "text-emerald-700" : "text-red-600"}`}>
                    {friendMsg.msg}
                  </p>
                )}
              </form>

              {incoming.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#8A847A]">
                    Incoming requests
                  </div>
                  {incoming.map((req) => (
                    <div
                      key={req.friendshipId}
                      className="flex items-center justify-between rounded-xl border border-[#FF5A1F]/30 bg-[#FFF9F6] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#141413]">{req.name}</div>
                        <div className="truncate text-[10px] text-[#6B7280]">{req.email}</div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleFriendAction(req.friendshipId, "accept")}
                          className="rounded-full bg-[#174C3A] px-2.5 py-1 text-[10px] font-semibold text-white"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFriendAction(req.friendshipId, "decline")}
                          className="rounded-full border border-[#E7E4DC] bg-white px-2 py-1 text-[10px] text-[#5C5852]"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#8A847A]">
                  Your friends ({friends.length})
                </div>
                {friends.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#E7E4DC] bg-[#FAF8F4] p-4 text-center text-xs text-[#8A847A]">
                    Add friends to lock group orders to trusted contacts only.
                  </p>
                ) : (
                  friends.map((f) => (
                    <div
                      key={f.friendshipId}
                      className="flex items-center justify-between rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#141413]">{f.name}</div>
                        <div className="truncate text-[10px] text-[#6B7280]">
                          {f.email} {f.city ? `· ${f.city}` : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleFriendAction(f.friendshipId, "remove")}
                        title="Remove friend"
                        className="rounded-lg p-1 text-[#8A847A] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {outgoing.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#8A847A]">
                    Sent requests ({outgoing.length})
                  </div>
                  {outgoing.map((o) => (
                    <div
                      key={o.friendshipId}
                      className="flex items-center justify-between rounded-lg bg-[#FAF8F4] px-3 py-1.5 text-[11px] text-[#6B7280]"
                    >
                      <span className="truncate">{o.name} ({o.email})</span>
                      <span>Pending</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="space-y-2 border-t border-[#E7E4DC] bg-[#FAF8F4] px-5 py-3.5">
          {tab === "preferences" && (
            <button
              type="submit"
              form="profile-prefs-form"
              disabled={saving || geoLoading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#174C3A] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#123D2E] disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? "Saving..." : "Save preferences"}
            </button>
          )}
          <div className="flex items-center justify-between gap-2">
            {onOpenMcp && (
              <button
                type="button"
                onClick={onOpenMcp}
                className="flex-1 rounded-full border border-[#E7E4DC] bg-white py-2 text-xs font-medium text-[#5C5852] hover:bg-[#F4F0E8] hover:text-[#141413]"
              >
                Developer: MCP
              </button>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#E7E4DC] bg-white py-2 text-xs font-medium text-[#5C5852] hover:bg-red-50 hover:text-red-700"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            )}
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#6B7280]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#174C3A]" />
            <span>Simulated orders · No real charges</span>
          </div>
        </div>
      </div>
    </div>
  );
}

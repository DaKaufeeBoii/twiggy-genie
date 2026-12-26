"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import {
  Clock,
  MapPin,
  Search,
  Sparkles,
  Star,
  Shuffle,
  ShieldCheck,
  UtensilsCrossed,
} from "lucide-react";
import type { UserProfile } from "@/components/AuthModal";
import { HERO_DISH_IMAGES } from "@/lib/food-images";
import { Magnet } from "./ui/Magnet";

interface DiscoverRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  isOpen: boolean;
  openHours: string;
  priceBand: number;
  distanceKm: number;
  estimatedEtaMin: number;
  startingPrice: number;
  safeDishCount: number;
  totalDishCount: number;
  imageUrl: string;
  featuredDishName: string | null;
}

const DIET_LABELS: Record<UserProfile["diet"], string> = {
  veg: "Veg",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-veg",
};

export function DiscoverView({
  user,
  onAskGenie,
}: {
  user: UserProfile;
  onAskGenie: (prompt?: string) => void;
}) {
  const [restaurants, setRestaurants] = useState<DiscoverRestaurant[]>([]);
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedCuisine, setSelectedCuisine] = useState("all");
  const [openOnly, setOpenOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [heroIdx, setHeroIdx] = useState(0);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(id);
  }, [query]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeroIdx((i) => (i + 1) % HERO_DISH_IMAGES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (selectedCuisine !== "all") params.set("cuisine", selectedCuisine);
    if (openOnly) params.set("openOnly", "true");

    setLoading(true);
    fetch(`/api/restaurants?${params.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Failed to load"))))
      .then((data) => {
        setRestaurants(data.restaurants ?? []);
        setCuisines(data.cuisines ?? []);
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          setRestaurants([]);
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [debouncedQuery, selectedCuisine, openOnly, user.city, user.diet]);

  const activeHero = HERO_DISH_IMAGES[heroIdx];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-3 pb-10 pt-4 sm:px-5">
      {/* Warm Editorial Split Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-[#E6DFD3] bg-gradient-to-br from-[#F1F5EF] via-[#FAF8F4] to-[#FFF2EB] p-5 shadow-[0_8px_30px_rgba(20,20,19,0.04)] sm:p-8">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#174C3A]/15 bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#174C3A] backdrop-blur-sm">
              <Sparkles className="h-3 w-3 text-[#FF5A1F]" />
              <span>Your personal food genie</span>
            </div>

            <h2 className="font-display text-3xl font-extrabold leading-[1.08] tracking-tight text-[#141413] sm:text-5xl">
              Good food,
              <br />
              <span className="text-[#174C3A]">tailored to you.</span>
            </h2>

            <p className="max-w-lg text-sm leading-relaxed text-[#4B5563] sm:text-base">
              Personalized picks in <strong className="font-semibold text-[#141413]">{user.city}</strong>
              {" · "}
              <span className="font-medium text-[#174C3A]">{DIET_LABELS[user.diet]}</span>
              {user.allergens.length > 0
                ? ` · avoiding ${user.allergens.join(", ")}`
                : ` · budget around ₹${user.defaultBudget}`}
              . Browse restaurants visually or ask Genie in English or Hinglish.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Magnet maxOffset={4}>
                <button
                  type="button"
                  onClick={() => onAskGenie()}
                  className="inline-flex items-center gap-2 rounded-full bg-[#174C3A] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#123D2E] hover:shadow"
                >
                  <Sparkles className="h-4 w-4 text-[#FF8C5A]" />
                  Ask Genie
                </button>
              </Magnet>
              <Magnet maxOffset={4}>
                <button
                  type="button"
                  onClick={() =>
                    onAskGenie(
                      `Surprise me with a delicious ${DIET_LABELS[user.diet].toLowerCase()} meal under ₹${Math.min(user.defaultBudget, 350)} that arrives fast`,
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-full border border-[#E6DFD3] bg-white px-4 py-2.5 text-sm font-semibold text-[#1F2937] shadow-sm transition-colors hover:border-[#FF5A1F]/40 hover:bg-[#FFF1EB] hover:text-[#FF5A1F]"
                >
                  <Shuffle className="h-4 w-4" />
                  Surprise me
                </button>
              </Magnet>
            </div>
          </div>

          {/* Right Food Photography Showcase */}
          <div className="relative lg:col-span-5">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/80 bg-[#EDE8DE] shadow-lg">
              <img
                src={activeHero.src}
                alt={activeHero.title}
                className="h-full w-full object-cover transition-all duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />

              <div className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-[#174C3A] shadow-sm backdrop-blur-sm tabular-nums">
                <Star className="h-3 w-3 fill-current" />
                {activeHero.rating}
              </div>

              <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2 text-white">
                <div>
                  <p className="font-display text-lg font-bold leading-tight">
                    {activeHero.title}
                  </p>
                  <p className="text-xs text-white/85">{activeHero.subtitle}</p>
                </div>
                <span className="shrink-0 rounded-full bg-[#141413]/75 px-2.5 py-1 text-xs font-medium backdrop-blur-sm tabular-nums">
                  ~{activeHero.eta}
                </span>
              </div>
            </div>

            {/* Thumbnail switcher */}
            <div className="mt-3 flex items-center justify-center gap-2 lg:justify-start">
              {HERO_DISH_IMAGES.map((dish, idx) => (
                <button
                  key={dish.src}
                  type="button"
                  onClick={() => setHeroIdx(idx)}
                  aria-label={`Preview ${dish.title}`}
                  className={`h-11 w-11 overflow-hidden rounded-full border-2 transition-all ${
                    idx === heroIdx
                      ? "scale-105 border-[#FF5A1F] shadow-md"
                      : "border-white/80 opacity-75 hover:opacity-100"
                  }`}
                >
                  <img
                    src={dish.src}
                    alt={dish.title}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Search & Cuisine Filters */}
      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-display text-xl font-bold text-[#141413]">
            Explore restaurants in {user.city}
          </h3>
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A847A]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search restaurants or cuisines..."
                className="w-full rounded-full border border-[#E6DFD3] bg-white py-2 pl-9 pr-4 text-sm text-[#141413] placeholder:text-[#8A847A] focus:border-[#174C3A] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setOpenOnly((v) => !v)}
              className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                openOnly
                  ? "border-[#174C3A] bg-[#174C3A] text-white"
                  : "border-[#E6DFD3] bg-white text-[#4B5563] hover:bg-[#F4F0E8]"
              }`}
            >
              Open now
            </button>
          </div>
        </div>

        {/* Scrollable Gliding Cuisine Pills */}
        <div
          className="flex gap-2 overflow-x-auto pb-1 pr-4"
          style={{
            maskImage: "linear-gradient(to right, black 92%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to right, black 92%, transparent 100%)",
          }}
        >
          {["all", ...cuisines].map((c) => {
            const active = selectedCuisine === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedCuisine(c)}
                className={`relative shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-[#141413] text-white"
                    : "border-[#E6DFD3] bg-white text-[#4B5563] hover:border-[#C4BEB0] hover:text-[#141413]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="discover-cuisine-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#141413]"
                  />
                )}
                <span className="relative z-10">{c === "all" ? "All cuisines" : c}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Restaurant Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="overflow-hidden rounded-2xl border border-[#E6DFD3] bg-white"
            >
              <div className="aspect-[16/10] w-full animate-pulse bg-[#EDE8DE]" />
              <div className="space-y-2 p-4">
                <div className="h-4 w-2/3 animate-pulse rounded bg-[#EDE8DE]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-[#F4F0E8]" />
              </div>
            </div>
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D8D1C5] bg-white/70 px-6 py-12 text-center">
          <UtensilsCrossed className="mb-2 h-8 w-8 text-[#8A847A]" />
          <p className="font-display text-base font-bold text-[#141413]">
            No matching restaurants found
          </p>
          <p className="mt-1 text-sm text-[#6B7280]">
            Try clearing a filter or ask Genie for personalized recommendations.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSelectedCuisine("all");
              setOpenOnly(false);
            }}
            className="mt-4 rounded-full bg-[#174C3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#123D2E]"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {restaurants.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onAskGenie(`Show me the menu for ${r.name}`)}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#E6DFD3] bg-white text-left shadow-[0_1px_3px_rgba(20,20,19,0.04)] transition-all hover:-translate-y-0.5 hover:border-[#FF5A1F]/40 hover:shadow-[0_10px_28px_rgba(20,20,19,0.08)]"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#EDE8DE]">
                <img
                  src={r.imageUrl}
                  alt={r.featuredDishName || r.name}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />

                <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[#EBF5EE]/95 px-2 py-0.5 text-xs font-bold text-[#174C3A] shadow-sm tabular-nums">
                  <Star className="h-3 w-3 fill-current" />
                  {r.rating.toFixed(1)}
                </span>

                <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#141413] shadow-sm tabular-nums">
                  <Clock className="h-3 w-3 text-[#FF5A1F]" />
                  ~{r.estimatedEtaMin} min
                </span>

                {!r.isOpen && (
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-[#141413]/80 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                    Closed
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-display truncate text-base font-bold text-[#141413] group-hover:text-[#FF5A1F]">
                      {r.name}
                    </h4>
                    <span className="shrink-0 text-xs font-semibold text-[#4B5563] tabular-nums">
                      from ₹{r.startingPrice}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#6B7280]">{r.cuisine}</p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[#F4F0E8] pt-2.5 text-[11px] text-[#6B7280]">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <MapPin className="h-3 w-3" />
                    {r.distanceKm} km
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#174C3A]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {r.safeDishCount} safe {r.safeDishCount === 1 ? "dish" : "dishes"}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

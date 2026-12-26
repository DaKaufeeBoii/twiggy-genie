"use client";

import { useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  CheckCircle2,
  Zap,
} from "lucide-react";
import { BlurText } from "./ui/BlurText";
import { PillNav } from "./ui/PillNav";
import { SpotlightCard } from "./ui/SpotlightCard";
import { TwiggyLogo } from "./TwiggyLogo";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  city: string;
  address: string;
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  defaultBudget: number;
  voiceSummaryMode?: boolean;
  onboarded?: boolean;
}

export function AuthModal({ onAuthenticated }: { onAuthenticated: (user: UserProfile) => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("demo@twiggy.app");
  const [password, setPassword] = useState("twiggy123");
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("");
  const [diet, setDiet] = useState<"veg" | "jain" | "eggetarian" | "nonveg">("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [defaultBudget, setDefaultBudget] = useState(500);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const err = params.get("error");
      if (!err) return;
      const messages: Record<string, string> = {
        google_not_configured:
          "Google sign-in is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to your environment.",
        google_denied: "Google sign-in was cancelled.",
        google_state_mismatch: "Google sign-in session expired. Please try again.",
        google_token_failed: "Could not complete Google sign-in. Please try again.",
        google_profile_failed: "Could not load your Google profile. Please try again.",
        google_email_unverified: "Your Google email address must be verified to sign in.",
        google_oauth_error: "Something went wrong with Google sign-in. Please try again.",
        github_not_configured:
          "GitHub sign-in is not configured yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to your environment.",
        github_denied: "GitHub sign-in was cancelled.",
        github_state_mismatch: "GitHub sign-in session expired. Please try again.",
        github_token_failed: "Could not complete GitHub sign-in. Please try again.",
        github_profile_failed: "Could not load your GitHub profile. Please try again.",
        github_email_unverified: "Your GitHub account needs a verified email address to sign in.",
        github_oauth_error: "Something went wrong with GitHub sign-in. Please try again.",
      };
      setError(messages[err] ?? "Google sign-in failed. Please try again.");
      window.history.replaceState({}, "", window.location.pathname);
    } catch {
      // ignore URL errors
    }
  }, []);

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.");
      return;
    }
    setLocLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocLoading(false);
      },
      () => {
        setError("Could not access GPS location. You can set it later in Profile.");
        setLocLoading(false);
      },
    );
  };

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const performAuth = async (targetMode: "login" | "signup", payload: Record<string, unknown>) => {
    setError(null);
    setLoading(true);
    try {
      const endpoint = targetMode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        return;
      }
      onAuthenticated(data.user);
    } catch {
      setError("Network error while authenticating. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload =
      mode === "login"
        ? { email, password }
        : {
            email,
            password,
            name: name || "Twiggy User",
            city,
            address: address.trim() || undefined,
            lat: coords?.lat,
            lng: coords?.lng,
            diet,
            allergens,
            defaultBudget,
          };
    await performAuth(mode, payload);
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#FAF8F4] px-4 py-8 lg:px-10">
      {/* Subtle warm top-anchored Aurora veil */}
      <div aria-hidden className="aurora-veil pointer-events-none fixed inset-x-0 top-0 h-[55vh]" />

      <div className="relative z-10 mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-10 lg:grid-cols-12">
        {/* Left Hero Showcase */}
        <div className="space-y-6 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E8E1D8] bg-white/90 px-2.5 py-1 text-xs font-medium text-[#4B5563]">
            <TwiggyLogo className="h-6 w-6 rounded-lg" />
            <span className="font-semibold text-[#1F2937]">Twiggy Genie</span>
            <span className="text-[#DCD7CC]">•</span>
            <span className="font-mono text-[11px] text-[#174C3A]">MCP / Streamable HTTP</span>
          </div>

          <h1 className="font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-[#141413] sm:text-5xl">
            <BlurText text="Order safe." />
            <br />
            <BlurText text="Eat fast." delay={0.14} className="text-[#FF5A1F]" />
          </h1>

          <p className="max-w-lg text-sm leading-relaxed text-[#5C5852] sm:text-base">
            Chat in English or Hinglish to order across 6 Indian cities—with dietary rules, allergen blocks, budget caps, and order confirmations enforced in code, not just prompts.
          </p>

          <div className="flex flex-wrap gap-2 text-xs font-medium">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-3 py-1 text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" /> Allergen &amp; Jain Guardrails
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E4DC] bg-white/90 px-3 py-1 text-[#5C5852]">
              <Sparkles className="h-3.5 w-3.5 text-[#FF5A1F]" /> Live Tool Call Trace
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E4DC] bg-white/90 px-3 py-1 text-[#5C5852]">
              <Zap className="h-3.5 w-3.5 text-amber-500" /> 120 Restaurants • 3,000 Dishes
            </span>
          </div>

          {/* Mini editorial order preview */}
          <SpotlightCard className="hidden max-w-md p-4 sm:block">
            <div className="mb-2 flex items-center justify-between text-[11px] text-[#8A847A]">
              <span className="inline-flex items-center gap-1.5 font-mono text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> 4 checks passed
              </span>
              <span className="font-mono tabular-nums">ETA ~23 min</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <div>
                <div className="font-semibold text-[#141413]">Mysore Masala Dosa</div>
                <div className="text-xs text-[#5C5852]">Veg • No peanut • Under ₹300</div>
              </div>
              <span className="font-mono text-sm font-bold text-[#141413] tabular-nums">₹272</span>
            </div>
          </SpotlightCard>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-5">
          <SpotlightCard className="p-6 shadow-[0_12px_40px_rgba(20,20,19,0.06)]">
            <div className="mb-5 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#141413]">
                  {mode === "login" ? "Welcome back" : "Create profile"}
                </h2>
                <p className="text-xs text-[#5C5852]">
                  {mode === "login" ? "Sign in to start ordering" : "Set your diet & city once"}
                </p>
              </div>
              <PillNav
                layoutId="auth-mode-pill"
                value={mode}
                onChange={(m) => {
                  setMode(m);
                  setError(null);
                }}
                options={[
                  { id: "login", label: "Login" },
                  { id: "signup", label: "Sign up" },
                ]}
              />
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "signup" && (
                <div>
                  <label className="block text-xs font-medium text-[#5C5852]">Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Tarun"
                    className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/60 px-3 py-2 text-sm text-[#141413] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <a
                  href="/api/auth/google"
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-sm font-medium text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.04)] transition-colors hover:bg-[#FAF8F4]"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Google</span>
                </a>

                <a
                  href="/api/auth/github"
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E7E4DC] bg-white px-3 py-2.5 text-sm font-medium text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.04)] transition-colors hover:bg-[#FAF8F4]"
                >
                  <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                  </svg>
                  <span>GitHub</span>
                </a>
              </div>

              <div className="flex items-center gap-3 py-1">
                <div className="h-px flex-1 bg-[#E7E4DC]" />
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#8A847A]">
                  or email
                </span>
                <div className="h-px flex-1 bg-[#E7E4DC]" />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5852]">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/60 px-3 py-2 text-sm text-[#141413] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5852]">Password</label>
                <div className="relative mt-1">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/60 px-3 py-2 pr-10 text-sm text-[#141413] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-[#8A847A] hover:text-[#141413]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {mode === "signup" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#5C5852]">City</label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/60 px-2.5 py-2 text-sm text-[#141413] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                      >
                        {CITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5C5852]">Diet</label>
                      <select
                        value={diet}
                        onChange={(e) => setDiet(e.target.value as typeof diet)}
                        className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/60 px-2.5 py-2 text-sm text-[#141413] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                      >
                        {DIETS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-medium text-[#5C5852]">Address (optional)</label>
                      <button
                        type="button"
                        onClick={handleUseLocation}
                        disabled={locLoading}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FF5A1F] hover:underline disabled:opacity-50"
                      >
                        <MapPin className="h-3 w-3" />
                        {locLoading
                          ? "Locating..."
                          : coords
                            ? `${coords.lat.toFixed(2)}, ${coords.lng.toFixed(2)}`
                            : "Use GPS"}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Indiranagar, Bengaluru"
                      className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/60 px-3 py-2 text-sm text-[#141413] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#5C5852]">Allergens to avoid</label>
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
                      className="mt-1 w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4]/60 px-3 py-2 font-mono text-sm text-[#141413] tabular-nums focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                    />
                  </div>
                </>
              )}

              {error && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF5A1F] py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#E54912] disabled:opacity-50"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
              </button>

              {mode === "login" && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void performAuth("login", { email: "demo@twiggy.app", password: "twiggy123" })}
                  className="w-full rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] py-2 text-xs font-semibold text-[#141413] transition-colors hover:bg-[#F4F1EA] disabled:opacity-50"
                >
                  One-click Demo Account (demo@twiggy.app)
                </button>
              )}
            </form>
          </SpotlightCard>
        </div>
      </div>
    </div>
  );
}

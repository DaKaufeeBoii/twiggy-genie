"use client";

import { ArrowRight, ShieldCheck, Sparkles, Utensils } from "lucide-react";
import { TwiggyLogo } from "./TwiggyLogo";

export function SplashScreen({
  onGetStarted,
  onSignIn,
}: {
  onGetStarted: () => void;
  onSignIn: () => void;
}) {
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#FAF7F2] px-6 py-12 text-center">
      <div className="mx-auto flex max-w-md flex-col items-center space-y-6">
        <TwiggyLogo className="h-20 w-20 rounded-3xl shadow-[0_12px_32px_rgba(255,90,31,0.22)]" />

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E1D8] bg-white px-3 py-1 text-[11px] font-medium text-[#174C3A]">
            <Sparkles className="h-3 w-3 text-[#FF5A1F]" />
            <span>Twiggy Genie</span>
          </div>
          <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#1F2937]">
            Find. Order. Enjoy.
          </h1>
          <p className="text-sm leading-relaxed text-[#6B7280]">
            Tell Genie what you&apos;re craving across 6 Indian cities—dietary rules, allergens, and budget checks are enforced in code before you confirm.
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-2 text-[11px] font-medium text-[#174C3A]">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E8E1D8] bg-white px-3 py-1">
            <ShieldCheck className="h-3.5 w-3.5" /> Diet &amp; Allergen Safe
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E8E1D8] bg-white px-3 py-1">
            <Utensils className="h-3.5 w-3.5 text-[#FF5A1F]" /> 120 Restaurants • 3,000 Dishes
          </span>
        </div>

        <div className="flex w-full flex-col gap-2.5 pt-2 sm:max-w-xs">
          <button
            type="button"
            onClick={onGetStarted}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#174C3A] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#123c2e]"
          >
            <span>Get started</span>
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onSignIn}
            className="w-full rounded-full border border-[#E8E1D8] bg-white px-6 py-2.5 text-xs font-semibold text-[#1F2937] transition-colors hover:bg-[#F4F0E8]"
          >
            I already have an account
          </button>
        </div>
      </div>
    </div>
  );
}

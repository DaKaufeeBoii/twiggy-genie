"use client";

import { motion } from "framer-motion";

export interface PillNavOption<T extends string> {
  id: T;
  label: string;
  badge?: number;
}

export function PillNav<T extends string>({
  options,
  value,
  onChange,
  layoutId = "pill-nav",
  className = "",
}: {
  options: PillNavOption<T>[];
  value: T;
  onChange: (next: T) => void;
  layoutId?: string;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex items-center rounded-full border border-[#E7E4DC] bg-[#F4F1EA] p-1 text-xs font-medium ${className}`}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition-colors ${
              active ? "text-[#141413]" : "text-[#5C5852] hover:text-[#141413]"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-full bg-white shadow-[0_1px_2px_rgba(20,20,19,0.08)]"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
            {opt.badge !== undefined && opt.badge > 0 && (
              <span className="relative z-10 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF5A1F] px-1 font-mono text-[10px] font-semibold text-white tabular-nums">
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

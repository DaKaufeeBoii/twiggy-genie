"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { X, Clock } from "lucide-react";
import { TwiggyLogo } from "./TwiggyLogo";
import type { OrderStatusBanner } from "./ChatPanel";

const STATUS_LABELS: Record<string, string> = {
  PLACED: "Order placed",
  ACCEPTED: "Restaurant accepted",
  PREPARING: "Being prepared",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Order cancelled",
};

function ToastItem({
  update,
  onDismiss,
}: {
  update: OrderStatusBanner;
  onDismiss: (key: string) => void;
}) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => onDismiss(update.key), 6000);
    return () => clearTimeout(timer);
  }, [paused, update.key, onDismiss]);

  const label = STATUS_LABELS[update.status] ?? update.status.replace(/_/g, " ");
  const isTerminal = update.status === "DELIVERED" || update.status === "CANCELLED";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 48, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 48, scale: 0.96 }}
      drag="x"
      dragConstraints={{ left: 0, right: 120 }}
      dragElastic={0.25}
      onDragEnd={(_, info) => {
        if (info.offset.x > 60 || info.velocity.x > 300) {
          onDismiss(update.key);
        }
      }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      role="status"
      aria-live="polite"
      className="relative w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#E8E1D8] bg-white/95 shadow-[0_14px_38px_rgba(20,20,19,0.14)] backdrop-blur-md"
    >
      <div className="flex items-start gap-3 p-3.5">
        <TwiggyLogo className="mt-0.5 h-8 w-8 shrink-0 rounded-xl shadow-sm" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Twiggy Order Update
            </span>
            <button
              type="button"
              onClick={() => onDismiss(update.key)}
              aria-label="Dismiss notification"
              className="rounded-md p-0.5 text-[#8A847A] transition-colors hover:bg-[#F4F0E8] hover:text-[#1F2937]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-0.5 truncate text-sm font-semibold text-[#1F2937]">
            {label}
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-[#6B7280]">
            <span className="truncate">{update.restaurantName}</span>
            {!isTerminal && (
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-[#174C3A] tabular-nums">
                <Clock className="h-3 w-3" /> ~{update.etaMin}m
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Subtle auto-dismiss progress bar */}
      <motion.div
        initial={{ scaleX: 1 }}
        animate={{ scaleX: paused ? 1 : 0 }}
        transition={{ duration: paused ? 0 : 6, ease: "linear" }}
        style={{ transformOrigin: "left" }}
        className={`h-[2px] w-full ${
          update.status === "CANCELLED"
            ? "bg-red-500"
            : update.status === "DELIVERED"
              ? "bg-[#174C3A]"
              : "bg-[#FF5A1F]"
        }`}
      />
    </motion.div>
  );
}

export function OrderToastStack({
  toasts,
  onDismiss,
}: {
  toasts: OrderStatusBanner[];
  onDismiss: (key: string) => void;
}) {
  return (
    <div className="pointer-events-none fixed bottom-20 right-4 z-50 flex flex-col-reverse gap-2.5 sm:bottom-4">
      <AnimatePresence>
        {toasts.map((u) => (
          <div key={u.key} className="pointer-events-auto">
            <ToastItem update={u} onDismiss={onDismiss} />
          </div>
        ))}
      </AnimatePresence>
    </div>
  );
}

"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { Magnet } from "./ui/Magnet";
import { RollingCounter } from "./ui/RollingCounter";

export function FloatingCartDock({
  itemCount,
  totalAmount,
  restaurantName,
  visible,
  onOpenCart,
}: {
  itemCount: number;
  totalAmount: number;
  restaurantName?: string | null;
  visible: boolean;
  onOpenCart: () => void;
}) {
  return (
    <AnimatePresence>
      {visible && itemCount > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 380, damping: 28 }}
          className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4"
        >
          <Magnet maxOffset={4} className="pointer-events-auto">
            <button
              type="button"
              onClick={onOpenCart}
              className="flex items-center gap-3.5 rounded-full border border-white/20 bg-[#141413]/92 py-2 pl-3.5 pr-2 text-white shadow-[0_14px_40px_rgba(20,20,19,0.28)] backdrop-blur-md transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FF5A1F] text-white">
                <ShoppingBag className="h-4 w-4" />
              </span>
              <div className="text-left leading-tight">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <span className="tabular-nums">
                    <RollingCounter value={itemCount} /> {itemCount === 1 ? "item" : "items"}
                  </span>
                  <span className="text-white/40">•</span>
                  <span className="font-mono text-[#FF8C5A] tabular-nums">
                    <RollingCounter value={totalAmount} prefix="₹" />
                  </span>
                </div>
                {restaurantName && (
                  <p className="max-w-[160px] truncate text-[10px] text-white/70">
                    {restaurantName}
                  </p>
                )}
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#141413]">
                <ArrowRight className="h-4 w-4" />
              </span>
            </button>
          </Magnet>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

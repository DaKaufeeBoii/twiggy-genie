"use client";

import { Clock, Receipt, AlertTriangle, CheckCircle2 } from "lucide-react";
import { RollingCounter } from "./ui/RollingCounter";
import { SpotlightCard } from "./ui/SpotlightCard";

export interface PreviewOrderData {
  confirmationId: string;
  expiresAt: string;
  restaurant: { id: string; name: string; city: string };
  items: Array<{
    dishId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  totalAmount: number;
  etaMin: number;
  etaIsApproximate?: boolean;
  requiresHighValueConfirmation: boolean;
  exceedsDefaultBudget?: boolean;
  defaultBudget?: number;
}

export function OrderPreviewCard({
  preview,
  onQuickApprove,
}: {
  preview: PreviewOrderData;
  onQuickApprove?: () => void;
}) {
  return (
    <SpotlightCard className="my-2.5 p-3.5 text-xs">
      <div className="mb-2.5 flex items-center justify-between border-b border-[#E7E4DC] pb-2">
        <div className="flex items-center gap-1.5 font-semibold text-[#141413]">
          <Receipt className="h-3.5 w-3.5 text-[#FF5A1F]" />
          <span>{preview.restaurant.name}</span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#F4F1EA] px-2 py-0.5 font-mono text-[10px] text-[#5C5852] tabular-nums">
          <Clock className="h-3 w-3" /> ~{preview.etaMin}m
          {preview.etaIsApproximate ? " (approx)" : ""}
        </span>
      </div>

      <ul className="space-y-1.5 text-[#5C5852]">
        {preview.items.map((item) => (
          <li key={item.dishId} className="flex items-center justify-between gap-2">
            <span className="truncate text-[#141413]">
              <span className="font-mono font-semibold">{item.quantity}×</span> {item.name}
            </span>
            <span className="font-mono text-[#141413] tabular-nums">
              ₹{item.lineTotal.toLocaleString("en-IN")}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-2.5 flex items-center justify-between border-t border-[#E7E4DC] pt-2.5">
        <span className="text-[11px] font-medium text-[#5C5852]">Total</span>
        <RollingCounter value={preview.totalAmount} className="text-sm font-bold text-[#141413]" />
      </div>

      {preview.requiresHighValueConfirmation && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>Above ₹2,000 — requires a second confirmation in Cart or chat.</span>
        </div>
      )}

      {onQuickApprove && (
        <button
          type="button"
          onClick={onQuickApprove}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {preview.requiresHighValueConfirmation
            ? "Review & Confirm in Cart →"
            : `Yes, Confirm ₹${preview.totalAmount.toLocaleString("en-IN")}`}
        </button>
      )}
    </SpotlightCard>
  );
}

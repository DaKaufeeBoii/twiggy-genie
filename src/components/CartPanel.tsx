"use client";

import { useEffect } from "react";
import { ShoppingBag, Clock, PackageCheck, XCircle, RefreshCw } from "lucide-react";

export interface CartData {
  restaurant: { id: string; name: string; city: string; isOpen: boolean } | null;
  items: Array<{
    dishId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  totalAmount: number;
  etaMin: number | null;
  maxTotal: number | null;
  requiresHighValueConfirmation: boolean;
}

export interface OrderData {
  orderId: string;
  status: string;
  canCancel: boolean;
  restaurant: { id: string; name: string };
  items: Array<{ dishId: string; name: string; quantity: number; unitPrice: number }>;
  totalAmount: number;
  etaMin: number;
  placedAt: string;
}

const STATUS_STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

export function CartPanel({
  cart,
  orders,
  onRefresh,
  onSendQuickMessage,
}: {
  cart: CartData | null;
  orders: OrderData[];
  onRefresh: () => void;
  onSendQuickMessage: (msg: string) => void;
}) {
  const activeOrder = orders.find((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED") ?? orders[0];

  // Subscribe to SSE live updates for the active order
  useEffect(() => {
    if (!activeOrder || activeOrder.status === "DELIVERED" || activeOrder.status === "CANCELLED") {
      return;
    }
    const es = new EventSource(`/api/orders/${activeOrder.orderId}/stream`);
    es.onmessage = () => {
      onRefresh();
    };
    return () => {
      es.close();
    };
  }, [activeOrder?.orderId, activeOrder?.status, onRefresh]);

  const handleCancelOrder = async (orderId: string) => {
    const res = await fetch(`/api/orders/${orderId}/cancel`, { method: "POST" });
    if (res.ok) {
      onRefresh();
    }
  };

  return (
    <aside className="flex h-full flex-col gap-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <ShoppingBag className="h-4 w-4 text-orange-600" />
          <span>Live Cart</span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          title="Refresh cart & orders"
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {!cart || cart.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
          Your cart is empty. Ask Genie to find something delicious!
        </div>
      ) : (
        <div className="space-y-3">
          {cart.restaurant && (
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">{cart.restaurant.name}</span>
              {cart.etaMin !== null && (
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Clock className="h-3 w-3" /> ~{cart.etaMin} min
                </span>
              )}
            </div>
          )}

          <ul className="divide-y divide-slate-100 text-xs">
            {cart.items.map((item) => (
              <li key={item.dishId} className="flex items-center justify-between py-2">
                <div>
                  <span className="font-medium text-slate-800">
                    {item.quantity}x {item.name}
                  </span>
                  <div className="text-[11px] text-slate-400">₹{item.unitPrice} each</div>
                </div>
                <span className="font-semibold text-slate-900">₹{item.lineTotal}</span>
              </li>
            ))}
          </ul>

          <div className="border-t border-slate-100 pt-2 text-xs space-y-1">
            <div className="flex justify-between font-bold text-slate-900 text-sm">
              <span>Total</span>
              <span>₹{cart.totalAmount}</span>
            </div>
            {cart.maxTotal !== null && (
              <div className="text-[11px] text-slate-500">Budget cap: ₹{cart.maxTotal}</div>
            )}
            {cart.requiresHighValueConfirmation && (
              <div className="rounded bg-amber-50 p-2 text-[11px] text-amber-800">
                Above ₹2,000: separate explicit approval required before placing order.
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSendQuickMessage("Preview my order")}
            className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Ask Genie to Preview Order
          </button>
        </div>
      )}

      {activeOrder && (
        <div className="mt-2 border-t border-slate-200 pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <PackageCheck className="h-4 w-4 text-emerald-600" />
              <span>Latest Order</span>
            </div>
            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-800">
              {activeOrder.status}
            </span>
          </div>

          <div className="text-xs text-slate-600">
            <div className="font-medium text-slate-800">{activeOrder.restaurant.name}</div>
            <div className="text-[11px] text-slate-500">
              ₹{activeOrder.totalAmount} • ETA ~{activeOrder.etaMin} min
            </div>
          </div>

          {activeOrder.status !== "CANCELLED" && (
            <div className="space-y-1">
              {STATUS_STEPS.map((step) => {
                const currentIdx = STATUS_STEPS.indexOf(activeOrder.status);
                const stepIdx = STATUS_STEPS.indexOf(step);
                const done = stepIdx <= currentIdx;
                return (
                  <div key={step} className="flex items-center gap-2 text-[11px]">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        done ? "bg-emerald-500" : "bg-slate-200"
                      }`}
                    />
                    <span className={done ? "font-medium text-slate-800" : "text-slate-400"}>
                      {step.replace(/_/g, " ")}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {activeOrder.canCancel && (
            <button
              type="button"
              onClick={() => handleCancelOrder(activeOrder.orderId)}
              className="flex w-full items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              <XCircle className="h-3.5 w-3.5" /> Cancel Order
            </button>
          )}
        </div>
      )}
    </aside>
  );
}

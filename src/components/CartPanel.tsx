"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import {
  ShoppingBag,
  Clock,
  PackageCheck,
  XCircle,
  RefreshCw,
  CheckCircle2,
  Share2,
  Minus,
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  Check,
  Lock,
  MessageCircle,
  Send,
  Users,
} from "lucide-react";
import { DeliveryMap } from "./DeliveryMap";
import { RollingCounter } from "./ui/RollingCounter";
import { SlideCommit } from "./ui/SlideCommit";

export interface ActiveConfirmation {
  confirmationId: string;
  totalAmount: number;
  etaMin: number;
  requiresHighValue: boolean;
  userApproved: boolean;
  highValueApproved: boolean;
  expiresAt: string;
}

export interface CartData {
  restaurant: { id: string; name: string; city: string; isOpen: boolean } | null;
  items: Array<{
    dishId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    addedByName?: string | null;
  }>;
  totalAmount: number;
  etaMin: number | null;
  etaIsApproximate?: boolean;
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

function useCountdown(expiresAt?: string | null) {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    if (!expiresAt) {
      setLabel(null);
      return;
    }
    const tick = () => {
      const diffSec = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
      const m = Math.floor(diffSec / 60);
      const s = diffSec % 60;
      setLabel(diffSec > 0 ? `${m}:${String(s).padStart(2, "0")}` : "Expired");
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  return label;
}

export function CartPanel({
  cart,
  orders,
  defaultBudget,
  activeConfirmation,
  onConfirmationChange,
  onRefresh,
  onSendQuickMessage,
  onOrderStatusUpdate,
}: {
  cart: CartData | null;
  orders: OrderData[];
  defaultBudget: number;
  activeConfirmation: ActiveConfirmation | null;
  onConfirmationChange: (c: ActiveConfirmation | null) => void;
  onRefresh: () => void;
  onSendQuickMessage: (msg: string) => void;
  onOrderStatusUpdate?: (update: {
    orderId: string;
    status: string;
    restaurantName: string;
    etaMin: number;
  }) => void;
}) {
  const confirmation = activeConfirmation;
  const setConfirmation = onConfirmationChange;
  const [groupLink, setGroupLink] = useState<string | null>(null);
  const [groupToken, setGroupToken] = useState<string | null>(null);
  const [friendsOnlyGroup, setFriendsOnlyGroup] = useState(true);
  const [groupParticipants, setGroupParticipants] = useState<
    Array<{ name: string; status: string }>
  >([]);
  const [groupMessages, setGroupMessages] = useState<
    Array<{ id: string; senderName: string; text: string }>
  >([]);
  const [groupChatText, setGroupChatText] = useState("");
  const [copiedGroup, setCopiedGroup] = useState(false);
  const [busyDishId, setBusyDishId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [showPastOrders, setShowPastOrders] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const lastSseStatusRef = useRef<string | null>(null);
  const onRefreshRef = useRef(onRefresh);
  const onOrderStatusUpdateRef = useRef(onOrderStatusUpdate);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
    onOrderStatusUpdateRef.current = onOrderStatusUpdate;
  }, [onRefresh, onOrderStatusUpdate]);

  const activeOrder =
    orders.find((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED") ?? orders[0];
  const pastOrders = orders.filter((o) => o.orderId !== activeOrder?.orderId);
  const countdown = useCountdown(confirmation?.expiresAt);

  const activeOrderId = activeOrder?.orderId;
  const activeOrderStatus = activeOrder?.status;
  const activeRestaurantName = activeOrder?.restaurant.name ?? "";
  const activeOrderEta = activeOrder?.etaMin ?? 0;

  useEffect(() => {
    if (!activeOrderId || activeOrderStatus === "DELIVERED" || activeOrderStatus === "CANCELLED") {
      setSseConnected(false);
      lastSseStatusRef.current = null;
      return;
    }
    lastSseStatusRef.current = activeOrderStatus ?? null;
    const es = new EventSource(`/api/orders/${activeOrderId}/stream`);
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.onmessage = (evt) => {
      setSseConnected(true);
      try {
        const data = JSON.parse(evt.data) as {
          orderId: string;
          status: string;
          etaMin: number;
          restaurant?: { name: string };
        };
        const statusChanged = lastSseStatusRef.current !== data.status;
        lastSseStatusRef.current = data.status;
        onOrderStatusUpdateRef.current?.({
          orderId: data.orderId,
          status: data.status,
          restaurantName: data.restaurant?.name ?? activeRestaurantName,
          etaMin: data.etaMin ?? activeOrderEta,
        });
        if (statusChanged) {
          onRefreshRef.current();
        }
      } catch {
        // ignore parse errors
      }
    };
    return () => {
      setSseConnected(false);
      es.close();
    };
  }, [activeOrderId, activeOrderStatus === "DELIVERED" || activeOrderStatus === "CANCELLED"]);

  const handleUpdateQty = async (dishId: string, nextQty: number) => {
    setCartError(null);
    setBusyDishId(dishId);
    try {
      const res = await fetch("/api/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dishId, quantity: Math.max(0, nextQty) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCartError(data.error || "Could not update quantity.");
        return;
      }
      // Cart contents changed -> prior confirmation hash is now invalidated
      setConfirmation(null);
      onRefresh();
    } catch {
      setCartError("Network error while updating cart.");
    } finally {
      setBusyDishId(null);
    }
  };

  useEffect(() => {
    let active = true;
    const loadActiveGroup = async () => {
      try {
        const res = await fetch("/api/group");
        if (!res.ok || !active) return;
        const data = await res.json();
        if (data.session && active) {
          setGroupToken(data.session.token);
          setGroupLink(`${window.location.origin}${data.session.sharePath}`);
          setFriendsOnlyGroup(Boolean(data.session.friendsOnly));
          setGroupParticipants(data.session.participants ?? []);
          setGroupMessages(data.session.messages ?? []);
        }
      } catch {
        // ignore
      }
    };
    void loadActiveGroup();
    const id = window.setInterval(() => {
      void loadActiveGroup();
    }, 8000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  const handleShareGroup = async () => {
    setCartError(null);
    try {
      const res = await fetch("/api/group", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendsOnly: friendsOnlyGroup }),
      });
      if (!res.ok) {
        setCartError("Could not create group order link.");
        return;
      }
      const data = (await res.json()) as { token: string; sharePath: string };
      const fullUrl = `${window.location.origin}${data.sharePath}`;
      setGroupToken(data.token);
      setGroupLink(fullUrl);
      navigator.clipboard?.writeText(fullUrl).then(() => {
        setCopiedGroup(true);
        setTimeout(() => setCopiedGroup(false), 2000);
      }).catch(() => {});
    } catch {
      setCartError("Network error while creating group order link.");
    }
  };

  const handleSendGroupChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupToken || !groupChatText.trim()) return;
    try {
      const res = await fetch(`/api/group/${groupToken}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_message",
          senderName: "Host",
          text: groupChatText.trim(),
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setGroupChatText("");
        if (json.message) {
          setGroupMessages((prev) => [...prev, json.message]);
        }
      }
    } catch {
      // ignore
    }
  };

  const handleClearBudgetCap = async () => {
    const res = await fetch("/api/cart", { method: "DELETE" });
    if (res.ok) onRefresh();
  };

  const handleConfirmClick = async (fromSlide = false) => {
    if (confirming) return;
    if (!fromSlide && !confirmation) return;
    setConfirming(true);
    setCartError(null);
    try {
      const isHighValue = fromSlide || Boolean(confirmation?.requiresHighValue);
      const res = await fetch("/api/orders/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(confirmation?.confirmationId ? { confirmationId: confirmation.confirmationId } : {}),
          confirmHighValue: isHighValue,
          placeNow: fromSlide,
        }),
      });
      const updated = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCartError(updated.error || "Could not confirm order. Please check your cart or budget.");
        if (res.status === 404) setConfirmation(null);
        if (fromSlide) throw new Error(updated.error || "Confirmation failed");
        return;
      }
      if (updated.order) {
        setConfirmation(null);
        onRefresh();
        return;
      }
      setConfirmation(confirmation ? { ...confirmation, ...updated } : null);
      const readyToPlace =
        updated.userApproved && (!updated.requiresHighValue || updated.highValueApproved);
      if (readyToPlace) {
        onSendQuickMessage("Place my confirmed order");
      }
    } catch (err) {
      if (!(err instanceof Error && err.message)) {
        setCartError("Network error while confirming order.");
      }
      if (fromSlide) throw err;
    } finally {
      setConfirming(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setCartError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/cancel`, { method: "POST" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setCartError(err.error || "Could not cancel this order.");
        return;
      }
      onRefresh();
    } catch {
      setCartError("Network error while cancelling order.");
    }
  };

  const handleReorder = async (orderId: string) => {
    setCartError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/reorder`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCartError(data.error || "Could not reorder items.");
        return;
      }
      setConfirmation(null);
      onRefresh();
    } catch {
      setCartError("Network error while reordering.");
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    setCartError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setCartError(err.error || "Could not delete order.");
        return;
      }
      onRefresh();
    } catch {
      setCartError("Network error while deleting order.");
    }
  };

  const itemCount = cart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;

  return (
    <aside className="flex h-full flex-col gap-4 overflow-y-auto rounded-2xl border border-[#E7E4DC] bg-white p-4 shadow-[0_1px_3px_rgba(20,20,19,0.04)]">
      <div className="flex items-center justify-between border-b border-[#E7E4DC] pb-3">
        <div className="flex items-center gap-2 font-display text-sm font-bold text-[#141413]">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FFF1EB] text-[#FF5A1F]">
            <ShoppingBag className="h-3.5 w-3.5" />
          </span>
          <span>Live Cart</span>
          {itemCount > 0 && (
            <span className="rounded-full bg-[#141413] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
              {itemCount}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          title="Refresh cart & orders"
          className="rounded-lg p-1.5 text-[#8A847A] hover:bg-[#F4F1EA] hover:text-[#141413]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {cartError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {cartError}
        </div>
      )}

      {!cart || cart.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DCD7CC] bg-[#FAF8F4]/70 p-6 text-center text-xs text-[#8A847A]">
          Your cart is empty. Ask Genie to find something delicious!
        </div>
      ) : (
        <div className="space-y-3">
          {cart.restaurant && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-semibold text-[#141413]">{cart.restaurant.name}</span>
              {cart.etaMin !== null && (
                <span
                  title={cart.etaIsApproximate ? "Estimated from city center — set exact address in Profile" : "Distance-based ETA"}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F4F1EA] px-2 py-0.5 font-mono text-[10px] text-[#5C5852] tabular-nums"
                >
                  <Clock className="h-3 w-3" /> ~{cart.etaMin}m
                  {cart.etaIsApproximate ? " *" : ""}
                </span>
              )}
            </div>
          )}

          <ul className="divide-y divide-[#F4F1EA] text-xs">
            <AnimatePresence initial={false}>
              {cart.items.map((item) => (
                <motion.li
                  key={item.dishId}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-[#141413]">{item.name}</div>
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[#8A847A] tabular-nums">
                      <span>₹{item.unitPrice} each</span>
                      {item.addedByName && (
                        <span className="rounded bg-[#EBF5EE] px-1.5 py-0.2 font-sans font-medium text-[#174C3A]">
                          by {item.addedByName}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="inline-flex items-center rounded-lg border border-[#E7E4DC] bg-[#FAF8F4]">
                      <button
                        type="button"
                        disabled={busyDishId === item.dishId}
                        onClick={() => handleUpdateQty(item.dishId, item.quantity - 1)}
                        aria-label={`Decrease quantity of ${item.name}`}
                        className="p-1 text-[#5C5852] hover:text-[#141413] disabled:opacity-40"
                      >
                        {item.quantity === 1 ? (
                          <Trash2 className="h-3 w-3 text-red-500" />
                        ) : (
                          <Minus className="h-3 w-3" />
                        )}
                      </button>
                      <span className="min-w-[1.25rem] text-center font-mono text-[11px] font-semibold text-[#141413] tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busyDishId === item.dishId}
                        onClick={() => handleUpdateQty(item.dishId, item.quantity + 1)}
                        aria-label={`Increase quantity of ${item.name}`}
                        className="p-1 text-[#5C5852] hover:text-[#141413] disabled:opacity-40"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="min-w-[2.75rem] text-right font-mono font-semibold text-[#141413] tabular-nums">
                      ₹{item.lineTotal}
                    </span>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>

          <div className="space-y-1.5 border-t border-[#E7E4DC] pt-3 text-xs">
            <div className="flex items-center justify-between text-sm font-bold text-[#141413]">
              <span>Total</span>
              <RollingCounter value={cart.totalAmount} prefix="₹" className="text-base font-bold" />
            </div>
            {(() => {
              const effectiveBudget = cart.maxTotal ?? defaultBudget;
              const isHardCap = cart.maxTotal !== null;
              const over = cart.totalAmount > effectiveBudget;
              const diff = Math.abs(effectiveBudget - cart.totalAmount);
              return (
                <div className="space-y-1 text-[11px] text-[#5C5852]">
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      {isHardCap ? "Budget cap" : "Budget"}:{" "}
                      <span className="font-mono tabular-nums">₹{effectiveBudget}</span>{" "}
                      <span className={over ? "font-semibold text-red-600" : "text-[#174C3A]"}>
                        ({over ? `₹${diff} over` : `₹${diff} left`})
                      </span>
                    </span>
                    {isHardCap && (
                      <button
                        type="button"
                        onClick={handleClearBudgetCap}
                        className="font-medium text-[#FF5A1F] hover:underline"
                      >
                        Clear cap
                      </button>
                    )}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F4F0E8]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        over ? "bg-red-500" : "bg-[#174C3A]"
                      }`}
                      style={{
                        width: `${Math.min(100, Math.round((cart.totalAmount / Math.max(1, effectiveBudget)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })()}
            {cart.requiresHighValueConfirmation && (
              <div className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>Above ₹2,000: separate slide approval required before placing order.</span>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] p-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1 font-semibold text-[#141413]">
                <Lock className="h-3 w-3 text-[#174C3A]" />
                Friends-only access
              </span>
              <button
                type="button"
                onClick={() => setFriendsOnlyGroup((v) => !v)}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition-colors ${
                  friendsOnlyGroup
                    ? "bg-[#174C3A] text-white"
                    : "border border-[#DCD7CC] bg-white text-[#5C5852]"
                }`}
              >
                {friendsOnlyGroup ? "On (Secure)" : "Anyone with link"}
              </button>
            </div>
            <button
              type="button"
              onClick={handleShareGroup}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E7E4DC] bg-white py-2 text-xs font-medium text-[#141413] transition-colors hover:bg-[#F4F1EA]"
            >
              {copiedGroup ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" /> Link copied!
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" /> Share Group Order Link
                </>
              )}
            </button>
          </div>

          {groupLink && (
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-900">
              <div className="break-all">
                <div className="mb-0.5 font-semibold">
                  {copiedGroup ? "Share link copied to clipboard:" : "Active 2-hour group link:"}
                </div>
                <a href={groupLink} className="font-mono text-[10px] text-[#174C3A] underline">
                  {groupLink}
                </a>
              </div>

              {groupParticipants.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-1">
                  <Users className="h-3 w-3 text-[#174C3A]" />
                  {groupParticipants.map((p) => (
                    <span
                      key={p.name}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        p.status === "DONE"
                          ? "bg-emerald-600 text-white"
                          : "bg-white text-[#174C3A]"
                      }`}
                    >
                      {p.name} · {p.status === "DONE" ? "Done ✓" : "Ordering"}
                    </span>
                  ))}
                </div>
              )}

              {groupToken && (
                <div className="space-y-1.5 border-t border-emerald-200/80 pt-2">
                  <div className="flex items-center gap-1 text-[10px] font-semibold text-[#174C3A]">
                    <MessageCircle className="h-3 w-3" /> Group Chat
                  </div>
                  {groupMessages.length > 0 && (
                    <div className="max-h-24 space-y-1 overflow-y-auto text-[10px]">
                      {groupMessages.map((m) => (
                        <div key={m.id} className="rounded bg-white/80 px-2 py-1">
                          <span className="font-semibold">{m.senderName}: </span>
                          <span>{m.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <form onSubmit={handleSendGroupChat} className="flex gap-1">
                    <input
                      type="text"
                      value={groupChatText}
                      onChange={(e) => setGroupChatText(e.target.value)}
                      placeholder="Message friends..."
                      className="flex-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[10px] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center rounded-lg bg-[#174C3A] px-2 text-white"
                    >
                      <Send className="h-3 w-3" />
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {cart.requiresHighValueConfirmation ? (
            <div className="space-y-1.5">
              {countdown && confirmation && (
                <div className="flex items-center justify-between px-1 text-[10px] text-[#8A847A]">
                  <span>Confirmation hold</span>
                  <span className="font-mono font-semibold text-[#5C5852] tabular-nums">
                    {countdown}
                  </span>
                </div>
              )}
              <SlideCommit
                label={`Slide to approve & place ₹${cart.totalAmount.toLocaleString("en-IN")}`}
                onCommit={() => handleConfirmClick(true)}
              />
            </div>
          ) : !confirmation ? (
            <button
              type="button"
              onClick={() => onSendQuickMessage("Preview my order")}
              className="w-full rounded-xl bg-[#141413] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#2a2a28]"
            >
              Ask Genie to Preview Order
            </button>
          ) : (
            <div className="space-y-1.5">
              {countdown && (
                <div className="flex items-center justify-between px-1 text-[10px] text-[#8A847A]">
                  <span>Confirmation hold</span>
                  <span className="font-mono font-semibold text-[#5C5852] tabular-nums">
                    {countdown}
                  </span>
                </div>
              )}
              <button
                type="button"
                disabled={confirming}
                onClick={() => handleConfirmClick(false)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {!confirmation.userApproved
                  ? `Confirm Order (₹${confirmation.totalAmount.toLocaleString("en-IN")})`
                  : "Confirmed — Placing..."}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Active Order Stepper */}
      {activeOrder && (
        <div className="mt-1 space-y-3 border-t border-[#E7E4DC] pt-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-display text-xs font-bold text-[#1F2937]">
              <PackageCheck className="h-4 w-4 text-[#174C3A]" />
              <span>Latest Order</span>
              {activeOrder.status !== "DELIVERED" && activeOrder.status !== "CANCELLED" && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
                    sseConnected
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-[#F4F0E8] text-[#6B7280]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      sseConnected ? "animate-pulse bg-emerald-500" : "bg-[#6B7280]"
                    }`}
                  />
                  {sseConnected ? "Live" : "Syncing"}
                </span>
              )}
            </div>
            <span className="rounded-full bg-[#FFF1EB] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#E54912]">
              {activeOrder.status}
            </span>
          </div>

          <div className="text-xs text-[#5C5852]">
            <div className="font-semibold text-[#141413]">{activeOrder.restaurant.name}</div>
            <div className="font-mono text-[11px] tabular-nums">
              ₹{activeOrder.totalAmount}
              {activeOrder.status === "DELIVERED"
                ? " • Delivered"
                : activeOrder.status === "CANCELLED"
                  ? " • Cancelled"
                  : ` • ETA ~${activeOrder.etaMin} min`}
            </div>
          </div>

          {activeOrder.status !== "CANCELLED" && (
            <DeliveryMap
              orderId={activeOrder.orderId}
              orderStatus={activeOrder.status}
              heightClass="h-40"
            />
          )}

          {activeOrder.status !== "CANCELLED" && (
            <div className="space-y-2 pl-0.5">
              {STATUS_STEPS.map((step, idx) => {
                const currentIdx = STATUS_STEPS.indexOf(activeOrder.status);
                const done = idx <= currentIdx;
                const isCurrent = idx === currentIdx;
                return (
                  <div key={step} className="relative flex items-center gap-2.5 text-[11px]">
                    {idx < STATUS_STEPS.length - 1 && (
                      <span
                        className={`absolute left-[5px] top-3 h-4 w-[2px] ${
                          idx < currentIdx ? "bg-emerald-500" : "bg-[#E7E4DC]"
                        }`}
                      />
                    )}
                    <span
                      className={`relative z-10 h-3 w-3 rounded-full border-2 transition-all ${
                        isCurrent
                          ? "border-[#FF5A1F] bg-[#FF5A1F] shadow-[0_0_0_3px_rgba(255,90,31,0.2)]"
                          : done
                            ? "border-emerald-500 bg-emerald-500"
                            : "border-[#DCD7CC] bg-white"
                      }`}
                    />
                    <span
                      className={
                        isCurrent
                          ? "font-semibold text-[#141413]"
                          : done
                            ? "text-[#5C5852]"
                            : "text-[#8A847A]"
                      }
                    >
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
              className="flex w-full items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              <XCircle className="h-3.5 w-3.5" /> Cancel Order
            </button>
          )}
        </div>
      )}

      {/* Collapsible Past Orders */}
      {pastOrders.length > 0 && (
        <div className="border-t border-[#E7E4DC] pt-3">
          <button
            type="button"
            onClick={() => setShowPastOrders((v) => !v)}
            className="flex w-full items-center justify-between text-[11px] font-semibold text-[#5C5852] hover:text-[#141413]"
          >
            <span>Past orders ({pastOrders.length})</span>
            {showPastOrders ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
          {showPastOrders && (
            <ul className="mt-2 space-y-2 text-[11px]">
              {pastOrders.map((o) => (
                <li
                  key={o.orderId}
                  className="space-y-1.5 rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#141413]">
                        {o.restaurant.name}
                      </div>
                      <div className="text-[10px] text-[#8A847A]">
                        {o.status} · {o.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono font-semibold text-[#141413] tabular-nums">
                      ₹{o.totalAmount}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => handleReorder(o.orderId)}
                      className="rounded-full border border-[#174C3A]/30 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#174C3A] transition-colors hover:bg-[#EBF5EE]"
                    >
                      Reorder
                    </button>
                    {(o.status === "DELIVERED" || o.status === "CANCELLED") && (
                      <button
                        type="button"
                        onClick={() => handleDeleteOrder(o.orderId)}
                        title="Remove from history"
                        className="rounded-full p-1 text-[#8A847A] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}

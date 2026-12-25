"use client";

import { useCallback, useEffect, useState } from "react";
import { LogOut, Settings, UtensilsCrossed } from "lucide-react";
import { AuthModal, type UserProfile } from "@/components/AuthModal";
import { CartPanel, type CartData, type OrderData } from "@/components/CartPanel";
import { ChatPanel, type OrderStatusBanner } from "@/components/ChatPanel";
import { ProfileDrawer } from "@/components/ProfileDrawer";
import { PillNav } from "@/components/ui/PillNav";

export default function HomePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [cart, setCart] = useState<CartData | null>(null);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [externalMsg, setExternalMsg] = useState<string | null>(null);
  const [statusUpdates, setStatusUpdates] = useState<OrderStatusBanner[]>([]);
  const [mobileTab, setMobileTab] = useState<"chat" | "cart">("chat");

  const handleOrderStatusUpdate = useCallback(
    (update: { orderId: string; status: string; restaurantName: string; etaMin: number }) => {
      const key = `${update.orderId}:${update.status}`;
      setStatusUpdates((prev) =>
        prev.some((x) => x.key === key) ? prev : [...prev, { ...update, key }],
      );
    },
    [],
  );

  const fetchCartAndOrders = useCallback(async () => {
    const [cartRes, ordersRes] = await Promise.all([
      fetch("/api/cart"),
      fetch("/api/orders"),
    ]);
    if (cartRes.ok) setCart(await cartRes.json());
    if (ordersRes.ok) {
      const data = await ordersRes.json();
      setOrders(data.orders ?? []);
    }
  }, []);

  useEffect(() => {
    fetch("/api/auth/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setUser(data);
          fetchCartAndOrders();
        }
      })
      .finally(() => setAuthChecked(true));
  }, [fetchCartAndOrders]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setCart(null);
    setOrders([]);
    setExternalMsg(null);
    setStatusUpdates([]);
    setMobileTab("chat");
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F4]">
        <div className="flex items-center gap-2.5 text-sm font-medium text-[#5C5852]">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#FF5A1F]" />
          <span>Loading Twiggy Genie...</span>
        </div>
      </div>
    );
  }

  // Full-viewport Supahero-style split landing + Auth experience when signed out
  if (!user) {
    return (
      <AuthModal
        onAuthenticated={(u) => {
          setUser(u);
          fetchCartAndOrders();
        }}
      />
    );
  }

  const cartItemCount = cart?.items.reduce((sum, i) => sum + i.quantity, 0) ?? 0;

  return (
    <div className="flex h-screen flex-col bg-[#FAF8F4]">
      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#E7E4DC] bg-white/80 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF5A1F] text-white shadow-sm">
            <UtensilsCrossed className="h-4 w-4" />
          </div>
          <div>
            <h1 className="font-display text-sm font-bold leading-tight text-[#141413]">
              Twiggy Genie
            </h1>
            <p className="font-mono text-[10px] text-[#8A847A]">MCP-powered ordering</p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs sm:gap-3">
          <div className="hidden items-center gap-1.5 rounded-full border border-[#E7E4DC] bg-[#FAF8F4] px-3 py-1 text-[#5C5852] md:flex">
            <span className="font-medium text-[#141413]">{user.city}</span>
            <span className="text-[#DCD7CC]">•</span>
            <span className="font-mono text-[11px] uppercase">{user.diet}</span>
            {user.allergens.length > 0 && (
              <>
                <span className="text-[#DCD7CC]">•</span>
                <span className="font-medium text-amber-700">
                  no {user.allergens.join(", ")}
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowProfile(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E4DC] bg-white px-3 py-1.5 font-medium text-[#141413] transition-colors hover:bg-[#F4F1EA]"
          >
            <Settings className="h-3.5 w-3.5 text-[#5C5852]" />
            <span className="hidden sm:inline">Profile</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="inline-flex items-center justify-center rounded-full border border-[#E7E4DC] bg-white p-1.5 text-[#5C5852] transition-colors hover:bg-[#F4F1EA] hover:text-[#141413]"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Mobile PillNav Switcher (< lg) */}
      <div className="flex justify-center border-b border-[#E7E4DC] bg-white/70 px-4 py-2 lg:hidden">
        <PillNav
          layoutId="mobile-view-pill"
          value={mobileTab}
          onChange={setMobileTab}
          options={[
            { id: "chat", label: "Genie Chat" },
            { id: "cart", label: "Cart", badge: cartItemCount },
          ]}
        />
      </div>

      {/* Main Split Workspace */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-4 overflow-hidden p-3 sm:p-4 lg:grid-cols-3">
        <div
          className={`h-full overflow-hidden lg:col-span-2 lg:block ${
            mobileTab === "chat" ? "block" : "hidden"
          }`}
        >
          <ChatPanel
            key={user.id}
            onToolsComplete={fetchCartAndOrders}
            externalMessage={externalMsg}
            onClearExternalMessage={() => setExternalMsg(null)}
            statusUpdates={statusUpdates}
            onOpenCartTab={() => setMobileTab("cart")}
          />
        </div>
        <div
          className={`h-full overflow-hidden lg:block ${
            mobileTab === "cart" ? "block" : "hidden"
          }`}
        >
          <CartPanel
            cart={cart}
            orders={orders}
            onRefresh={fetchCartAndOrders}
            onSendQuickMessage={(msg) => {
              setExternalMsg(msg);
              setMobileTab("chat");
            }}
            onOrderStatusUpdate={handleOrderStatusUpdate}
          />
        </div>
      </main>

      {showProfile && (
        <ProfileDrawer
          user={user}
          onClose={() => setShowProfile(false)}
          onUpdated={(u) => setUser(u)}
        />
      )}
    </div>
  );
}

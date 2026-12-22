"use client";

import { useCallback, useEffect, useState } from "react";
import { LogOut, Settings, UtensilsCrossed } from "lucide-react";
import { AuthModal, type UserProfile } from "@/components/AuthModal";
import { CartPanel, type CartData, type OrderData } from "@/components/CartPanel";
import { ChatPanel, type OrderStatusBanner } from "@/components/ChatPanel";
import { ProfileDrawer } from "@/components/ProfileDrawer";

export default function HomePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [cart, setCart] = useState<CartData | null>(null);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [externalMsg, setExternalMsg] = useState<string | null>(null);
  const [statusUpdates, setStatusUpdates] = useState<OrderStatusBanner[]>([]);

  const handleOrderStatusUpdate = useCallback(
    (update: { orderId: string; status: string; restaurantName: string; etaMin: number }) => {
      const key = `${update.orderId}:${update.status}`;
      setStatusUpdates((prev) => (prev.some((x) => x.key === key) ? prev : [...prev, { ...update, key }]));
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
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        Loading Twiggy Genie...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col">
      {!user && (
        <AuthModal
          onAuthenticated={(u) => {
            setUser(u);
            fetchCartAndOrders();
          }}
        />
      )}

      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-white">
            <UtensilsCrossed className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900">Twiggy Genie</h1>
            <p className="text-[11px] text-slate-500">MCP-powered food ordering</p>
          </div>
        </div>

        {user && (
          <div className="flex items-center gap-3 text-xs">
            <div className="hidden sm:flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-slate-700">
              <span className="font-medium">{user.city}</span>
              <span>•</span>
              <span className="uppercase">{user.diet}</span>
              {user.allergens.length > 0 && (
                <>
                  <span>•</span>
                  <span className="text-amber-700">no {user.allergens.join(", ")}</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowProfile(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-3.5 w-3.5" /> Profile
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-4 overflow-hidden p-4 lg:grid-cols-3">
        <div className="h-full overflow-hidden lg:col-span-2">
          <ChatPanel
            key={user?.id ?? "anon"}
            onToolsComplete={fetchCartAndOrders}
            externalMessage={externalMsg}
            onClearExternalMessage={() => setExternalMsg(null)}
            statusUpdates={statusUpdates}
          />
        </div>
        <div className="h-full overflow-hidden">
          <CartPanel
            cart={cart}
            orders={orders}
            onRefresh={fetchCartAndOrders}
            onSendQuickMessage={(msg) => setExternalMsg(msg)}
            onOrderStatusUpdate={handleOrderStatusUpdate}
          />
        </div>
      </main>

      {showProfile && user && (
        <ProfileDrawer
          user={user}
          onClose={() => setShowProfile(false)}
          onUpdated={(u) => setUser(u)}
        />
      )}
    </div>
  );
}

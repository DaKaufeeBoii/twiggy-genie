"use client";

import { useCallback, useEffect, useState } from "react";
import { LogOut, MessageSquarePlus, Settings, Terminal } from "lucide-react";
import { AuthModal, type UserProfile } from "@/components/AuthModal";
import {
  CartPanel,
  type ActiveConfirmation,
  type CartData,
  type OrderData,
} from "@/components/CartPanel";
import { ChatPanel, type OrderStatusBanner } from "@/components/ChatPanel";
import { McpConnectModal } from "@/components/McpConnectModal";
import { OrderToastStack } from "@/components/OrderToastStack";
import { ProfileDrawer } from "@/components/ProfileDrawer";
import { SplashScreen } from "@/components/SplashScreen";
import { TwiggyLogo } from "@/components/TwiggyLogo";
import { PillNav } from "@/components/ui/PillNav";

export default function HomePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showSplash, setShowSplash] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showMcp, setShowMcp] = useState(false);
  const [chatEpoch, setChatEpoch] = useState(0);
  const [cart, setCart] = useState<CartData | null>(null);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [activeConfirmation, setActiveConfirmation] = useState<ActiveConfirmation | null>(null);
  const [externalMsg, setExternalMsg] = useState<string | null>(null);
  const [statusUpdates, setStatusUpdates] = useState<OrderStatusBanner[]>([]);
  const [seenStatusKeys] = useState(() => new Set<string>());
  const [mobileTab, setMobileTab] = useState<"chat" | "cart">("chat");

  const handleOrderStatusUpdate = useCallback(
    (update: { orderId: string; status: string; restaurantName: string; etaMin: number }) => {
      const key = `${update.orderId}:${update.status}`;
      if (seenStatusKeys.has(key)) return;
      seenStatusKeys.add(key);
      setStatusUpdates((prev) => [...prev.slice(-2), { ...update, key }]);
    },
    [seenStatusKeys],
  );

  const handleDismissToast = useCallback((key: string) => {
    setStatusUpdates((prev) => prev.filter((x) => x.key !== key));
  }, []);

  const fetchCartAndOrders = useCallback(async () => {
    const [cartRes, ordersRes, confirmRes] = await Promise.all([
      fetch("/api/cart"),
      fetch("/api/orders"),
      fetch("/api/orders/confirm"),
    ]);
    if (cartRes.ok) setCart(await cartRes.json());
    if (ordersRes.ok) {
      const data = await ordersRes.json();
      setOrders(data.orders ?? []);
    }
    if (confirmRes.ok) {
      const c = await confirmRes.json();
      setActiveConfirmation(c?.confirmation ?? null);
    }
  }, []);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("twiggy_splash_seen") !== "1") {
        setShowSplash(true);
      }
    } catch {
      // ignore storage restrictions
    }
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

  const dismissSplash = () => {
    setShowSplash(false);
    try {
      window.localStorage.setItem("twiggy_splash_seen", "1");
    } catch {
      // ignore storage restrictions
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setCart(null);
    setOrders([]);
    setExternalMsg(null);
    setStatusUpdates([]);
    seenStatusKeys.clear();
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

  // Returning authenticated users go directly to the app; genuine first-time visitors see SplashScreen
  if (!user) {
    if (showSplash) {
      return <SplashScreen onGetStarted={dismissSplash} onSignIn={dismissSplash} />;
    }
    return (
      <AuthModal
        onAuthenticated={(u) => {
          dismissSplash();
          setUser(u);
          fetchCartAndOrders();
        }}
      />
    );
  }

  const cartItemCount = cart?.items.reduce((sum, i) => sum + i.quantity, 0) ?? 0;
  const hasActiveOrder = orders.some(
    (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED",
  );

  return (
    <div className="flex h-screen flex-col bg-[#FAF8F4]">
      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#E8E1D8] bg-white/85 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-2.5">
          <TwiggyLogo className="h-8 w-8 rounded-xl shadow-sm" />
          <div>
            <h1 className="font-display text-sm font-bold leading-tight text-[#1F2937]">
              Twiggy Genie
            </h1>
            <p className="font-mono text-[10px] text-[#6B7280] md:block hidden">
              MCP-powered ordering
            </p>
            <p className="font-mono text-[10px] text-[#174C3A] md:hidden">
              {user.city} • {user.diet.toUpperCase()}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs sm:gap-2.5">
          <div className="hidden items-center gap-1.5 rounded-full border border-[#E8E1D8] bg-[#FAF7F2] px-3 py-1 text-[#4B5563] md:flex">
            <span className="font-medium text-[#1F2937]">{user.city}</span>
            <span className="text-[#DCD7CC]">•</span>
            <span className="font-mono text-[11px] uppercase text-[#174C3A]">{user.diet}</span>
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
            onClick={() => {
              setChatEpoch((e) => e + 1);
              setExternalMsg(null);
            }}
            title="Start a new chat (keeps your active cart)"
            className="inline-flex items-center gap-1 rounded-full border border-[#E8E1D8] bg-white px-2.5 py-1.5 font-medium text-[#1F2937] transition-colors hover:bg-[#F4F0E8]"
          >
            <MessageSquarePlus className="h-3.5 w-3.5 text-[#6B7280]" />
            <span className="hidden sm:inline">New chat</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMcp(true)}
            title="Connect an external AI assistant via MCP"
            className="inline-flex items-center gap-1 rounded-full border border-[#E8E1D8] bg-white px-2.5 py-1.5 font-mono text-[11px] font-medium text-[#174C3A] transition-colors hover:bg-[#174C3A]/10"
          >
            <Terminal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">MCP</span>
          </button>
          <button
            type="button"
            onClick={() => setShowProfile(true)}
            aria-label="Dietary and delivery profile"
            title="Profile & preferences"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E1D8] bg-white px-3 py-1.5 font-medium text-[#1F2937] transition-colors hover:bg-[#F4F0E8]"
          >
            <Settings className="h-3.5 w-3.5 text-[#6B7280]" />
            <span className="hidden sm:inline">Profile</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="inline-flex items-center justify-center rounded-full border border-[#E8E1D8] bg-white p-1.5 text-[#6B7280] transition-colors hover:bg-[#F4F0E8] hover:text-[#1F2937]"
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
            key={`${user.id}-${chatEpoch}`}
            onToolsComplete={fetchCartAndOrders}
            externalMessage={externalMsg}
            onClearExternalMessage={() => setExternalMsg(null)}
            statusUpdates={statusUpdates}
            onOpenCartTab={() => setMobileTab("cart")}
            cartItemCount={cartItemCount}
            cartSingleItem={(cart?.items.length ?? 0) === 1}
            hasActiveConfirmation={Boolean(activeConfirmation)}
            requiresHighValueConfirmation={Boolean(cart?.requiresHighValueConfirmation)}
            hasActiveOrder={hasActiveOrder}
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
            defaultBudget={user.defaultBudget}
            activeConfirmation={activeConfirmation}
            onConfirmationChange={setActiveConfirmation}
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
      {showMcp && <McpConnectModal onClose={() => setShowMcp(false)} />}
      <OrderToastStack toasts={statusUpdates} onDismiss={handleDismissToast} />
    </div>
  );
}

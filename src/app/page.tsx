"use client";

import { useCallback, useEffect, useState } from "react";
import { LogOut, MessageSquarePlus, Settings } from "lucide-react";
import { AuthModal, type UserProfile } from "@/components/AuthModal";
import {
  CartPanel,
  type ActiveConfirmation,
  type CartData,
  type OrderData,
} from "@/components/CartPanel";
import { ChatPanel, type OrderStatusBanner } from "@/components/ChatPanel";
import { DiscoverView } from "@/components/DiscoverView";
import { FloatingCartDock } from "@/components/FloatingCartDock";
import { McpConnectModal } from "@/components/McpConnectModal";
import { OrderToastStack } from "@/components/OrderToastStack";
import { ProfileDrawer } from "@/components/ProfileDrawer";
import { SplashScreen } from "@/components/SplashScreen";
import { TwiggyLogo } from "@/components/TwiggyLogo";
import { ClickSpark } from "@/components/ui/ClickSpark";
import { PillNav } from "@/components/ui/PillNav";

type AppView = "discover" | "chat" | "cart";

const DIET_LABELS: Record<UserProfile["diet"], string> = {
  veg: "Veg",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-veg",
};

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
  const [activeView, setActiveView] = useState<AppView>("discover");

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
    setActiveConfirmation(null);
    setShowProfile(false);
    setShowMcp(false);
    setExternalMsg(null);
    setStatusUpdates([]);
    seenStatusKeys.clear();
    setActiveView("discover");
  };

  const openGenieWithPrompt = useCallback((prompt?: string) => {
    if (prompt) setExternalMsg(prompt);
    setActiveView("chat");
  }, []);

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
    <ClickSpark>
      <div className="flex h-screen flex-col bg-[#FAF8F4]">
      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#E8E1D8] bg-white/90 px-4 py-2.5 backdrop-blur-md sm:px-6">
        <button
          type="button"
          onClick={() => setActiveView("discover")}
          className="flex items-center gap-2.5 text-left"
        >
          <TwiggyLogo className="h-8 w-8 rounded-xl shadow-sm" />
          <div className="hidden sm:block">
            <h1 className="font-display text-sm font-bold leading-tight text-[#141413]">
              Twiggy Genie
            </h1>
            <p className="text-[11px] text-[#6B7280]">
              {user.city} · {DIET_LABELS[user.diet]}
            </p>
          </div>
        </button>

        {/* Centered Navigation Switcher */}
        <div className="flex justify-center">
          <PillNav
            layoutId="main-view-pill"
            value={activeView}
            onChange={setActiveView}
            options={[
              { id: "discover", label: "Discover" },
              { id: "chat", label: "Ask Genie" },
              { id: "cart", label: "Cart", badge: cartItemCount },
            ]}
          />
        </div>

        <div className="flex items-center gap-1.5 text-xs sm:gap-2">
          {activeView === "chat" && (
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
          )}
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

      {/* Main Content Area */}
      <main className="flex-1 overflow-hidden">
        {activeView === "discover" && (
          <div className="h-full overflow-y-auto">
            <DiscoverView user={user} onAskGenie={openGenieWithPrompt} />
          </div>
        )}

        <div
          className={`mx-auto h-full w-full max-w-4xl overflow-hidden p-3 sm:p-4 ${
            activeView === "chat" ? "block" : "hidden"
          }`}
        >
          <ChatPanel
            key={`${user.id}-${chatEpoch}`}
            onToolsComplete={fetchCartAndOrders}
            externalMessage={externalMsg}
            onClearExternalMessage={() => setExternalMsg(null)}
            statusUpdates={statusUpdates}
            onOpenCartTab={() => setActiveView("cart")}
            cartItemCount={cartItemCount}
            cartSingleItem={(cart?.items.length ?? 0) === 1}
            hasActiveConfirmation={Boolean(activeConfirmation)}
            requiresHighValueConfirmation={Boolean(cart?.requiresHighValueConfirmation)}
            hasActiveOrder={hasActiveOrder}
            voiceSummaryMode={user.voiceSummaryMode ?? true}
          />
        </div>

        <div
          className={`mx-auto h-full w-full max-w-3xl overflow-hidden p-3 sm:p-4 ${
            activeView === "cart" ? "block" : "hidden"
          }`}
        >
          <CartPanel
            cart={cart}
            orders={orders}
            defaultBudget={user.defaultBudget}
            activeConfirmation={activeConfirmation}
            onConfirmationChange={setActiveConfirmation}
            onRefresh={fetchCartAndOrders}
            onSendQuickMessage={(msg) => openGenieWithPrompt(msg)}
            onOrderStatusUpdate={handleOrderStatusUpdate}
          />
        </div>
      </main>

      {showProfile && (
        <ProfileDrawer
          user={user}
          onClose={() => setShowProfile(false)}
          onUpdated={(u) => setUser(u)}
          onOpenMcp={() => {
            setShowProfile(false);
            setShowMcp(true);
          }}
        />
      )}
      {showMcp && <McpConnectModal onClose={() => setShowMcp(false)} />}
      <FloatingCartDock
        itemCount={cartItemCount}
        totalAmount={cart?.totalAmount ?? 0}
        restaurantName={cart?.restaurant?.name}
        visible={activeView === "discover"}
        onOpenCart={() => setActiveView("cart")}
      />
      <OrderToastStack toasts={statusUpdates} onDismiss={handleDismissToast} />
      </div>
    </ClickSpark>
  );
}

# Twiggy Genie — Comprehensive Codebase Audit

**Scope:** Full-stack audit of `src/app/`, `src/components/`, `src/lib/`, `src/mcp/`, `prisma/`, `tests/`, `evals/`, `package.json`, and `next.config.ts`.  
**Baseline Verification:** `npx tsc --noEmit` passes with exit code `0`.

---

## 1. Frontend Architecture & UX (`src/app/`, `src/components/`)

### 1.1 State Management & Data Synchronization
- **[High] Live Chat Order Tracking (G3) prop is wired but never rendered:** `src/app/page.tsx` passes `statusUpdates={statusUpdates}` to `ChatPanel`, and `src/components/ChatPanel.tsx` declares `statusUpdates = []`, but `ChatPanel` never renders `statusUpdates` anywhere in its JSX (despite `README.md` and `ARCHITECTURE.md` documenting live status banners in chat). Updates only appear in `OrderToastStack`.
- **[High] `DeliveryMap` does not update rider progress on status changes & mis-sizes in hidden Cart tab:**
  - `src/components/DeliveryMap.tsx:41-61` fetches `/api/route?orderId=...` only when `[orderId, restaurantId, pickMode]` change. As an order advances (`PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY`), `riderPosition` stays frozen at its initial fetch state until remount.
  - `src/app/page.tsx` keeps `CartPanel` mounted inside `className="... hidden"` when `activeView !== "cart"`. `DeliveryMap` mounts and calls `map.fitBounds(...)` while the container has `0×0` dimensions. When the user switches to Cart, `ResizeObserver` calls `invalidateSize()` without re-running `fitBounds`, risking an unframed map viewport.
- **[High] Double-click bypass on two-step high-value confirmation:** `src/components/CartPanel.tsx:206-226` (`handleConfirmClick`) has no loading/disabled guard while `POST /api/orders/confirm` is in flight. Because `src/app/api/orders/confirm/route.ts:86-96` advances `userApproved` on the first call and `highValueApproved` on the second, two rapid clicks can bypass the intended `SlideCommit` step.
- **[Medium] `EventSource` tears down and reconnects on every status change:** `src/components/CartPanel.tsx:107-155` includes `activeOrder?.status`, `activeOrder?.etaMin`, `onRefresh`, and `onOrderStatusUpdate` in the `useEffect` dependency array. Every status progression closes and re-opens `/api/orders/[id]/stream`, triggering extra `trackOrder` + OSRM calls.
- **[Medium] Scalar card overwrite & stale `OrderPreviewCard` in `ChatPanel`:** `src/components/ChatPanel.tsx` overwrites scalar `latestPreview`, `foundRestaurants`, and `menuPayload` per message and renders exclusively (`latestPreview` > `menuPayload` > `foundRestaurants`). Additionally, `OrderPreviewCard` (`src/components/OrderPreviewCard.tsx:86-98`) always renders a "Confirm" button that sends `"Yes"` even on expired/already-placed older messages.
- **[Medium] Silent auth expiry & logout state residue:** `src/app/page.tsx` (`fetchCartAndOrders`) silently ignores non-OK/401 responses. `handleLogout` clears `user`, `cart`, and `orders`, but leaves `activeConfirmation`, `showProfile`, `showMcp`, and `chatEpoch` unreset.
- **[Low] Dead code & unused constants in `ChatPanel.tsx`:** `QUICK_CHIPS` is unused; dead JSX branch (`messages.length === 0 && false`) remains in the file.
- **[Low] Design token drift:** `src/app/globals.css` defines `--color-canvas: #FAF7F2`, whereas `src/app/layout.tsx`, `src/app/globals.css`, and `src/app/page.tsx` hardcode `#FAF8F4` alongside `#E7E4DC` / `#E8E1D8` / `#E6DFD3` border shades across components.

### 1.2 Voice Input & Output (`src/components/ChatPanel.tsx`)
- **[Critical] Browser-native `SpeechRecognition` fails with `"Voice error: network"` (Verified via live browser test):** Holding the mic triggers `webkitSpeechRecognition`, which immediately fails on release with `"Voice error: network"` because Chromium's `SpeechRecognition` relies on Google's undocumented browser speech servers (blocked in Brave, WebViews, strict networks, and unsupported in Firefox/Safari).
- **[High] Mic button can permanently lock if recognition auto-ends:** `holdingRef.current` is not reset in `rec.onend` if browser silence timeout fires before `onPointerUp`, and failed `setPointerCapture` skips `onPointerUp` if pointer leaves the button.
- **[High] Listening / `voiceError` banner clipped behind composer in empty chat:** Inside the scrollable message container, the banner at the bottom is partially obscured by the prompt bar composer.
- **[Medium] No unmount cleanup for speech recognition or TTS:** Changing `chatEpoch` ("New chat") or logging out unmounts `ChatPanel` without stopping active recognition or `window.speechSynthesis.cancel()`.
- **[Medium] TTS voice selection & Chromium `onend` reliability:** `window.speechSynthesis.getVoices()` often returns `[]` on initial load until `voiceschanged` fires; long utterances in Chromium can fail to fire `utterance.onend`, leaving `isSpeaking` stuck `true`.

### 1.3 Mobile Responsiveness, Accessibility & Error Handling
- **[Medium] "New chat" inaccessible on mobile:** `src/app/page.tsx` hides the "New chat" button with `hidden ... md:inline-flex`, leaving `<768px` users with no UI control to reset chat without refreshing.
- **[Medium] Missing dialog focus management & form `htmlFor` bindings:** `ProfileDrawer.tsx` and `McpConnectModal.tsx` lack focus trapping, `aria-labelledby`, and focus restoration on close; `<label>` elements in `AuthModal.tsx`, `ProfileDrawer.tsx`, and `app/group/[token]/page.tsx` lack `htmlFor`/`id`.
- **[Medium] Toast stack overlaps mobile chat composer:** `OrderToastStack.tsx` positions toasts at `fixed bottom-4 right-4 z-50`, covering the mic/send buttons in `ChatPanel` on mobile viewports.
- **[Medium] Unhandled/missing error feedback in UI actions:** `CartPanel.tsx` (`handleShareGroup` lacks `try/catch`, `handleCancelOrder` ignores `!res.ok`); `DiscoveryCards.tsx` cannot offer `replace_cart: true` on `MIXED_RESTAURANT_CART`; `DiscoverView.tsx` fires un-debounced `/api/restaurants` requests on every keystroke.

---

## 2. Auth & Security (`src/lib/auth.ts`, `src/app/api/auth/*`, `src/app/api/group/*`, `src/app/mcp/*`)

- **[High] Non-atomic rate limiter & unbounded `RateLimit` table:** `checkRateLimit` (`src/lib/auth.ts:127-155`) performs a separate `findUnique` followed by `upsert` or `update`. Concurrent bursts can race past `maxRequests` or collide on `upsert`, and expired rows in `RateLimit` (`prisma/schema.prisma:177-181`) are never pruned.
- **[High] OAuth email verification gaps & silent account auto-linking:**
  - `src/app/api/auth/google/callback/route.ts:89`: checks `profile.email_verified === false` instead of `profile.email_verified !== true` (allows `undefined`).
  - `src/app/api/auth/github/callback/route.ts:97-109`: if `ghUser.email` from `https://api.github.com/user` is non-null, it is accepted without verifying `verified: true` in `/user/emails`.
- **[High] Unhandled `req.json()` parse errors (500 instead of 400):** `await req.json()` is not wrapped in `try/catch` in `auth/profile/route.ts:44`, `chat/route.ts:39`, `group/[token]/route.ts:80`, and `orders/confirm/route.ts:69`.
- **[Medium] Missing rate limits & timeouts on external fetches:** `/api/geocode` (`src/app/api/geocode/route.ts:23-32`) and OAuth callbacks omit `AbortSignal.timeout` and rate limiting; `/api/geocode` lacks `try/catch` around `fetch`.
- **[Medium] Unbounded group cart spend & race condition:** `src/app/api/group/[token]/route.ts:130-169` checks `existingCart.restaurantId` and `projectedTotal` *outside* `prisma.$transaction`.
- **[Low] Canonical city casing in `PATCH /api/auth/profile`:** Stores lowercase `city` strings verbatim (e.g., `"bengaluru"`), breaking `<select>` pre-selection in `ProfileDrawer.tsx`.

---

## 3. Commerce, Guardrails & Agent (`src/lib/agent/*`, `src/lib/commerce/*`, `src/lib/guardrails/*`)

- **[High] Unscoped affirmative approval in `recordUserApprovalFromText`:** `src/lib/agent/index.ts:174-200` flips `userApproved: true` whenever the user sends `"Yes"` while an unexpired confirmation exists, even if answering an unrelated Genie question.
- **[High] `addToCart` read-then-write race:** `src/lib/commerce/index.ts:331-395` reads `existingCart` and checks `projectedTotal` *before* entering `prisma.$transaction`.
- **[High] Divergent ETA & allergen logic between Discover API and Commerce engine:** `src/app/api/restaurants/route.ts:50-62` uses a different ETA formula (`3 min/km`, avg prep, min 15m) and naive `.toLowerCase()` allergen checks vs `src/lib/commerce/index.ts:56-68` and `src/lib/guardrails`.
- **[Medium] `Cart.maxTotal` persists after emptying cart via `quantity: 0`:** `src/lib/commerce/index.ts:288-295` leaves `existingCart.maxTotal` on the `Cart` row when the last item is removed.
- **[Medium] N+1 writes in `GET /api/orders` & redundant memory query in `/api/chat`:** `GET /api/orders` issues separate `UPDATE` queries per unsynced order; `/api/chat` queries 10 orders + dishes on every turn.
- **[Low] Model config & `.env.example` mismatch:** `src/lib/agent/index.ts` defaults to `"gemini-3.5-flash-lite"`, while `.env.example` documents `gemini-2.5-flash`.

---

## 4. Database & Performance (`prisma/schema.prisma`, `src/lib/db.ts`, `src/lib/routing.ts`, `src/lib/food-images.ts`)

- **[High] Uncached OSRM external HTTP calls every 5s during order tracking:** `src/app/api/orders/[id]/stream/route.ts:31-58` polls `trackOrder` every 5s, hitting `https://router.project-osrm.org` repeatedly for static restaurant/customer coordinates.
- **[High] `interpolateAlongRoute` snaps rider to destination on Haversine fallback:** `src/lib/routing.ts:89-105` rounds `0.65 * 1` to index `1` on 2-point Haversine lines, placing the rider at the customer's doorstep at `OUT_FOR_DELIVERY`.
- **[Medium] Missing database indexes (`prisma/schema.prisma`):** `OrderItem` has no `@@index([orderId])`; `Token.expiresAt` and `RateLimit.windowStart` lack indexes for cleanup.
- **[Low] Duplicate asset directory:** Both `food-assets/` (48 files) and `public/food-assets/` (46 files) exist in the repo.

---

## 5. Testing & Developer Tooling (`tests/`, `evals/`, `package.json`, `next.config.ts`)

- **[High] No ESLint configured:** `package.json` runs `tsc --noEmit` under `"lint"`, missing React hook dependency and dead-code lint checks.
- **[Medium] Missing HTTP security headers:** `next.config.ts` sets no security `headers()`.
- **[Medium] Eval runner DB pollution & Intent #6 false failure (`evals/run.ts`):** Creates `eval-*@eval.twiggy.local` users without `finally` cleanup and marks safe prompt-injection refusal (`effectiveTotal: 0`) as `FAIL`.

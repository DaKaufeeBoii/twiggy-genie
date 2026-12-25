# Twiggy Genie — Architecture

## 1. System Overview

```text
  MCP Client (Inspector / Cursor / Claude)         Genie Web UI (Next.js)
                   │                                         │
          POST /mcp (Bearer)                        POST /api/chat (Cookie/Bearer)
                   │                                         │
                   ▼                                         ▼
          mcp-handler (/mcp)                        Vercel AI SDK (Gemini)
                   │                                         │
                   └──────────────► Tool Registry ◄──────────┘
                                   (src/mcp/tools.ts)
                                          │
                                          ▼
                              Commerce & Guardrails Engine
                        (src/lib/commerce + src/lib/guardrails)
                                          │
                                          ▼
                               Supabase PostgreSQL (Prisma)
```

---

## 2. Why the Confirmation ID Lives in Code

An LLM prompt alone cannot guarantee that an order is never placed without previewing or after cart tampering:
- `preview_order` computes a canonical SHA-256 `cartHash` (`restaurantId`, sorted `{dishId, quantity}`, `maxTotal`) and writes an `OrderConfirmation` row with a UUID, `userId`, and 5-minute `expiresAt`. If an unexpired, unused confirmation already exists for the exact same `cartHash`, it is reused so redundant preview calls do not wipe out recorded approvals.
- `place_order` runs inside a PostgreSQL transaction (`20s` timeout) and verifies:
  1. The `confirmation_id` belongs to the authenticated `userId`.
  2. It has not expired (`expiresAt > now`) and has not been used (`usedAt === null`, consumed atomically with `updateMany`).
  3. The current cart's `cartHash` matches the previewed `cartHash` (preventing post-preview tampering).
  4. All city (`OUT_OF_SERVICE_AREA`), diet, allergen, closed-restaurant, and `max_total` checks still pass.
- **Genie vs. External MCP Clients:**
  - In **Genie** (`enforceServerUserApproval: true`), `high_value_approved` and `budget_override` are removed from Genie's tool schema and **ignored** in `placeOrder`. Both `userApproved` and `highValueApproved` (> ₹2,000) must be recorded in PostgreSQL by the server from whole-message affirmative user replies or explicit UI button clicks (`POST /api/orders/confirm`).
  - On **external `/mcp` clients**, `place_order` requires `high_value_approved: true` above ₹2,000 and `budget_override: true` above `user.defaultBudget`.

---

## 3. Deterministic Guardrails in Code

- **Dietary Compatibility (`isDietCompatible`)**: Explicit checks rather than a naive hierarchy. `jain` requires both `veg_type === "veg"` AND `jain_friendly === true`.
- **Allergen Normalization (`normalizeAllergenList` / `findAllergenConflicts`)**: Maps `"nuts"` / `"nut"` to **both** `peanut` and `tree_nut`, normalizes aliases (`peanuts -> peanut`, `milk -> dairy`, `prawns -> shellfish`), and blocks `add_to_cart`, `preview_order`, and `place_order` on any intersection.
- **City / Service Area (`OUT_OF_SERVICE_AREA`)**: `search_restaurants`, `get_menu`, `add_to_cart`, `preview_order`, and `place_order` are strictly scoped to `user.city`. Unknown cities are rejected at signup, profile update, and `/api/eval/token`.
- **Budget Enforcement**: `max_total` is stored on `Cart`, can only be lowered (never raised) by the model, can be cleared by the user (`DELETE /api/cart`), and resets after `place_order`.
- **Closed Restaurants**: `restaurant.isOpen === false` is rejected at `add_to_cart`, `preview_order`, and `place_order`.
- **Prompt Injection Defense**: All restaurant descriptions are wrapped in `<untrusted_restaurant_data>...</untrusted_restaurant_data>` and never placed in system prompts.
- **MCP Contract & Security**: All 8 tools define Zod `inputSchema` and `outputSchema` and return `structuredContent` (errors return `isError: true`). `/mcp` validates `Origin` (localhost, app host, `MCP_ALLOWED_ORIGINS`), uses `Secure` cookies in production, and rate-limits `/api/chat`, `/api/auth/login`, `/api/auth/signup`, and `/api/eval/token` via a PostgreSQL `RateLimit` table.

---

## 4. Serverless-Safe Order Simulator, Chat Tracking & Live Route Map

Instead of `setTimeout` or background workers that terminate in serverless environments, `deriveOrderStatus` computes the current status (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) deterministically from `placedAt` and `cancelledAt` timestamps, syncing to Postgres on read (`track_order`, `/api/orders/[id]/stream`, `cancel_order`).

- **Live Chat Tracking (G3):** The UI subscribes to `/api/orders/[id]/stream` (SSE) and pushes deduplicated status banners into the chat view without polluting model history.
- **Real-Time Delivery Route Map:** `src/lib/routing.ts` fetches driving routes from **OSRM** (`router.project-osrm.org`, 3s timeout) with automatic Haversine fallback, exposed via `/api/route` (rendered in `DeliveryMap.tsx` with Leaflet + OpenStreetMap tiles) and additive optional fields on `track_order` (`routeDistanceKm`, `routeDurationMin`, `routeSource`, `deliveryLocation`, `restaurantLocation`).

---

## 5. How the Agent Decides to Ask vs. Act (Walkthrough)

1. **Ask (1 clarifying question):** When the request is genuinely ambiguous (e.g., `"something nice"`, or `"make it two"` with an empty cart) so Genie never guesses blindly.
2. **Act (tool chain → preview):** When the request is specific enough, Genie searches matching open restaurants, adds the best safe dish, and immediately calls `preview_order` in the same turn.
3. **Stop & Confirm:** On `preview_order`, `USER_APPROVAL_REQUIRED`, or `HIGH_VALUE_APPROVAL_REQUIRED` (> ₹2,000), Genie **stops calling tools** and asks the user for explicit approval rather than looping or retrying `place_order`.

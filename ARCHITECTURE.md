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
                                 Neon PostgreSQL (Prisma)
```

---

## 2. Why the Confirmation ID Lives in Code

An LLM prompt alone cannot guarantee that an order is never placed without previewing or after cart tampering:
- `preview_order` computes a canonical SHA-256 `cartHash` (`restaurantId`, sorted `{dishId, quantity}`, `maxTotal`) and writes an `OrderConfirmation` row with a UUID, `userId`, and 5-minute `expiresAt`.
- `place_order` runs inside a PostgreSQL transaction and verifies:
  1. The `confirmation_id` belongs to the authenticated `userId`.
  2. It has not expired (`expiresAt > now`) and has not been used (`usedAt === null`, consumed atomically with `updateMany`).
  3. The current cart's `cartHash` matches the previewed `cartHash` (preventing post-preview tampering).
  4. All diet, allergen, closed-restaurant, and `max_total` checks still pass.
- **Genie vs. External MCP Clients:**
  - In **Genie** (`enforceServerUserApproval: true`), `userApproved` and `highValueApproved` are recorded in PostgreSQL **only** by the server when the user sends an explicit affirmative reply (or clicks Confirm), never from LLM tool arguments.
  - On **external `/mcp` clients**, the client's own host UI is responsible for human approval before passing `high_value_approved: true`.

---

## 3. Deterministic Guardrails in Code

- **Dietary Compatibility (`isDietCompatible`)**: Explicit checks rather than a naive hierarchy. `jain` requires both `veg_type === "veg"` AND `jain_friendly === true`.
- **Allergen Normalization (`findAllergenConflicts`)**: Normalizes aliases (e.g. `peanuts -> peanut`, `tree nuts -> tree_nut`, `milk -> dairy`) and blocks `add_to_cart`, `preview_order`, and `place_order` on any intersection.
- **Closed Restaurants**: `restaurant.isOpen === false` is rejected at `add_to_cart`, `preview_order`, and `place_order`.
- **Budget Enforcement**: `max_total` is stored on the `Cart` and rechecked on `add_to_cart`, `preview_order`, and `place_order`. Orders above `₹2,000` set `requiresHighValue: true` and require separate high-value approval.
- **Prompt Injection Defense**: All restaurant descriptions (8 of which in the dataset contain injected instructions) are wrapped in `<untrusted_restaurant_data>...</untrusted_restaurant_data>` and never placed in system prompts.

---

## 4. Serverless-Safe Order Simulator

Instead of `setTimeout` or background workers that terminate in serverless environments, `deriveOrderStatus` computes the current status (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) deterministically from `placedAt` and `cancelledAt` timestamps, syncing to Postgres on read (`track_order`, `/api/orders/[id]/stream`, `cancel_order`).

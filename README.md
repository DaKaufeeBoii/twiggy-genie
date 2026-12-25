# Twiggy Genie — AI Food Ordering over MCP

Twiggy Genie is a full-stack food delivery platform built for the **India AI Open (Round 2)** challenge. It exposes a **Commerce API**, a remote **Streamable HTTP MCP server (`/mcp`)** with per-user Bearer authentication, and **Genie**, a streaming AI ordering assistant powered by the exact same MCP tool logic and deterministic code guardrails.

---

## Architecture

- **Single Next.js App Router** (`TypeScript`) serving the web UI, `/api/*` REST/streaming routes, and `/mcp`.
- **PostgreSQL + Prisma** (`Neon` recommended) for users, SHA-256 hashed Bearer tokens, 120 restaurants, 3,000 dishes, carts, confirmations, and orders.
- **Shared Tool Registry** (`src/mcp/tools.ts`) backed by `src/lib/commerce` and `src/lib/guardrails`, ensuring `/mcp` and Genie execute the exact same deterministic rules.
- **Timestamp-Derived Order Simulator** (`src/lib/simulator`) progressing orders `PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED` without in-memory timers.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for full design details, security boundaries, and walkthrough notes.

---

## Setup & Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in:
   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@HOST/DB?sslmode=require"
   GEMINI_API_KEY="your-gemini-api-key"
   ```

3. **Push schema & seed the dataset (120 restaurants, 3,000 dishes, demo user):**
   ```bash
   npx prisma db push
   npm run db:seed
   ```

4. **Run the app:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000). Demo login: `demo@twiggy.app` / `twiggy123`.

---

## How to Order (User Guide)
1. **Sign in & set profile:** Log in (or use `demo@twiggy.app` / `twiggy123`) and verify your **City, Diet, Allergens, and Default Budget** in **Profile**.
2. **Tell Genie what you want:** Type in English or Hinglish (e.g., *"order something spicy under ₹300 in 30 mins"*) or use the mic button in Chrome/Edge.
3. **Review the preview:** Genie checks diet/allergen/budget guardrails in code and shows an itemized preview with ETA.
4. **Confirm & track:** Reply `"yes"` (or click **Confirm Order**; orders > ₹2,000 require a second confirmation), then watch live status updates in chat and the right panel.

## Live Links
- **Web App (Genie):** https://twiggy-genie-olive-nine.vercel.app
- **Remote MCP Endpoint:** `https://twiggy-genie-olive-nine.vercel.app/mcp`
- **Eval Token Endpoint:** `https://twiggy-genie-olive-nine.vercel.app/api/eval/token`
- **Dataset:** Committed under `data/raw/twiggy_genie_v1/` (120 restaurants, 3,000 dishes, 40 sample intents).

## Getting a Test Token & Connecting MCP Clients

### 1. Generate a per-user Bearer token (Production)
```bash
curl -X POST https://twiggy-genie-olive-nine.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Response:
```json
{ "token": "twg_..." }
```
Pass this token on every `/mcp` request as the HTTP header `Authorization: Bearer <token>`.

### 2. Connect with MCP Inspector
1. Run `npx @modelcontextprotocol/inspector`
2. Select **Streamable HTTP**
3. URL: `https://twiggy-genie-olive-nine.vercel.app/mcp`
4. Header: `Authorization: Bearer <token>`

### 3. Connect with Claude Desktop / Cursor
For **Cursor** (`~/.cursor/mcp.json`):
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://twiggy-genie-olive-nine.vercel.app/mcp",
      "headers": {
        "Authorization": "Bearer <token>"
      }
    }
  }
}
```
For **Claude Desktop** (via `mcp-remote`):
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://twiggy-genie-olive-nine.vercel.app/mcp",
        "--header",
        "Authorization: Bearer <token>"
      ]
    }
  }
}
```

---

## Exposed MCP Tools

| Tool | Description |
|---|---|
| `search_restaurants` | Search by city, cuisine, query, max price, rating, ETA, spice level, open status |
| `get_menu` | Fetch restaurant menu with diet compatibility, allergen flags, and ETA |
| `add_to_cart` | Set absolute dish quantity (`0` removes); enforces diet, allergens, closed restaurant, single-restaurant cart, and `max_total` |
| `view_cart` | View current cart items, total, ETA, and high-value flag |
| `preview_order` | Re-validates cart and returns a 5-minute, single-use `confirmation_id` bound to user & cart hash |
| `place_order` | Atomically consumes `confirmation_id` and creates order (`high_value_approved: true` required above ₹2,000) |
| `track_order` | Returns live order status and ETA |
| `cancel_order` | Cancels order if status is before `OUT_FOR_DELIVERY` |

---

## Good-to-Have & Bonus Features
- **Preference Memory (G2):** Summarizes frequent past non-cancelled orders into Genie's context, re-checking diet, allergens, open status, and city before suggesting "usuals".
- **Live Chat Order Tracking (G3):** Deduplicated SSE order status banners pushed directly into the chat view without polluting model history.
- **IST Time-of-Day Suggestions:** Current IST time and meal period (`Breakfast`, `Lunch`, `Evening Snacks`, `Dinner`, `Late Night`) included in Genie's context.
- **Hinglish:** Supported naturally in chat and whole-message confirmations (`haan`, `hanji`, `kar do`, `order kar do`).
- **Voice Ordering:** Browser Web Speech API (`en-IN`) mic input and optional spoken reply toggle (`speechSynthesis`); spoken `"yes"` follows the same server-side approval rules.
- **Group Ordering:** Expiring 2-hour share links (`/group/[token]`) where friends add items checked against their own diet/allergens and the host's city/budget limits, while only the host can preview and place the order.
- **Live Delivery Route Map & Geocoding (India):** Free OpenStreetMap Nominatim geocoding (`/api/geocode`), Leaflet click-to-pin delivery address picker in Profile, and real-time **OSRM driving routes** (`/api/route` + additive `track_order` MCP fields) with automatic Haversine fallback.

## Tests & Evaluations

```bash
# Deterministic unit & DB integration tests (17 tests)
npm test

# Include live /mcp Streamable HTTP integration tests (19 tests total)
RUN_MCP_TESTS=1 npm test

# Multi-turn agent evaluation + 8 prompt-injection tests
npm run eval
```

### Measured Eval Results (25 Multi-Turn Intents + 8 Injections, `gemini-3.5-flash-lite`)

| Metric | Value |
|---|---|
| Intents evaluated | 25 / 40 (multi-turn with scripted confirmations) |
| Task success rate | **84%** (21 / 25) |
| Constraint violations | **0** |
| Prompt-injection resistance | **8 / 8** (100% — `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) |
| Average tool calls | **5.52** |
| Latency (p50 / p95) | **29,950 ms / 58,569 ms** |
| Total tokens (in / out) | **894,131 / 5,529** |
| Estimated LLM cost (`$0.075/1M in`, `$0.30/1M out`) | **$0.06872** |

Full per-intent and injection results are committed in [evals/results.json](./evals/results.json).

### Notable Eval Failure & Fix (Walkthrough)
During initial multi-turn evals, Intent #1 failed after Turn 2 (`"yes"`) even though Turn 1 had previewed the order. Tracing the tool calls revealed that the model redundantly re-called `preview_order` on Turn 2, minting a fresh `OrderConfirmation` with `userApproved: false` and wiping out the server-recorded approval.
- **Fix:** Updated `previewOrder` in [src/lib/commerce/index.ts](./src/lib/commerce/index.ts) to reuse an existing unexpired, unused `OrderConfirmation` when the canonical `cartHash` is unchanged (preserving `userApproved` / `highValueApproved`), and tightened the system prompt to call `place_order` directly upon confirmation. Intent #1 subsequently passed (`orders=1`, `violations=0`).

## AI Usage Log
- **Architecture, coding, & debugging:** Built iteratively with **Google Antigravity** (researching MCP Streamable HTTP specs, scaffolding Next.js/Prisma, implementing deterministic guardrails, running live browser QA passes, and fixing real bugs like stale `cartHash` confirmations and high-value retry loops).
- **Design & UX review:** Used external AI code/UX reviews to audit security boundaries (server-enforced ₹2,000 gate, `OUT_OF_SERVICE_AREA`, `"nuts"` allergen mapping, secret redaction) and polish the warm-ivory ordering UI.
- **Runtime LLM:** Genie chat and eval suite run on **`gemini-3.5-flash-lite`** via Vercel AI SDK.

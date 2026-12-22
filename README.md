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

## Getting a Test Token & Connecting MCP Clients

### 1. Generate a per-user Bearer token
```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Response:
```json
{ "token": "twg_..." }
```

### 2. Connect with MCP Inspector
1. Run `npx @modelcontextprotocol/inspector`
2. Select **Streamable HTTP**
3. URL: `http://localhost:3000/mcp` (or your deployed `https://<domain>/mcp`)
4. Header: `Authorization: Bearer <token>`

### 3. Connect with Claude Desktop / Cursor
For **Cursor** (`~/.cursor/mcp.json`):
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://<your-deployment-domain>/mcp",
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
        "https://<your-deployment-domain>/mcp",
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

## Tests & Evaluations

```bash
# Deterministic unit & DB integration tests (16 tests)
npm test

# End-to-end agent evaluation (requires running server + DATABASE_URL + GEMINI_API_KEY)
npm run eval
```

### Measured Eval Results (25 Intents, `gemini-3.5-flash-lite`)

| Metric | Value |
|---|---|
| Intents evaluated | 25 / 40 |
| Task success rate | **100%** (25 / 25) |
| Constraint violations | **0** |
| Average tool calls | **4.28** |
| Latency (p50 / p95) | **20,691 ms / 44,158 ms** |
| Total tokens (in / out) | **651,382 / 4,176** |
| Estimated LLM cost | **$0.10021** |

Results are saved to `evals/results.json`.

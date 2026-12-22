import { describe, expect, it } from "vitest";

const baseUrl = process.env.MCP_TEST_BASE_URL || "http://localhost:3000";
const runLiveMcp = process.env.RUN_MCP_TESTS === "1";

async function parseSseOrJson(res: Response) {
  const ct = res.headers.get("content-type") || "";
  const text = await res.text();
  if (ct.includes("application/json")) {
    return JSON.parse(text);
  }
  const dataLines = text
    .split("\n")
    .filter((l) => l.startsWith("data: "))
    .map((l) => l.slice(6).trim())
    .filter(Boolean);
  return JSON.parse(dataLines[dataLines.length - 1] || "{}");
}

async function mcpCall(token: string, id: number, method: string, params: Record<string, unknown>) {
  const res = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${token}`,
      "MCP-Protocol-Version": "2025-11-25",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  return { status: res.status, body: await parseSseOrJson(res) };
}

describe.skipIf(!runLiveMcp)("Live /mcp Streamable HTTP & /api/eval/token", () => {
  it("rejects unauthenticated requests, bad origins, and unsupported cities", async () => {
    const unauth = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });
    expect(unauth.status).toBe(401);

    const badOrigin = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Origin: "https://evil.example.com",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });
    expect(badOrigin.status).toBe(403);

    const badCity = await fetch(`${baseUrl}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ diet: "veg", allergens: [], city: "Atlantis", budget: 500 }),
    });
    expect(badCity.status).toBe(400);
  }, 30_000);

  it("exposes all 8 tools with outputSchema and completes full order flow with user isolation", async () => {
    const tA = await fetch(`${baseUrl}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 1000 }),
    });
    expect(tA.status).toBe(201);
    const { token: tokenA } = (await tA.json()) as { token: string };

    const tB = await fetch(`${baseUrl}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 }),
    });
    const { token: tokenB } = (await tB.json()) as { token: string };

    const list = await mcpCall(tokenA, 1, "tools/list", {});
    expect(list.status).toBe(200);
    const tools = list.body.result.tools as Array<{ name: string; outputSchema?: unknown }>;
    expect(tools.length).toBe(8);
    for (const t of tools) {
      expect(t.outputSchema).toBeTruthy();
    }

    const search = await mcpCall(tokenA, 2, "tools/call", {
      name: "search_restaurants",
      arguments: { open_only: true, limit: 5 },
    });
    expect(search.body.result.structuredContent.restaurants.length).toBeGreaterThan(0);
    const restId = search.body.result.structuredContent.restaurants[0].id as string;

    const menu = await mcpCall(tokenA, 3, "tools/call", {
      name: "get_menu",
      arguments: { restaurant_id: restId, safe_only: true },
    });
    const safeDishId = menu.body.result.structuredContent.dishes[0].id as string;

    const add = await mcpCall(tokenA, 4, "tools/call", {
      name: "add_to_cart",
      arguments: { dish_id: safeDishId, quantity: 1 },
    });
    expect(add.body.result.structuredContent.items.length).toBe(1);

    const preview = await mcpCall(tokenA, 5, "tools/call", {
      name: "preview_order",
      arguments: {},
    });
    const confId = preview.body.result.structuredContent.confirmationId as string;
    expect(confId).toBeTruthy();

    // User B cannot use User A's confirmation
    const steal = await mcpCall(tokenB, 6, "tools/call", {
      name: "place_order",
      arguments: { confirmation_id: confId },
    });
    expect(steal.body.result.isError).toBe(true);

    // User A places order
    const placed = await mcpCall(tokenA, 7, "tools/call", {
      name: "place_order",
      arguments: { confirmation_id: confId },
    });
    const orderId = placed.body.result.structuredContent.orderId as string;
    expect(placed.body.result.structuredContent.status).toBe("PLACED");

    // Track & cancel
    const tracked = await mcpCall(tokenA, 8, "tools/call", {
      name: "track_order",
      arguments: { order_id: orderId },
    });
    expect(tracked.body.result.structuredContent.orderId).toBe(orderId);

    const cancelled = await mcpCall(tokenA, 9, "tools/call", {
      name: "cancel_order",
      arguments: { order_id: orderId },
    });
    expect(cancelled.body.result.structuredContent.status).toBe("CANCELLED");
  }, 60_000);
});

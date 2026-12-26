import { describe, expect, it } from "vitest";
import { computeCartHash } from "@/lib/guardrails";
import { OAUTH_PASSWORD_SENTINEL, verifyPassword } from "@/lib/auth";
import { POST as evalTokenPost } from "@/app/api/eval/token/route";
import { POST as mcpPost } from "@/app/mcp/route";
import { GET as ordersGet } from "@/app/api/orders/route";
import { GET as chatsGet } from "@/app/api/chats/route";

describe("Security & Anti-Tamper Regression Suite", () => {
  it("blocks /api/eval/token when EVAL_SECRET is missing or mismatched", async () => {
    const req = new Request("http://localhost:3000/api/eval/token", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-eval-secret": "wrong-secret" },
      body: JSON.stringify({ diet: "veg", city: "Bengaluru", budget: 500 }),
    });
    const res = await evalTokenPost(req);
    expect([403, 404]).toContain(res.status);
  });

  it("rejects password login against OAuth sentinel passwordHash", async () => {
    const ok = await verifyPassword("any-password", OAUTH_PASSWORD_SENTINEL);
    expect(ok).toBe(false);
    const emptyOk = await verifyPassword("any-password", "");
    expect(emptyOk).toBe(false);
  });

  it("rejects unauthenticated /mcp requests with 401 WWW-Authenticate", async () => {
    const req = new Request("http://localhost:3000/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    const res = await mcpPost(req);
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain("Bearer");
  });

  it("rejects cross-origin browser requests to /mcp with 403", async () => {
    const req = new Request("http://localhost:3000/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil-attacker.example",
        Host: "localhost:3000",
      },
      body: JSON.stringify({}),
    });
    const res = await mcpPost(req);
    expect(res.status).toBe(403);
  });

  it("rejects unauthenticated /api/orders and /api/chats with 401", async () => {
    const ordersRes = await ordersGet(new Request("http://localhost:3000/api/orders"));
    expect(ordersRes.status).toBe(401);

    const chatsRes = await chatsGet(new Request("http://localhost:3000/api/chats"));
    expect(chatsRes.status).toBe(401);
  });

  it("detects price and city tampering via computeCartHash", () => {
    const h1 = computeCartHash(
      "rest-1",
      [{ dishId: "dish-a", quantity: 2 }],
      1000,
      { totalAmount: 600, city: "Bengaluru" },
    );
    const hTamperedTotal = computeCartHash(
      "rest-1",
      [{ dishId: "dish-a", quantity: 2 }],
      1000,
      { totalAmount: 650, city: "Bengaluru" },
    );
    const hTamperedCity = computeCartHash(
      "rest-1",
      [{ dishId: "dish-a", quantity: 2 }],
      1000,
      { totalAmount: 600, city: "Mumbai" },
    );
    expect(h1).not.toBe(hTamperedTotal);
    expect(h1).not.toBe(hTamperedCity);
  });
});

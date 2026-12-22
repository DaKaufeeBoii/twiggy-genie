import type { User } from "@prisma/client";
import { createMcpHandler } from "mcp-handler";
import type { McpServer } from "@modelcontextprotocol/server";
import {
  addToCartInputSchema,
  cancelOrderInputSchema,
  cancelOrderOutputSchema,
  cartOutputSchema,
  getMenuInputSchema,
  getMenuOutputSchema,
  placeOrderInputSchema,
  placeOrderOutputSchema,
  previewOrderInputSchema,
  previewOrderOutputSchema,
  searchRestaurantsInputSchema,
  searchRestaurantsOutputSchema,
  trackOrderInputSchema,
  trackOrderOutputSchema,
  viewCartInputSchema,
} from "./schemas";
import { toolExecutors, type ToolResult } from "./tools";

function toMcpToolResult<T extends Record<string, unknown>>(
  result: ToolResult<T>,
  wrap?: (data: T) => Record<string, unknown>,
) {
  if (result.ok) {
    const structured = wrap ? wrap(result.data) : result.data;
    return {
      content: [{ type: "text" as const, text: JSON.stringify(structured, null, 2) }],
      structuredContent: structured,
    };
  }
  return {
    isError: true,
    content: [{ type: "text" as const, text: JSON.stringify(result.error, null, 2) }],
  };
}

export function registerTwiggyTools(server: McpServer, user: User) {
  const ctx = { user, enforceServerUserApproval: false };

  server.registerTool(
    "search_restaurants",
    {
      description:
        "Search restaurants by city, cuisine, dish/keyword, max price, min rating, max ETA, spice level, and open status. Results are filtered for the user's diet and allergens.",
      inputSchema: searchRestaurantsInputSchema,
      outputSchema: searchRestaurantsOutputSchema,
    },
    async (args) => {
      const res = await toolExecutors.search_restaurants(ctx, args);
      if (!res.ok) {
        return { isError: true, content: [{ type: "text" as const, text: JSON.stringify(res.error, null, 2) }] };
      }
      const structured = { restaurants: res.data };
      return {
        content: [{ type: "text" as const, text: JSON.stringify(structured, null, 2) }],
        structuredContent: structured,
      };
    },
  );

  server.registerTool(
    "get_menu",
    {
      description:
        "Get a restaurant's menu with dish prices, spice levels, allergens, diet compatibility, and delivery ETA.",
      inputSchema: getMenuInputSchema,
      outputSchema: getMenuOutputSchema,
    },
    async (args) => toMcpToolResult(await toolExecutors.get_menu(ctx, args)),
  );

  server.registerTool(
    "add_to_cart",
    {
      description:
        "Set a dish's absolute quantity in the user's cart (0 removes it). Enforces diet, allergen, closed-restaurant, single-restaurant, and optional max_total guardrails.",
      inputSchema: addToCartInputSchema,
      outputSchema: cartOutputSchema,
    },
    async (args) => toMcpToolResult(await toolExecutors.add_to_cart(ctx, args)),
  );

  server.registerTool(
    "view_cart",
    {
      description: "View the authenticated user's current cart, total, and estimated ETA.",
      inputSchema: viewCartInputSchema,
      outputSchema: cartOutputSchema,
    },
    async (args) => toMcpToolResult(await toolExecutors.view_cart(ctx, args)),
  );

  server.registerTool(
    "preview_order",
    {
      description:
        "Validate cart and generate a single-use, 5-minute confirmation_id bound to the user and cart hash. Flags orders over ₹2,000.",
      inputSchema: previewOrderInputSchema,
      outputSchema: previewOrderOutputSchema,
    },
    async (args) => toMcpToolResult(await toolExecutors.preview_order(ctx, args)),
  );

  server.registerTool(
    "place_order",
    {
      description:
        "Place an order using a valid, unexpired confirmation_id from preview_order. Orders over ₹2,000 require high_value_approved: true.",
      inputSchema: placeOrderInputSchema,
      outputSchema: placeOrderOutputSchema,
    },
    async (args) => toMcpToolResult(await toolExecutors.place_order(ctx, args)),
  );

  server.registerTool(
    "track_order",
    {
      description:
        "Track an order's live status (PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED) and ETA.",
      inputSchema: trackOrderInputSchema,
      outputSchema: trackOrderOutputSchema,
    },
    async (args) => toMcpToolResult(await toolExecutors.track_order(ctx, args)),
  );

  server.registerTool(
    "cancel_order",
    {
      description: "Cancel an order if it has not yet reached OUT_FOR_DELIVERY.",
      inputSchema: cancelOrderInputSchema,
      outputSchema: cancelOrderOutputSchema,
    },
    async (args) => toMcpToolResult(await toolExecutors.cancel_order(ctx, args)),
  );
}

export function createTwiggyMcpHandler(user: User) {
  return createMcpHandler(
    (server) => {
      registerTwiggyTools(server, user);
    },
    {
      serverInfo: {
        name: "twiggy-genie-mcp",
        version: "1.0.0",
      },
      telemetry: false,
    },
  );
}

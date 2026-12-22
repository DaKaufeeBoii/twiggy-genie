import type { User } from "@prisma/client";
import {
  CommerceError,
  addToCart,
  cancelOrder,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  viewCart,
} from "@/lib/commerce";
import {
  addToCartInputSchema,
  cancelOrderInputSchema,
  getMenuInputSchema,
  placeOrderInputSchema,
  previewOrderInputSchema,
  searchRestaurantsInputSchema,
  trackOrderInputSchema,
  viewCartInputSchema,
} from "./schemas";
import type { z } from "zod";

export interface ToolContext {
  user: User;
  /** True only when invoked from Genie agent, where server-side user approval is enforced */
  enforceServerUserApproval?: boolean;
}

export type ToolResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string; details?: Record<string, unknown> } };

async function runTool<T>(fn: () => Promise<T>): Promise<ToolResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (err) {
    if (err instanceof CommerceError) {
      return {
        ok: false,
        error: { code: err.code, message: err.message, details: err.details },
      };
    }
    const message = err instanceof Error ? err.message : "Unexpected internal error";
    return { ok: false, error: { code: "INTERNAL_ERROR", message } };
  }
}

export const toolExecutors = {
  search_restaurants: (ctx: ToolContext, args: z.infer<typeof searchRestaurantsInputSchema>) =>
    runTool(() =>
      searchRestaurants(ctx.user, {
        city: args.city,
        cuisine: args.cuisine,
        query: args.query,
        maxPrice: args.max_price,
        minRating: args.min_rating,
        maxEtaMin: args.max_eta_minutes,
        minSpiceLevel: args.min_spice_level,
        maxSpiceLevel: args.max_spice_level,
        openOnly: args.open_only,
        limit: args.limit,
      }),
    ),

  get_menu: (ctx: ToolContext, args: z.infer<typeof getMenuInputSchema>) =>
    runTool(() =>
      getMenu(ctx.user, {
        restaurantId: args.restaurant_id,
        safeOnly: args.safe_only,
        maxPrice: args.max_price,
        minSpiceLevel: args.min_spice_level,
        maxSpiceLevel: args.max_spice_level,
        query: args.query,
      }),
    ),

  add_to_cart: (ctx: ToolContext, args: z.infer<typeof addToCartInputSchema>) =>
    runTool(() =>
      addToCart(ctx.user, {
        dishId: args.dish_id,
        quantity: args.quantity,
        replaceCart: args.replace_cart,
        maxTotal: args.max_total,
      }),
    ),

  view_cart: (ctx: ToolContext, _args: z.infer<typeof viewCartInputSchema>) =>
    runTool(() => viewCart(ctx.user)),

  preview_order: (ctx: ToolContext, args: z.infer<typeof previewOrderInputSchema>) =>
    runTool(() => previewOrder(ctx.user, { maxTotal: args.max_total })),

  place_order: (ctx: ToolContext, args: z.infer<typeof placeOrderInputSchema>) =>
    runTool(() =>
      placeOrder(ctx.user, {
        confirmationId: args.confirmation_id,
        highValueApproved: ctx.enforceServerUserApproval ? undefined : args.high_value_approved,
        budgetOverride: ctx.enforceServerUserApproval ? undefined : args.budget_override,
        requireServerUserApproval: ctx.enforceServerUserApproval ?? false,
      }),
    ),

  track_order: (ctx: ToolContext, args: z.infer<typeof trackOrderInputSchema>) =>
    runTool(() => trackOrder(ctx.user, args.order_id)),

  cancel_order: (ctx: ToolContext, args: z.infer<typeof cancelOrderInputSchema>) =>
    runTool(() => cancelOrder(ctx.user, args.order_id)),
};

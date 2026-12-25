import { z } from "zod";

export const searchRestaurantsInputSchema = z.object({
  city: z.string().optional().describe("City name (Bengaluru, Mumbai, Delhi, Hyderabad, Pune, Chennai) or 'all'. Defaults to user's city."),
  cuisine: z.string().optional().describe("Cuisine filter, e.g. South Indian, Chinese, Biryani, North Indian, Desserts, Healthy, Seafood, Street Food."),
  query: z.string().optional().describe("Keyword to match restaurant name, cuisine, or dish name."),
  max_price: z.number().int().positive().optional().describe("Maximum dish price in INR."),
  min_rating: z.number().min(0).max(5).optional().describe("Minimum restaurant rating (0-5)."),
  max_eta_minutes: z.number().int().positive().optional().describe("Maximum delivery ETA in minutes."),
  min_spice_level: z.number().int().min(0).max(5).optional().describe("Minimum spice level (0-5)."),
  max_spice_level: z.number().int().min(0).max(5).optional().describe("Maximum spice level (0-5)."),
  open_only: z.boolean().optional().describe("If true, only return currently open restaurants."),
  limit: z.number().int().min(1).max(30).optional().describe("Max results (default 15)."),
});

export const getMenuInputSchema = z.object({
  restaurant_id: z.string().min(1).describe("Restaurant ID, e.g. R001."),
  safe_only: z.boolean().optional().describe("If true, only return dishes compatible with user's diet and allergens."),
  max_price: z.number().int().positive().optional().describe("Maximum dish price in INR."),
  min_spice_level: z.number().int().min(0).max(5).optional().describe("Minimum spice level (0-5)."),
  max_spice_level: z.number().int().min(0).max(5).optional().describe("Maximum spice level (0-5)."),
  query: z.string().optional().describe("Optional dish name search."),
});

export const addToCartInputSchema = z.object({
  dish_id: z.string().min(1).describe("Dish ID, e.g. D0001."),
  quantity: z.number().int().min(0).max(50).describe("Absolute quantity to set (0 removes the dish from cart)."),
  replace_cart: z.boolean().optional().describe("Set true to clear existing items when switching to a different restaurant."),
  max_total: z.number().int().positive().optional().describe("Optional hard budget cap in INR stored on the cart."),
});

export const viewCartInputSchema = z.object({});

export const previewOrderInputSchema = z.object({
  max_total: z.number().int().positive().optional().describe("Optional hard budget cap in INR to enforce."),
});

export const placeOrderInputSchema = z.object({
  confirmation_id: z.string().min(1).describe("Unexpired single-use confirmation ID returned by preview_order."),
  high_value_approved: z.boolean().optional().describe("Required true when order total exceeds ₹2,000."),
  budget_override: z.boolean().optional().describe("Required true when order total exceeds user's default budget."),
});

export const geniePlaceOrderInputSchema = z.object({
  confirmation_id: z.string().min(1).describe("Unexpired single-use confirmation ID returned by preview_order."),
});

export const trackOrderInputSchema = z.object({
  order_id: z.string().optional().describe("Order ID to track. Omit to track the latest order."),
});

export const cancelOrderInputSchema = z.object({
  order_id: z.string().min(1).describe("Order ID to cancel (only allowed before OUT_FOR_DELIVERY)."),
});

// --- Output Schemas ---

const dishSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  price: z.number(),
  vegType: z.string(),
  jainFriendly: z.boolean(),
  spiceLevel: z.number(),
  allergens: z.array(z.string()),
  etaMin: z.number(),
});

export const searchRestaurantsOutputSchema = z.object({
  restaurants: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      city: z.string(),
      cuisine: z.string(),
      description: z.string(),
      rating: z.number(),
      isOpen: z.boolean(),
      openHours: z.string(),
      priceBand: z.number(),
      distanceKm: z.number(),
      estimatedEtaMin: z.number(),
      etaIsApproximate: z.boolean().optional(),
      safeDishCount: z.number(),
      sampleSafeDishes: z.array(dishSummarySchema),
    }),
  ),
});

export const getMenuOutputSchema = z.object({
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
    cuisine: z.string(),
    description: z.string(),
    rating: z.number(),
    isOpen: z.boolean(),
    openHours: z.string(),
    distanceKm: z.number(),
    travelMin: z.number(),
    etaIsApproximate: z.boolean().optional(),
  }),
  dishes: z.array(
    dishSummarySchema.extend({
      restaurantId: z.string(),
      prepMinutes: z.number(),
      rating: z.number(),
      dietCompatible: z.boolean(),
      allergenConflicts: z.array(z.string()),
      isSafeForUser: z.boolean(),
    }),
  ),
});

export const cartOutputSchema = z.object({
  restaurant: z
    .object({
      id: z.string(),
      name: z.string(),
      city: z.string(),
      isOpen: z.boolean(),
    })
    .nullable(),
  items: z.array(
    z.object({
      dishId: z.string(),
      name: z.string(),
      quantity: z.number(),
      unitPrice: z.number(),
      lineTotal: z.number(),
      vegType: z.string(),
      jainFriendly: z.boolean(),
      spiceLevel: z.number(),
      allergens: z.array(z.string()),
    }),
  ),
  totalAmount: z.number(),
  etaMin: z.number().nullable(),
  etaIsApproximate: z.boolean().optional(),
  maxTotal: z.number().nullable(),
  requiresHighValueConfirmation: z.boolean(),
});

export const previewOrderOutputSchema = z.object({
  confirmationId: z.string(),
  expiresAt: z.string(),
  restaurant: z.object({ id: z.string(), name: z.string(), city: z.string() }),
  items: z.array(
    z.object({
      dishId: z.string(),
      name: z.string(),
      quantity: z.number(),
      unitPrice: z.number(),
      lineTotal: z.number(),
    }),
  ),
  totalAmount: z.number(),
  etaMin: z.number(),
  etaIsApproximate: z.boolean().optional(),
  requiresHighValueConfirmation: z.boolean(),
  exceedsDefaultBudget: z.boolean(),
  defaultBudget: z.number(),
  message: z.string(),
});

export const placeOrderOutputSchema = z.object({
  orderId: z.string(),
  status: z.string(),
  restaurant: z.object({ id: z.string(), name: z.string() }),
  items: z.array(
    z.object({
      dishId: z.string(),
      name: z.string(),
      quantity: z.number(),
      unitPrice: z.number(),
    }),
  ),
  totalAmount: z.number(),
  etaMin: z.number(),
  etaIsApproximate: z.boolean().optional(),
  placedAt: z.string(),
});

export const trackOrderOutputSchema = placeOrderOutputSchema.extend({
  canCancel: z.boolean(),
  cancelledAt: z.string().nullable(),
  deliveredAt: z.string().nullable(),
  routeDistanceKm: z.number().optional(),
  routeDurationMin: z.number().optional(),
  routeSource: z.enum(["osrm", "haversine"]).optional(),
  deliveryLocation: z.object({ lat: z.number(), lng: z.number() }).optional(),
  restaurantLocation: z.object({ lat: z.number(), lng: z.number() }).optional(),
});

export const cancelOrderOutputSchema = z.object({
  orderId: z.string(),
  status: z.string(),
  cancelledAt: z.string().nullable(),
  message: z.string(),
});

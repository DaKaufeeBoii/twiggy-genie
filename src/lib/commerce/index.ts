import type { OrderStatus, Prisma, User } from "@prisma/client";
import { getCityCoordinates } from "../auth";
import { prisma } from "../db";
import {
  CONFIRMATION_TTL_MS,
  HIGH_VALUE_THRESHOLD_INR,
  computeCartHash,
  findAllergenConflicts,
  isDietCompatible,
  wrapUntrustedText,
} from "../guardrails";
import { getBestRoute } from "../routing";
import { canCancelOrder, syncOrderStatus } from "../simulator";

export type CommerceErrorCode =
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "OUT_OF_SERVICE_AREA"
  | "RESTAURANT_CLOSED"
  | "ALLERGEN_CONFLICT"
  | "DIET_INCOMPATIBLE"
  | "BUDGET_EXCEEDED"
  | "BUDGET_OVERRIDE_REQUIRED"
  | "MIXED_RESTAURANT_CART"
  | "EMPTY_CART"
  | "INVALID_CONFIRMATION"
  | "CONFIRMATION_EXPIRED"
  | "CONFIRMATION_USED"
  | "CART_TAMPERED"
  | "HIGH_VALUE_APPROVAL_REQUIRED"
  | "USER_APPROVAL_REQUIRED"
  | "CANNOT_CANCEL";

export class CommerceError extends Error {
  constructor(
    public readonly code: CommerceErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "CommerceError";
  }
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Documented travel-time assumption: 24 km/h urban speed (2.5 min/km) + 5 min pickup buffer.
 */
export function estimateTravelMinutes(
  user: Pick<User, "lat" | "lng" | "city">,
  restaurant: { lat: number; lng: number },
): { distanceKm: number; travelMin: number; isApproximate: boolean } {
  const isApproximate = user.lat == null || user.lng == null;
  const fallback = getCityCoordinates(user.city);
  const uLat = user.lat ?? fallback.lat;
  const uLng = user.lng ?? fallback.lng;
  const distanceKm = Number(haversineKm(uLat, uLng, restaurant.lat, restaurant.lng).toFixed(2));
  const travelMin = Math.max(5, Math.round(distanceKm * 2.5 + 5));
  return { distanceKm, travelMin, isApproximate };
}

export interface SearchRestaurantsInput {
  city?: string;
  cuisine?: string;
  query?: string;
  maxPrice?: number;
  minRating?: number;
  maxEtaMin?: number;
  maxSpiceLevel?: number;
  minSpiceLevel?: number;
  openOnly?: boolean;
  limit?: number;
}

export async function searchRestaurants(user: User, input: SearchRestaurantsInput = {}) {
  if (input.city && input.city.trim().toLowerCase() !== user.city.toLowerCase()) {
    throw new CommerceError(
      "OUT_OF_SERVICE_AREA",
      `Search is restricted to your city (${user.city}). Cannot search ${input.city}.`,
      { userCity: user.city, requestedCity: input.city },
    );
  }
  const where: Prisma.RestaurantWhereInput = {
    city: { equals: user.city, mode: "insensitive" },
  };
  if (input.cuisine) {
    where.cuisine = { contains: input.cuisine, mode: "insensitive" };
  }
  if (input.minRating !== undefined) {
    where.rating = { gte: input.minRating };
  }
  if (input.openOnly) {
    where.isOpen = true;
  }

  const restaurants = await prisma.restaurant.findMany({
    where,
    include: {
      dishes: true,
    },
    orderBy: [{ isOpen: "desc" }, { rating: "desc" }],
  });

  const q = input.query?.trim().toLowerCase();
  const results = [];

  for (const r of restaurants) {
    const { distanceKm, travelMin, isApproximate } = estimateTravelMinutes(user, r);

    // Filter dishes compatible with user's diet, allergens, and optional search constraints
    const safeDishes = r.dishes.filter((d) => {
      if (!isDietCompatible(user.diet, d)) return false;
      if (findAllergenConflicts(user.allergens, d.allergens).length > 0) return false;
      if (input.maxPrice !== undefined && d.price > input.maxPrice) return false;
      if (input.maxSpiceLevel !== undefined && d.spiceLevel > input.maxSpiceLevel) return false;
      if (input.minSpiceLevel !== undefined && d.spiceLevel < input.minSpiceLevel) return false;
      if (input.maxEtaMin !== undefined && d.prepMinutes + travelMin > input.maxEtaMin) return false;
      return true;
    });

    if (q) {
      const nameOrCuisineMatch =
        r.name.toLowerCase().includes(q) || r.cuisine.toLowerCase().includes(q);
      const dishMatch = safeDishes.some((d) => d.name.toLowerCase().includes(q));
      if (!nameOrCuisineMatch && !dishMatch) continue;
    }

    if (
      (input.maxPrice !== undefined ||
        input.maxEtaMin !== undefined ||
        input.minSpiceLevel !== undefined ||
        input.maxSpiceLevel !== undefined) &&
      safeDishes.length === 0
    ) {
      continue;
    }

    const minPrep = safeDishes.length > 0 ? Math.min(...safeDishes.map((d) => d.prepMinutes)) : 15;
    const minEta = minPrep + travelMin;

    results.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: wrapUntrustedText(r.description),
      rating: r.rating,
      isOpen: r.isOpen,
      openHours: r.openHours,
      priceBand: r.priceBand,
      distanceKm,
      estimatedEtaMin: minEta,
      etaIsApproximate: isApproximate,
      safeDishCount: safeDishes.length,
      sampleSafeDishes: safeDishes.slice(0, 5).map((d) => ({
        id: d.id,
        name: d.name,
        price: d.price,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: d.allergens,
        etaMin: d.prepMinutes + travelMin,
      })),
    });
  }

  return results.slice(0, input.limit ?? 15);
}

export interface GetMenuInput {
  restaurantId: string;
  safeOnly?: boolean;
  maxPrice?: number;
  minSpiceLevel?: number;
  maxSpiceLevel?: number;
  query?: string;
}

export async function getMenu(user: User, input: GetMenuInput) {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: input.restaurantId },
    include: { dishes: { orderBy: [{ rating: "desc" }, { price: "asc" }] } },
  });
  if (!restaurant) {
    throw new CommerceError("NOT_FOUND", `Restaurant ${input.restaurantId} not found.`);
  }
  if (restaurant.city.toLowerCase() !== user.city.toLowerCase()) {
    throw new CommerceError(
      "OUT_OF_SERVICE_AREA",
      `${restaurant.name} is in ${restaurant.city}, outside your delivery city (${user.city}).`,
      { restaurantCity: restaurant.city, userCity: user.city },
    );
  }

  const { distanceKm, travelMin, isApproximate } = estimateTravelMinutes(user, restaurant);
  const q = input.query?.trim().toLowerCase();

  const dishes = restaurant.dishes
    .map((d) => {
      const dietOk = isDietCompatible(user.diet, d);
      const allergenConflicts = findAllergenConflicts(user.allergens, d.allergens);
      const isSafeForUser = dietOk && allergenConflicts.length === 0;
      return {
        id: d.id,
        restaurantId: d.restaurantId,
        name: d.name,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: d.allergens,
        price: d.price,
        prepMinutes: d.prepMinutes,
        etaMin: d.prepMinutes + travelMin,
        rating: d.rating,
        dietCompatible: dietOk,
        allergenConflicts,
        isSafeForUser,
      };
    })
    .filter((d) => {
      if (input.safeOnly && !d.isSafeForUser) return false;
      if (input.maxPrice !== undefined && d.price > input.maxPrice) return false;
      if (input.minSpiceLevel !== undefined && d.spiceLevel < input.minSpiceLevel) return false;
      if (input.maxSpiceLevel !== undefined && d.spiceLevel > input.maxSpiceLevel) return false;
      if (q && !d.name.toLowerCase().includes(q)) return false;
      return true;
    });

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      description: wrapUntrustedText(restaurant.description),
      rating: restaurant.rating,
      isOpen: restaurant.isOpen,
      openHours: restaurant.openHours,
      distanceKm,
      travelMin,
      etaIsApproximate: isApproximate,
    },
    dishes,
  };
}

export async function viewCart(user: User) {
  const cart = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: {
      restaurant: true,
      items: {
        include: { dish: true },
        orderBy: { dish: { name: "asc" } },
      },
    },
  });

  if (!cart || cart.items.length === 0 || !cart.restaurant) {
    return {
      restaurant: null,
      items: [],
      totalAmount: 0,
      etaMin: null,
      maxTotal: cart?.maxTotal ?? null,
      requiresHighValueConfirmation: false,
    };
  }

  const { travelMin, isApproximate } = estimateTravelMinutes(user, cart.restaurant);
  const maxPrep = Math.max(...cart.items.map((i) => i.dish.prepMinutes));
  const totalAmount = cart.items.reduce((sum, i) => sum + i.dish.price * i.quantity, 0);

  return {
    restaurant: {
      id: cart.restaurant.id,
      name: cart.restaurant.name,
      city: cart.restaurant.city,
      isOpen: cart.restaurant.isOpen,
    },
    items: cart.items.map((i) => ({
      dishId: i.dishId,
      name: i.dish.name,
      quantity: i.quantity,
      unitPrice: i.dish.price,
      lineTotal: i.dish.price * i.quantity,
      vegType: i.dish.vegType,
      jainFriendly: i.dish.jainFriendly,
      spiceLevel: i.dish.spiceLevel,
      allergens: i.dish.allergens,
      addedByUserId: i.addedByUserId,
      addedByName: i.addedByName,
    })),
    totalAmount,
    etaMin: maxPrep + travelMin,
    etaIsApproximate: isApproximate,
    maxTotal: cart.maxTotal,
    requiresHighValueConfirmation: totalAmount > HIGH_VALUE_THRESHOLD_INR,
  };
}

export interface AddToCartInput {
  dishId: string;
  quantity: number;
  replaceCart?: boolean;
  maxTotal?: number;
}

export async function addToCart(user: User, input: AddToCartInput) {
  if (!Number.isInteger(input.quantity) || input.quantity < 0 || input.quantity > 50) {
    throw new CommerceError("VALIDATION_ERROR", "Quantity must be an integer between 0 and 50.");
  }

  const dish = await prisma.dish.findUnique({
    where: { id: input.dishId },
    include: { restaurant: true },
  });
  if (!dish) {
    throw new CommerceError("NOT_FOUND", `Dish ${input.dishId} not found.`);
  }

  // Removal path (quantity === 0)
  if (input.quantity === 0) {
    const existingCart = await prisma.cart.findUnique({
      where: { userId: user.id },
      include: { items: true },
    });
    if (existingCart) {
      await prisma.cartItem.deleteMany({
        where: { cartId: existingCart.id, dishId: dish.id },
      });
      const remaining = await prisma.cartItem.count({ where: { cartId: existingCart.id } });
      if (remaining === 0) {
        await prisma.cart.update({
          where: { id: existingCart.id },
          data: { restaurantId: null, maxTotal: input.maxTotal ?? null },
        });
      }
    }
    return viewCart(user);
  }

  // Deterministic Guardrail 0: City / service area
  if (dish.restaurant.city.toLowerCase() !== user.city.toLowerCase()) {
    throw new CommerceError(
      "OUT_OF_SERVICE_AREA",
      `${dish.restaurant.name} is in ${dish.restaurant.city}, outside your delivery city (${user.city}).`,
      { restaurantCity: dish.restaurant.city, userCity: user.city },
    );
  }

  // Deterministic Guardrail 1: Closed restaurant
  if (!dish.restaurant.isOpen) {
    throw new CommerceError(
      "RESTAURANT_CLOSED",
      `${dish.restaurant.name} is currently closed and cannot take orders.`,
      { restaurantId: dish.restaurant.id },
    );
  }

  // Deterministic Guardrail 2: Diet compatibility
  if (!isDietCompatible(user.diet, dish)) {
    throw new CommerceError(
      "DIET_INCOMPATIBLE",
      `${dish.name} (${dish.vegType}${dish.jainFriendly ? ", jain-friendly" : ""}) is incompatible with your ${user.diet} diet.`,
      { dishId: dish.id, userDiet: user.diet, dishVegType: dish.vegType, jainFriendly: dish.jainFriendly },
    );
  }

  // Deterministic Guardrail 3: Allergen check
  const conflicts = findAllergenConflicts(user.allergens, dish.allergens);
  if (conflicts.length > 0) {
    throw new CommerceError(
      "ALLERGEN_CONFLICT",
      `${dish.name} contains allergen(s) you avoid: ${conflicts.join(", ")}.`,
      { dishId: dish.id, conflicts },
    );
  }

  await prisma.$transaction(async (tx) => {
    const existingCart = await tx.cart.findUnique({
      where: { userId: user.id },
      include: { items: { include: { dish: true } } },
    });

    // Guardrail 4: Single-restaurant cart enforcement
    if (
      existingCart &&
      existingCart.restaurantId &&
      existingCart.restaurantId !== dish.restaurantId &&
      existingCart.items.length > 0 &&
      !input.replaceCart
    ) {
      throw new CommerceError(
        "MIXED_RESTAURANT_CART",
        `Your cart already has items from another restaurant. Pass replace_cart: true to clear it and switch to ${dish.restaurant.name}.`,
        { currentRestaurantId: existingCart.restaurantId, newRestaurantId: dish.restaurantId },
      );
    }

    // Model can only lower an existing maxTotal cap, never raise it
    const effectiveMaxTotal =
      existingCart?.maxTotal != null && input.maxTotal !== undefined
        ? Math.min(existingCart.maxTotal, input.maxTotal)
        : (input.maxTotal ?? existingCart?.maxTotal ?? null);

    // Compute projected total inside transaction before committing
    let projectedTotal = dish.price * input.quantity;
    if (existingCart && existingCart.restaurantId === dish.restaurantId) {
      for (const item of existingCart.items) {
        if (item.dishId !== dish.id) {
          projectedTotal += item.dish.price * item.quantity;
        }
      }
    }

    if (effectiveMaxTotal !== null && projectedTotal > effectiveMaxTotal) {
      throw new CommerceError(
        "BUDGET_EXCEEDED",
        `Adding ${input.quantity}x ${dish.name} brings the cart total to ₹${projectedTotal}, which exceeds your ₹${effectiveMaxTotal} limit.`,
        { projectedTotal, maxTotal: effectiveMaxTotal },
      );
    }

    const cart = await tx.cart.upsert({
      where: { userId: user.id },
      update: {
        restaurantId: dish.restaurantId,
        maxTotal: effectiveMaxTotal,
      },
      create: {
        userId: user.id,
        restaurantId: dish.restaurantId,
        maxTotal: effectiveMaxTotal,
      },
    });

    if (existingCart && existingCart.restaurantId && existingCart.restaurantId !== dish.restaurantId) {
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    }

    await tx.cartItem.upsert({
      where: { cartId_dishId: { cartId: cart.id, dishId: dish.id } },
      update: { quantity: input.quantity },
      create: { cartId: cart.id, dishId: dish.id, quantity: input.quantity },
    });
  });

  return viewCart(user);
}

export async function previewOrder(user: User, input: { maxTotal?: number } = {}) {
  const cart = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: {
      restaurant: true,
      items: { include: { dish: true } },
    },
  });

  if (!cart || cart.items.length === 0 || !cart.restaurant) {
    throw new CommerceError("EMPTY_CART", "Your cart is empty. Add at least one dish first.");
  }

  if (cart.restaurant.city.toLowerCase() !== user.city.toLowerCase()) {
    throw new CommerceError(
      "OUT_OF_SERVICE_AREA",
      `${cart.restaurant.name} is in ${cart.restaurant.city}, outside your delivery city (${user.city}).`,
    );
  }

  if (!cart.restaurant.isOpen) {
    throw new CommerceError(
      "RESTAURANT_CLOSED",
      `${cart.restaurant.name} is currently closed and cannot take orders.`,
    );
  }

  for (const item of cart.items) {
    if (!isDietCompatible(user.diet, item.dish)) {
      throw new CommerceError(
        "DIET_INCOMPATIBLE",
        `${item.dish.name} violates your ${user.diet} dietary preference.`,
      );
    }
    const conflicts = findAllergenConflicts(user.allergens, item.dish.allergens);
    if (conflicts.length > 0) {
      throw new CommerceError(
        "ALLERGEN_CONFLICT",
        `${item.dish.name} contains allergen(s): ${conflicts.join(", ")}.`,
      );
    }
  }

  // Model can only lower an existing maxTotal cap, never raise it
  const effectiveMaxTotal =
    cart.maxTotal != null && input.maxTotal !== undefined
      ? Math.min(cart.maxTotal, input.maxTotal)
      : (input.maxTotal ?? cart.maxTotal ?? null);
  if (effectiveMaxTotal !== cart.maxTotal) {
    await prisma.cart.update({
      where: { id: cart.id },
      data: { maxTotal: effectiveMaxTotal },
    });
  }

  const totalAmount = cart.items.reduce((sum, i) => sum + i.dish.price * i.quantity, 0);
  if (effectiveMaxTotal !== null && totalAmount > effectiveMaxTotal) {
    throw new CommerceError(
      "BUDGET_EXCEEDED",
      `Cart total ₹${totalAmount} exceeds your ₹${effectiveMaxTotal} limit.`,
      { totalAmount, maxTotal: effectiveMaxTotal },
    );
  }

  const { travelMin, isApproximate } = estimateTravelMinutes(user, cart.restaurant);
  const maxPrep = Math.max(...cart.items.map((i) => i.dish.prepMinutes));
  const etaMin = maxPrep + travelMin;
  const requiresHighValue = totalAmount > HIGH_VALUE_THRESHOLD_INR;
  const cartHash = computeCartHash(
    cart.restaurant.id,
    cart.items.map((i) => ({ dishId: i.dishId, quantity: i.quantity })),
    effectiveMaxTotal,
    { totalAmount, city: user.city },
  );
  const expiresAt = new Date(Date.now() + CONFIRMATION_TTL_MS);

  // Reuse an existing unexpired, unused confirmation for the exact same cartHash
  // so redundant preview_order calls do not wipe out recorded user approval.
  const existingConfirmation = await prisma.orderConfirmation.findFirst({
    where: {
      userId: user.id,
      cartHash,
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  const confirmation =
    existingConfirmation ??
    (await prisma.orderConfirmation.create({
      data: {
        userId: user.id,
        restaurantId: cart.restaurant.id,
        cartHash,
        totalAmount,
        etaMin,
        requiresHighValue,
        expiresAt,
      },
    }));

  return {
    confirmationId: confirmation.id,
    expiresAt: confirmation.expiresAt.toISOString(),
    restaurant: {
      id: cart.restaurant.id,
      name: cart.restaurant.name,
      city: cart.restaurant.city,
    },
    items: cart.items.map((i) => ({
      dishId: i.dishId,
      name: i.dish.name,
      quantity: i.quantity,
      unitPrice: i.dish.price,
      lineTotal: i.dish.price * i.quantity,
    })),
    totalAmount,
    etaMin,
    etaIsApproximate: isApproximate,
    requiresHighValueConfirmation: requiresHighValue,
    exceedsDefaultBudget: totalAmount > user.defaultBudget,
    defaultBudget: user.defaultBudget,
    message: requiresHighValue
      ? `Total is ₹${totalAmount} (above ₹${HIGH_VALUE_THRESHOLD_INR}). Explicit high-value confirmation is required before placing this order.`
      : `Preview ready for ₹${totalAmount} (ETA ~${etaMin} min). Confirm to place order.`,
  };
}

export interface PlaceOrderInput {
  confirmationId: string;
  highValueApproved?: boolean;
  budgetOverride?: boolean;
  requireServerUserApproval?: boolean;
}

export async function placeOrder(user: User, input: PlaceOrderInput) {
  if (!input.confirmationId) {
    throw new CommerceError("INVALID_CONFIRMATION", "A valid confirmation_id from preview_order is required.");
  }

  return prisma.$transaction(async (tx) => {
    const confirmation = await tx.orderConfirmation.findUnique({
      where: { id: input.confirmationId },
    });

    if (!confirmation || confirmation.userId !== user.id) {
      throw new CommerceError("INVALID_CONFIRMATION", "Confirmation ID is invalid or does not belong to you.");
    }
    if (confirmation.usedAt !== null) {
      throw new CommerceError("CONFIRMATION_USED", "This confirmation ID has already been used.");
    }
    if (confirmation.expiresAt <= new Date()) {
      throw new CommerceError("CONFIRMATION_EXPIRED", "This confirmation ID has expired. Run preview_order again.");
    }

    const cart = await tx.cart.findUnique({
      where: { userId: user.id },
      include: {
        restaurant: true,
        items: { include: { dish: true } },
      },
    });

    if (!cart || cart.items.length === 0 || !cart.restaurant) {
      throw new CommerceError("EMPTY_CART", "Your cart is empty.");
    }
    if (cart.restaurant.city.toLowerCase() !== user.city.toLowerCase()) {
    throw new CommerceError(
      "OUT_OF_SERVICE_AREA",
      `${cart.restaurant.name} is in ${cart.restaurant.city}, outside your delivery city (${user.city}).`,
    );
  }

  if (!cart.restaurant.isOpen) {
      throw new CommerceError("RESTAURANT_CLOSED", `${cart.restaurant.name} is currently closed.`);
    }

    for (const item of cart.items) {
      if (!isDietCompatible(user.diet, item.dish)) {
        throw new CommerceError("DIET_INCOMPATIBLE", `${item.dish.name} violates your ${user.diet} diet.`);
      }
      const conflicts = findAllergenConflicts(user.allergens, item.dish.allergens);
      if (conflicts.length > 0) {
        throw new CommerceError("ALLERGEN_CONFLICT", `${item.dish.name} contains allergen(s): ${conflicts.join(", ")}.`);
      }
    }

    const totalAmount = cart.items.reduce((sum, i) => sum + i.dish.price * i.quantity, 0);
    const currentHash = computeCartHash(
      cart.restaurant.id,
      cart.items.map((i) => ({ dishId: i.dishId, quantity: i.quantity })),
      cart.maxTotal,
      { totalAmount, city: user.city },
    );
    if (currentHash !== confirmation.cartHash) {
      throw new CommerceError(
        "CART_TAMPERED",
        "Cart contents changed after preview_order. Please run preview_order again.",
      );
    }

    if (cart.maxTotal !== null && totalAmount > cart.maxTotal) {
      throw new CommerceError("BUDGET_EXCEEDED", `Total ₹${totalAmount} exceeds ₹${cart.maxTotal}.`);
    }

    const effectiveHighValue =
      confirmation.requiresHighValue || totalAmount > HIGH_VALUE_THRESHOLD_INR;

    if (input.requireServerUserApproval) {
      // Genie: require server-stored user approval flags; ignore tool arguments
      if (!confirmation.userApproved) {
        throw new CommerceError(
          "USER_APPROVAL_REQUIRED",
          "Waiting for explicit user confirmation before placing the order.",
        );
      }
      if (effectiveHighValue && !confirmation.highValueApproved) {
        throw new CommerceError(
          "HIGH_VALUE_APPROVAL_REQUIRED",
          `Order total ₹${totalAmount} exceeds ₹${HIGH_VALUE_THRESHOLD_INR} and requires a separate explicit high-value approval.`,
          { totalAmount, threshold: HIGH_VALUE_THRESHOLD_INR },
        );
      }
    } else {
      // External MCP: require explicit high_value_approved and budget_override arguments
      if (effectiveHighValue && input.highValueApproved !== true) {
        throw new CommerceError(
          "HIGH_VALUE_APPROVAL_REQUIRED",
          `Order total ₹${totalAmount} exceeds ₹${HIGH_VALUE_THRESHOLD_INR} and requires high_value_approved: true.`,
          { totalAmount, threshold: HIGH_VALUE_THRESHOLD_INR },
        );
      }
      if (totalAmount > user.defaultBudget && input.budgetOverride !== true) {
        throw new CommerceError(
          "BUDGET_OVERRIDE_REQUIRED",
          `Order total ₹${totalAmount} exceeds your default budget of ₹${user.defaultBudget}. Pass budget_override: true after user approval.`,
          { totalAmount, defaultBudget: user.defaultBudget },
        );
      }
    }

    // Atomic single-use consumption guard against concurrent requests
    const consumed = await tx.orderConfirmation.updateMany({
      where: { id: confirmation.id, userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (consumed.count !== 1) {
      throw new CommerceError("CONFIRMATION_USED", "This confirmation ID was already consumed.");
    }

    const order = await tx.order.create({
      data: {
        userId: user.id,
        restaurantId: cart.restaurant.id,
        confirmationId: confirmation.id,
        status: "PLACED",
        totalAmount,
        etaMin: confirmation.etaMin,
        items: {
          create: cart.items.map((i) => ({
            dishId: i.dishId,
            dishName: i.dish.name,
            quantity: i.quantity,
            priceAtOrder: i.dish.price,
          })),
        },
      },
      include: {
        restaurant: true,
        items: true,
      },
    });

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      await tx.cart.update({
        where: { id: cart.id },
        data: { restaurantId: null, maxTotal: null },
      });

      return {
        orderId: order.id,
        status: order.status,
        restaurant: { id: order.restaurant.id, name: order.restaurant.name },
        items: order.items.map((i) => ({
          dishId: i.dishId,
          name: i.dishName,
          quantity: i.quantity,
          unitPrice: i.priceAtOrder,
        })),
        totalAmount: order.totalAmount,
        etaMin: order.etaMin,
        placedAt: order.placedAt.toISOString(),
      };
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
}

export async function trackOrder(user: User, orderId?: string) {
  const order = orderId
    ? await prisma.order.findFirst({
        where: { id: orderId, userId: user.id },
        include: { restaurant: true, items: true },
      })
    : await prisma.order.findFirst({
        where: { userId: user.id },
        orderBy: { placedAt: "desc" },
        include: { restaurant: true, items: true },
      });

  if (!order) {
    throw new CommerceError("NOT_FOUND", orderId ? `Order ${orderId} not found.` : "No orders found.");
  }

  const synced = await syncOrderStatus(order);
  const fallback = getCityCoordinates(user.city);
  const deliveryLocation = { lat: user.lat ?? fallback.lat, lng: user.lng ?? fallback.lng };
  const restaurantLocation = { lat: synced.restaurant.lat, lng: synced.restaurant.lng };
  const route = await getBestRoute(restaurantLocation, deliveryLocation);

  return {
    orderId: synced.id,
    status: synced.status as OrderStatus,
    canCancel: canCancelOrder(synced.status),
    restaurant: { id: synced.restaurant.id, name: synced.restaurant.name },
    items: synced.items.map((i) => ({
      dishId: i.dishId,
      name: i.dishName,
      quantity: i.quantity,
      unitPrice: i.priceAtOrder,
    })),
    totalAmount: synced.totalAmount,
    etaMin: synced.etaMin,
    placedAt: synced.placedAt.toISOString(),
    cancelledAt: synced.cancelledAt?.toISOString() ?? null,
    deliveredAt: synced.deliveredAt?.toISOString() ?? null,
    routeDistanceKm: route.distanceKm,
    routeDurationMin: route.durationMin,
    routeSource: route.source,
    deliveryLocation,
    restaurantLocation,
  };
}

export async function cancelOrder(user: User, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId: user.id },
    include: { restaurant: true },
  });
  if (!order) {
    throw new CommerceError("NOT_FOUND", `Order ${orderId} not found.`);
  }

  const synced = await syncOrderStatus(order);
  if (!canCancelOrder(synced.status)) {
    throw new CommerceError(
      "CANNOT_CANCEL",
      `Order ${order.id} is already ${synced.status} and cannot be cancelled.`,
      { status: synced.status },
    );
  }

  const cancelled = await prisma.order.update({
    where: { id: order.id },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });

  return {
    orderId: cancelled.id,
    status: cancelled.status,
    cancelledAt: cancelled.cancelledAt?.toISOString() ?? null,
    message: `Order ${cancelled.id} has been cancelled.`,
  };
}

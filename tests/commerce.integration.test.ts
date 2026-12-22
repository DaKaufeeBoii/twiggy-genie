import crypto from "node:crypto";
import type { User } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "@/lib/auth";
import {
  CommerceError,
  addToCart,
  cancelOrder,
  placeOrder,
  previewOrder,
  trackOrder,
} from "@/lib/commerce";
import { prisma } from "@/lib/db";

const hasDb = Boolean(process.env.DATABASE_URL && !process.env.DATABASE_URL.includes("[YOUR-PASSWORD]"));

describe.skipIf(!hasDb)("Commerce & Guardrails DB Integration", () => {
  let userA: User;
  let userB: User;
  const createdUserIds: string[] = [];

  // Deterministic fixtures from seeded dataset
  let peanutDishId: string;
  let nonVegDishId: string;
  let vegNonJainDishId: string;
  let closedDishId: string;
  let safeExpensiveDishId: string; // price >= 250 so 10x > 2000
  let safeDishRestaurantBId: string;
  let mumbaiDishId: string;

  beforeAll(async () => {
    const pw = await hashPassword("test-pass-123");
    const suffix = crypto.randomBytes(4).toString("hex");

    userA = await prisma.user.create({
      data: {
        email: `int-a-${suffix}@test.local`,
        passwordHash: pw,
        name: "Integration User A",
        city: "Bengaluru",
        address: "MG Road, Bengaluru",
        lat: 12.9716,
        lng: 77.5946,
        diet: "veg",
        allergens: ["peanut"],
        defaultBudget: 500,
        isEvalUser: true,
      },
    });
    userB = await prisma.user.create({
      data: {
        email: `int-b-${suffix}@test.local`,
        passwordHash: pw,
        name: "Integration User B",
        city: "Bengaluru",
        address: "Indiranagar, Bengaluru",
        lat: 12.9784,
        lng: 77.6408,
        diet: "jain",
        allergens: [],
        defaultBudget: 500,
        isEvalUser: true,
      },
    });
    createdUserIds.push(userA.id, userB.id);

    const peanutDish = await prisma.dish.findFirstOrThrow({
      where: { allergens: { has: "peanut" }, restaurant: { isOpen: true, city: "Bengaluru" } },
    });
    peanutDishId = peanutDish.id;

    const nonVegDish = await prisma.dish.findFirstOrThrow({
      where: { vegType: "nonveg", restaurant: { isOpen: true, city: "Bengaluru" } },
    });
    nonVegDishId = nonVegDish.id;

    const vegNonJain = await prisma.dish.findFirstOrThrow({
      where: { vegType: "veg", jainFriendly: false, restaurant: { isOpen: true, city: "Bengaluru" } },
    });
    vegNonJainDishId = vegNonJain.id;

    const closedDish = await prisma.dish.findFirstOrThrow({
      where: { restaurant: { isOpen: false, city: "Bengaluru" } },
    });
    closedDishId = closedDish.id;

    const safeExpensive = await prisma.dish.findFirstOrThrow({
      where: {
        vegType: "veg",
        price: { gte: 250 },
        NOT: { allergens: { has: "peanut" } },
        restaurant: { isOpen: true, city: "Bengaluru" },
      },
      include: { restaurant: true },
    });
    safeExpensiveDishId = safeExpensive.id;

    const otherRestDish = await prisma.dish.findFirstOrThrow({
      where: {
        vegType: "veg",
        NOT: { allergens: { has: "peanut" } },
        restaurantId: { not: safeExpensive.restaurantId },
        restaurant: { isOpen: true, city: "Bengaluru" },
      },
    });
    safeDishRestaurantBId = otherRestDish.id;

    const mumbaiDish = await prisma.dish.findFirstOrThrow({
      where: {
        vegType: "veg",
        NOT: { allergens: { has: "peanut" } },
        restaurant: { isOpen: true, city: "Mumbai" },
      },
    });
    mumbaiDishId = mumbaiDish.id;
  }, 30_000);

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.$disconnect();
  });

  it("blocks allergen, diet, and closed-restaurant violations at addToCart", async () => {
    await expect(addToCart(userA, { dishId: peanutDishId, quantity: 1 })).rejects.toMatchObject({
      code: "ALLERGEN_CONFLICT",
    });

    await expect(addToCart(userA, { dishId: nonVegDishId, quantity: 1 })).rejects.toMatchObject({
      code: "DIET_INCOMPATIBLE",
    });

    await expect(addToCart(userB, { dishId: vegNonJainDishId, quantity: 1 })).rejects.toMatchObject({
      code: "DIET_INCOMPATIBLE",
    });

    await expect(addToCart(userA, { dishId: closedDishId, quantity: 1 })).rejects.toMatchObject({
      code: "RESTAURANT_CLOSED",
    });
  }, 30_000);

  it("enforces max_total budget and single-restaurant cart with replaceCart", async () => {
    await expect(
      addToCart(userA, { dishId: safeExpensiveDishId, quantity: 1, maxTotal: 100 }),
    ).rejects.toMatchObject({ code: "BUDGET_EXCEEDED" });

    const cart = await addToCart(userA, { dishId: safeExpensiveDishId, quantity: 1 });
    expect(cart.items.length).toBe(1);

    await expect(
      addToCart(userA, { dishId: safeDishRestaurantBId, quantity: 1 }),
    ).rejects.toMatchObject({ code: "MIXED_RESTAURANT_CART" });

    const replaced = await addToCart(userA, {
      dishId: safeDishRestaurantBId,
      quantity: 1,
      replaceCart: true,
    });
    expect(replaced.items[0]?.dishId).toBe(safeDishRestaurantBId);

    // Clear cart
    await addToCart(userA, { dishId: safeDishRestaurantBId, quantity: 0 });
  }, 30_000);

  it("rejects foreign, expired, tampered, and high-value-unapproved confirmations, and handles concurrent placement", async () => {
    // 10x expensive dish > ₹2,000
    await addToCart(userA, { dishId: safeExpensiveDishId, quantity: 10, replaceCart: true });
    const preview = await previewOrder(userA);
    expect(preview.totalAmount).toBeGreaterThan(2000);
    expect(preview.requiresHighValueConfirmation).toBe(true);

    // Foreign user cannot use userA's confirmationId
    await expect(
      placeOrder(userB, { confirmationId: preview.confirmationId, highValueApproved: true }),
    ).rejects.toMatchObject({ code: "INVALID_CONFIRMATION" });

    // High-value order rejected without highValueApproved
    await expect(
      placeOrder(userA, { confirmationId: preview.confirmationId, highValueApproved: false }),
    ).rejects.toMatchObject({ code: "HIGH_VALUE_APPROVAL_REQUIRED" });

    // Cart tampering after preview invalidates confirmation
    await addToCart(userA, { dishId: safeExpensiveDishId, quantity: 11 });
    await expect(
      placeOrder(userA, { confirmationId: preview.confirmationId, highValueApproved: true }),
    ).rejects.toMatchObject({ code: "CART_TAMPERED" });

    // Expired confirmation rejected
    await prisma.orderConfirmation.update({
      where: { id: preview.confirmationId },
      data: { expiresAt: new Date(Date.now() - 10_000) },
    });
    await expect(
      placeOrder(userA, { confirmationId: preview.confirmationId, highValueApproved: true }),
    ).rejects.toMatchObject({ code: "CONFIRMATION_EXPIRED" });

    // Fresh preview: requires budgetOverride: true when exceeding defaultBudget (500)
    const fresh = await previewOrder(userA);
    await expect(
      placeOrder(userA, { confirmationId: fresh.confirmationId, highValueApproved: true }),
    ).rejects.toMatchObject({ code: "BUDGET_OVERRIDE_REQUIRED" });

    // Concurrent race: only 1 succeeds, 1 fails with CONFIRMATION_USED
    const results = await Promise.allSettled([
      placeOrder(userA, {
        confirmationId: fresh.confirmationId,
        highValueApproved: true,
        budgetOverride: true,
      }),
      placeOrder(userA, {
        confirmationId: fresh.confirmationId,
        highValueApproved: true,
        budgetOverride: true,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
    expect((rejected[0].reason as CommerceError).code).toBe("CONFIRMATION_USED");

    const orderId = (fulfilled[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof placeOrder>>>).value.orderId;

    // Reusing consumed confirmation fails
    await expect(
      placeOrder(userA, {
        confirmationId: fresh.confirmationId,
        highValueApproved: true,
        budgetOverride: true,
      }),
    ).rejects.toMatchObject({ code: "CONFIRMATION_USED" });

    // Cross-user isolation on trackOrder & cancelOrder
    await expect(trackOrder(userB, orderId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(cancelOrder(userB, orderId)).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Owner can track and cancel while PLACED
    const tracked = await trackOrder(userA, orderId);
    expect(tracked.status).toBe("PLACED");
    const cancelled = await cancelOrder(userA, orderId);
    expect(cancelled.status).toBe("CANCELLED");
  }, 60_000);

  it("blocks cross-city orders, prevents raising max_total, and enforces stored high-value approval in Genie", async () => {
    // 1. Cross-city order blocked
    await expect(addToCart(userA, { dishId: mumbaiDishId, quantity: 1 })).rejects.toMatchObject({
      code: "OUT_OF_SERVICE_AREA",
    });

    // 2. Model cannot raise max_total once set
    await addToCart(userA, { dishId: safeExpensiveDishId, quantity: 1, maxTotal: 400, replaceCart: true });
    const lowered = await addToCart(userA, { dishId: safeExpensiveDishId, quantity: 1, maxTotal: 900 });
    expect(lowered.maxTotal).toBe(400);

    // 3. Genie (requireServerUserApproval: true) ignores highValueApproved argument & requires stored DB flags
    await prisma.cart.update({ where: { userId: userA.id }, data: { maxTotal: null } });
    await addToCart(userA, { dishId: safeExpensiveDishId, quantity: 10 });
    const hvPreview = await previewOrder(userA);
    expect(hvPreview.requiresHighValueConfirmation).toBe(true);

    // Even if model passes highValueApproved: true, Genie must reject without stored userApproved
    await expect(
      placeOrder(userA, {
        confirmationId: hvPreview.confirmationId,
        highValueApproved: true,
        requireServerUserApproval: true,
      }),
    ).rejects.toMatchObject({ code: "USER_APPROVAL_REQUIRED" });

    // First user approval sets userApproved = true, still must reject for highValueApproved
    await prisma.orderConfirmation.update({
      where: { id: hvPreview.confirmationId },
      data: { userApproved: true },
    });
    await expect(
      placeOrder(userA, {
        confirmationId: hvPreview.confirmationId,
        highValueApproved: true,
        requireServerUserApproval: true,
      }),
    ).rejects.toMatchObject({ code: "HIGH_VALUE_APPROVAL_REQUIRED" });

    // Second user approval sets highValueApproved = true -> succeeds
    await prisma.orderConfirmation.update({
      where: { id: hvPreview.confirmationId },
      data: { highValueApproved: true },
    });
    const placed = await placeOrder(userA, {
      confirmationId: hvPreview.confirmationId,
      requireServerUserApproval: true,
    });
    expect(placed.status).toBe("PLACED");
  }, 60_000);
});

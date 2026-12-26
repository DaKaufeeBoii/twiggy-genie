import { NextResponse } from "next/server";
import { z } from "zod";
import { viewCart } from "@/lib/commerce";
import { prisma } from "@/lib/db";
import {
  findAllergenConflicts,
  isDietCompatible,
  normalizeAllergenList,
} from "@/lib/guardrails";

const groupAddSchema = z.object({
  dishId: z.string().min(1),
  quantity: z.number().int().min(1).max(20),
  participantName: z.string().min(1).max(50),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string()).default([]),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const session = await prisma.groupCartSession.findUnique({
    where: { token },
    include: { owner: true },
  });

  if (!session || session.expiresAt <= new Date()) {
    return NextResponse.json({ error: "Group order link not found or expired" }, { status: 404 });
  }

  const cart = await viewCart(session.owner);
  const restaurants = await prisma.restaurant.findMany({
    where: {
      city: { equals: session.owner.city, mode: "insensitive" },
      isOpen: true,
      ...(cart.restaurant ? { id: cart.restaurant.id } : {}),
    },
    include: {
      dishes: { orderBy: { rating: "desc" }, take: 25 },
    },
    take: 12,
  });

  return NextResponse.json({
    ownerName: session.owner.name,
    city: session.owner.city,
    expiresAt: session.expiresAt.toISOString(),
    cart,
    restaurants: restaurants.map((r) => ({
      id: r.id,
      name: r.name,
      cuisine: r.cuisine,
      rating: r.rating,
      dishes: r.dishes.map((d) => ({
        id: d.id,
        name: d.name,
        price: d.price,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: d.allergens,
      })),
    })),
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const session = await prisma.groupCartSession.findUnique({
    where: { token },
    include: { owner: true },
  });

  if (!session || session.expiresAt <= new Date()) {
    return NextResponse.json({ error: "Group order link not found or expired" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = groupAddSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid group item payload", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const dish = await prisma.dish.findUnique({
    where: { id: parsed.data.dishId },
    include: { restaurant: true },
  });
  if (!dish) {
    return NextResponse.json({ error: "Dish not found" }, { status: 404 });
  }

  // Owner city & open-restaurant checks
  if (dish.restaurant.city.toLowerCase() !== session.owner.city.toLowerCase()) {
    return NextResponse.json(
      { error: `${dish.restaurant.name} is outside ${session.owner.city}.` },
      { status: 400 },
    );
  }
  if (!dish.restaurant.isOpen) {
    return NextResponse.json(
      { error: `${dish.restaurant.name} is currently closed.` },
      { status: 400 },
    );
  }

  // Participant diet & allergen checks (enforced for the person the item is for!)
  if (!isDietCompatible(parsed.data.diet, dish)) {
    return NextResponse.json(
      { error: `${dish.name} is incompatible with ${parsed.data.participantName}'s ${parsed.data.diet} diet.` },
      { status: 400 },
    );
  }
  const participantAllergens = normalizeAllergenList(parsed.data.allergens);
  const conflicts = findAllergenConflicts(participantAllergens, dish.allergens);
  if (conflicts.length > 0) {
    return NextResponse.json(
      { error: `${dish.name} contains allergen(s) ${parsed.data.participantName} avoids: ${conflicts.join(", ")}.` },
      { status: 400 },
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      const existingCart = await tx.cart.findUnique({
        where: { userId: session.owner.id },
        include: { items: { include: { dish: true } } },
      });

      if (
        existingCart &&
        existingCart.restaurantId &&
        existingCart.restaurantId !== dish.restaurantId &&
        existingCart.items.length > 0
      ) {
        throw Object.assign(
          new Error("Group cart is locked to another restaurant. Ask the host to clear or switch."),
          { status: 409 },
        );
      }

      const existingItem = existingCart?.items.find((i) => i.dishId === dish.id);
      const newQty = (existingItem?.quantity ?? 0) + parsed.data.quantity;
      const currentTotal =
        existingCart?.items.reduce((s, i) => s + i.dish.price * i.quantity, 0) ?? 0;
      const projectedTotal = currentTotal + dish.price * parsed.data.quantity;

      if (existingCart?.maxTotal != null && projectedTotal > existingCart.maxTotal) {
        throw Object.assign(
          new Error(`Adding this item exceeds the host's ₹${existingCart.maxTotal} cart cap.`),
          { status: 400 },
        );
      }

      const cart = await tx.cart.upsert({
        where: { userId: session.owner.id },
        update: { restaurantId: dish.restaurantId },
        create: { userId: session.owner.id, restaurantId: dish.restaurantId },
      });

      await tx.cartItem.upsert({
        where: { cartId_dishId: { cartId: cart.id, dishId: dish.id } },
        update: { quantity: newQty },
        create: { cartId: cart.id, dishId: dish.id, quantity: newQty },
      });
    });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 400;
    const message = err instanceof Error ? err.message : "Could not add item to group cart";
    return NextResponse.json({ error: message }, { status });
  }

  const updatedCart = await viewCart(session.owner);
  return NextResponse.json({
    addedBy: parsed.data.participantName,
    cart: updatedCart,
  });
}

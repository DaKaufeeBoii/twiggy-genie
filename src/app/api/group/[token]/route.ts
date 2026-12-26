import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, resolveUserFromRequest } from "@/lib/auth";
import { viewCart } from "@/lib/commerce";
import { prisma } from "@/lib/db";
import {
  findAllergenConflicts,
  isDietCompatible,
  normalizeAllergenList,
} from "@/lib/guardrails";

const groupAddSchema = z.object({
  action: z.literal("add_item").optional().default("add_item"),
  dishId: z.string().min(1),
  quantity: z.number().int().min(1).max(20),
  participantName: z.string().trim().min(1).max(50),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string()).default([]),
});

const groupDoneSchema = z.object({
  action: z.literal("mark_done"),
  participantName: z.string().trim().min(1).max(50),
  done: z.boolean().optional().default(true),
});

const groupMessageSchema = z.object({
  action: z.literal("send_message"),
  senderName: z.string().trim().min(1).max(50),
  text: z.string().trim().min(1).max(300),
});

async function authorizeGroupAccess(
  req: Request,
  session: { ownerId: string; friendsOnly: boolean },
) {
  const viewer = await resolveUserFromRequest(req);
  if (!session.friendsOnly) {
    return { allowed: true as const, viewer };
  }
  if (!viewer) {
    return { allowed: false as const, status: 401, error: "Sign in required for this friends-only group order" };
  }
  if (viewer.id === session.ownerId) {
    return { allowed: true as const, viewer };
  }
  const friendship = await prisma.friendship.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        { requesterId: session.ownerId, addresseeId: viewer.id },
        { requesterId: viewer.id, addresseeId: session.ownerId },
      ],
    },
  });
  if (!friendship) {
    return { allowed: false as const, status: 403, error: "Only accepted friends of the host can access this group order" };
  }
  return { allowed: true as const, viewer };
}

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const clientIp =
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local";
  if (!(await checkRateLimit(`group-get:${clientIp}`, 60, 60_000))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const { token } = await context.params;
  const session = await prisma.groupCartSession.findUnique({
    where: { token },
    include: {
      owner: true,
      participants: { orderBy: { joinedAt: "asc" } },
      messages: { orderBy: { createdAt: "asc" }, take: 50 },
    },
  });

  if (!session || session.expiresAt <= new Date()) {
    return NextResponse.json({ error: "Group order link not found or expired" }, { status: 404 });
  }

  const access = await authorizeGroupAccess(req, session);
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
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
    friendsOnly: session.friendsOnly,
    viewerName: access.viewer?.name ?? null,
    expiresAt: session.expiresAt.toISOString(),
    cart,
    participants: session.participants.map((p) => ({
      name: p.participantName,
      status: p.status,
      updatedAt: p.updatedAt.toISOString(),
    })),
    messages: session.messages.map((m) => ({
      id: m.id,
      senderName: m.senderName,
      text: m.text,
      createdAt: m.createdAt.toISOString(),
    })),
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
  const clientIp =
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local";
  if (!(await checkRateLimit(`group-post:${clientIp}`, 30, 60_000))) {
    return NextResponse.json({ error: "Too many group order requests" }, { status: 429 });
  }

  const { token } = await context.params;
  const session = await prisma.groupCartSession.findUnique({
    where: { token },
    include: { owner: true },
  });

  if (!session || session.expiresAt <= new Date()) {
    return NextResponse.json({ error: "Group order link not found or expired" }, { status: 404 });
  }

  const access = await authorizeGroupAccess(req, session);
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  // Action: Mark participant done / ordering
  if (body?.action === "mark_done") {
    const parsed = groupDoneSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid participant status payload" }, { status: 400 });
    }
    const displayName = access.viewer?.name ?? parsed.data.participantName;
    const status = parsed.data.done ? "DONE" : "JOINED";
    await prisma.groupCartParticipant.upsert({
      where: {
        sessionId_participantName: {
          sessionId: session.id,
          participantName: displayName,
        },
      },
      update: { status, userId: access.viewer?.id ?? undefined },
      create: {
        sessionId: session.id,
        userId: access.viewer?.id ?? null,
        participantName: displayName,
        status,
      },
    });
    return NextResponse.json({ ok: true, participantName: displayName, status });
  }

  // Action: Send group chat message
  if (body?.action === "send_message") {
    const parsed = groupMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid message payload" }, { status: 400 });
    }
    const senderName = access.viewer?.name ?? parsed.data.senderName;
    const msg = await prisma.groupCartMessage.create({
      data: {
        sessionId: session.id,
        senderUserId: access.viewer?.id ?? null,
        senderName,
        text: parsed.data.text,
      },
    });
    return NextResponse.json({
      message: {
        id: msg.id,
        senderName: msg.senderName,
        text: msg.text,
        createdAt: msg.createdAt.toISOString(),
      },
    });
  }

  // Default action: add_item
  const parsed = groupAddSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid group item payload" },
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

  const contributorName = access.viewer?.name ?? parsed.data.participantName;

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
          { status: 409, safe: true },
        );
      }

      const existingItem = existingCart?.items.find((i) => i.dishId === dish.id);
      const newQty = (existingItem?.quantity ?? 0) + parsed.data.quantity;
      if (newQty > 50) {
        throw Object.assign(new Error("Maximum quantity per dish is 50."), { status: 400, safe: true });
      }

      const totalQty =
        (existingCart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0) + parsed.data.quantity;
      if (totalQty > 30) {
        throw Object.assign(new Error("Group cart is limited to 30 total items."), { status: 400, safe: true });
      }

      const currentTotal =
        existingCart?.items.reduce((s, i) => s + i.dish.price * i.quantity, 0) ?? 0;
      const projectedTotal = currentTotal + dish.price * parsed.data.quantity;

      if (existingCart?.maxTotal != null && projectedTotal > existingCart.maxTotal) {
        throw Object.assign(
          new Error(`Adding this item exceeds the host's ₹${existingCart.maxTotal} cart cap.`),
          { status: 400, safe: true },
        );
      }

      const cart = await tx.cart.upsert({
        where: { userId: session.owner.id },
        update: { restaurantId: dish.restaurantId },
        create: { userId: session.owner.id, restaurantId: dish.restaurantId },
      });

      await tx.cartItem.upsert({
        where: { cartId_dishId: { cartId: cart.id, dishId: dish.id } },
        update: {
          quantity: newQty,
          addedByName: existingItem?.addedByName
            ? existingItem.addedByName.includes(contributorName)
              ? existingItem.addedByName
              : `${existingItem.addedByName}, ${contributorName}`
            : contributorName,
          addedByUserId: access.viewer?.id ?? existingItem?.addedByUserId ?? null,
        },
        create: {
          cartId: cart.id,
          dishId: dish.id,
          quantity: newQty,
          addedByName: contributorName,
          addedByUserId: access.viewer?.id ?? null,
        },
      });

      await tx.groupCartParticipant.upsert({
        where: {
          sessionId_participantName: {
            sessionId: session.id,
            participantName: contributorName,
          },
        },
        update: { status: "JOINED", userId: access.viewer?.id ?? undefined },
        create: {
          sessionId: session.id,
          userId: access.viewer?.id ?? null,
          participantName: contributorName,
          status: "JOINED",
        },
      });
    });
  } catch (err) {
    const tagged = err as { status?: number; safe?: boolean };
    if (tagged?.safe && err instanceof Error) {
      return NextResponse.json({ error: err.message }, { status: tagged.status ?? 400 });
    }
    console.error("Group cart transaction error:", err);
    return NextResponse.json({ error: "Could not add item to group cart" }, { status: 500 });
  }

  const updatedCart = await viewCart(session.owner);
  return NextResponse.json({
    addedBy: contributorName,
    cart: updatedCart,
  });
}

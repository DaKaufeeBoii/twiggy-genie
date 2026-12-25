import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computeCartHash } from "@/lib/guardrails";

const confirmSchema = z.object({
  confirmationId: z.string().uuid(),
});

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [active, cart] = await Promise.all([
    prisma.orderConfirmation.findFirst({
      where: {
        userId: user.id,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.cart.findUnique({
      where: { userId: user.id },
      include: { items: true },
    }),
  ]);

  if (!active || !cart || !cart.restaurantId || cart.items.length === 0) {
    return NextResponse.json({ confirmation: null });
  }

  const currentHash = computeCartHash(
    cart.restaurantId,
    cart.items.map((i) => ({ dishId: i.dishId, quantity: i.quantity })),
    cart.maxTotal,
  );
  if (currentHash !== active.cartHash) {
    return NextResponse.json({ confirmation: null });
  }

  return NextResponse.json({
    confirmation: {
      confirmationId: active.id,
      totalAmount: active.totalAmount,
      etaMin: active.etaMin,
      requiresHighValue: active.requiresHighValue,
      userApproved: active.userApproved,
      highValueApproved: active.highValueApproved,
      expiresAt: active.expiresAt.toISOString(),
    },
  });
}

/**
 * Two-step button approval:
 * - First click sets userApproved = true
 * - Second click (when requiresHighValue is true) sets highValueApproved = true
 */
export async function POST(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid confirmation payload" }, { status: 400 });
  }

  const existing = await prisma.orderConfirmation.findFirst({
    where: {
      id: parsed.data.confirmationId,
      userId: user.id,
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: "Confirmation not found or expired" }, { status: 404 });
  }

  const data: { userApproved?: boolean; highValueApproved?: boolean } = {};
  if (!existing.userApproved) {
    data.userApproved = true;
  } else if (existing.requiresHighValue && !existing.highValueApproved) {
    data.highValueApproved = true;
  }

  const updated = await prisma.orderConfirmation.update({
    where: { id: existing.id },
    data,
  });

  return NextResponse.json({
    confirmationId: updated.id,
    requiresHighValue: updated.requiresHighValue,
    userApproved: updated.userApproved,
    highValueApproved: updated.highValueApproved,
  });
}

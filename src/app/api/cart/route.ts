import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveUserFromRequest } from "@/lib/auth";
import { CommerceError, addToCart, viewCart } from "@/lib/commerce";
import { prisma } from "@/lib/db";

const patchCartSchema = z.object({
  dishId: z.string().min(1),
  quantity: z.number().int().min(0).max(50),
});

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const cart = await viewCart(user);
  return NextResponse.json(cart);
}

export async function PATCH(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await req.json();
    const parsed = patchCartSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid cart update", details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    const cart = await addToCart(user, {
      dishId: parsed.data.dishId,
      quantity: parsed.data.quantity,
    });
    return NextResponse.json(cart);
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json(
        { error: err.message, code: err.code, details: err.details },
        { status: 400 },
      );
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await prisma.cart.updateMany({
    where: { userId: user.id },
    data: { maxTotal: null },
  });
  const cart = await viewCart(user);
  return NextResponse.json(cart);
}

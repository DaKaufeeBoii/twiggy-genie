import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth";
import { viewCart } from "@/lib/commerce";
import { prisma } from "@/lib/db";

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const cart = await viewCart(user);
  return NextResponse.json(cart);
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

import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth";
import { addToCart, CommerceError } from "@/lib/commerce";
import { prisma } from "@/lib/db";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const order = await prisma.order.findFirst({
    where: { id, userId: user.id },
    include: { items: true },
  });

  if (!order || order.items.length === 0) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  try {
    let latestCart = null;
    for (let i = 0; i < order.items.length; i++) {
      const item = order.items[i];
      latestCart = await addToCart(user, {
        dishId: item.dishId,
        quantity: item.quantity,
        replaceCart: i === 0,
      });
    }
    return NextResponse.json({ cart: latestCart });
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
    }
    return NextResponse.json({ error: "Could not reorder items." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canCancelOrder, syncOrderStatus } from "@/lib/simulator";

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orders = await prisma.order.findMany({
    where: { userId: user.id },
    orderBy: { placedAt: "desc" },
    take: 10,
    include: { restaurant: true, items: true },
  });

  const synced = await Promise.all(orders.map((o) => syncOrderStatus(o)));

  return NextResponse.json({
    orders: synced.map((o) => ({
      orderId: o.id,
      status: o.status,
      canCancel: canCancelOrder(o.status),
      restaurant: { id: o.restaurant.id, name: o.restaurant.name },
      items: o.items.map((i) => ({
        dishId: i.dishId,
        name: i.dishName,
        quantity: i.quantity,
        unitPrice: i.priceAtOrder,
      })),
      totalAmount: o.totalAmount,
      etaMin: o.etaMin,
      placedAt: o.placedAt.toISOString(),
    })),
  });
}

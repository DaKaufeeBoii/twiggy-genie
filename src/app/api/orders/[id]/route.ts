import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function DELETE(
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
  });

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (order.status !== "DELIVERED" && order.status !== "CANCELLED") {
    return NextResponse.json(
      { error: "Only completed or cancelled orders can be deleted from history." },
      { status: 409 },
    );
  }

  await prisma.order.delete({ where: { id: order.id } });
  return NextResponse.json({ deleted: true });
}

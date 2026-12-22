import { OrderStatus, type Order } from "@prisma/client";
import { prisma } from "../db";

export interface OrderTimelineStep {
  status: OrderStatus;
  offsetSeconds: number;
}

// Persisted timestamp-derived progression (serverless-safe, no in-memory timers)
export const ORDER_PROGRESSION: OrderTimelineStep[] = [
  { status: "PLACED", offsetSeconds: 0 },
  { status: "ACCEPTED", offsetSeconds: 15 },
  { status: "PREPARING", offsetSeconds: 45 },
  { status: "OUT_FOR_DELIVERY", offsetSeconds: 120 },
  { status: "DELIVERED", offsetSeconds: 240 },
];

export function deriveOrderStatus(
  order: Pick<Order, "status" | "placedAt" | "cancelledAt">,
  now = new Date(),
): OrderStatus {
  if (order.status === "CANCELLED" || order.cancelledAt !== null) {
    return "CANCELLED";
  }
  const elapsedSec = Math.max(0, (now.getTime() - order.placedAt.getTime()) / 1000);
  let derived: OrderStatus = "PLACED";
  for (const step of ORDER_PROGRESSION) {
    if (elapsedSec >= step.offsetSeconds) {
      derived = step.status;
    }
  }
  return derived;
}

export function canCancelOrder(status: OrderStatus): boolean {
  return status === "PLACED" || status === "ACCEPTED" || status === "PREPARING";
}

export async function syncOrderStatus<T extends Order>(order: T, now = new Date()): Promise<T> {
  const derived = deriveOrderStatus(order, now);
  if (derived !== order.status) {
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: derived,
        deliveredAt: derived === "DELIVERED" ? order.deliveredAt ?? now : order.deliveredAt,
      },
    });
    return { ...order, status: updated.status, deliveredAt: updated.deliveredAt };
  }
  return order;
}

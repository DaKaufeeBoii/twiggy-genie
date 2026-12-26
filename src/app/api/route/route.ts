import { NextResponse } from "next/server";
import { checkRateLimit, getCityCoordinates, resolveUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getBestRoute, getRiderProgress, interpolateAlongRoute } from "@/lib/routing";
import { syncOrderStatus } from "@/lib/simulator";

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!(await checkRateLimit(`route:${user.id}`, 40, 60_000))) {
    return NextResponse.json({ error: "Rate limit exceeded for route lookup" }, { status: 429 });
  }

  const { searchParams } = new URL(req.url);
  const orderId = searchParams.get("orderId");
  const restaurantId = searchParams.get("restaurantId");

  let restaurant: { id: string; name: string; lat: number; lng: number } | null = null;
  let orderStatus: string | null = null;

  if (orderId) {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId: user.id },
      include: { restaurant: true },
    });
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    const synced = await syncOrderStatus(order);
    restaurant = order.restaurant;
    orderStatus = synced.status;
  } else if (restaurantId) {
    const found = await prisma.restaurant.findUnique({ where: { id: restaurantId } });
    if (!found) {
      return NextResponse.json({ error: "Restaurant not found" }, { status: 404 });
    }
    if (found.city.toLowerCase() !== user.city.toLowerCase()) {
      return NextResponse.json({ error: "Restaurant is outside your city" }, { status: 403 });
    }
    restaurant = found;
  } else {
    return NextResponse.json(
      { error: "Provide either orderId or restaurantId" },
      { status: 400 },
    );
  }

  const fallback = getCityCoordinates(user.city);
  const isApproximate = user.lat == null || user.lng == null;
  const userLocation = {
    lat: user.lat ?? fallback.lat,
    lng: user.lng ?? fallback.lng,
  };
  const restaurantLocation = {
    lat: restaurant.lat,
    lng: restaurant.lng,
  };

  const route = await getBestRoute(restaurantLocation, userLocation);
  const progress = orderStatus ? getRiderProgress(orderStatus) : 0;
  const riderPosition = interpolateAlongRoute(route.geometry, progress);

  return NextResponse.json({
    restaurant: { id: restaurant.id, name: restaurant.name },
    restaurantLocation,
    deliveryLocation: userLocation,
    isApproximate,
    orderStatus,
    riderPosition: { lat: riderPosition[0], lng: riderPosition[1] },
    ...route,
  });
}

import { NextResponse } from "next/server";
import { getCityCoordinates, resolveUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getCuisineImage, getDishImage } from "@/lib/food-images";
import { isDietCompatible } from "@/lib/guardrails";

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  const cuisineFilter = (url.searchParams.get("cuisine") ?? "").trim().toLowerCase();
  const openOnly = url.searchParams.get("openOnly") === "true";

  const cityCenter = getCityCoordinates(user.city);
  const userLat = user.lat ?? cityCenter.lat;
  const userLng = user.lng ?? cityCenter.lng;

  const restaurants = await prisma.restaurant.findMany({
    where: {
      city: { equals: user.city, mode: "insensitive" },
      ...(openOnly ? { isOpen: true } : {}),
    },
    include: {
      dishes: true,
    },
    orderBy: { rating: "desc" },
  });

  const cuisinesSet = new Set<string>();
  const userAllergens = new Set(user.allergens.map((a) => a.toLowerCase()));

  const items = restaurants
    .map((r) => {
      cuisinesSet.add(r.cuisine);

      const safeDishes = r.dishes.filter((d) => {
        if (!isDietCompatible(user.diet, d)) return false;
        const dishAllergens = d.allergens.map((a) => a.toLowerCase());
        return !dishAllergens.some((a) => userAllergens.has(a));
      });

      const distanceKm = haversineKm(userLat, userLng, r.lat, r.lng);
      const basePrep = r.dishes.length > 0
        ? Math.round(r.dishes.reduce((sum, d) => sum + d.prepMinutes, 0) / r.dishes.length)
        : 18;
      const estimatedEtaMin = Math.max(15, basePrep + Math.round(distanceKm * 3));
      const pool = safeDishes.length > 0 ? safeDishes : r.dishes;
      const startingPrice = pool.length > 0 ? Math.min(...pool.map((d) => d.price)) : 199;
      const featuredDish = pool[0];
      const imageUrl = featuredDish
        ? getDishImage(featuredDish.name, r.cuisine)
        : getCuisineImage(r.cuisine);

      return {
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description,
        rating: r.rating,
        isOpen: r.isOpen,
        openHours: r.openHours,
        priceBand: r.priceBand,
        distanceKm,
        estimatedEtaMin,
        startingPrice,
        safeDishCount: safeDishes.length,
        totalDishCount: r.dishes.length,
        imageUrl,
        featuredDishName: featuredDish?.name ?? null,
      };
    })
    .filter((r) => {
      if (cuisineFilter && cuisineFilter !== "all" && r.cuisine.toLowerCase() !== cuisineFilter) {
        return false;
      }
      if (q) {
        const haystack = `${r.name} ${r.cuisine} ${r.description} ${r.featuredDishName ?? ""}`.toLowerCase();
        return haystack.includes(q);
      }
      return true;
    });

  return NextResponse.json({
    city: user.city,
    cuisines: Array.from(cuisinesSet).sort(),
    restaurants: items,
  });
}

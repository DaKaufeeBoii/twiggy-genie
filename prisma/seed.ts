import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { PrismaClient, VegType } from "@prisma/client";

const prisma = new PrismaClient();

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

async function main() {
  const dataDir = path.join(process.cwd(), "data", "raw", "twiggy_genie_v1");
  const restaurants: RawRestaurant[] = JSON.parse(
    fs.readFileSync(path.join(dataDir, "restaurants.json"), "utf8"),
  );
  const dishes: RawDish[] = JSON.parse(
    fs.readFileSync(path.join(dataDir, "dishes.json"), "utf8"),
  );

  console.log(`Seeding ${restaurants.length} restaurants and ${dishes.length} dishes...`);

  // Fast, idempotent bulk insert
  await prisma.restaurant.createMany({
    data: restaurants.map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: r.description,
      lat: r.lat,
      lng: r.lng,
      rating: r.rating,
      openHours: r.open_hours,
      isOpen: r.is_open,
      priceBand: r.price_band,
    })),
    skipDuplicates: true,
  });

  const chunkSize = 500;
  for (let i = 0; i < dishes.length; i += chunkSize) {
    const chunk = dishes.slice(i, i + chunkSize);
    await prisma.dish.createMany({
      data: chunk.map((d) => ({
        id: d.id,
        restaurantId: d.restaurant_id,
        name: d.name,
        vegType: d.veg_type as VegType,
        jainFriendly: d.jain_friendly,
        spiceLevel: d.spice_level,
        allergens: d.allergens.map((a) => a.trim().toLowerCase()),
        price: d.price,
        prepMinutes: d.prep_minutes,
        rating: d.rating,
      })),
      skipDuplicates: true,
    });
    console.log(`Inserted dishes ${i + 1}..${Math.min(i + chunkSize, dishes.length)}`);
  }

  // Seed default demo user for quick local testing
  const demoPasswordHash = await bcrypt.hash("twiggy123", 10);
  await prisma.user.upsert({
    where: { email: "demo@twiggy.app" },
    update: {},
    create: {
      email: "demo@twiggy.app",
      passwordHash: demoPasswordHash,
      name: "Demo User",
      city: "Bengaluru",
      address: "MG Road, Bengaluru",
      lat: 12.9716,
      lng: 77.5946,
      diet: "veg",
      allergens: ["peanut"],
      defaultBudget: 500,
    },
  });

  const rCount = await prisma.restaurant.count();
  const dCount = await prisma.dish.count();
  console.log(`Seed complete: ${rCount} restaurants, ${dCount} dishes.`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

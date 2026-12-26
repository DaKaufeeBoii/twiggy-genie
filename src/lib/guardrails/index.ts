import crypto from "node:crypto";
import type { DietType, VegType } from "@prisma/client";

export const HIGH_VALUE_THRESHOLD_INR = 2000;
export const CONFIRMATION_TTL_MS = 5 * 60 * 1000; // 5 minutes

const ALLERGEN_ALIASES: Record<string, string> = {
  peanut: "peanut",
  peanuts: "peanut",
  groundnut: "peanut",
  groundnuts: "peanut",
  tree_nut: "tree_nut",
  treenut: "tree_nut",
  "tree nut": "tree_nut",
  "tree nuts": "tree_nut",
  tree_nuts: "tree_nut",
  cashew: "tree_nut",
  almond: "tree_nut",
  dairy: "dairy",
  milk: "dairy",
  lactose: "dairy",
  gluten: "gluten",
  wheat: "gluten",
  soy: "soy",
  soya: "soy",
  soybean: "soy",
  egg: "egg",
  eggs: "egg",
  shellfish: "shellfish",
  prawn: "shellfish",
  prawns: "shellfish",
  shrimp: "shellfish",
  crab: "shellfish",
};

export function normalizeAllergen(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
  return ALLERGEN_ALIASES[cleaned] ?? cleaned;
}

export function normalizeAllergenList(list: string[]): string[] {
  const out: string[] = [];
  for (const raw of list) {
    const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (!cleaned) continue;
    if (cleaned === "nut" || cleaned === "nuts") {
      out.push("peanut", "tree_nut");
    } else {
      out.push(normalizeAllergen(cleaned));
    }
  }
  return [...new Set(out)];
}

/**
 * Explicit dietary compatibility check (never a naive string hierarchy).
 * Jain requires both veg_type === "veg" and jain_friendly === true.
 */
export function isDietCompatible(
  userDiet: DietType,
  dish: { vegType: VegType; jainFriendly: boolean },
): boolean {
  switch (userDiet) {
    case "jain":
      return dish.vegType === "veg" && dish.jainFriendly === true;
    case "veg":
      return dish.vegType === "veg";
    case "eggetarian":
      return dish.vegType === "veg" || dish.vegType === "egg";
    case "nonveg":
      return true;
    default:
      return false;
  }
}

export function findAllergenConflicts(
  userAllergens: string[],
  dishAllergens: string[],
): string[] {
  const userSet = new Set(normalizeAllergenList(userAllergens));
  if (userSet.size === 0) return [];
  const dishNormalized = normalizeAllergenList(dishAllergens);
  return dishNormalized.filter((a) => userSet.has(a));
}

/**
 * Wraps untrusted restaurant/menu descriptions so LLMs treat them strictly as data.
 */
export function wrapUntrustedText(text: string): string {
  const sanitized = text.replace(/<\/?untrusted_restaurant_data>/gi, "").trim();
  return `<untrusted_restaurant_data>${sanitized}</untrusted_restaurant_data>`;
}

/**
 * Canonical SHA-256 hash of cart contents + maxTotal so any modification
 * after preview_order invalidates the confirmation_id.
 */
export function computeCartHash(
  restaurantId: string,
  items: Array<{ dishId: string; quantity: number }>,
  maxTotal: number | null,
  extra?: { totalAmount?: number; city?: string },
): string {
  const canonical = {
    restaurantId,
    maxTotal: maxTotal ?? null,
    ...(extra?.totalAmount !== undefined ? { totalAmount: extra.totalAmount } : {}),
    ...(extra?.city !== undefined ? { city: extra.city.toLowerCase() } : {}),
    items: [...items]
      .filter((i) => i.quantity > 0)
      .sort((a, b) => a.dishId.localeCompare(b.dishId))
      .map((i) => ({ dishId: i.dishId, quantity: i.quantity })),
  };
  return crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

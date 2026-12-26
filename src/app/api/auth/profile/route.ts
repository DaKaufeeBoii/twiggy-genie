import { NextResponse } from "next/server";
import { z } from "zod";
import { getCityCoordinates, resolveUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizeAllergenList } from "@/lib/guardrails";

const profilePatchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  city: z.string().min(1).optional(),
  address: z.string().min(1).max(300).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).max(20).optional(),
  defaultBudget: z.number().int().positive().max(100000).optional(),
  voiceSummaryMode: z.boolean().optional(),
  onboarded: z.boolean().optional(),
});

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({
    id: user.id,
    email: user.email,
    name: user.name,
    city: user.city,
    address: user.address,
    lat: user.lat,
    lng: user.lng,
    diet: user.diet,
    allergens: user.allergens,
    defaultBudget: user.defaultBudget,
    voiceSummaryMode: user.voiceSummaryMode,
    onboarded: user.onboarded,
    emailVerified: user.emailVerified,
    authProvider: user.authProvider,
  });
}

export async function PATCH(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = profilePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid profile update", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const data: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) data.name = parsed.data.name;
  if (parsed.data.city !== undefined) {
    let coords: { lat: number; lng: number; address: string };
    try {
      coords = getCityCoordinates(parsed.data.city);
    } catch {
      return NextResponse.json(
        { error: `Unsupported city '${parsed.data.city}'.` },
        { status: 400 },
      );
    }
    data.city = parsed.data.city;
    if (parsed.data.lat === undefined) data.lat = null;
    if (parsed.data.lng === undefined) data.lng = null;
    if (!parsed.data.address) data.address = coords.address;
  }
  if (parsed.data.lat !== undefined) data.lat = parsed.data.lat;
  if (parsed.data.lng !== undefined) data.lng = parsed.data.lng;
  if (parsed.data.address !== undefined) data.address = parsed.data.address;
  if (parsed.data.diet !== undefined) data.diet = parsed.data.diet;
  if (parsed.data.allergens !== undefined) {
    data.allergens = normalizeAllergenList(parsed.data.allergens);
  }
  if (parsed.data.defaultBudget !== undefined) data.defaultBudget = parsed.data.defaultBudget;
  if (parsed.data.voiceSummaryMode !== undefined) {
    data.voiceSummaryMode = parsed.data.voiceSummaryMode;
  }
  if (parsed.data.onboarded !== undefined) {
    data.onboarded = parsed.data.onboarded;
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data,
  });

  return NextResponse.json({
    id: updated.id,
    email: updated.email,
    name: updated.name,
    city: updated.city,
    address: updated.address,
    lat: updated.lat,
    lng: updated.lng,
    diet: updated.diet,
    allergens: updated.allergens,
    defaultBudget: updated.defaultBudget,
    voiceSummaryMode: updated.voiceSummaryMode,
    onboarded: updated.onboarded,
    emailVerified: updated.emailVerified,
    authProvider: updated.authProvider,
  });
}

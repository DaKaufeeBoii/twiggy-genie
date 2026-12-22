import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AUTH_COOKIE_NAME,
  getCityCoordinates,
  hashPassword,
  issueToken,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizeAllergenList } from "@/lib/guardrails";

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1).max(100),
  city: z.string().min(1).default("Bengaluru"),
  address: z.string().optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string()).default([]),
  defaultBudget: z.number().int().positive().default(500),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid signup payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const existing = await prisma.user.findUnique({
      where: { email: parsed.data.email.toLowerCase() },
    });
    if (existing) {
      return NextResponse.json({ error: "Email already registered" }, { status: 409 });
    }

    const coords = getCityCoordinates(parsed.data.city);
    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({
      data: {
        email: parsed.data.email.toLowerCase(),
        passwordHash,
        name: parsed.data.name,
        city: parsed.data.city,
        address: parsed.data.address ?? coords.address,
        lat: coords.lat,
        lng: coords.lng,
        diet: parsed.data.diet,
        allergens: normalizeAllergenList(parsed.data.allergens),
        defaultBudget: parsed.data.defaultBudget,
      },
    });

    const { token, expiresAt } = await issueToken(user.id, "web-signup");
    const res = NextResponse.json(
      {
        token,
        expiresAt: expiresAt.toISOString(),
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          city: user.city,
          address: user.address,
          diet: user.diet,
          allergens: user.allergens,
          defaultBudget: user.defaultBudget,
        },
      },
      { status: 201 },
    );

    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      expires: expiresAt,
    });

    return res;
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

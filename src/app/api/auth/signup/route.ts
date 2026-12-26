import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AUTH_COOKIE_NAME,
  COOKIE_SECURE,
  checkRateLimit,
  getCityCoordinates,
  hashPassword,
  issueToken,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizeAllergenList } from "@/lib/guardrails";

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(72),
  name: z.string().min(1).max(100),
  city: z.string().min(1).default("Bengaluru"),
  address: z.string().max(300).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string()).default([]),
  defaultBudget: z.number().int().positive().max(100000).default(500),
});

export async function POST(req: Request) {
  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!(await checkRateLimit(`signup:${clientIp}`, 20, 60_000))) {
    return NextResponse.json({ error: "Too many signup attempts" }, { status: 429 });
  }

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

    let coords: { lat: number; lng: number; address: string };
    try {
      coords = getCityCoordinates(parsed.data.city);
    } catch {
      return NextResponse.json(
        { error: `Unsupported city '${parsed.data.city}'. Supported: Bengaluru, Mumbai, Delhi, Hyderabad, Pune, Chennai.` },
        { status: 400 },
      );
    }
    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({
      data: {
        email: parsed.data.email.toLowerCase(),
        passwordHash,
        name: parsed.data.name,
        city: parsed.data.city,
        address: parsed.data.address ?? coords.address,
        lat: parsed.data.lat ?? null,
        lng: parsed.data.lng ?? null,
        diet: parsed.data.diet,
        allergens: normalizeAllergenList(parsed.data.allergens),
        defaultBudget: parsed.data.defaultBudget,
        onboarded: false,
        emailVerified: false,
        authProvider: "email",
      },
    });

    const { token, expiresAt } = await issueToken(user.id, "web-signup");
    const res = NextResponse.json(
      {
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
          voiceSummaryMode: user.voiceSummaryMode,
          onboarded: user.onboarded,
          emailVerified: user.emailVerified,
          authProvider: user.authProvider,
        },
      },
      { status: 201 },
    );

    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: COOKIE_SECURE,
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

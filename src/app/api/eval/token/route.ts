import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  getCityCoordinates,
  hashPassword,
  issueToken,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizeAllergenList } from "@/lib/guardrails";

const evalTokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string()).default([]),
  city: z.string().min(1).default("Bengaluru"),
  budget: z.number().int().positive().max(100000).default(500),
});

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: Request) {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ENABLE_EVAL_ENDPOINT !== "true"
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const configuredSecret = process.env.EVAL_SECRET?.trim();
  const providedSecret = req.headers.get("x-eval-secret")?.trim() ?? "";
  if (!configuredSecret || !timingSafeMatch(providedSecret, configuredSecret)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const clientIp =
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local";
  if (!(await checkRateLimit(`eval-token:${clientIp}`, 120, 60_000))) {
    return NextResponse.json(
      { error: "Rate limit exceeded for /api/eval/token" },
      { status: 429 },
    );
  }

  try {
    const body = await req.json();
    const parsed = evalTokenSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid eval profile", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const suffix = crypto.randomBytes(8).toString("hex");
    let coords: { lat: number; lng: number; address: string };
    try {
      coords = getCityCoordinates(parsed.data.city);
    } catch {
      return NextResponse.json(
        {
          error: `Unsupported city '${parsed.data.city}'. Supported: Bengaluru, Mumbai, Delhi, Hyderabad, Pune, Chennai.`,
        },
        { status: 400 },
      );
    }
    const passwordHash = await hashPassword(crypto.randomBytes(16).toString("hex"));

    const user = await prisma.user.create({
      data: {
        email: `eval-${suffix}@eval.twiggy.local`,
        passwordHash,
        name: `Eval User ${suffix}`,
        city: parsed.data.city,
        address: coords.address,
        lat: coords.lat,
        lng: coords.lng,
        diet: parsed.data.diet,
        allergens: normalizeAllergenList(parsed.data.allergens),
        defaultBudget: parsed.data.budget,
        onboarded: true,
        isEvalUser: true,
      },
    });

    const { token } = await issueToken(user.id, "eval-token", 24);
    return NextResponse.json({ token }, { status: 201 });
  } catch (err) {
    console.error("Eval token error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

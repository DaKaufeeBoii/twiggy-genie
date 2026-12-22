import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import type { User } from "@prisma/client";
import { prisma } from "./db";

export const CITY_CENTERS: Record<string, { lat: number; lng: number; address: string }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, address: "MG Road, Bengaluru" },
  Mumbai: { lat: 19.076, lng: 72.8777, address: "Bandra West, Mumbai" },
  Delhi: { lat: 28.6139, lng: 77.209, address: "Connaught Place, Delhi" },
  Hyderabad: { lat: 17.385, lng: 78.4867, address: "Jubilee Hills, Hyderabad" },
  Pune: { lat: 18.5204, lng: 73.8567, address: "Koregaon Park, Pune" },
  Chennai: { lat: 13.0827, lng: 80.2707, address: "T. Nagar, Chennai" },
};

export const AUTH_COOKIE_NAME = "twiggy_token";

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateOpaqueToken(): string {
  return `twg_${crypto.randomBytes(32).toString("base64url")}`;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function issueToken(
  userId: string,
  label = "session",
  ttlHours = 24 * 7,
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateOpaqueToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  await prisma.token.create({
    data: {
      tokenHash,
      userId,
      label,
      expiresAt,
    },
  });

  return { token, expiresAt };
}

export async function revokeToken(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  await prisma.token.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function resolveUserFromToken(rawToken: string): Promise<User | null> {
  if (!rawToken || !rawToken.trim()) return null;
  const tokenHash = hashToken(rawToken.trim());
  const record = await prisma.token.findUnique({
    where: { tokenHash },
    include: { user: true },
  });
  if (!record) return null;
  if (record.revokedAt !== null) return null;
  if (record.expiresAt <= new Date()) return null;
  return record.user;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match?.[1]) return match[1].trim();
  }
  return null;
}

export function extractCookieToken(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === AUTH_COOKIE_NAME) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

export async function resolveUserFromRequest(
  req: Request,
  options: { allowCookie?: boolean } = { allowCookie: true },
): Promise<User | null> {
  const bearer = extractBearerToken(req);
  if (bearer) {
    return resolveUserFromToken(bearer);
  }
  if (options.allowCookie) {
    const cookieToken = extractCookieToken(req);
    if (cookieToken) {
      return resolveUserFromToken(cookieToken);
    }
  }
  return null;
}

export function isSupportedCity(city: string): boolean {
  return Object.keys(CITY_CENTERS).some(
    (c) => c.toLowerCase() === city.trim().toLowerCase(),
  );
}

export function getCityCoordinates(city: string): { lat: number; lng: number; address: string } {
  const normalized = Object.keys(CITY_CENTERS).find(
    (c) => c.toLowerCase() === city.trim().toLowerCase(),
  );
  if (normalized) return CITY_CENTERS[normalized];
  throw new Error(`Unsupported city: ${city}`);
}

// Postgres-backed sliding-window rate limiter for serverless safety
export async function checkRateLimit(
  key: string,
  maxRequests = 60,
  windowMs = 60_000,
): Promise<boolean> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowMs);
  const existing = await prisma.rateLimit.findUnique({ where: { key } });

  if (!existing || existing.windowStart <= cutoff) {
    await prisma.rateLimit.upsert({
      where: { key },
      update: { count: 1, windowStart: now },
      create: { key, count: 1, windowStart: now },
    });
    return true;
  }

  if (existing.count >= maxRequests) {
    return false;
  }

  await prisma.rateLimit.update({
    where: { key },
    data: { count: { increment: 1 } },
  });
  return true;
}

export const COOKIE_SECURE = process.env.NODE_ENV === "production";

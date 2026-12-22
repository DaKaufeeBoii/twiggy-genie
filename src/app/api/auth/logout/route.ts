import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  COOKIE_SECURE,
  extractBearerToken,
  extractCookieToken,
  revokeToken,
} from "@/lib/auth";

export async function POST(req: Request) {
  const token = extractBearerToken(req) ?? extractCookieToken(req);
  if (token) {
    await revokeToken(token);
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}

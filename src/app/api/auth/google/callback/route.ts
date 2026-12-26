import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  OAUTH_PASSWORD_SENTINEL,
  issueToken,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { OAUTH_PKCE_COOKIE, OAUTH_STATE_COOKIE } from "../route";

function getCookie(req: Request, name: string): string | null {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function getRedirectUri(req: Request): string {
  if (process.env.GOOGLE_REDIRECT_URI) {
    return process.env.GOOGLE_REDIRECT_URI.trim();
  }
  const url = new URL(req.url);
  return `${url.origin}/api/auth/google/callback`;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function redirectWithError(origin: string, code: string) {
  const res = NextResponse.redirect(`${origin}/?error=${encodeURIComponent(code)}`);
  res.cookies.set(OAUTH_STATE_COOKIE, "", { path: "/", maxAge: 0 });
  res.cookies.set(OAUTH_PKCE_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");
  const storedState = getCookie(req, OAUTH_STATE_COOKIE);
  const codeVerifier = getCookie(req, OAUTH_PKCE_COOKIE);

  if (oauthError) {
    return redirectWithError(origin, "google_denied");
  }
  if (!code || !state || !storedState || !codeVerifier || !timingSafeEqualStr(state, storedState)) {
    return redirectWithError(origin, "google_state_mismatch");
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return redirectWithError(origin, "google_not_configured");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: getRedirectUri(req),
        code_verifier: codeVerifier,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return redirectWithError(origin, "google_token_failed");
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return redirectWithError(origin, "google_token_failed");
    }

    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!profileRes.ok) {
      return redirectWithError(origin, "google_profile_failed");
    }

    const profile = (await profileRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profile.email || profile.email_verified !== true) {
      return redirectWithError(origin, "google_email_unverified");
    }

    const email = profile.email.trim().toLowerCase();
    const displayName = profile.name?.trim() || email.split("@")[0] || "Twiggy User";

    let user = await prisma.user.findUnique({ where: { email } });
    if (user && user.authProvider === "email" && !user.emailVerified) {
      // Prevent pre-hijacking of an unverified password account
      return redirectWithError(origin, "oauth_email_conflict");
    }
    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          name: displayName,
          passwordHash: OAUTH_PASSWORD_SENTINEL,
          city: "Bengaluru",
          address: "MG Road, Bengaluru",
          diet: "veg",
          allergens: [],
          defaultBudget: 500,
          onboarded: false,
          emailVerified: true,
          authProvider: "google",
        },
      });
    }

    const { token, expiresAt } = await issueToken(user.id, "google-oauth");
    const res = NextResponse.redirect(`${origin}/`);
    res.cookies.set(OAUTH_STATE_COOKIE, "", { path: "/", maxAge: 0 });
    res.cookies.set(OAUTH_PKCE_COOKIE, "", { path: "/", maxAge: 0 });
    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: expiresAt,
    });
    return res;
  } catch {
    return redirectWithError(origin, "google_oauth_error");
  }
}

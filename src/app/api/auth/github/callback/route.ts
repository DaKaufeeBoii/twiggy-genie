import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  OAUTH_PASSWORD_SENTINEL,
  issueToken,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { GITHUB_OAUTH_PKCE_COOKIE, GITHUB_OAUTH_STATE_COOKIE } from "../route";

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
  if (process.env.GITHUB_REDIRECT_URI) {
    return process.env.GITHUB_REDIRECT_URI.trim();
  }
  const url = new URL(req.url);
  return `${url.origin}/api/auth/github/callback`;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function redirectWithError(origin: string, code: string) {
  const res = NextResponse.redirect(`${origin}/?error=${encodeURIComponent(code)}`);
  res.cookies.set(GITHUB_OAUTH_STATE_COOKIE, "", { path: "/", maxAge: 0 });
  res.cookies.set(GITHUB_OAUTH_PKCE_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");
  const storedState = getCookie(req, GITHUB_OAUTH_STATE_COOKIE);
  const codeVerifier = getCookie(req, GITHUB_OAUTH_PKCE_COOKIE);

  if (oauthError) {
    return redirectWithError(origin, "github_denied");
  }
  if (!code || !state || !storedState || !codeVerifier || !timingSafeEqualStr(state, storedState)) {
    return redirectWithError(origin, "github_state_mismatch");
  }

  const clientId = process.env.GITHUB_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return redirectWithError(origin, "github_not_configured");
  }

  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: getRedirectUri(req),
        code_verifier: codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      return redirectWithError(origin, "github_token_failed");
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return redirectWithError(origin, "github_token_failed");
    }

    const ghHeaders = {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "twiggy-genie",
    };

    const [userRes, emailsRes] = await Promise.all([
      fetch("https://api.github.com/user", {
        signal: AbortSignal.timeout(8000),
        headers: ghHeaders,
      }),
      fetch("https://api.github.com/user/emails", {
        signal: AbortSignal.timeout(8000),
        headers: ghHeaders,
      }),
    ]);

    if (!userRes.ok) {
      return redirectWithError(origin, "github_profile_failed");
    }

    const ghUser = (await userRes.json()) as {
      email?: string | null;
      name?: string | null;
      login?: string;
    };

    let primaryEmail: string | null = null;
    if (emailsRes.ok) {
      const emails = (await emailsRes.json()) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      const verifiedPrimary = emails.find((e) => e.primary && e.verified);
      const anyVerified = emails.find((e) => e.verified);
      primaryEmail = (verifiedPrimary ?? anyVerified)?.email?.trim().toLowerCase() ?? null;
    }

    if (!primaryEmail) {
      return redirectWithError(origin, "github_email_unverified");
    }

    const displayName =
      ghUser.name?.trim() || ghUser.login?.trim() || primaryEmail.split("@")[0] || "Twiggy User";

    let user = await prisma.user.findUnique({ where: { email: primaryEmail } });
    if (user && user.authProvider === "email" && !user.emailVerified) {
      return redirectWithError(origin, "oauth_email_conflict");
    }
    if (!user) {
      user = await prisma.user.create({
        data: {
          email: primaryEmail,
          name: displayName,
          passwordHash: OAUTH_PASSWORD_SENTINEL,
          city: "Bengaluru",
          address: "MG Road, Bengaluru",
          diet: "veg",
          allergens: [],
          defaultBudget: 500,
          onboarded: false,
          emailVerified: true,
          authProvider: "github",
        },
      });
    }

    const { token, expiresAt } = await issueToken(user.id, "github-oauth");
    const res = NextResponse.redirect(`${origin}/`);
    res.cookies.set(GITHUB_OAUTH_STATE_COOKIE, "", { path: "/", maxAge: 0 });
    res.cookies.set(GITHUB_OAUTH_PKCE_COOKIE, "", { path: "/", maxAge: 0 });
    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: expiresAt,
    });
    return res;
  } catch {
    return redirectWithError(origin, "github_oauth_error");
  }
}

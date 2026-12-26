import crypto from "node:crypto";
import { NextResponse } from "next/server";

export const GITHUB_OAUTH_STATE_COOKIE = "twiggy_github_oauth_state";
export const GITHUB_OAUTH_PKCE_COOKIE = "twiggy_github_oauth_pkce";

function getRedirectUri(req: Request): string {
  if (process.env.GITHUB_REDIRECT_URI) {
    return process.env.GITHUB_REDIRECT_URI.trim();
  }
  const url = new URL(req.url);
  return `${url.origin}/api/auth/github/callback`;
}

export async function GET(req: Request) {
  const clientId = process.env.GITHUB_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
  const origin = new URL(req.url).origin;

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${origin}/?error=github_not_configured`);
  }

  const state = crypto.randomBytes(24).toString("base64url");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  const redirectUri = getRedirectUri(req);

  const authUrl = new URL("https://github.com/login/oauth/authorize");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", "read:user user:email");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");

  const cookieOpts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 10,
  };

  const res = NextResponse.redirect(authUrl.toString());
  res.cookies.set(GITHUB_OAUTH_STATE_COOKIE, state, cookieOpts);
  res.cookies.set(GITHUB_OAUTH_PKCE_COOKIE, codeVerifier, cookieOpts);
  return res;
}

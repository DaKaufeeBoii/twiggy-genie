# Twiggy Genie — Security & Anti-Tamper Audit Report

**Audit Scope:** Full codebase review against the 8-section security & anti-tamper checklist.  
**Status Legend:** `PASS` (implemented and verified) · `WEAK` (present with gaps or bypass vectors) · `MISSING` (absent or unenforced)

---

## Executive Summary

The core commerce & deterministic guardrail engine (`src/lib/commerce/index.ts`, `src/lib/guardrails/index.ts`) enforces server-authoritative pricing, strict IDOR scoping across order/cart/chat routes, SHA-256 `cartHash` verification, atomic `usedAt` single-use confirmation consumption, and server-side user approval tracking for Genie.

Critical/high-severity perimeter & supporting gaps identified:
1. **Unauthenticated Eval Backdoor in Production (`src/app/api/eval/token/route.ts`)**: No `NODE_ENV === "production"` lockout, no `EVAL_SECRET` check, and `User.isEvalUser` is never checked or restricted.
2. **OAuth Email Pre-Hijacking & Missing PKCE (`src/app/api/auth/{google,github}/*`, `signup/route.ts`)**: Unverified password signups can be linked when a victim signs in via OAuth; PKCE (`S256`) is missing.
3. **Unrate-limited Group Cart Endpoints & Unbounded Qty (`src/app/api/group/[token]/route.ts`, `src/app/api/group/route.ts`)**: Zero rate limiting, 16-byte token, unbounded `newQty`, and no participant status/attribution or invite-only friends mode.
4. **Missing Security Headers & Unescaped Leaflet Tooltip (`next.config.ts`, `src/components/DeliveryMap.tsx`)**: Missing CSP, HSTS, and `Permissions-Policy`; Leaflet `.bindTooltip(route.restaurant.name)` passes a raw string.
5. **Missing `maxOutputTokens`, Missing `src/instrumentation.ts`, Non-atomic `checkRateLimit`, and Raw Error Leakage (`src/lib/agent/index.ts`, `src/mcp/tools.ts`, `src/lib/auth.ts`, `src/app/api/group/[token]/route.ts`)**.

---

## Remediation Checklist

1. **Eval Endpoint Lockout:** Block `/api/eval/token` in production unless `ENABLE_EVAL_ENDPOINT === "true"`, require constant-time `x-eval-secret` matching `process.env.EVAL_SECRET`, and remove the unauthenticated curl snippet from `McpConnectModal.tsx`.
2. **Auth & OAuth Hardening:** Increase bcrypt cost to `12`, enforce `password.min(8).max(72)`, reject password login on OAuth-only accounts (`passwordHash` sentinel), track `emailVerified` to prevent pre-hijacking, add `S256` PKCE to Google & GitHub OAuth, omit raw bearer `token` from browser login/signup JSON responses, and add `.max()` bounds to `profilePatchSchema`.
3. **Anti-Tamper Checkout:** Include `totalAmount` and `city` in `computeCartHash` / re-verify `requiresHighValue` in `placeOrder`; validate `/api/chat` `messages` and set `maxOutputTokens` on `streamText` & `generateText`; wrap all DB-sourced names/summaries in untrusted delimiters.
4. **Group Cart & Friends Security:** Bump `GroupCartSession.token` to 32 random bytes, add rate limiting (`30/min` on `[token]`, `10/hr` on `POST /api/group`), cap `newQty <= 50` and cart items `<= 30`, support `friendsOnly` invite-only access control, attribute `CartItem.addedByName`, and scrub raw `err.message`.
5. **Rate Limiting, Geo/Audio, XSS & Headers:** Make `checkRateLimit` atomic via SQL `INSERT ... ON CONFLICT DO UPDATE`, add rate limits to `/mcp` and `/api/route`, validate `city` & `q.max(200)` in `/api/geocode`, enforce explicit MIME allowlist + `AbortSignal.timeout` in `/api/transcribe`, escape Leaflet tooltips via DOM `textContent`, disallow markdown `<img>` in `ChatPanel.tsx`, add CSP/HSTS/`Permissions-Policy` in `next.config.ts`, and add `src/instrumentation.ts` with PII/header redaction.
6. **Vitest Security Regression Suite:** Cover eval lockout, cross-user IDORs, anti-tamper checkout (`cartHash`, replay, high-value, tampered totals), group expiry/PII/friends-only, and MCP auth/guardrails.

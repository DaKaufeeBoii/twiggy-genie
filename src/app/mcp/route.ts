import { NextResponse } from "next/server";
import { checkRateLimit, extractBearerToken, resolveUserFromToken } from "@/lib/auth";
import { createTwiggyMcpHandler } from "@/mcp/server";

function isOriginAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Non-browser MCP clients omit Origin

  try {
    const parsed = new URL(origin);
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "[::1]"
    ) {
      return true;
    }

    const host = req.headers.get("host");
    if (host && parsed.host === host) {
      return true;
    }

    const extra = (process.env.MCP_ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (extra.includes(origin)) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

async function handleMcpRequest(req: Request): Promise<Response> {
  if (!isOriginAllowed(req)) {
    return NextResponse.json(
      { error: "Forbidden: invalid Origin header" },
      { status: 403 },
    );
  }

  const rawToken = extractBearerToken(req);
  if (!rawToken) {
    return NextResponse.json(
      { error: "Unauthorized: Bearer token required" },
      {
        status: 401,
        headers: {
          "WWW-Authenticate": 'Bearer error="invalid_token", error_description="Missing Bearer token"',
        },
      },
    );
  }

  const user = await resolveUserFromToken(rawToken);
  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized: Invalid or expired Bearer token" },
      {
        status: 401,
        headers: {
          "WWW-Authenticate": 'Bearer error="invalid_token", error_description="Invalid or expired token"',
        },
      },
    );
  }

  if (!(await checkRateLimit(`mcp:${user.id}`, 60, 60_000))) {
    return NextResponse.json({ error: "Rate limit exceeded for MCP" }, { status: 429 });
  }

  const handler = createTwiggyMcpHandler(user);
  return handler(req);
}

export async function POST(req: Request) {
  return handleMcpRequest(req);
}

export async function GET(req: Request) {
  return handleMcpRequest(req);
}

export async function DELETE(req: Request) {
  return handleMcpRequest(req);
}

import { NextResponse } from "next/server";
import { checkRateLimit, issueToken, resolveUserFromRequest } from "@/lib/auth";

export async function POST(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!(await checkRateLimit(`mcp-token:${user.id}`, 10, 60_000))) {
    return NextResponse.json({ error: "Too many token requests" }, { status: 429 });
  }

  const { token, expiresAt } = await issueToken(user.id, "mcp-client", 24 * 7);
  return NextResponse.json(
    {
      token,
      expiresAt: expiresAt.toISOString(),
    },
    { status: 201 },
  );
}

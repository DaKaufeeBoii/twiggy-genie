import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = crypto.randomBytes(16).toString("base64url");
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 hours

  await prisma.groupCartSession.create({
    data: {
      token,
      ownerId: user.id,
      expiresAt,
    },
  });

  return NextResponse.json(
    {
      token,
      sharePath: `/group/${token}`,
      expiresAt: expiresAt.toISOString(),
    },
    { status: 201 },
  );
}

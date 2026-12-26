import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, resolveUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/db";

const createGroupSchema = z
  .object({
    friendsOnly: z.boolean().optional().default(false),
  })
  .optional();

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const session = await prisma.groupCartSession.findFirst({
    where: {
      ownerId: user.id,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
    include: {
      participants: { orderBy: { joinedAt: "asc" } },
      messages: { orderBy: { createdAt: "asc" }, take: 50 },
    },
  });

  if (!session) {
    return NextResponse.json({ session: null });
  }

  return NextResponse.json({
    session: {
      token: session.token,
      friendsOnly: session.friendsOnly,
      sharePath: `/group/${session.token}`,
      expiresAt: session.expiresAt.toISOString(),
      participants: session.participants.map((p) => ({
        name: p.participantName,
        status: p.status,
        updatedAt: p.updatedAt.toISOString(),
      })),
      messages: session.messages.map((m) => ({
        id: m.id,
        senderName: m.senderName,
        text: m.text,
        createdAt: m.createdAt.toISOString(),
      })),
    },
  });
}

export async function POST(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!(await checkRateLimit(`group-create:${user.id}`, 10, 60 * 60_000))) {
    return NextResponse.json({ error: "Too many group links created" }, { status: 429 });
  }

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const parsed = createGroupSchema.safeParse(body);
  const friendsOnly = parsed.success ? (parsed.data?.friendsOnly ?? false) : false;

  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 hours

  await prisma.groupCartSession.create({
    data: {
      token,
      ownerId: user.id,
      friendsOnly,
      expiresAt,
      participants: {
        create: {
          userId: user.id,
          participantName: user.name,
          status: "JOINED",
        },
      },
    },
  });

  return NextResponse.json(
    {
      token,
      friendsOnly,
      sharePath: `/group/${token}`,
      expiresAt: expiresAt.toISOString(),
    },
    { status: 201 },
  );
}

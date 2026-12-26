import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, resolveUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/db";

const friendRequestSchema = z.object({
  email: z.string().email(),
});

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await prisma.friendship.findMany({
    where: {
      OR: [{ requesterId: user.id }, { addresseeId: user.id }],
    },
    include: {
      requester: { select: { id: true, name: true, email: true, city: true } },
      addressee: { select: { id: true, name: true, email: true, city: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  const friends = rows
    .filter((r) => r.status === "ACCEPTED")
    .map((r) => {
      const other = r.requesterId === user.id ? r.addressee : r.requester;
      return {
        friendshipId: r.id,
        userId: other.id,
        name: other.name,
        email: other.email,
        city: other.city,
      };
    });

  const incoming = rows
    .filter((r) => r.status === "PENDING" && r.addresseeId === user.id)
    .map((r) => ({
      friendshipId: r.id,
      userId: r.requester.id,
      name: r.requester.name,
      email: r.requester.email,
    }));

  const outgoing = rows
    .filter((r) => r.status === "PENDING" && r.requesterId === user.id)
    .map((r) => ({
      friendshipId: r.id,
      userId: r.addressee.id,
      name: r.addressee.name,
      email: r.addressee.email,
    }));

  return NextResponse.json({ friends, incoming, outgoing });
}

export async function POST(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!(await checkRateLimit(`friends-req:${user.id}`, 20, 60_000))) {
    return NextResponse.json({ error: "Too many friend requests" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = friendRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid friend email" }, { status: 400 });
  }

  const targetEmail = parsed.data.email.trim().toLowerCase();
  if (targetEmail === user.email.toLowerCase()) {
    return NextResponse.json({ error: "You cannot add yourself as a friend" }, { status: 400 });
  }

  const target = await prisma.user.findUnique({
    where: { email: targetEmail },
    select: { id: true, name: true, email: true, isEvalUser: true },
  });
  if (!target || target.isEvalUser) {
    return NextResponse.json(
      { error: "No Twiggy Genie account found with that email" },
      { status: 404 },
    );
  }

  const existing = await prisma.friendship.findFirst({
    where: {
      OR: [
        { requesterId: user.id, addresseeId: target.id },
        { requesterId: target.id, addresseeId: user.id },
      ],
    },
  });

  if (existing) {
    if (existing.status === "ACCEPTED") {
      return NextResponse.json({ error: "You are already friends" }, { status: 409 });
    }
    // If target already sent us a request, auto-accept
    if (existing.addresseeId === user.id) {
      const updated = await prisma.friendship.update({
        where: { id: existing.id },
        data: { status: "ACCEPTED" },
      });
      return NextResponse.json({ friendship: updated, status: "ACCEPTED" });
    }
    return NextResponse.json({ error: "Friend request already pending" }, { status: 409 });
  }

  const created = await prisma.friendship.create({
    data: {
      requesterId: user.id,
      addresseeId: target.id,
      status: "PENDING",
    },
  });

  return NextResponse.json({ friendship: created, status: "PENDING" }, { status: 201 });
}

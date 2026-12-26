import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/db";

const patchFriendSchema = z.object({
  action: z.enum(["accept", "decline"]),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = patchFriendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  const { id } = await context.params;
  const row = await prisma.friendship.findFirst({
    where: { id, addresseeId: user.id, status: "PENDING" },
  });
  if (!row) {
    return NextResponse.json({ error: "Friend request not found" }, { status: 404 });
  }

  if (parsed.data.action === "decline") {
    await prisma.friendship.delete({ where: { id: row.id } });
    return NextResponse.json({ status: "DECLINED" });
  }

  const updated = await prisma.friendship.update({
    where: { id: row.id },
    data: { status: "ACCEPTED" },
  });
  return NextResponse.json({ friendship: updated, status: "ACCEPTED" });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const deleted = await prisma.friendship.deleteMany({
    where: {
      id,
      OR: [{ requesterId: user.id }, { addresseeId: user.id }],
    },
  });

  if (deleted.count === 0) {
    return NextResponse.json({ error: "Friendship not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}

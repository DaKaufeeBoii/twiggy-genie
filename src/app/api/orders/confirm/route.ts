import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/db";

const confirmSchema = z.object({
  confirmationId: z.string().uuid(),
  highValueApproved: z.boolean().optional(),
});

export async function POST(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid confirmation payload" }, { status: 400 });
  }

  const existing = await prisma.orderConfirmation.findFirst({
    where: {
      id: parsed.data.confirmationId,
      userId: user.id,
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: "Confirmation not found or expired" }, { status: 404 });
  }

  const updated = await prisma.orderConfirmation.update({
    where: { id: existing.id },
    data: {
      userApproved: true,
      highValueApproved: parsed.data.highValueApproved ?? existing.highValueApproved,
    },
  });

  return NextResponse.json({
    confirmationId: updated.id,
    userApproved: updated.userApproved,
    highValueApproved: updated.highValueApproved,
  });
}

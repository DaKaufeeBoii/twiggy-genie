import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth";
import { CommerceError, cancelOrder } from "@/lib/commerce";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const result = await cancelOrder(user, id);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

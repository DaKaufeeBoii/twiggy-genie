import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth";
import { viewCart } from "@/lib/commerce";

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const cart = await viewCart(user);
  return NextResponse.json(cart);
}

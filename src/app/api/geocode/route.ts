import { NextResponse } from "next/server";
import { checkRateLimit, isSupportedCity, resolveUserFromRequest } from "@/lib/auth";

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!(await checkRateLimit(`geocode:${user.id}`, 12, 60_000))) {
    return NextResponse.json({ error: "Rate limit exceeded for geocoding" }, { status: 429 });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();
  const city = searchParams.get("city")?.trim() || user.city;
  if (!q || q.length > 200) {
    return NextResponse.json({ error: "Invalid query parameter q" }, { status: 400 });
  }
  if (!isSupportedCity(city)) {
    return NextResponse.json({ error: "Unsupported city" }, { status: 400 });
  }

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", `${q}, ${city}, India`);
  url.searchParams.set("countrycodes", "in");
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");

  try {
    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(8000),
      headers: {
        "User-Agent": "TwiggyGenie/1.0 (https://twiggy-genie-olive-nine.vercel.app)",
      },
    });
    if (!res.ok) {
      return NextResponse.json({ error: "Geocoding service unavailable" }, { status: 502 });
    }

    const data = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
    if (!data.length) {
      return NextResponse.json({ error: "Address not found in India" }, { status: 404 });
    }

    return NextResponse.json({
      lat: Number(data[0].lat),
      lng: Number(data[0].lon),
      displayName: data[0].display_name,
    });
  } catch {
    return NextResponse.json({ error: "Geocoding request timed out" }, { status: 504 });
  }
}

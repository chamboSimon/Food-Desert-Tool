import { NextResponse } from "next/server";

// On-demand, low-volume route estimates for the capstone demonstration.
// OSRM's public demonstration server is NOT a production SLA or traffic service.
// For public-scale use, switch to an appropriately licensed routing provider.
export const dynamic = "force-dynamic";

function parseCoordinate(params: URLSearchParams, key: string): number | null {
  const input = params.get(key);
  if (!input || !/^-?\d+(?:\.\d+)?$/.test(input)) return null;
  const value = Number(input);
  return Number.isFinite(value) ? value : null;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const fromLat = parseCoordinate(params, "fromLat");
  const fromLng = parseCoordinate(params, "fromLng");
  const toLat = parseCoordinate(params, "toLat");
  const toLng = parseCoordinate(params, "toLng");

  // Geographic bounds restrict this demonstration proxy to the contiguous US.
  const valid = [fromLat, toLat].every((n) => n !== null && n >= 24 && n <= 50) &&
    [fromLng, toLng].every((n) => n !== null && n >= -125 && n <= -66);
  if (!valid) {
    return NextResponse.json({ error: "Valid US origin and destination coordinates are required." }, { status: 400 });
  }

  const path = `${fromLng},${fromLat};${toLng},${toLat}`;
  const osrm = `https://router.project-osrm.org/route/v1/driving/${path}?overview=false&steps=false&alternatives=false`;

  try {
    const response = await fetch(osrm, {
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
      headers: { "User-Agent": "FoodDesertToolCapstone/1.0 (education; on-demand route display)" },
    });
    if (!response.ok) throw new Error("Routing provider temporarily unavailable");
    const result: { code?: string; routes?: Array<{ distance?: number; duration?: number }> } = await response.json();
    const route = result.routes?.[0];
    if (result.code !== "Ok" || !route || typeof route.distance !== "number" || typeof route.duration !== "number") {
      throw new Error("No driving route found");
    }
    return NextResponse.json({
      distanceMiles: Math.round(route.distance * 0.000621371 * 10) / 10,
      durationMinutes: Math.max(1, Math.round(route.duration / 60)),
      source: "OSRM / OpenStreetMap",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Driving route temporarily unavailable. Try Google Maps or Apple Maps." }, { status: 503 });
  }
}

import { timingSafeEqual } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { inEveningWindow } from "@/lib/evening";
import { sendEveningPush } from "@/lib/evening-db";
import { osloTime } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Ruta ligger utenfor innloggingen (proxy.ts): bare Vercel, som sender CRON_SECRET, slipper inn. */
function isAllowed(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** «I morgen»-varselet. Startes av Vercel hver kveld kl. 19:45 norsk tid (vercel.json). */
export async function GET(request: NextRequest) {
  if (!isAllowed(request)) return NextResponse.json({ error: "Ikke tilgang" }, { status: 401 });

  // Bare i produksjon: testene skal kunne prøve utsendingen hele døgnet.
  const tooLate = process.env.VERCEL_ENV === "production" && !inEveningWindow(osloTime(new Date()));
  const result = tooLate ? { skipped: "utenfor kveldstid" } : await sendEveningPush();
  console.log("i-morgen", JSON.stringify(result));
  return NextResponse.json(result);
}

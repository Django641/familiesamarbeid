import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { aiErrorMessage } from "@/lib/ai-route";
import { getSession } from "@/lib/session";
import { sortGroceries } from "@/lib/shopping-ai";

export const runtime = "nodejs";
export const maxDuration = 60;

// Egen rute, ikke Server Action: Next kjører Server Actions én om gangen per telefon, så
// avkrysninger og nye varer ville stått i kø til Claude var ferdig med å sortere.
export async function POST() {
  if (!(await getSession())) return NextResponse.json({ error: "Ikke autentisert" }, { status: 401 });
  try {
    const { error } = await sortGroceries();
    if (error) return NextResponse.json({ error }, { status: 502 });
  } catch (error) {
    console.error("sort-shopping feilet", error);
    return NextResponse.json({ error: aiErrorMessage(error, "Klarte ikke å sortere lista.") }, { status: 502 });
  }
  revalidatePath("/", "layout");
  return NextResponse.json({});
}
